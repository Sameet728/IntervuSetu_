import { chromium } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'

const OUT = '../qa-shots/toasts'
fs.mkdirSync(OUT, { recursive: true })
const browser = await chromium.launch({ channel: 'msedge' })
const report = []

for (const theme of ['dark', 'light']) {
  for (const width of [390, 1440]) {
    const ctx = await browser.newContext({ viewport: { width, height: 900 }, deviceScaleFactor: 2, reducedMotion: 'reduce' })
    await ctx.addInitScript((th) => localStorage.setItem('theme', th), theme)
    const page = await ctx.newPage()
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message.slice(0, 160)))
    await page.goto('http://localhost:5173/profile', { waitUntil: 'networkidle' })
    await page.waitForTimeout(900)

    const name = page.getByLabel('Full name')
    await name.fill('')
    await page.getByRole('button', { name: 'Save profile settings' }).click()
    await page.waitForTimeout(500)
    await name.fill('Demo Candidate')
    await page.getByRole('button', { name: 'Save profile settings' }).click()
    await page.waitForTimeout(500)

    const cards = await page.evaluate(() => [...document.querySelectorAll('.app-toast')].map((el) => {
      const r = el.getBoundingClientRect()
      const cs = getComputedStyle(el)
      return {
        text: el.textContent.trim().slice(0, 80),
        w: Math.round(r.width), h: Math.round(r.height),
        radius: cs.borderRadius, bg: cs.backgroundImage.slice(0, 60),
        font: cs.fontSize, role: el.getAttribute('role'),
        icon: el.querySelector('.app-toast-icon')?.className || null,
      }
    }))
    await page.screenshot({ path: path.join(OUT, `toasts__${theme}__${width}.png`) })
    report.push({ theme, width, cards, errors })
    await ctx.close()
  }
}

await browser.close()
console.log(JSON.stringify(report, null, 2))
