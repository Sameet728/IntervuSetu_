import { useEffect, useRef, useCallback, useState } from 'react'

export const FOCUS_GRACE_MS = 10_000

const DETECT_INTERVAL_MS = 700
const FACE_ENGINE_STALL_FRAMES = 12

export const FACE_STATUS_META = {
  checking: {
    label: 'Starting face check…',
    hint: 'Camera is on; verifying your frame.',
    tone: 'neutral',
  },
  ok: {
    label: 'Face verified',
    hint: 'You are visible and centred.',
    tone: 'success',
  },
  no_face: {
    label: 'Face not visible',
    hint: 'Stay in frame and keep your face lit.',
    tone: 'danger',
  },
  multiple_faces: {
    label: 'Multiple faces',
    hint: 'Only the candidate may be on camera.',
    tone: 'danger',
  },
  looking_away: {
    label: 'Look at the screen',
    hint: 'Keep your head facing the interview.',
    tone: 'warning',
  },
  too_far: {
    label: 'Move closer',
    hint: 'Your face is too small in the frame.',
    tone: 'warning',
  },
  off_center: {
    label: 'Re-centre yourself',
    hint: 'Move back toward the middle of the frame.',
    tone: 'warning',
  },
  camera_off: {
    label: 'Camera off',
    hint: 'Your camera stopped. Turn it back on to continue.',
    tone: 'danger',
  },
  unavailable: {
    label: 'Face check unavailable',
    hint: 'Focus and tab proctoring are still active.',
    tone: 'neutral',
  },
}

// A condition must persist before it becomes a violation, and repeats are
// rate-limited so a candidate is warned instead of spammed.
const FACE_RULES = {
  no_face: { holdMs: 3500, repeatMs: 20000, violation: 'no_face' },
  multiple_faces: { holdMs: 2500, repeatMs: 20000, violation: 'multiple_faces' },
  looking_away: { holdMs: 4500, repeatMs: 30000, violation: 'looking_away' },
  too_far: { holdMs: 6000, repeatMs: 30000, violation: 'too_far' },
}

