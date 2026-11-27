/**
 * Visual QA harness for the IntervuSetu redesign.
 *
 * Captures each screen at several viewport widths in both themes, records
 * horizontal-overflow measurements and collects console/page errors.
 *
 *   node scripts/qa-shoot.mjs --pages /,/dashboard --widths 390,1440 --themes light,dark
 */
import { chromium } from '@playwright/test'
import { createRequire } from 'node:module'
import fs from 'node:fs'
import path from 'node:path'

const require = createRequire(import.meta.url)
const BACKEND = path.resolve(process.cwd(), '../Backend')

const argv = process.argv.slice(2)
const arg = (name, fallback) => {
  const i = argv.indexOf(`--${name}`)
  return i === -1 ? fallback : argv[i + 1]
}

const BASE = arg('base', 'http://localhost:5173')
const PAGES = arg('pages', '/').split(',').filter(Boolean)
const WIDTHS = arg('widths', '390,768,1440').split(',').map(Number)
const THEMES = arg('themes', 'light').split(',').filter(Boolean)
const OUT = arg('out', 'qa-shots')
const HEIGHT = Number(arg('height', 900))
const NO_AUTH = argv.includes('--noauth')

// Mint a short-lived dev token straight from the backend's own secret so the
// authenticated screens can be captured without touching app data.
function devToken() {
  try {
    const jwt = require(path.join(BACKEND, 'node_modules/jsonwebtoken'))
    const db = JSON.parse(fs.readFileSync(path.join(BACKEND, '.in_memory_db.json'), 'utf8'))
    const user = (db.User || []).find((u) => u.isVerified !== false && !u.userType)
    if (!user) return null
    const env = fs.readFileSync(path.join(BACKEND, '.env'), 'utf8')
    const secret = /JWT_SECRET=(.+)/.exec(env)?.[1]?.trim()
    return {
      token: jwt.sign({ id: String(user._id) }, secret, { expiresIn: '6h' }),
      // Only the fields the browser legitimately has — never password hashes.
      user: {
        _id: String(user._id),
        id: String(user._id),
        name: user.name,
        email: user.email,
        role: user.role || 'candidate',
        plan: user.plan,
        isActive: user.isActive,
      },
    }
  } catch {
    return null
  }
}

fs.mkdirSync(OUT, { recursive: true })
const auth = NO_AUTH ? null : devToken()
const browser = await chromium.launch({
  channel: 'msedge',
  args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'],
})
const report = []

