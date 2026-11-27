/**
 * Feeds a Y4M through Edge's fake camera and checks what MediaPipe reports.
 *
 *   node scripts/qa-face.mjs <path-to-y4m> <expected: one|two> <tag>
 */
import { chromium } from '@playwright/test'
import path from 'node:path'
import fs from 'node:fs'

const BASE = 'http://localhost:5173'
const API = 'http://localhost:5000'
const [, , videoFile, expected = 'one', tag = 'face'] = process.argv
if (!videoFile) throw new Error('Pass a Y4M path')

const OUT = path.resolve(process.cwd(), '../qa-proctoring')
fs.mkdirSync(OUT, { recursive: true })

const y4m = path.resolve(videoFile)
if (!fs.existsSync(y4m)) throw new Error(`Missing ${y4m}`)

const results = []
const record = (step, ok, detail) => {
  results.push({ step, ok, detail })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${step} - ${detail}`)
}

const browser = await chromium.launch({
  channel: 'msedge',
  args: [
    '--use-fake-ui-for-media-stream',
    '--use-fake-device-for-media-stream',
    `--use-file-for-fake-video-capture=${y4m}`,
    '--autoplay-policy=no-user-gesture-required',
  ],
})
const ctx = await browser.newContext({
  viewport: { width: 1366, height: 900 },
  permissions: ['camera', 'microphone'],
})
const page = await ctx.newPage()
const wsReceived = []
page.on('websocket', (ws) => {
  ws.on('framereceived', (f) => {
    try { wsReceived.push(JSON.parse(f.payload).type) } catch { /* binary */ }
  })
})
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

  await page.waitForFunction(() => {
    const v = document.querySelector('video[aria-label="Your camera preview"]')
    return !!v && v.videoWidth > 0
  }, { timeout: 20000 })

  const rail = page.locator('aside[aria-label="Camera and transcript"]')
  await page.waitForFunction(
    () => {
      const el = document.querySelector('aside[aria-label="Camera and transcript"]')
      const text = el?.innerText || ''
      return text && !/face model loading|starting face check/i.test(text)
    },
    { timeout: 30000 }
  )
  await page.waitForTimeout(expected === 'two' ? 4000 : 2000)

  const railText = (await rail.innerText()).replace(/\s+/g, ' ')
  const expectedLabel = expected === 'two' ? /multiple faces/i : /face verified/i
  record(`face (${tag}): expected verdict`, expectedLabel.test(railText), railText.slice(0, 140))
  if (expected === 'one') {
    record(`face (${tag}): no spurious face violation`, !wsReceived.includes('VIOLATION_RECORDED'),
      wsReceived.includes('VIOLATION_RECORDED') ? 'VIOLATION_RECORDED present' : 'none')
  } else {
    record(`face (${tag}): multiple-face violation`, wsReceived.includes('VIOLATION_RECORDED'),
      wsReceived.includes('VIOLATION_RECORDED') ? 'VIOLATION_RECORDED' : 'none')
  }

  const shot = path.join(OUT, `${tag}.png`)
  await page.screenshot({ path: shot, fullPage: false })
  console.log('screenshot:', shot)
} catch (error) {
  record(`face (${tag}): run`, false, error.message)
} finally {
  if (interviewId) {
    await ctx.request
      .post(`${API}/api/interviews/${interviewId}/submit`, { headers: { Authorization: 'Bearer demo-token' } })
      .catch(() => {})
  }
  fs.writeFileSync(
    path.join(OUT, `results-${tag}.json`),
    JSON.stringify({ expected, videoFile: y4m, results, wsReceived: [...new Set(wsReceived)], errors: [...new Set(errors)] }, null, 2)
  )
  console.log('page errors:', JSON.stringify([...new Set(errors)].slice(0, 6)))
  await browser.close()
}
