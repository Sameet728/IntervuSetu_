/**
 * Exercises the room's STT -> silence -> submit path with a scripted
 * SpeechRecognition (headless Edge cannot reach the real speech service).
 * The rest of the chain (timers, WS protocol, evaluator) is real.
 */
import { chromium } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'

const BASE = 'http://localhost:5173'
const API = 'http://localhost:5000'
const OUT = path.resolve(process.cwd(), '../qa-proctoring')
const ANSWER =
  'I would begin by clarifying the requirements and writing down the constraints, then I would design a normalised schema, ' +
  'cache the hottest read path, keep writes transactional, add indexes where queries need them, and finally measure p95 latency ' +
  'before shipping so the team can see the improvement with real numbers.'

const results = []
const record = (step, ok, detail) => {
  results.push({ step, ok, detail })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${step} - ${detail}`)
}

const browser = await chromium.launch({
  channel: 'msedge',
  args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'],
})
const ctx = await browser.newContext({
  viewport: { width: 1366, height: 900 },
  permissions: ['camera', 'microphone'],
})
const page = await ctx.newPage()

await page.addInitScript((answer) => {
  class ScriptedRecognition {
    start() {
      this.active = true
      setTimeout(() => {
        if (!this.active) return
        this.onstart?.()
        setTimeout(() => {
          if (!this.active) return
          const alternative = { transcript: answer, confidence: 0.92 }
          const result = [alternative]
          result.isFinal = true
          this.onresult?.({ resultIndex: 0, results: [result] })
        }, 600)
      }, 80)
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
  window.SpeechRecognition = ScriptedRecognition
  window.webkitSpeechRecognition = ScriptedRecognition
}, ANSWER)

const frames = { sent: [], received: [] }
page.on('websocket', (ws) => {
  ws.on('framesent', (f) => {
    try { frames.sent.push(JSON.parse(f.payload).type) } catch { /* binary */ }
  })
  ws.on('framereceived', (f) => {
    try { frames.received.push(JSON.parse(f.payload).type) } catch { /* binary */ }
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

  const answerNow = page.getByRole('button', { name: /answer now/i }).first()
  if (await answerNow.isVisible().catch(() => false)) await answerNow.click()
  else await page.getByRole('button', { name: /start speaking/i }).first().click()

  await page.waitForTimeout(4500)
  const submitted = frames.sent.includes('SUBMIT_ANSWER')
  record('stt: scripted speech reaches the answer pipeline', submitted,
    `sent: ${[...new Set(frames.sent)].join(', ')}`)
  record('stt: silence submits exactly once', frames.sent.filter((t) => t === 'SUBMIT_ANSWER').length === 1,
    `${frames.sent.filter((t) => t === 'SUBMIT_ANSWER').length} SUBMIT_ANSWER frames`)

  const body = await page.locator('body').innerText()
  record('stt: transcript is visible to the candidate', /I would begin by clarifying/i.test(body),
    body.replace(/\s+/g, ' ').slice(0, 110))

  await page.waitForTimeout(13000)
  const after = await page.locator('body').innerText()
  record('flow: evaluator advances after a voice answer', /immediate feedback|follow-up|Q2\//i.test(after),
    after.replace(/\s+/g, ' ').slice(0, 120))
  await page.screenshot({ path: path.join(OUT, '07-voice-answer.png') })
} catch (error) {
  record('stt: run', false, error.message)
} finally {
  if (interviewId) {
    await ctx.request
      .post(`${API}/api/interviews/${interviewId}/submit`, { headers: { Authorization: 'Bearer demo-token' } })
      .catch(() => {})
  }
  fs.writeFileSync(
    path.join(OUT, 'results-stt.json'),
    JSON.stringify({ results, frames, errors: [...new Set(errors)] }, null, 2)
  )
  console.log('page errors:', JSON.stringify([...new Set(errors)].slice(0, 6)))
  await browser.close()
}