for (const theme of THEMES) {
  for (const width of WIDTHS) {
    const ctx = await browser.newContext({
      viewport: { width, height: HEIGHT },
      permissions: ['camera', 'microphone'],
      reducedMotion: 'reduce',
    })
    if (auth) {
      await ctx.addInitScript(
        ([t, u, th]) => {
          localStorage.setItem('token', t)
          localStorage.setItem('user', u)
          localStorage.setItem('theme', th)
        },
        [auth.token, JSON.stringify(auth.user), theme]
      )
    } else {
      await ctx.addInitScript(([th]) => localStorage.setItem('theme', th), [theme])
    }

    const page = await ctx.newPage()
    const errors = []
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 200)))
    page.on('pageerror', (e) => errors.push(`PAGEERROR ${e.message.slice(0, 200)}`))

    for (const spec of PAGES) {
      // "route" or "route>>css>>css" — extra segments are clicked in order for state-specific shots.
      const [route, ...clicks] = spec.split('>>')
      const slug = `${route.replace(/[^a-z0-9]+/gi, '_').replace(/^_|_$/g, '') || 'root'}${clicks.length ? `__x${clicks.length}` : ''}`
      await page.goto(BASE + route, { waitUntil: 'networkidle' }).catch((e) => errors.push(`NAV ${e.message}`))
      for (const click of clicks) {
        await page.click(click).catch((e) => errors.push(`CLICK ${e.message.slice(0, 120)}`))
        await page.waitForTimeout(500)
      }
      await page.waitForTimeout(clicks.length ? 5000 : 900)

      const metrics = await page.evaluate(() => {
        const de = document.documentElement
        const vw = de.clientWidth
        const overflowing = [...document.querySelectorAll('body *')]
          .filter((el) => {
            const r = el.getBoundingClientRect()
            return r.width > 0 && (r.right > vw + 1 || r.left < -1) && getComputedStyle(el).position !== 'fixed'
          })
          .slice(0, 6)
          .map((el) => `${el.tagName.toLowerCase()}.${String(el.className).split(' ').slice(0, 2).join('.')}`)
        const focusables = [...document.querySelectorAll('a[href],button,input,select,textarea,[tabindex]:not([tabindex="-1"])')]
          .filter((el) => {
            const s = getComputedStyle(el)
            const r = el.getBoundingClientRect()
            return s.display !== 'none' && s.visibility !== 'hidden' && r.height > 0 && !el.disabled
          })
        const small = focusables
          .filter((el) => el.getBoundingClientRect().height < 36)
          .slice(0, 6)
          .map((el) => `${el.tagName.toLowerCase()}.${String(el.className).split(' ').slice(0, 2).join('.')}:${Math.round(el.getBoundingClientRect().height)}px`)
        const unlabelled = [...document.querySelectorAll('button')]
          .filter((b) => {
            if ((b.innerText || '').trim() || b.getAttribute('aria-label') || b.getAttribute('title')) return false
            const by = b.getAttribute('aria-labelledby')
            if (by && by.split(/\s+/).some((id) => document.getElementById(id)?.textContent?.trim())) return false
            return true
          })
          .slice(0, 5)
          .map((b) => String(b.className).split(' ')[0] || b.tagName.toLowerCase())
        const unlabelledFields = [...document.querySelectorAll('input,select,textarea')]
          .filter((el) => {
            if (el.type === 'hidden' || el.getAttribute('aria-label')) return false
            if (el.getBoundingClientRect().height === 0) return false
            if (el.id && document.querySelector(`label[for="${CSS.escape(el.id)}"]`)) return false
            if (el.closest('label')) return false
            return true
          }).length
        return {
          scrollWidth: de.scrollWidth,
          clientWidth: vw,
          overflowing,
          h1: document.querySelector('h1,h2')?.textContent?.trim().slice(0, 40) || '',
          smallTargets: small,
          unlabelledButtons: unlabelled,
          unlabelledFields,
        }
      })

      const file = path.join(OUT, `${slug}__${theme}__${width}.png`)
      await page.screenshot({ path: file, fullPage: true })
      report.push({ route, theme, width, ...metrics, errors: errors.splice(0) })
    }
    await ctx.close()
  }
}

await browser.close()

const overflow = report.filter((r) => r.scrollWidth > r.clientWidth + 1)
const withErrors = report.filter((r) => r.errors.length)
const unlabelled = report.filter((r) => r.unlabelledButtons.length || r.unlabelledFields)
const small = report.filter((r) => r.smallTargets.length)
console.log(JSON.stringify({
  shots: report.length,
  out: OUT,
  authed: !!auth,
  overflow: overflow.map((r) => `${r.route} ${r.theme} ${r.width}px -> ${r.scrollWidth}>${r.clientWidth} ${r.overflowing.join(' | ')}`),
  errors: withErrors.map((r) => `${r.route} ${r.theme} ${r.width}: ${r.errors.join(' ; ')}`),
  unlabelledControls: unlabelled.map((r) => `${r.route} ${r.theme} ${r.width}: btn[${r.unlabelledButtons.join(',')}] fields=${r.unlabelledFields}`),
  smallTouchTargets: small.map((r) => `${r.route} ${r.theme} ${r.width}: ${r.smallTargets.join(' | ')}`),
}, null, 2))
