/**
 * Point-in-time diagnostics for one authed route: horizontal-overflow culprits
 * (outermost only, with a CSS selector path and text snippet) and form controls
 * that have no accessible label.
 *
 *   node scripts/inspect-route.mjs /interview/create 320
 */
import { chromium } from '@playwright/test'
import { createRequire } from 'node:module'
import fs from 'node:fs'
import path from 'node:path'

const require = createRequire(import.meta.url)
const BACKEND = path.resolve(process.cwd(), '../Backend')
const route = process.argv[2] || '/'
const width = Number(process.argv[3] || 320)
const height = Number(process.argv[4] || 900)

function devToken() {
  const jwt = require(path.join(BACKEND, 'node_modules/jsonwebtoken'))
  const db = JSON.parse(fs.readFileSync(path.join(BACKEND, '.in_memory_db.json'), 'utf8'))
  const user = (db.User || []).find((u) => u.isVerified !== false && !u.userType)
  const env = fs.readFileSync(path.join(BACKEND, '.env'), 'utf8')
  const secret = /JWT_SECRET=(.+)/.exec(env)?.[1]?.trim()
  return {
    token: jwt.sign({ id: String(user._id) }, secret, { expiresIn: '1h' }),
    user: {
      _id: String(user._id), id: String(user._id), name: user.name, email: user.email,
      role: user.role || 'candidate', plan: user.plan, isActive: user.isActive,
    },
  }
}

const auth = devToken()
const browser = await chromium.launch({ channel: 'msedge' })
const ctx = await browser.newContext({ viewport: { width, height }, permissions: ['camera', 'microphone'] })
await ctx.addInitScript(
  ([t, u, th]) => {
    localStorage.setItem('token', t)
    localStorage.setItem('user', u)
    localStorage.setItem('theme', th)
  },
  [auth.token, JSON.stringify(auth.user), process.env.QA_THEME || 'light']
)
const page = await ctx.newPage()
await page.goto('http://localhost:5173' + route, { waitUntil: 'networkidle' }).catch(() => {})
await page.waitForTimeout(1200)

const out = await page.evaluate(() => {
  const vw = document.documentElement.clientWidth
  const all = [...document.querySelectorAll('body *')]
  const boxOf = (el) => {
    const r = el.getBoundingClientRect()
    return { l: Math.round(r.left), r: Math.round(r.right), w: Math.round(r.width) }
  }
  const bad = all.filter((el) => {
    const b = boxOf(el)
    return b.w > 0 && (b.r > vw + 1 || b.l < -1) && getComputedStyle(el).position !== 'fixed'
  })
  // outermost only: drop elements whose ancestor is already offending
  const outermost = bad.filter((el) => !bad.some((o) => o !== el && o.contains(el)))
  const pathOf = (el) => {
    const parts = []
    while (el && el !== document.body && parts.length < 6) {
      const cls = String(el.className || '').trim().split(/\s+/).slice(0, 2).join('.')
      parts.unshift(el.tagName.toLowerCase() + (cls ? '.' + cls : ''))
      el = el.parentElement
    }
    return parts.join(' > ')
  }
  const fields = [...document.querySelectorAll('input,select,textarea')].filter((el) => {
    if (el.type === 'hidden' || el.getAttribute('aria-label')) return false
    if (el.id && document.querySelector(`label[for="${CSS.escape(el.id)}"]`)) return false
    if (el.closest('label')) return false
    return true
  }).map((el) => ({
    tag: el.tagName.toLowerCase(),
    type: el.type,
    id: el.id,
    name: el.name,
    placeholder: el.getAttribute('placeholder'),
    html: el.outerHTML.slice(0, 220),
  }))

  return {
    vw,
    scrollWidth: document.documentElement.scrollWidth,
    offenders: outermost.map((el) => ({
      sel: pathOf(el),
      ...boxOf(el),
      text: (el.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 70),
      overflowX: getComputedStyle(el).overflowX,
      minW: getComputedStyle(el).minWidth,
    })),
    unlabelledFields: fields,
  }
})

console.log(JSON.stringify(out, null, 2))
await browser.close()
