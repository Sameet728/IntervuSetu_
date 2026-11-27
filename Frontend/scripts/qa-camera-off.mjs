/**
 * Camera unplug / track stop must be reported, and Retry must recover.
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
const frames = []
page.on('websocket', (ws) => {
  ws.on('framereceived', (f) => {
    try { frames.push(JSON.parse(f.payload).type) } catch { /* binary */ }
  })
})
const errors = []
page.on('pageerror', (e) => errors.push(e.message.slice(0, 200)))
page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 200)))

const results = []
const record = (step, ok, detail) => {
  results.push({ step, ok, detail })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${step} - ${detail}`)
}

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
  await page.waitForFunction(() => {
    const v = document.querySelector('video[aria-label="Your camera preview"]')
    return !!v && v.videoWidth > 0
  }, { timeout: 20000 })

  const stopped = await page.evaluate(() => {
    const v = document.querySelector('video[aria-label="Your camera preview"]')
    const track = v?.srcObject?.getVideoTracks?.()[0]
    if (!track) return false
    track.stop()
    // A physical unplug fires "ended"; stop() alone does not.
    track.dispatchEvent(new Event('ended'))
    return true
  })
  record('camera: track stopped (simulated unplug)', stopped, stopped ? 'video track ended' : 'no track found')

  await page.waitForTimeout(1500)
  const rail = page.locator('aside[aria-label="Camera and transcript"]')
  const offText = await rail.innerText()
  record('camera: UI switches to camera off', /camera off|camera was turned off/i.test(offText),
    offText.replace(/\s+/g, ' ').slice(0, 110))
  record('camera: server receives the violation', frames.includes('VIOLATION_RECORDED'),
    frames.includes('VIOLATION_RECORDED') ? 'VIOLATION_RECORDED' : 'none')

  const retry = page.getByRole('button', { name: /retry/i }).first()
  await retry.click()
  const recovered = await page
    .waitForFunction(
      () => /face not visible|face verified|starting face check/i.test(
        document.querySelector('aside[aria-label="Camera and transcript"]')?.innerText || ''
      ),
      { timeout: 25000 }
    )
    .then(() => true)
    .catch(() => false)
  record('camera: retry recovers the feed', recovered,
    recovered ? 'face checks resumed' : 'feed did not recover')
  await page.screenshot({ path: path.join(OUT, '08-camera-retry.png') })
} catch (error) {
  record('camera: run', false, error.message)
} finally {
  if (interviewId) {
    await ctx.request
      .post(`${API}/api/interviews/${interviewId}/submit`, { headers: { Authorization: 'Bearer demo-token' } })
      .catch(() => {})
  }
  fs.writeFileSync(
    path.join(OUT, 'results-camera-off.json'),
    JSON.stringify({ results, frames: [...new Set(frames)], errors: [...new Set(errors)] }, null, 2)
  )
  console.log('page errors:', JSON.stringify([...new Set(errors)].slice(0, 6)))
  await browser.close()
}
