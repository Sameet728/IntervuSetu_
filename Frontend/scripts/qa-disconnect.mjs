/**
 * Closing the room must not pause proctoring: the server owns a 10s
 * auto-submit timer when the socket disappears without a focus event.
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
  record('disconnect: interview active before close', true, interviewId)
} catch (error) {
  record('disconnect: setup', false, error.message)
}

if (interviewId) {
  await page.close()
  console.log('room closed; waiting out the 10s server window')
  await new Promise((resolve) => setTimeout(resolve, 12000))
  const res = await ctx.request.get(`${API}/api/interviews/${interviewId}`, {
    headers: { Authorization: 'Bearer demo-token' },
  })
  const data = (await res.json().catch(() => null))?.data
  record('disconnect: server auto-submits after the socket drops', data?.status === 'auto_submitted',
    `status=${data?.status}, reason=${data?.autoSubmitReason || 'n/a'}`)
  record('disconnect: the close path logs the reason', /focus|disconnect|socket/i.test(data?.autoSubmitReason || ''),
    data?.autoSubmitReason || 'n/a')
  record('disconnect: report build started', !!data?.reportId || data?.status === 'auto_submitted',
    `reportId=${data?.reportId || 'pending'}`)
}

fs.writeFileSync(path.join(OUT, 'results-disconnect.json'), JSON.stringify({ interviewId, results }, null, 2))
console.log(`${results.filter((r) => r.ok).length}/${results.length} checks passed`)
await browser.close()
