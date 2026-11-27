import { useCallback, useEffect, useRef, useState } from 'react'

/**
 * Play a subtle two-tone "thinking" audio cue using Web Audio API
 */
function playThinkingCue() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)()
    const now = ctx.currentTime

    [0, 0.18].forEach((delay, i) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.type = 'sine'
      osc.frequency.value = 440 + i * 110
      gain.gain.setValueAtTime(0, now + delay)
      gain.gain.linearRampToValueAtTime(0.08, now + delay + 0.05)
      gain.gain.exponentialRampToValueAtTime(0.001, now + delay + 0.25)
      osc.start(now + delay)
      osc.stop(now + delay + 0.3)
    })

    setTimeout(() => {
      try { ctx.close() } catch { /* already closed */ }
    }, 700)
  } catch {
    /* audio unavailable */
  }
}

// A single utterance is kept well under Chrome's ~15s pause bug. Long text is
// split at sentence boundaries, commas, or whitespace.
const MAX_CHUNK_CHARS = 180
const MIN_CHUNK_CHARS = 24

const BOUNDARY_RE = /[.!?…]+["')\]]?(?=\s|$)|[—–](?=\s)|\n+/g

function splitLongText(text, chunks) {
  let rest = text
  while (rest.length > MAX_CHUNK_CHARS) {
    const window = rest.slice(0, MAX_CHUNK_CHARS)
    let cut = Math.max(
      window.lastIndexOf(', '),
      window.lastIndexOf('; '),
      window.lastIndexOf(': '),
      window.lastIndexOf(' — ')
    )
    if (cut < 60) cut = window.lastIndexOf(' ')
    if (cut < 20) cut = MAX_CHUNK_CHARS
    const piece = rest.slice(0, cut + 1).trim()
    if (piece) chunks.push(piece)
    rest = rest.slice(cut + 1)
  }
  if (rest.trim()) chunks.push(rest.trim())
}

/**
 * Pull every complete phrase out of a running buffer.
 * `rest` is the unfinished tail that must stay buffered for the next delta.
 */
function extractSpeechChunks(buffer, { final = false, minChars = MIN_CHUNK_CHARS } = {}) {
  const chunks = []
  const text = String(buffer || '')
  let last = 0

  BOUNDARY_RE.lastIndex = 0
  let match
  while ((match = BOUNDARY_RE.exec(text)) !== null) {
    const end = match.index + match[0].length
    const candidate = text.slice(last, end).trim()
    if (candidate.length < minChars) continue
    if (!/[a-z0-9]/i.test(candidate)) { last = end; continue }
    chunks.push(candidate)
    last = end
  }

  let rest = text.slice(last)

  if (final) {
    const tail = rest.trim()
    if (tail && /[a-z0-9]/i.test(tail)) splitLongText(tail, chunks)
    rest = ''
  } else if (rest.length > MAX_CHUNK_CHARS) {
    const overflow = []
    const keep = rest.slice(0, rest.length - MAX_CHUNK_CHARS)
    splitLongText(keep, overflow)
    chunks.push(...overflow)
    rest = rest.slice(rest.length - MAX_CHUNK_CHARS)
  }

  return { chunks, rest }
}

function resolvePreferredVoice() {
  const synth = window.speechSynthesis
  if (!synth) return null
  const voices = synth.getVoices()
  if (!voices.length) return null

  const english = voices.filter((v) => /^en/i.test(v.lang || ''))
  const pool = english.length ? english : voices

  return (
    pool.find((v) => /Microsoft Aria/i.test(v.name)) ||
    pool.find((v) => /Microsoft (Jenny|Guy|Zira|David)/i.test(v.name)) ||
    pool.find((v) => /Google UK English Female/i.test(v.name)) ||
    pool.find((v) => /Samantha|Karen/i.test(v.name)) ||
    pool.find((v) => v.localService) ||
    pool[0]
  )
}

export function useTTS() {
  const [speaking, setSpeaking] = useState(false)
  const [thinking, setThinking] = useState(false)

  const runIdRef = useRef(0)
  const outstandingRef = useRef(0)
  const streamEndedRef = useRef(true)
  const finishedRef = useRef(true)
  const onEndRef = useRef(null)

  const pulseRef = useRef(null)
  const watchdogRef = useRef(null)
  const idleTicksRef = useRef(0)
  const hardStopRef = useRef(null)
  const streamSafetyRef = useRef(null)

  const voiceRef = useRef(null)
  const primedRef = useRef(false)
  const spokenWordsRef = useRef(0)

  const clearTimers = useCallback(() => {
    clearInterval(pulseRef.current)
    clearInterval(watchdogRef.current)
    clearTimeout(hardStopRef.current)
    clearTimeout(streamSafetyRef.current)
    pulseRef.current = null
    watchdogRef.current = null
    hardStopRef.current = null
    streamSafetyRef.current = null
    idleTicksRef.current = 0
  }, [])

  const getVoice = useCallback(() => {
    if (voiceRef.current) return voiceRef.current
    voiceRef.current = resolvePreferredVoice()
    return voiceRef.current
  }, [])

  useEffect(() => {
    const synth = window.speechSynthesis
    if (!synth) return undefined

    const refresh = () => {
      if (!voiceRef.current) voiceRef.current = resolvePreferredVoice()
    }
    refresh()
    synth.addEventListener?.('voiceschanged', refresh)
    return () => synth.removeEventListener?.('voiceschanged', refresh)
  }, [])

  const finishRun = useCallback((runId) => {
    if (runId !== runIdRef.current) return
    if (finishedRef.current) return
    if (!streamEndedRef.current || outstandingRef.current > 0) return

    finishedRef.current = true
    clearTimers()
    setSpeaking(false)
    setThinking(false)

    const callback = onEndRef.current
    onEndRef.current = null
    if (callback) callback()
  }, [clearTimers])

  const startPulse = useCallback((runId) => {
    if (pulseRef.current) return
    pulseRef.current = setInterval(() => {
      if (runId !== runIdRef.current) return
      const synth = window.speechSynthesis
      if (!synth || !synth.speaking) return
      try {
        synth.pause()
        synth.resume()
      } catch {
        /* ignore */
      }
    }, 9000)
  }, [])

  const startWatchdog = useCallback((runId) => {
    if (watchdogRef.current) return
    watchdogRef.current = setInterval(() => {
      if (runId !== runIdRef.current) return
      const synth = window.speechSynthesis
      if (!synth) return

      if (outstandingRef.current > 0 && !synth.speaking && !synth.pending) {
        idleTicksRef.current += 1
        // Voice loading can leave the engine idle briefly; only force-complete
        // after several consecutive idle seconds so we never cut real speech.
        if (idleTicksRef.current >= 4 && streamEndedRef.current) {
          outstandingRef.current = 0
          finishRun(runId)
        }
      } else {
        idleTicksRef.current = 0
      }
    }, 1000)
  }, [finishRun])

  const armHardStop = useCallback((runId, expectedWords = 0) => {
    clearTimeout(hardStopRef.current)
    const expectedMs = Math.min(120000, Math.max(15000, (expectedWords / 2) * 1000 + 15000))
    hardStopRef.current = setTimeout(() => {
      if (runId !== runIdRef.current) return
      if (!finishedRef.current) {
        try { window.speechSynthesis?.cancel() } catch { /* ignore */ }
        outstandingRef.current = 0
        finishRun(runId)
      }
    }, expectedMs)
  }, [finishRun])

  const enqueueChunks = useCallback((chunks, runId) => {
    const synth = window.speechSynthesis
    if (!synth || !chunks.length) return

    const voice = getVoice()

    for (const text of chunks) {
      const utterance = new SpeechSynthesisUtterance(text)
      if (voice) utterance.voice = voice
      utterance.rate = 1.0
      utterance.pitch = 1.0
      utterance.volume = 1.0

      outstandingRef.current += 1
      spokenWordsRef.current += text.split(/\s+/).filter(Boolean).length

      utterance.onstart = () => {
        if (runId !== runIdRef.current) return
        setSpeaking(true)
        setThinking(false)
        startPulse(runId)
      }

      const settle = () => {
        if (runId !== runIdRef.current) return
        outstandingRef.current = Math.max(0, outstandingRef.current - 1)
        finishRun(runId)
      }

      utterance.onend = settle
      utterance.onerror = (event) => {
        if (runId !== runIdRef.current) return
        if (event.error === 'interrupted' || event.error === 'canceled') {
          settle()
          return
        }
        settle()
      }

      try {
        synth.speak(utterance)
      } catch {
        settle()
      }
    }

    startWatchdog(runId)
  }, [finishRun, getVoice, startPulse, startWatchdog])

  const beginRun = useCallback((onEnd) => {
    runIdRef.current += 1
    const runId = runIdRef.current

    clearTimers()
    try {
      window.speechSynthesis?.cancel()
    } catch {
      /* ignore */
    }

    outstandingRef.current = 0
    streamEndedRef.current = false
    finishedRef.current = false
    spokenWordsRef.current = 0
    onEndRef.current = onEnd || null

    setSpeaking(false)
    setThinking(false)
    return runId
  }, [clearTimers])

  const cancelSpeech = useCallback(({ keepThinking = false } = {}) => {
    // Invalidate the run before cancelling so stale onend/onerror handlers
    // cannot fire a completion callback for a superseded question.
    runIdRef.current += 1
    clearTimers()
    outstandingRef.current = 0
    streamEndedRef.current = true
    finishedRef.current = true
    onEndRef.current = null

    try {
      window.speechSynthesis?.cancel()
    } catch {
      /* speechSynthesis unavailable */
    }

    setSpeaking(false)
    if (!keepThinking) setThinking(false)
  }, [clearTimers])

  const speak = useCallback((text, onEnd) => {
    const content = String(text || '').trim()
    if (!window.speechSynthesis || !content) {
      if (onEnd) onEnd()
      return
    }

    const runId = beginRun(onEnd)
    const { chunks } = extractSpeechChunks(content, { final: true, minChars: MIN_CHUNK_CHARS })
    streamEndedRef.current = true

    if (!chunks.length) {
      finishRun(runId)
      return
    }

    enqueueChunks(chunks, runId)
    armHardStop(runId, spokenWordsRef.current)
    finishRun(runId)
  }, [armHardStop, beginRun, enqueueChunks, finishRun])

  /**
   * Start a progressive speech run. Call `push(delta)` as tokens arrive and
   * `end(finalText)` once the stream is complete; `onEnd` fires after the last
   * queued chunk finishes (or immediately if nothing was spoken).
   */
  const beginStream = useCallback((onEnd) => {
    if (!window.speechSynthesis) {
      let done = false
      return {
        push: () => {},
        end: () => {
          if (done) return
          done = true
          if (onEnd) onEnd()
        },
        abort: () => { done = true },
      }
    }

    const runId = beginRun(onEnd)
    let buffer = ''
    let accumulated = ''
    let closed = false

    const push = (delta) => {
      if (closed || runId !== runIdRef.current) return
      const text = String(delta || '')
      if (!text) return

      accumulated += text
      buffer += text
      const { chunks, rest } = extractSpeechChunks(buffer, { final: false, minChars: 6 })
      buffer = rest
      if (chunks.length) enqueueChunks(chunks, runId)
    }

    const end = (finalText) => {
      if (closed || runId !== runIdRef.current) return
      closed = true

      // Flush the unfinished tail that was already streamed.
      const tail = buffer
      buffer = ''
      const { chunks } = extractSpeechChunks(tail, { final: true, minChars: 1 })
      if (chunks.length) enqueueChunks(chunks, runId)

      // A stream failure can leave only the acknowledgment spoken while the
      // server's final message carries the whole question. Speak just the
      // missing suffix in that case, never the already-heard opening.
      const final = String(finalText || '').trim()
      const spoken = accumulated.trim()
      if (final && !spoken) {
        const { chunks: finalChunks } = extractSpeechChunks(final, { final: true, minChars: 6 })
        if (finalChunks.length) enqueueChunks(finalChunks, runId)
      } else if (final && final.startsWith(spoken) && final.slice(spoken.length).trim()) {
        const { chunks: suffixChunks } = extractSpeechChunks(final.slice(spoken.length).trim(), {
          final: true,
          minChars: 1,
        })
        if (suffixChunks.length) enqueueChunks(suffixChunks, runId)
      }

      streamEndedRef.current = true
      armHardStop(runId, spokenWordsRef.current)
      finishRun(runId)
    }

    const abort = () => {
      closed = true
      buffer = ''
      accumulated = ''
    }

    // Safety net: a lost stream end must not leave the microphone closed.
    streamSafetyRef.current = setTimeout(() => {
      if (runId === runIdRef.current && !closed) end('')
    }, 30000)

    return { push, end, abort }
  }, [armHardStop, beginRun, enqueueChunks, finishRun])

  /**
   * Load voices and silently warm the engine once, so the first real question
   * does not pay the voice/model startup cost.
   */
  const prime = useCallback(() => {
    const synth = window.speechSynthesis
    if (!synth) return
    getVoice()
    if (primedRef.current) return
    primedRef.current = true
    if (synth.speaking || synth.pending) return

    try {
      const utterance = new SpeechSynthesisUtterance('.')
      const voice = getVoice()
      if (voice) utterance.voice = voice
      utterance.volume = 0
      utterance.rate = 2
      synth.speak(utterance)
    } catch {
      /* warm-up is best-effort */
    }
  }, [getVoice])

  const startThinking = useCallback(() => {
    setThinking(true)
    playThinkingCue()
  }, [])

  const stopThinking = useCallback(() => {
    setThinking(false)
  }, [])

  const stop = useCallback(() => {
    cancelSpeech()
  }, [cancelSpeech])

  /**
   * Cut the AI off mid-sentence (barge-in). Completion callbacks are not
   * fired, because the caller takes over microphone control.
   */
  const interrupt = useCallback(() => {
    cancelSpeech()
  }, [cancelSpeech])

  return {
    speak,
    beginStream,
    prime,
    stop,
    speaking,
    thinking,
    startThinking,
    stopThinking,
    interrupt,
  }
}
