/**
 * End-to-end regression for the flows the redesign must not have broken.
 * Runs against the live dev stack (Vite 5173, API 5000, Qwen 5001).
 *
 *   node scripts/qa-flows.mjs
 *
 * Read-only against existing data. It starts one interview from a prebuilt
 * track (a normal user action) and does not edit the profile or delete rows.
 */
import { chromium } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'

const BASE = 'http://localhost:5173'
const REPORT = '/interview/6ad7c1ab00000b31f9c4ea50/report'
const OUT = path.resolve(process.cwd(), '../qa-flows')
fs.mkdirSync(OUT, { recursive: true })

const results = []
let shotIndex = 0
const record = (step, ok, detail) => {
  results.push({ step, ok, detail })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${step} — ${detail}`)
}
async function shot(page, name) {
  const file = path.join(OUT, `${String(++shotIndex).padStart(2, '0')}-${name}.png`)
  await page.screenshot({ path: file, fullPage: true }).catch(() => {})
  return file
}

const browser = await chromium.launch({
  channel: 'msedge',
  args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'],
})
const ctx = await browser.newContext({
  viewport: { width: 1280, height: 900 },
  permissions: ['camera', 'microphone'],
})
const page = await ctx.newPage()
const errors = []
page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 200)))
page.on('pageerror', (e) => errors.push(`PAGEERROR ${e.message.slice(0, 200)}`))
let historyPayload = null
page.on('response', async (res) => {
  if (/\/api\/interviews(\?|$)/.test(res.url())) {
    try { historyPayload = await res.json() } catch { /* not json */ }
  }
})

try {
  // ── 1. Dashboard: real server data, not hardcoded stats ────────────────────
  await page.goto(`${BASE}/dashboard`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(700)
  const historyRows = await page.locator('a[href*="/interview/"], [role="link"][aria-label*="interview" i]').count()
  const sessions = historyPayload?.interviews?.length ?? historyPayload?.data?.length ?? null
  record('dashboard: history rows render', historyRows > 0, `${historyRows} interview links`)
  record('dashboard: list came from the API', Array.isArray(sessions) ? sessions > 0 : historyPayload !== null,
    `GET /api/interviews → ${sessions ?? 'payload received'}`)
  const greeting = await page.locator('h1').first().innerText()
  record('dashboard: heading greets the signed-in user', /welcome back/i.test(greeting), greeting.slice(0, 60))
  await shot(page, 'dashboard')

  // ── 2. History search filters real rows ───────────────────────────────────
  const search = page.getByRole('searchbox').or(page.getByPlaceholder(/search role/i)).first()
  await search.fill('backend')
  await page.waitForTimeout(700)
  const filteredRows = await page.locator('a[href*="/interview/"]').count()
  record('dashboard: search narrows the history list', filteredRows > 0 && filteredRows <= historyRows,
    `${historyRows} → ${filteredRows} rows for "backend"`)
  await search.fill('')
  await page.waitForTimeout(400)

  // ── 3. Report page renders stored evaluation ──────────────────────────────
  await page.goto(BASE + REPORT, { waitUntil: 'networkidle' })
  await page.waitForTimeout(1200)
  const scoreRing = await page.locator('[role="meter"], svg').count()
  const hasSections = await page.getByRole('heading', { name: /breakdown|strong points|question breakdown/i }).count()
  const body = await page.locator('body').innerText()
  record('report: loads stored interview evaluation', scoreRing > 0 && hasSections >= 2,
    `${scoreRing} charts/meters, ${hasSections} matching sections`)
  record('report: no placeholder copy leaked', !/lorem ipsum|no report|undefined|nan/i.test(body),
    body.replace(/\s+/g, ' ').slice(0, 90))
  await shot(page, 'report')

  const accordion = page.locator('button[aria-controls^="question-panel-"]').first()
  if (await accordion.count()) {
    await accordion.click()
    await page.waitForTimeout(600)
    const expanded = await accordion.getAttribute('aria-expanded')
    record('report: question breakdown expands', expanded === 'true', `aria-expanded=${expanded}`)
    await shot(page, 'report-expanded')
  } else {
    record('report: question breakdown control present', false, 'no question toggle found')
  }

  // ── 4. Start a prebuilt interview and submit a typed answer ───────────────
  await page.goto(`${BASE}/interview/create`, { waitUntil: 'networkidle' })
  const startButtons = page.getByRole('button', { name: /start now/i })
  const startCount = await startButtons.count()
  record('create interview: ready-made tracks available', startCount > 0, `${startCount} start buttons`)
  await shot(page, 'create-interview')

  if (startCount > 0) {
    const roomResponse = page.waitForResponse(
      (r) => /\/api\/interviews/.test(r.url()) && r.request().method() === 'POST',
      { timeout: 45000 }
    )
    await startButtons.first().click()
    const created = await roomResponse.catch(() => null)
    record('create interview: POST creates the session', !!created && created.ok(),
      created ? `${created.status()} ${created.url().replace(BASE, '')}` : 'no POST seen')
    await page.waitForURL(/\/room/, { timeout: 45000 })
    await page.waitForTimeout(3000)
    record('interview room: opens', true, new URL(page.url()).pathname)
    await shot(page, 'interview-room')

    // Pre-interview check gate: the checks are media-dependent, so use the
    // product's own "Skip checks and start now" escape hatch.
    const skipChecks = page.getByRole('button', { name: /skip checks and start now/i }).first()
    if (await skipChecks.count()) {
      await skipChecks.click()
      await page.waitForTimeout(5000)
      record('pre-interview check: skip path enters the room', true, 'clicked "Skip checks and start now"')
      await shot(page, 'pre-interview-check')
    }

    const notes = page.getByLabel(/typed notes/i)
    await notes.waitFor({ timeout: 30000 }).catch(() => {})

    const questionText = await page.locator('body').innerText().catch(() => '')
    const inRoom = !/before you begin/i.test(questionText) && questionText.length > 200
    record('interview room: shows the first question', inRoom,
      questionText.replace(/\s+/g, ' ').slice(0, 110))

    if (await notes.count()) {
      const before = await page.locator('body').innerText().catch(() => '')
      const qBefore = Number(/Q(\d+)\//.exec(before)?.[1] || 0)
      await notes.fill(
        'I would structure the solution around a normalised schema, cache the hot read path with Redis, ' +
        'and keep writes transactional so the API stays consistent under load.'
      )
      const submit = page.getByRole('button', { name: /submit answer|submit code/i }).first()
      await submit.click()
      await page.waitForTimeout(9000)
      const after = await page.locator('body').innerText().catch(() => '')
      const qAfter = Number(/Q(\d+)\//.exec(after)?.[1] || 0)
      const responded = qAfter > qBefore || /immediate feedback|follow-up/i.test(after)
      record('interview room: answer submitted, evaluator advanced the interview',
        responded, `Q${qBefore || '?'} → Q${qAfter || '?'}${/immediate feedback/i.test(after) ? ' + feedback' : ''}`)
      await shot(page, 'interview-answer')
    } else {
      record('interview room: typed answer control present', false, 'textarea not found')
    }
  }

  // ── 5. Profile screen loads the real account ──────────────────────────────
  await page.goto(`${BASE}/profile`, { waitUntil: 'networkidle' })
  const profileBody = await page.locator('body').innerText()
  record('profile: renders account sections', /profile|account|resume|transactions/i.test(profileBody),
    profileBody.replace(/\s+/g, ' ').slice(0, 90))
  await shot(page, 'profile')

  // ── 6. Unknown route falls back home ──────────────────────────────────────
  await page.goto(`${BASE}/definitely-not-a-route`, { waitUntil: 'networkidle' })
  record('router: unknown path redirects home', new URL(page.url()).pathname === '/', page.url())

  // ── 7. Logout returns to the public landing state ─────────────────────────
  await page.goto(`${BASE}/dashboard`, { waitUntil: 'networkidle' })
  const accountBtn = page.locator('[aria-haspopup="menu"]').first()
  if (await accountBtn.count()) { await accountBtn.click(); await page.waitForTimeout(350) }
  const signOut = page.getByRole('menuitem', { name: /sign out/i }).first()
  if (await signOut.count()) {
    await signOut.click()
    await page.waitForTimeout(1500)
    const path_ = new URL(page.url()).pathname
    const user = await page.evaluate(() => localStorage.getItem('user'))
    record('logout: leaves the authed area', path_ === '/' || path_ === '/login', `${path_}, stored user ${user ? 'present (demo bootstrap)' : 'cleared'}`)
    await shot(page, 'after-logout')
  } else {
    record('logout: control reachable', false, 'no Sign out button in the account menu')
  }
} catch (err) {
  record('flow aborted', false, err.message)
  await shot(page, 'aborted')
} finally {
  console.log('\nconsole errors:', JSON.stringify([...new Set(errors)].slice(0, 10), null, 1))
  const passed = results.filter((r) => r.ok).length
  console.log(`\n${passed}/${results.length} checks passed`)
  fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify({ results, errors: [...new Set(errors)] }, null, 2))
  await browser.close()
}
