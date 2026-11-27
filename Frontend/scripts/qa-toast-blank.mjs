import { chromium } from '@playwright/test'

const browser = await chromium.launch({ channel: 'msedge' })
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2, reducedMotion: 'reduce' })
await ctx.addInitScript(() => localStorage.setItem('theme', 'dark'))
const page = await ctx.newPage()
await page.goto('http://localhost:5173/voice-test', { waitUntil: 'networkidle' })
await page.locator('#tts-text').fill('')
await page.getByRole('button', { name: 'Play / Speak Text' }).click()
await page.waitForSelector('.app-toast', { timeout: 5000 })
await page.waitForTimeout(400)
const info = await page.evaluate(() => {
  const el = document.querySelector('.app-toast')
  const r = el.getBoundingClientRect()
  return { text: el.textContent.trim(), w: Math.round(r.width), h: Math.round(r.height), icon: el.querySelector('.app-toast-icon')?.className }
})
await page.screenshot({ path: '../qa-shots/toasts/blank__dark__1280.png' })
console.log(info)
await browser.close()
