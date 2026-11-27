import { chromium } from '@playwright/test'

const browser = await chromium.launch({ channel: 'msedge' })
const page = await browser.newPage()
await page.goto('http://localhost:5173/')

const results = await page.evaluate(async () => {
  const { analyzeFaceFrame } = await import('/src/lib/faceMonitor.js')
  const video = { readyState: 2, videoWidth: 640, videoHeight: 480 }
  const detection = ({ x = 160, y = 120, w = 256, h = 256, noseX = 0.45, eyesX = 0.45 } = {}) => ({
    boundingBox: { originX: x, originY: y, width: w, height: h },
    categories: [{ score: 0.95 }],
    keypoints: [
      { label: 'right eye', x: eyesX - 0.03, y: 0.42 },
      { label: 'left eye', x: eyesX + 0.03, y: 0.42 },
      { label: 'nose tip', x: noseX, y: 0.47 },
    ],
  })
  const run = (detections) =>
    analyzeFaceFrame(video, { detectForVideo: () => ({ detections }) }, 1)

  return {
    none: run([]).status,
    ok: run([detection()]).status,
    multiple: run([detection(), detection({ x: 420, y: 140, w: 180, h: 180 })]).status,
    tooFar: run([detection({ x: 290, y: 200, w: 64, h: 64 })]).status,
    lookingAway: run([detection({ noseX: 0.57 })]).status,
    offCentre: run([detection({ x: 0, y: 120, w: 200, h: 300 })]).status,
    lowConfidence: run([{ ...detection(), categories: [{ score: 0.2 }] }]).status,
  }
})

const expected = {
  none: 'no_face',
  ok: 'ok',
  multiple: 'multiple_faces',
  tooFar: 'too_far',
  lookingAway: 'looking_away',
  offCentre: 'off_center',
  lowConfidence: 'no_face',
}
let passed = 0
for (const [key, want] of Object.entries(expected)) {
  const ok = results[key] === want
  if (ok) passed += 1
  console.log(`${ok ? 'PASS' : 'FAIL'}  classifier: ${key} -> ${results[key]} (want ${want})`)
}
console.log(`${passed}/${Object.keys(expected).length} classifier cases passed`)
await browser.close()
