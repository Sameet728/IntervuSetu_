import { FaceDetector, FilesetResolver } from '@mediapipe/tasks-vision'

const WASM_ROOT = '/mediapipe/wasm'
const MODEL_URL = '/mediapipe/blaze_face_short_range.tflite'

// Faces smaller than this share of the frame width are too far away.
const MIN_FACE_WIDTH_RATIO = 0.13
// Nose distance from the eye midpoint, relative to face width.
const MAX_YAW_RATIO = 0.2
// How far the face centre may drift from the frame centre.
const MAX_CENTRE_OFFSET = 0.34

let detectorPromise = null

export function loadFaceDetector() {
  if (!detectorPromise) {
    detectorPromise = (async () => {
      const fileset = await FilesetResolver.forVisionTasks(WASM_ROOT)
      const baseOptions = { modelAssetPath: MODEL_URL, delegate: 'GPU' }

      try {
        return await FaceDetector.createFromOptions(fileset, {
          baseOptions,
          runningMode: 'VIDEO',
          minDetectionConfidence: 0.5,
        })
      } catch (gpuError) {
        console.warn('[proctoring] GPU face model unavailable, falling back to CPU', gpuError)
        return await FaceDetector.createFromOptions(fileset, {
          baseOptions: { ...baseOptions, delegate: 'CPU' },
          runningMode: 'VIDEO',
          minDetectionConfidence: 0.5,
        })
      }
    })().catch((error) => {
      detectorPromise = null
      throw error
    })
  }
  return detectorPromise
}

/**
 * Analyse a single video frame.
 * Returns null when no usable frame is available; throws if the detector fails.
 */
export function analyzeFaceFrame(video, detector, timestampMs = performance.now()) {
  if (!video || video.readyState < 2 || !video.videoWidth || !video.videoHeight) return null

  const result = detector.detectForVideo(video, timestampMs)
  const detections = (result?.detections || []).filter((detection) => {
    const score = detection.categories?.[0]?.score
    return score == null || score >= 0.5
  })

  if (detections.length === 0) {
    return { status: 'no_face', faceCount: 0, faceWidthRatio: 0, yawRatio: 0, centreOffset: 0 }
  }

  if (detections.length > 1) {
    return {
      status: 'multiple_faces',
      faceCount: detections.length,
      faceWidthRatio: 0,
      yawRatio: 0,
      centreOffset: 0,
    }
  }

  const detection = detections[0]
  const box = detection.boundingBox
  const videoW = video.videoWidth
  const videoH = video.videoHeight

  if (!box || !box.width) {
    return { status: 'no_face', faceCount: 1, faceWidthRatio: 0, yawRatio: 0, centreOffset: 0 }
  }

  const faceWidthRatio = box.width / videoW
  const centreX = (box.originX + box.width / 2) / videoW
  const centreY = (box.originY + box.height / 2) / videoH
  const centreOffset = Math.max(Math.abs(centreX - 0.5), Math.abs(centreY - 0.5))

  // Keypoints (when present): right eye, left eye, nose tip, mouth, ears.
  const points = detection.keypoints || []
  const labelled = (name) =>
    points.find((point) => typeof point.label === 'string' && point.label.toLowerCase().includes(name))

  const rightEye = labelled('right eye') || points[0]
  const leftEye = labelled('left eye') || points[1]
  const nose = labelled('nose') || points[2]

  let yawRatio = 0
  if (rightEye && leftEye && nose) {
    const eyeMidX = (rightEye.x + leftEye.x) / 2
    yawRatio = Math.abs(nose.x - eyeMidX) / Math.max(faceWidthRatio, 0.001)
  }

  const base = { faceCount: 1, faceWidthRatio, yawRatio, centreOffset }

  if (faceWidthRatio < MIN_FACE_WIDTH_RATIO) return { ...base, status: 'too_far' }
  if (yawRatio > MAX_YAW_RATIO) return { ...base, status: 'looking_away' }
  if (centreOffset > MAX_CENTRE_OFFSET) return { ...base, status: 'off_center' }
  return { ...base, status: 'ok' }
}
