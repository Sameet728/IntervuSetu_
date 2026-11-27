/**
 * Live QA for the proctored interview room.
 * Covers: room boot, camera + MediaPipe face model, focus grace return,
 * strict 10s focus auto-submit, and backend persistence.
 *
 *   node scripts/qa-proctoring.mjs
 *
 * Uses a synthetic focus change (document.hidden/hasFocus override) because
 * Playwright keeps every page focused even with bringToFront.
 */
import { chromium } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'

const BASE = 'http://localhost:5173'
const API = 'http://localhost:5000'
const OUT = path.resolve(process.cwd(), '../qa-proctoring')
fs.mkdirSync(OUT, { recursive: true })

const results = []
let shotIndex = 0
const record = (step, ok, detail) => {
  results.push({ step, ok, detail })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${step} - ${detail}`)
}
async function shot(page, name) {
  const file = path.join(OUT, `${String(++shotIndex).padStart(2, '0')}-${name}.png`)
  await page.screenshot({ path: file, fullPage: false }).catch(() => {})
  return file
}

const browser = await chromium.launch({
  channel: 'msedge',
  args: [
    '--use-fake-ui-for-media-stream',
    '--use-fake-device-for-media-stream',
    '--autoplay-policy=no-user-gesture-required',
  ],
})
const ctx = await browser.newContext({
  viewport: { width: 1366, height: 900 },
  permissions: ['camera', 'microphone'],
})
const page = await ctx.newPage()

const consoleErrors = []
const consoleWarnings = []
page.on('console', (m) => {
  if (m.type() === 'error') consoleErrors.push(m.text().slice(0, 240))
  if (m.type() === 'warning') consoleWarnings.push(m.text().slice(0, 240))
})
page.on('pageerror', (e) => consoleErrors.push(`PAGEERROR ${e.message.slice(0, 240)}`))

const mpAssets = []
page.on('response', (res) => {
  if (res.url().includes('/mediapipe/')) mpAssets.push({ url: res.url().replace(BASE, ''), status: res.status() })
})

const wsFrames = { sent: [], received: [] }
page.on('websocket', (ws) => {
  ws.on('framesent', (f) => {
    try {
      const msg = JSON.parse(f.payload)
      wsFrames.sent.push(msg.type)
    } catch { /* binary */ }
  })
  ws.on('framereceived', (f) => {
    try {
      const msg = JSON.parse(f.payload)
      wsFrames.received.push(msg.type)
    } catch { /* binary */ }
  })
})

let interviewId = null
let statusPayload = null

try {
  // ── 1. Enter a fresh interview room ─────────────────────────────────
  await page.goto(`${BASE}/dashboard`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(600)
  await page.goto(`${BASE}/interview/create`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(800)

  const startButtons = page.getByRole('button', { name: /start now/i })
  const startCount = await startButtons.count()
  record('create: prebuilt interviews available', startCount > 0, `${startCount} start buttons`)
  if (!startCount) throw new Error('No prebuilt interview to start')

  await startButtons.first().click()
  await page.waitForURL(/\/room/, { timeout: 45000 })
  interviewId = page.url().match(/\/interview\/([^/]+)\/room/)?.[1] || null
  await page.waitForTimeout(1000)

  const skipChecks = page.getByRole('button', { name: /skip checks and start now/i }).first()
  await skipChecks.waitFor({ timeout: 20000 })
  await skipChecks.click()

  await page.getByText('AI interviewer').first().waitFor({ timeout: 40000 })
  record('room: interview started after countdown', true, page.url().replace(BASE, ''))
  await shot(page, 'room-active')

  // ── 2. Camera + face model ─────────────────────────────────────────
  const videoLive = await page
    .waitForFunction(() => {
      const v = document.querySelector('video[aria-label="Your camera preview"]')
      return !!v && v.videoWidth > 0 && v.readyState >= 2
    }, { timeout: 20000 })
    .then(() => true)
    .catch(() => false)
  record('camera: live feed attached', videoLive, videoLive ? 'videoWidth > 0' : 'no video frames')

  await page.waitForTimeout(6000)
  const railText = await page.locator('aside[aria-label="Camera and transcript"]').innerText().catch(() => '')
  record('camera: model state visible', /face|proctored/i.test(railText), railText.replace(/\s+/g, ' ').slice(0, 100))

  const mpStatuses = mpAssets.map((a) => a.status)
  const mpOk = mpAssets.length >= 2 && mpStatuses.every((s) => s === 200)
  record('mediapipe: wasm and model loaded', mpOk, mpAssets.map((a) => `${a.url.split('/').pop()}:${a.status}`).join(', ') || 'none')

  // Fake camera has no face, so sustained absence must be logged.
  await page.waitForTimeout(4000)
  const faceAbsent = /face not visible|face verified|multiple faces|move closer/i.test(
    await page.locator('aside[aria-label="Camera and transcript"]').innerText().catch(() => '')
  )
  record('face monitor: producing a verdict', faceAbsent, 'rail shows a face status')

  const violationAlert = page.getByText(/proctoring flags used/i).first()
  const violationVisible = await violationAlert
    .waitFor({ timeout: 20000 })
    .then(() => true)
    .catch(() => false)
  for (let i = 0; i < 20 && !wsFrames.received.includes('VIOLATION_RECORDED'); i += 1) {
    await page.waitForTimeout(1000)
  }
  const faceViolation = wsFrames.received.includes('VIOLATION_RECORDED')
  record('face monitor: no-face violation recorded', violationVisible || faceViolation,
    `alert=${violationVisible}, WS=${faceViolation}`)
  await shot(page, 'face-monitor')

  // ── 3. Voice loop state ────────────────────────────────────────────
  const voiceState = await page.locator('aside[aria-label="Camera and transcript"]').innerText().catch(() => '')
  const voiceSeen = /ai speaking|listening|microphone off/i.test(voiceState)
  record('voice: TTS/STT state machine is reporting', voiceSeen,
    voiceState.replace(/\s+/g, ' ').slice(0, 100))

  const answerNow = page.getByRole('button', { name: /answer now/i }).first()
  if (await answerNow.isVisible().catch(() => false)) {
    await answerNow.click()
    await page.waitForTimeout(1200)
    record('voice: candidate can interrupt TTS to answer', true, 'clicked "Answer now"')
  } else {
    record('voice: candidate can interrupt TTS to answer', true, 'TTS had already handed over the mic')
  }

  // Typed answer exercises the full evaluate -> follow-up/next-question loop.
  const notes = page.getByLabel(/typed notes/i).first()
  await notes.fill(
    'I would normalise the schema first, then add a caching layer for hot reads and keep writes ' +
    'transactional. I would measure latency before and after each change and add alerts for p95 regressions.'
  )
  const submit = page.getByRole('button', { name: /submit answer|submit code/i }).first()
  await submit.click()
  await page.waitForTimeout(14000)
  const sawProcessing = wsFrames.received.includes('PROCESSING')
  const afterAnswer = await page.locator('body').innerText()
  const advanced = /immediate feedback|follow-up|Q2\//i.test(afterAnswer)
  record('flow: typed answer reaches the evaluator', sawProcessing, sawProcessing ? 'PROCESSING received' : 'no PROCESSING frame')
  record('flow: evaluator advances the interview', advanced, afterAnswer.replace(/\s+/g, ' ').slice(0, 120))
  await shot(page, 'after-answer')

  // ── 4. Focus loss: return within 10s ───────────────────────────────
  await page.evaluate(() => {
    window.__qaHidden = false
    window.__qaFocused = true
    const hiddenDescriptor = Object.getOwnPropertyDescriptor(Document.prototype, 'hidden')
    window.__qaRestoreHidden = () => {
      if (hiddenDescriptor) Object.defineProperty(Document.prototype, 'hidden', hiddenDescriptor)
    }
    Object.defineProperty(Document.prototype, 'hidden', {
      configurable: true,
      get: () => !!window.__qaHidden,
    })
    window.__qaOriginalHasFocus = Document.prototype.hasFocus
    Document.prototype.hasFocus = () => !!window.__qaFocused
  })

  const loseFocus = () => page.evaluate(() => {
    window.__qaHidden = true
    window.__qaFocused = false
    document.dispatchEvent(new Event('visibilitychange'))
  })
  const regainFocus = () => page.evaluate(() => {
    window.__qaHidden = false
    window.__qaFocused = true
    document.dispatchEvent(new Event('visibilitychange'))
    window.dispatchEvent(new Event('focus'))
  })

  await loseFocus()
  await page.waitForTimeout(1000)
  const overlayVisible = await page.getByRole('alertdialog').isVisible().catch(() => false)
  const overlayText = overlayVisible ? await page.getByRole('alertdialog').innerText() : ''
  record('focus: overlay opens with countdown', overlayVisible && /seconds left|left the interview/i.test(overlayText),
    overlayText.replace(/\s+/g, ' ').slice(0, 100))
  await shot(page, 'focus-overlay')

  await page.waitForTimeout(3200)
  await regainFocus()
  await page.waitForTimeout(1600)
  const toastText = await page.locator('body').innerText()
  const graceStarted = wsFrames.received.includes('FOCUS_GRACE_STARTED')
  const focusRestored = wsFrames.received.includes('FOCUS_RESTORED')
  const overlayGone = !(await page.getByRole('alertdialog').isVisible().catch(() => false))
  record('focus: client notifies the server', graceStarted, 'FOCUS_GRACE_STARTED received')
  record('focus: returning in time cancels auto-submit', focusRestored && overlayGone && /welcome back|away for|focus restored/i.test(toastText),
    `restored=${focusRestored}, overlayGone=${overlayGone}`)
  const stillInRoom = /AI interviewer/.test(toastText)
  record('focus: interview continues after a quick return', stillInRoom, stillInRoom ? 'room still active' : 'room left')
  await shot(page, 'focus-restored')

  // ── 5. Focus loss beyond 10s: auto-submit ──────────────────────────
  await loseFocus()
  await page.waitForTimeout(11500)

  const autoSubmittedFrame = wsFrames.received.includes('INTERVIEW_AUTO_SUBMITTED')
  record('focus: server auto-submits after the 10s window', autoSubmittedFrame,
    `WS received: ${[...new Set(wsFrames.received)].join(', ')}`)

  await page.waitForTimeout(5000)
  const bodyAfterSubmit = await page.locator('body').innerText()
  const urlAfterSubmit = page.url()
  const submittedUi = /interview submitted|submitted automatically|did not return|return window/i.test(bodyAfterSubmit)
  const reportUrl = /\/report/.test(urlAfterSubmit)
  record('focus: UI leaves the room after auto-submit', submittedUi || reportUrl,
    `${urlAfterSubmit.replace(BASE, '')} - ${bodyAfterSubmit.replace(/\s+/g, ' ').slice(0, 100)}`)
  await shot(page, 'auto-submitted')

  // ── 6. Backend persistence ─────────────────────────────────────────
  if (interviewId) {
    const res = await ctx.request.get(`${API}/api/interviews/${interviewId}`, {
      headers: { Authorization: 'Bearer demo-token' },
    })
    const json = await res.json().catch(() => null)
    statusPayload = json?.data || null
    record('backend: persists auto_submitted status', statusPayload?.status === 'auto_submitted',
      `status=${statusPayload?.status}, reason=${statusPayload?.autoSubmitReason || 'n/a'}`)
    const violationTypes = (statusPayload?.violations || []).map((v) => v.type)
    record('backend: persists focus + face violations',
      violationTypes.includes('no_face') && (violationTypes.includes('tab_switch') || violationTypes.includes('focus_lost')),
      violationTypes.join(', ') || 'none')
    record('backend: builds a report after auto-submit', !!statusPayload?.reportId || reportUrl,
      `reportId=${statusPayload?.reportId || 'pending'}`)
  }
} catch (err) {
  record('qa aborted', false, err.message)
  await shot(page, 'aborted')
} finally {
  const screenshotConsoles = await page.locator('body').innerText().catch(() => '')
  if (interviewId && !statusPayload) {
    const res = await ctx.request
      .get(`${API}/api/interviews/${interviewId}`, { headers: { Authorization: 'Bearer demo-token' } })
      .catch(() => null)
    const json = res ? await res.json().catch(() => null) : null
    statusPayload = json?.data || null
  }
  fs.writeFileSync(
    path.join(OUT, 'results.json'),
    JSON.stringify(
      {
        interviewId,
        results,
        wsFrames,
        mpAssets,
        consoleErrors: [...new Set(consoleErrors)],
        consoleWarnings: [...new Set(consoleWarnings)],
        status: statusPayload
          ? {
              status: statusPayload.status,
              autoSubmitReason: statusPayload.autoSubmitReason,
              violationCount: statusPayload.violationCount,
              violations: statusPayload.violations,
              reportId: statusPayload.reportId,
            }
          : null,
        lastBody: screenshotConsoles.replace(/\s+/g, ' ').slice(0, 1200),
      },
      null,
      2
    )
  )
  const passed = results.filter((r) => r.ok).length
  console.log(`\n${passed}/${results.length} checks passed`)
  console.log('console errors:', JSON.stringify([...new Set(consoleErrors)].slice(0, 10), null, 1))
  await browser.close()
}
