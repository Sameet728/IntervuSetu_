/** One-off audit: small tap targets on touch devices. */
import { chromium } from '@playwright/test'

const BASE = 'http://localhost:5173'
const routes = process.argv.slice(2).length ? process.argv.slice(2) : ['/', '/login', '/org/login']
const browser = await chromium.launch({ channel: 'msedge' })
const ctx = await browser.newContext({ viewport: { width: 320, height: 780 }, isMobile: true, hasTouch: true })
const page = await ctx.newPage()

for (const route of routes) {
  await page.goto(BASE + route, { waitUntil: 'networkidle' })
  await page.waitForTimeout(700)
  const rows = await page.evaluate(() => {
    const out = []
    for (const el of document.querySelectorAll('a[href],button')) {
      const r = el.getBoundingClientRect()
      const s = getComputedStyle(el)
      if (s.display === 'none' || s.visibility === 'hidden' || r.height === 0 || el.disabled) continue
      if (r.height >= 44 && r.width >= 44) continue
      out.push({
        tag: el.tagName.toLowerCase(),
        text: (el.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 34),
        label: el.getAttribute('aria-label') || '',
        cls: String(el.className).slice(0, 80),
        h: Math.round(r.height),
        w: Math.round(r.width),
      })
    }
    return out
  })
  console.log(route, JSON.stringify(rows, null, 1))
}

await browser.close()