export function useProctoring({
  onViolation,
  onFocusLost,
  onFocusRestored,
  onFocusTimeout,
  enabled = true,
}) {
  const videoRef = useRef(null)
  const streamRef = useRef(null)
  const startingRef = useRef(false)
  const stoppingRef = useRef(false)
  const cameraSessionRef = useRef(0)
  const cameraOffReportedRef = useRef(false)
  const detectorRef = useRef(null)
  const analyzeFrameRef = useRef(null)
  const detectBusyRef = useRef(false)
  const detectErrorsRef = useRef(0)

  const [cameraReady, setCameraReady] = useState(false)
  const [faceStatus, setFaceStatus] = useState('checking')
  const [faceEngineReady, setFaceEngineReady] = useState(false)
  const [cameraError, setCameraError] = useState(null)
  const [focusLoss, setFocusLoss] = useState(null)
  const [isFullscreen, setIsFullscreen] = useState(
    () => typeof document !== 'undefined' && !!(document.fullscreenElement || document.webkitFullscreenElement)
  )

  const faceStatusRef = useRef('checking')
  const conditionRef = useRef({ type: 'paused', since: 0, lastReportAt: 0 })
  const enabledRef = useRef(enabled)

  const onViolationRef = useRef(onViolation)
  const onFocusLostRef = useRef(onFocusLost)
  const onFocusRestoredRef = useRef(onFocusRestored)
  const onFocusTimeoutRef = useRef(onFocusTimeout)

  // Callbacks are kept in refs so the detection/camera loops never capture
  // stale closures or restart when the room re-renders.
  onViolationRef.current = onViolation
  onFocusLostRef.current = onFocusLost
  onFocusRestoredRef.current = onFocusRestored
  onFocusTimeoutRef.current = onFocusTimeout
  enabledRef.current = enabled

  const setFace = useCallback((status) => {
    if (faceStatusRef.current === status) return
    faceStatusRef.current = status
    setFaceStatus(status)
  }, [])

  // ── Webcam setup ──────────────────────────────────────────────────
  const startCamera = useCallback(async () => {
    if (startingRef.current) return
    startingRef.current = true
    stoppingRef.current = false
    const session = ++cameraSessionRef.current

    try {
      setCameraError(null)

      let stream = window.__interviewStream || streamRef.current || null
      const liveVideo = stream?.getVideoTracks().some((track) => track.readyState === 'live')

      if (!stream || !liveVideo) {
        console.log('🎥 Requesting a fresh camera stream')
        stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' },
          audio: false,
        })
      } else {
        console.log('♻️ Reusing the pre-check camera stream')
        stream.getAudioTracks().forEach((track) => track.stop())
        window.__interviewStream = null
      }

      if (session !== cameraSessionRef.current) {
        stream.getTracks().forEach((track) => track.stop())
        return
      }

      streamRef.current = stream
      setFace('checking')

      const videoTrack = stream.getVideoTracks()[0]
      if (videoTrack) {
        videoTrack.onended = () => {
          if (stoppingRef.current) return
          streamRef.current = null
          setCameraReady(false)
          setFace('camera_off')
          setCameraError('Camera was turned off')
          if (!cameraOffReportedRef.current) {
            cameraOffReportedRef.current = true
            onViolationRef.current?.('camera_disabled', 'Video track ended during the interview')
          }
        }
      }

      const attach = (retries = 0) => {
        if (session !== cameraSessionRef.current) return
        const el = videoRef.current
        if (!el) {
          if (retries > 40) {
            setCameraError('Video element not available')
            return
          }
          setTimeout(() => attach(retries + 1), 100)
          return
        }

        el.srcObject = stream

        const markReady = () => {
          if (session !== cameraSessionRef.current) return
          el.play()
            .then(() => {
              if (session !== cameraSessionRef.current) return
              setCameraReady(true)
              setCameraError(null)
              cameraOffReportedRef.current = false
            })
            .catch((error) => {
              console.error('Camera playback failed:', error)
              setCameraError(error.message || 'Camera could not start')
            })
        }

        if (el.readyState >= 1) markReady()
        else el.onloadedmetadata = markReady
      }

      attach()
    } catch (error) {
      console.error('Camera error:', error)
      if (session !== cameraSessionRef.current) return
      setCameraReady(false)
      setCameraError(
        error.name === 'NotAllowedError' || error.name === 'PermissionDeniedError'
          ? 'Camera permission was denied'
          : error.message || 'Camera unavailable'
      )
      setFace('camera_off')
      if (!cameraOffReportedRef.current) {
        cameraOffReportedRef.current = true
        onViolationRef.current?.('camera_disabled', error.message || 'Camera unavailable')
      }
    } finally {
      startingRef.current = false
    }
  }, [setFace])

  const stopCamera = useCallback(() => {
    stoppingRef.current = true
    cameraSessionRef.current += 1
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop())
      streamRef.current = null
    }
    if (videoRef.current) videoRef.current.srcObject = null
    setCameraReady(false)
    setFace('checking')
    console.log('🛑 Camera stopped')
  }, [setFace])

  // ── Face condition tracking ──────────────────────────────────────
  const handleAnalysis = useCallback(
    (analysis) => {
      const now = Date.now()
      const status = analysis.status
      setFace(status)

      const previous = conditionRef.current
      if (previous.type !== status) {
        conditionRef.current = { type: status, since: now, lastReportAt: 0 }
        return
      }

      const rule = FACE_RULES[status]
      if (!rule) return

      const heldMs = now - previous.since
      if (heldMs < rule.holdMs) return
      if (previous.lastReportAt && now - previous.lastReportAt < rule.repeatMs) return

      conditionRef.current = { ...previous, lastReportAt: now }

      let details = `${status.replace('_', ' ')} held for ${(heldMs / 1000).toFixed(1)}s`
      if (status === 'multiple_faces') details += ` (${analysis.faceCount} faces)`
      if (status === 'too_far') details += ` (face width ${(analysis.faceWidthRatio * 100).toFixed(0)}% of frame)`
      if (status === 'looking_away') details += ` (yaw ${analysis.yawRatio.toFixed(2)})`

      onViolationRef.current?.(rule.violation, details)
    },
    [setFace]
  )

  const runDetection = useCallback(() => {
    if (detectBusyRef.current || !enabledRef.current) return
    if (document.hidden || !document.hasFocus()) return
    if (!detectorRef.current || !analyzeFrameRef.current) return

    const video = videoRef.current
    if (!video) return

    detectBusyRef.current = true
    try {
      const analysis = analyzeFrameRef.current(video, detectorRef.current, performance.now())
      if (!analysis) return
      detectErrorsRef.current = 0
      handleAnalysis(analysis)
    } catch (error) {
      detectErrorsRef.current += 1
      if (detectErrorsRef.current >= FACE_ENGINE_STALL_FRAMES && !cameraOffReportedRef.current) {
        cameraOffReportedRef.current = true
        setCameraError('Camera feed interrupted')
        setFace('camera_off')
        onViolationRef.current?.('camera_disabled', 'Camera feed stalled or unreadable')
      }
    } finally {
      detectBusyRef.current = false
    }
  }, [handleAnalysis, setFace])

  // ── Load the model and poll frames ───────────────────────────────
  useEffect(() => {
    if (!enabled || !cameraReady) return

    let cancelled = false
    let intervalId = null

    const init = async () => {
      try {
        // Kept out of the main bundle so the face model only loads in the room.
        const { analyzeFaceFrame, loadFaceDetector } = await import('../lib/faceMonitor')
        const detector = await loadFaceDetector()
        if (cancelled) return
        analyzeFrameRef.current = analyzeFaceFrame
        detectorRef.current = detector
        setFaceEngineReady(true)
        intervalId = setInterval(runDetection, DETECT_INTERVAL_MS)
      } catch (error) {
        console.warn('Face detection unavailable:', error)
        if (cancelled) return
        setFaceEngineReady(false)
        setFace('unavailable')
      }
    }

    init()

    return () => {
      cancelled = true
      if (intervalId) clearInterval(intervalId)
    }
  }, [enabled, cameraReady, runDetection, setFace])

  // ── Fullscreen management ────────────────────────────────────────
  const enterFullscreen = useCallback(() => {
    const el = document.documentElement
    const request = el.requestFullscreen || el.webkitRequestFullscreen
    if (!request) return
    Promise.resolve(request.call(el)).catch(() => {})
  }, [])

  // ── Focus / visibility proctoring ────────────────────────────────
  useEffect(() => {
    if (!enabled) {
      setFocusLoss(null)
      return
    }

    let lostAt = null
    let awayType = 'focus_lost'
    let expired = false
    let tickId = null
    let timeoutId = null

    const clearTimers = () => {
      clearInterval(tickId)
      clearTimeout(timeoutId)
      tickId = null
      timeoutId = null
    }

    const expire = () => {
      if (expired || lostAt == null) return
      expired = true
      clearTimers()
      setFocusLoss((prev) =>
        prev
          ? { ...prev, remainingMs: 0, expired: true }
          : { startedAt: lostAt, deadline: lostAt + FOCUS_GRACE_MS, remainingMs: 0, expired: true, type: awayType }
      )
      onFocusTimeoutRef.current?.()
    }

    const begin = (type) => {
      if (lostAt != null) return
      lostAt = Date.now()
      awayType = type
      expired = false
      conditionRef.current = { type: 'paused', since: 0, lastReportAt: 0 }
      playBeep()
      setFocusLoss({
        startedAt: lostAt,
        deadline: lostAt + FOCUS_GRACE_MS,
        remainingMs: FOCUS_GRACE_MS,
        expired: false,
        type,
      })
      onFocusLostRef.current?.(type, `Focus left at ${new Date(lostAt).toISOString()}`)

      tickId = setInterval(() => {
        if (lostAt == null) return
        const remaining = Math.max(0, lostAt + FOCUS_GRACE_MS - Date.now())
        setFocusLoss((prev) => (prev ? { ...prev, remainingMs: remaining } : prev))
        if (remaining <= 0) expire()
      }, 500)

      timeoutId = setTimeout(expire, FOCUS_GRACE_MS)
    }

    const end = () => {
      if (lostAt == null) return
      const awayMs = Date.now() - lostAt
      clearTimers()
      lostAt = null
      conditionRef.current = { type: 'paused', since: 0, lastReportAt: 0 }

      if (expired) {
        setFocusLoss((prev) => (prev ? { ...prev, expired: true, remainingMs: 0 } : prev))
        return
      }

      setFocusLoss(null)
      onFocusRestoredRef.current?.(awayMs, awayType)
    }

    const evaluate = () => {
      if (document.hidden || !document.hasFocus()) {
        begin(document.hidden ? 'tab_switch' : 'focus_lost')
      } else {
        end()
      }
    }

    const handleVisibility = () => evaluate()
    const handleBlur = () => {
      // Defer so a focus change inside the page (devtools, dialogs) settles.
      setTimeout(evaluate, 0)
    }
    const handleFocus = () => {
      setTimeout(evaluate, 0)
    }

    document.addEventListener('visibilitychange', handleVisibility)
    window.addEventListener('blur', handleBlur)
    window.addEventListener('focus', handleFocus)

    evaluate()

    return () => {
      clearTimers()
      document.removeEventListener('visibilitychange', handleVisibility)
      window.removeEventListener('blur', handleBlur)
      window.removeEventListener('focus', handleFocus)
      setFocusLoss(null)
    }
  }, [enabled])

  // ── Violation listeners (fullscreen) ─────────────────────────────
  useEffect(() => {
    if (!enabled) return

    // The pre-check requests fullscreen before this effect ran, so read the
    // real state on enable instead of trusting the mount-time snapshot.
    setIsFullscreen(!!(document.fullscreenElement || document.webkitFullscreenElement))

    const handleFullscreenChange = () => {
      const inFullscreen = !!(document.fullscreenElement || document.webkitFullscreenElement)
      setIsFullscreen(inFullscreen)
      if (!inFullscreen) {
        onViolationRef.current?.('fullscreen_exit', 'User exited fullscreen')
        playBeep()
      }
    }

    document.addEventListener('fullscreenchange', handleFullscreenChange)
    document.addEventListener('webkitfullscreenchange', handleFullscreenChange)

    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange)
      document.removeEventListener('webkitfullscreenchange', handleFullscreenChange)
    }
  }, [enabled])

  return {
    videoRef,
    cameraReady,
    cameraError,
    faceStatus,
    faceEngineReady,
    focusLoss,
    isFullscreen,
    startCamera,
    stopCamera,
    enterFullscreen,
  }
}

function playBeep() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.type = 'sine'
    osc.frequency.value = 880
    gain.gain.setValueAtTime(0.22, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4)
    osc.start(ctx.currentTime)
    osc.stop(ctx.currentTime + 0.4)
    osc.onended = () => {
      try { ctx.close() } catch { /* already closed */ }
    }
  } catch {
    /* audio unavailable */
  }
}
