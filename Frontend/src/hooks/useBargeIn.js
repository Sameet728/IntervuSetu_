import { useEffect, useRef } from 'react'

/**
 * Detects the candidate speaking while the AI interviewer is talking, so
 * the AI can stop and the microphone can take over immediately.
 *
 * Uses echo cancellation and a conservative 300ms sustained-speech gate so
 * speaker bleed and short clicks do not cut the interviewer off.
 */
export function useBargeIn({ active, onBargeIn }) {
  const onBargeInRef = useRef(onBargeIn)
  onBargeInRef.current = onBargeIn

  useEffect(() => {
    if (!active) return

    let cancelled = false
    let rafId = null
    let stream = null
    let ctx = null

    const start = async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        })

        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop())
          return
        }

        ctx = new (window.AudioContext || window.webkitAudioContext)()
        const source = ctx.createMediaStreamSource(stream)
        const analyser = ctx.createAnalyser()
        analyser.fftSize = 1024
        analyser.smoothingTimeConstant = 0.35
        source.connect(analyser)

        const buffer = new Float32Array(analyser.fftSize)
        const startedAt = performance.now()
        let noiseFloor = 0.02
        let calibrationFrames = 0
        let speechStartedAt = 0

        const tick = () => {
          if (cancelled) return

          analyser.getFloatTimeDomainData(buffer)
          let sum = 0
          for (let i = 0; i < buffer.length; i++) sum += buffer[i] * buffer[i]
          const rms = Math.sqrt(sum / buffer.length)
          const elapsed = performance.now() - startedAt
          const focused = !document.hidden && document.hasFocus()

          if (elapsed < 900) {
            // Let the audio pipeline settle before judging.
          } else if (calibrationFrames < 8) {
            noiseFloor = noiseFloor * 0.8 + rms * 0.2
            calibrationFrames += 1
          } else if (focused) {
            const threshold = Math.max(0.055, noiseFloor + 0.04)
            if (rms > threshold) {
              if (!speechStartedAt) speechStartedAt = performance.now()
              else if (performance.now() - speechStartedAt >= 300) {
                onBargeInRef.current?.()
                return
              }
            } else {
              speechStartedAt = 0
              noiseFloor = noiseFloor * 0.995 + rms * 0.005
            }
          } else {
            speechStartedAt = 0
          }

          rafId = requestAnimationFrame(tick)
        }

        rafId = requestAnimationFrame(tick)
      } catch {
        // Microphone unavailable — the candidate can still tap the mic button.
      }
    }

    start()

    return () => {
      cancelled = true
      cancelAnimationFrame(rafId)
      if (stream) stream.getTracks().forEach((track) => track.stop())
      try { ctx?.close() } catch { /* already closed */ }
    }
  }, [active])
}
