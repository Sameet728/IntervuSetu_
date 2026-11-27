/**
 * After 25s of microphone silence the interviewer should gently prompt.
 * Uses a scripted SpeechRecognition that never emits a result.
 */
import { chromium } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'

const BASE = 'http://localhost:5173'
const API = 'http://localhost:5000'
const OUT = path.resolve(process.cwd(), '../qa-proctoring')

const browser = await chromium.launch({
  channel: 'msedge',
  args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'],
})
const ctx = await browser.newContext({ permissions: ['camera', 'microphone'] })
const page = await ctx.newPage()
await page.addInitScript(() => {
  class SilentRecognition {
    start() {
      this.active = true
      setTimeout(() => { if (this.active) this.onstart?.() }, 80)
    }
    stop() {
      if (!this.active) return
      this.active = false
      this.onend?.()
    }
    abort() {
      this.active = false
    }
  }
  window.SpeechRecognition = SilentRecognition
  window.webkitSpeechRecognition = SilentRecognition
})
const results = []
const record = (step, ok, detail) => {
  results.push({ step, ok, detail })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${step} - ${detail}`)
}
const errors = []
page.on('pageerror', (e) => errors.push(e.message.slice(0, 200)))
page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 200)))

let interviewId = null
try {
  await page.goto(`${BASE}/dashboard`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(500)
  await page.goto(`${BASE}/interview/create`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(700)
  await page.getByRole('button', { name: /start now/i }).first().click()
  await page.waitForURL(/\/room/, { timeout: 45000 })
  interviewId = page.url().match(/\/interview\/([^/]+)\/room/)?.[1]
  await page.getByRole('button', { name: /skip checks and start now/i }).first().click()
  await page.getByText('AI interviewer').first().waitFor({ timeout: 40000 })

  const answerNow = page.getByRole('button', { name: /answer now/i }).first()
  await answerNow.waitFor({ timeout: 20000 })
  await answerNow.click()

  await page.waitForTimeout(26500)
  const body = await page.locator('body').innerText()
  const prompted = /still here whenever you.re ready/i.test(body)
  record('silence: 25s prompt appears', prompted, prompted ? 'prompt toast visible' : body.replace(/\s+/g, ' ').slice(0, 120))
  const speakingNow = /AI speaking/i.test(await page.locator('aside[aria-label="Camera and transcript"]').innerText().catch(() => ''))
  record('silence: prompt is spoken by the interviewer', speakingNow, speakingNow ? 'AI speaking state active' : 'no speech state')
  await page.screenshot({ path: path.join(OUT, '09-still-there.png') })
} catch (error) {
  record('silence: run', false, error.message)
} finally {
  if (interviewId) {
    await ctx.request
      .post(`${API}/api/interviews/${interviewId}/submit`, { headers: { Authorization: 'Bearer demo-token' } })
      .catch(() => {})
  }
  fs.writeFileSync(path.join(OUT, 'results-still-there.json'), JSON.stringify({ results, errors: [...new Set(errors)] }, null, 2))
  console.log('page errors:', JSON.stringify([...new Set(errors)].slice(0, 6)))
  await browser.close()
}
