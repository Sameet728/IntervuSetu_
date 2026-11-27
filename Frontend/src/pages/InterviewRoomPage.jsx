import { useEffect, useState, useRef, useCallback } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { useAuth } from '../context/AuthContext'
import { useProctoring, FACE_STATUS_META } from '../hooks/useProctoring'
import { useSTT } from '../hooks/useSTT'
import { useTTS } from '../hooks/useTTS'
import { useBargeIn } from '../hooks/useBargeIn'
import VoiceWave from '../components/interview/VoiceWave'
import PreInterviewCheck from '../components/interview/PreInterviewCheck'
import CodeEditor from '../components/interview/CodeEditor'
import { getInterview } from '../api/interviewAPI'
import {
  Mic, MicOff, Send, SkipForward, RotateCcw, Code2,
  AlertTriangle, Camera, CameraOff, Clock, Radio,
  CheckCircle2, Shield, ShieldCheck, ShieldAlert, ScanFace, Users, EyeOff, Move,
  Lightbulb, Sparkles, ScrollText, PanelRight, Check, X, RefreshCw, Maximize2, WifiOff
} from 'lucide-react'
import toast from 'react-hot-toast'
import { Badge, Button, IconButton, ScorePill, Spinner } from '../components/ui/index'
import { prefersReducedMotion } from '../motion/setup'

// ─── Countdown component (3-2-1 overlay) ─────────────────────────────
function Countdown({ onComplete }) {
  const [count, setCount] = useState(3)
  const completedRef = useRef(false)
  
  useEffect(() => {
    if (count === 0) {
      if (!completedRef.current) {
        completedRef.current = true;
        onComplete();
      }
      return;
    }
    const t = setTimeout(() => setCount(p => p - 1), 1000)
    return () => clearTimeout(t)
  }, [count, onComplete])

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-canvas/95 backdrop-blur-sm">
      <AnimatePresence mode="wait">
        <motion.div key={count}
          initial={{ scale: 1.6, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 0.6, opacity: 0 }}
          transition={{ duration: 0.4, ease: 'backOut' }}
          className="text-center">
          <div className="num-xl text-accent" aria-hidden>
            {count > 0 ? count : <Mic className="inline h-16 w-16" />}
          </div>
          <p className="sr-only" role="status">{count > 0 ? `Starting in ${count}` : 'Interview started'}</p>
          <p className="t-lead mt-3 text-muted">{count > 0 ? 'Get ready' : 'Go'}</p>
        </motion.div>
      </AnimatePresence>
    </div>
  )
}

// ─── Focus-loss countdown ─────────────────────────────────────────────
function FocusLossOverlay({ loss }) {
  if (!loss) return null
  const seconds = Math.max(0, Math.ceil((loss.remainingMs ?? 0) / 1000))
  const expired = loss.expired || seconds === 0

  return (
    <div
      className="fixed inset-0 z-[120] grid place-items-center bg-canvas/92 p-5 backdrop-blur-sm"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="focus-loss-title"
      aria-describedby="focus-loss-desc"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.97 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: prefersReducedMotion() ? 0 : 0.2 }}
        className="w-full max-w-md rounded-2xl border border-danger-500/40 bg-surface p-6 text-center shadow-4"
      >
        <span className="mx-auto grid h-12 w-12 place-items-center rounded-xl bg-danger-bg text-danger-500" aria-hidden>
          <ShieldAlert className="h-6 w-6" />
        </span>
        <h2 id="focus-loss-title" className="t-h2 mt-4">
          {expired ? 'Submitting your interview' : 'You left the interview'}
        </h2>
        <p id="focus-loss-desc" className="t-body mt-2 text-muted">
          {expired
            ? 'The 10-second return window has ended. Your answers are being submitted and scored.'
            : 'Return to this window immediately. If you do not come back within 10 seconds, your test will be submitted automatically.'}
        </p>
        {!expired && (
          <div className="mt-5 flex items-baseline justify-center gap-1.5">
            <span className="num-xl tabular-nums text-danger-500">{seconds}</span>
            <span className="text-sm font-medium text-muted">seconds left</span>
          </div>
        )}
        {!expired && (
          <p className="mt-4 text-2xs leading-relaxed text-faint">
            Tab switches and lost window focus are logged as proctoring violations.
          </p>
        )}
      </motion.div>
    </div>
  )
}

// ─── Violation counter ────────────────────────────────────────────────
function ViolationBadge({ count, max }) {
  const tone = count >= max - 1 ? 'danger' : count > 0 ? 'warning' : 'success'
  return (
    <span
      className="badge"
      style={{
        color: `rgb(var(--${tone}))`,
        borderColor: `rgb(var(--${tone}) / 0.32)`,
        backgroundColor: `rgb(var(--${tone}) / 0.08)`,
      }}
    >
      <Shield className="h-3 w-3" aria-hidden />
      {max <= 20 ? (
        <>
          <span className="num">{max - count}</span> chances left
        </>
      ) : (
        <>
          <span className="num">{count}</span> {count === 1 ? 'flag' : 'flags'}
        </>
      )}
    </span>
  )
}

const FACE_STATUS_ICONS = {
  checking: ScanFace,
  ok: ShieldCheck,
  no_face: ShieldAlert,
  multiple_faces: Users,
  looking_away: EyeOff,
  too_far: Move,
  off_center: Move,
  camera_off: CameraOff,
  unavailable: ScanFace,
}

const FACE_TONE_STYLES = {
  success: { wrap: 'border-success-500/30 bg-success-bg', text: 'text-success-500', icon: ShieldCheck },
  danger: { wrap: 'border-danger-500/30 bg-danger-bg', text: 'text-danger-500', icon: ShieldAlert },
  warning: { wrap: 'border-warning-500/30 bg-warning-bg', text: 'text-warning-500', icon: AlertTriangle },
  neutral: { wrap: 'border-hairline bg-surface', text: 'text-muted', icon: ScanFace },
}

export default function InterviewRoomPage() {
  const { id: interviewId } = useParams()
  const { user } = useAuth()
  const navigate = useNavigate()

  // ── State ──────────────────────────────────────────────────────────
  const [phase, setPhase]         = useState('check')   // check|loading|countdown|active|complete
  const [interview, setInterview] = useState(null)
  const [currentQ, setCurrentQ]   = useState(null)
  const [qIndex, setQIndex]       = useState(0)
  const [totalQs, setTotalQs]     = useState(0)
  const [aiMessage, setAiMessage] = useState('')
  const [userAnswer, setUserAnswer] = useState('')
  const [showCode, setShowCode]   = useState(false)
  const [code, setCode]           = useState('')
  const [violationCount, setViolationCount] = useState(0)
  const [maxViolations, setMaxViolations]   = useState(100)
  const [skipUsed, setSkipUsed]   = useState(false)
  const [lastScore, setLastScore] = useState(null)
  const [processingState, setProcessingState] = useState(false)
  const [isFollowup, setIsFollowup] = useState(false)
  const [timer, setTimer]         = useState(0) // seconds elapsed
  const [shortFeedback, setShortFeedback] = useState(null)
  const [transcript, setTranscript] = useState([])
  const [pacingInfo, setPacingInfo] = useState(null)
  const [railOpen, setRailOpen] = useState(false)
  const [completionReason, setCompletionReason] = useState(null)
  const [connectionLost, setConnectionLost] = useState(false)
  const [messageSeq, setMessageSeq] = useState(0)

  // ── Refs ───────────────────────────────────────────────────────────
  const wsRef              = useRef(null)
  const timerRef           = useRef(null)
  const qStartTimeRef      = useRef(0)
  const transcriptRef      = useRef([])       // kept for legacy
  const transcriptEndRef   = useRef(null)     // auto-scroll target
  const elaborateReminderRef = useRef(null)   // 20-sec interval after blocked auto-submit
  const handleSubmitAnswerRef = useRef(null)
  // ⚠️ currentQ ref — keeps handleWSMessage closures always reading the LIVE question
  const currentQRef        = useRef(null)
  const sttRef             = useRef(null)
  const ttsRef             = useRef(null)
  const ttsStreamRef       = useRef(null)     // active progressive speech handle
  const streamBufferRef    = useRef('')       // follow-up text received over WS
  const streamHandledRef   = useRef(false)    // did this turn use the stream protocol?
  const streamInterruptedRef = useRef(false)  // speech was cut off by barge-in/stop
  const streamCommittedRef = useRef(false)    // transcript already has the streamed text
  const wasListeningRef    = useRef(false)
  const intentionalCloseRef = useRef(false)
  const phaseRef           = useRef(phase)
  phaseRef.current = phase

  // ── Hooks ──────────────────────────────────────────────────────────
  const tts = useTTS()

  const processingStateRef = useRef(false)
  processingStateRef.current = processingState

  const handleSilence = useCallback((text) => {
    const candidateText = (text || '').trim()
    console.log('🎤 handleSilence received:', candidateText.substring(0, 40) + '...', 'processing:', processingStateRef.current)
    if (!candidateText || processingStateRef.current) return
    if (handleSubmitAnswerRef.current) {
      handleSubmitAnswerRef.current(candidateText, true)
    }
  }, [])

  const handleStillThere = useCallback(() => {
    if (processingStateRef.current || ttsRef.current?.speaking) return
    const prompt = "Take your time — I'm still here whenever you're ready."
    sttRef.current?.stop()
    toast(prompt, { id: 'still-there', duration: 5000 })
    ttsRef.current?.speak(prompt, () => sttRef.current?.start())
  }, [])

  const stt = useSTT({
    onResult: (text) => {
      setUserAnswer(text)
      // The candidate has started answering; the previous answer's feedback
      // has served its purpose.
      setShortFeedback(null)
    },
    onSilence: handleSilence,
    onStillThere: handleStillThere,
  })

  sttRef.current = stt
  ttsRef.current = tts

  // ── WebSocket ────────────────────────────────────────────────────────
  const sendMessage = useCallback((type, payload = {}) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type, payload }))
    }
  }, [])

  const handleViolation = useCallback((type, details) => {
    if (!wsRef.current) return
    sendMessage('PROCTORING_VIOLATION', { violationType: type, details })
  }, [sendMessage])

  const handleFocusLost = useCallback((type, details) => {
    wasListeningRef.current = !!sttRef.current?.listening
    if (wasListeningRef.current) sttRef.current?.stop()
    sendMessage('PROCTORING_FOCUS_LOST', { violationType: type, details })
  }, [sendMessage])

  const handleFocusRestored = useCallback((awayMs, type) => {
    sendMessage('PROCTORING_FOCUS_RESTORED', { awayMs, violationType: type })
    if (wasListeningRef.current) {
      wasListeningRef.current = false
      setTimeout(() => {
        if (!processingStateRef.current) sttRef.current?.start()
      }, 400)
    }
  }, [sendMessage])

  const handleFocusTimeout = useCallback(() => {
    sendMessage('PROCTORING_FOCUS_TIMEOUT', {})
    streamInterruptedRef.current = true
    ttsStreamRef.current?.abort()
    ttsStreamRef.current = null
    sttRef.current?.stop()
    ttsRef.current?.stop()
    setCompletionReason(
      'You did not return within 10 seconds, so this interview was submitted automatically.'
    )
    setPhase('complete')
    setTimeout(() => navigate(`/interview/${interviewId}/report`), 5000)
  }, [sendMessage, navigate, interviewId])

  const proctoring = useProctoring({
    onViolation: handleViolation,
    onFocusLost: handleFocusLost,
    onFocusRestored: handleFocusRestored,
    onFocusTimeout: handleFocusTimeout,
    enabled: phase === 'active',
  })

  const handleBargeIn = useCallback(() => {
    if (processingStateRef.current) return
    streamInterruptedRef.current = true
    ttsStreamRef.current?.abort()
    ttsStreamRef.current = null
    ttsRef.current?.interrupt()
    sttRef.current?.start()
    toast('Mic is live — go ahead.', { id: 'barge-in', duration: 2500 })
  }, [])

  useBargeIn({
    active: phase === 'active' && tts.speaking && !stt.listening && !processingState,
    onBargeIn: handleBargeIn,
  })

  // ── Must be declared before handleWSMessage (used in its dep array) ──
  const stopElaborateReminder = useCallback(() => {
    if (elaborateReminderRef.current) {
      clearInterval(elaborateReminderRef.current)
      elaborateReminderRef.current = null
    }
  }, [])

  // Drop an in-flight follow-up stream so a late END cannot speak over the
  // next action or replay a question the candidate already moved past.
  const cancelStreamingSpeech = useCallback(() => {
    streamInterruptedRef.current = true
    ttsStreamRef.current?.abort()
    ttsStreamRef.current = null
  }, [])

  const connectWS = useCallback(() => {
    intentionalCloseRef.current = false
    const token = localStorage.getItem('token')
    if (!token) {
      toast.error('Authentication required. Please sign in.')
      navigate('/login')
      return
    }
    let defaultWs = 'ws://localhost:5000'
    if (typeof window !== 'undefined' && window.location.protocol === 'https:') {
      defaultWs = 'wss://intervusetu-azp2.onrender.com'
    }
    const baseWs = (import.meta.env.VITE_WS_URL || defaultWs).replace(/\/$/, '')
    const wsUrl = `${baseWs}/ws/interview?token=${token}&interviewId=${interviewId}`
    const ws = new WebSocket(wsUrl)
    wsRef.current = ws

    ws.onopen = () => {
      console.log('WS opened, waiting for connected event...')
    }

    ws.onmessage = (event) => {
      const { type, payload } = JSON.parse(event.data)
      handleWSMessage(type, payload)
    }

    ws.onerror = () => toast.error('Connection error. Please refresh.')
    ws.onclose = (e) => {
      if (e.code === 4001) {
        intentionalCloseRef.current = true
        toast.error('Session expired or unauthorized. Please log in again.')
        navigate('/login')
        return
      }
      if (e.code === 4003) {
        intentionalCloseRef.current = true
        toast.error('Unauthorized: you do not have access to this interview.')
        navigate('/dashboard')
        return
      }
      if (intentionalCloseRef.current) return

      if (phaseRef.current === 'active') {
        sttRef.current?.stop()
        ttsRef.current?.stop()
        setConnectionLost(true)
        toast.error('Connection lost — the proctored session was interrupted.', {
          id: 'connection-lost',
          duration: 6000,
        })
        setTimeout(() => navigate(`/interview/${interviewId}/report`), 11000)
      } else if (e.code !== 1000) {
        toast.error('Connection lost.')
      }
    }
  }, [interviewId, user, navigate])

  const handleWSMessage = useCallback((type, payload) => {
    switch (type) {
      case 'connected': {
        sendMessage('START_INTERVIEW', { candidateName: user?.name || 'Candidate' })
        break
      }

      case 'INTERVIEW_STARTED': {
        const firstQ = payload.firstQuestion
        const introText = payload.greeting || firstQ?.question || ''
        const unifiedFirstQ = { ...firstQ, question: introText }
        setTranscript([{ role: 'ai', content: introText }])
        setCurrentQ(unifiedFirstQ)
        currentQRef.current = unifiedFirstQ
        setTotalQs(payload.totalQuestions)
        setQIndex(payload.questionIndex || 0)
        setCompletionReason(null)
        setPhase('active')
        setAiMessage(introText)
        setMessageSeq(n => n + 1)
        const isCodeQ = firstQ?.questionType === 'code'
        setShowCode(isCodeQ)
        if (isCodeQ) {
          toast('💻 Coding Challenge! Code editor is open for your solution.', { icon: '⚡', duration: 4000 })
        }
        tts.speak(introText, () => {
          stt.start()
          sendMessage('QUESTION_STARTED', { questionId: firstQ?.questionId })
        })
        break
      }

      case 'PROCESSING': {
        setProcessingState(true)
        stt.stop()
        if (ttsStreamRef.current) cancelStreamingSpeech()
        tts.startThinking()
        break
      }

      case 'AI_EVALUATION': {
        // The score and feedback are ready before the next question text.
        // Show them now; speech starts as soon as its text is available.
        if (payload?.score != null) setLastScore(payload.score)
        if (payload?.pacing) setPacingInfo(payload.pacing)
        if (payload?.shortFeedback) setShortFeedback(payload)
        break
      }

      case 'FOLLOWUP_STREAM_START': {
        setProcessingState(false)
        setIsFollowup(true)
        stt.stop()
        stt.reset()
        setUserAnswer('')
        tts.stopThinking()

        const liveCurrentQ = currentQRef.current
        if (liveCurrentQ?.questionType === 'code') {
          setShowCode(true)
        }

        streamBufferRef.current = ''
        streamHandledRef.current = true
        streamInterruptedRef.current = false
        streamCommittedRef.current = false
        setAiMessage('')
        setMessageSeq(n => n + 1)

        // Speech can start on the first phrase; the remaining tokens append
        // to the queue while the model is still generating.
        ttsStreamRef.current = tts.beginStream(() => stt.start())
        break
      }

      case 'FOLLOWUP_STREAM_DELTA': {
        const delta = payload?.delta || ''
        if (!delta) break
        if (processingStateRef.current) setProcessingState(false)
        streamBufferRef.current += delta
        setAiMessage(streamBufferRef.current)
        ttsStreamRef.current?.push(delta)
        break
      }

      case 'FOLLOWUP_STREAM_END': {
        const streamedText = streamBufferRef.current.trim()
        const finalText = (payload?.question || streamedText || '').trim()
        const handle = ttsStreamRef.current

        if (finalText) {
          streamBufferRef.current = finalText
          setAiMessage(finalText)
          if (!streamCommittedRef.current) {
            streamCommittedRef.current = true
            setTranscript(p => [...p, { role: 'ai', content: finalText }])
          }
        }

        if (handle) {
          const shouldSpeak = !streamInterruptedRef.current && !payload?.aborted
          if (shouldSpeak) {
            handle.end(finalText)
          } else {
            // Discard the unspoken tail; this turn was cancelled mid-stream.
            handle.abort()
            tts.interrupt()
            stt.start()
          }
          ttsStreamRef.current = null
        } else if (finalText && !streamInterruptedRef.current && !payload?.aborted) {
          // The stream start was missed (or speech was cancelled); make sure
          // the question is still spoken and the mic reopens.
          tts.speak(finalText, () => stt.start())
        }
        break
      }

      case 'FOLLOWUP_QUESTION': {
        setProcessingState(false)
        setIsFollowup(true)
        tts.stopThinking()
        if (payload.evaluation?.score != null) setLastScore(payload.evaluation.score)
        if (payload.evaluation?.pacing) setPacingInfo(payload.evaluation.pacing)
        if (payload.evaluation?.shortFeedback) setShortFeedback(payload.evaluation)

        const wasStreamed = streamHandledRef.current
        streamHandledRef.current = false

        if (wasStreamed) {
          // The stream already delivered and spoke this text. Only reconcile
          // the display if the final payload differs.
          const finalText = (payload.question || streamBufferRef.current || '').trim()
          if (finalText) {
            streamBufferRef.current = finalText
            setAiMessage(finalText)
            if (!streamCommittedRef.current) {
              streamCommittedRef.current = true
              setTranscript(p => [...p, { role: 'ai', content: finalText }])
            }
          }
          break
        }

        // Fallback path: no stream events (older server or lost messages).
        stt.stop()
        stt.reset()
        setUserAnswer('')

        const liveCurrentQ = currentQRef.current
        if (liveCurrentQ?.questionType === 'code') {
          setShowCode(true)
        }

        const followupText = payload.question || ''
        setAiMessage(followupText)
        setMessageSeq(n => n + 1)
        setTranscript(p => [...p, { role: 'ai', content: followupText }])
        tts.speak(followupText, () => stt.start())
        break
      }

      case 'NEXT_QUESTION': {
        setProcessingState(false)
        setIsFollowup(false)
        stt.stop()
        stt.reset()
        setUserAnswer('')
        if (payload.prevEvaluation?.score != null) setLastScore(payload.prevEvaluation.score)
        if (payload.prevEvaluation?.pacing) setPacingInfo(payload.prevEvaluation.pacing)
        setSkipUsed(payload.skipUsed || false)
        tts.stopThinking()
        stopElaborateReminder()

        // A previous follow-up stream must not leak into this question.
        streamHandledRef.current = false
        streamBufferRef.current = ''
        streamCommittedRef.current = false
        cancelStreamingSpeech()

        const next = payload.question
        const isCodeQ = next?.questionType === 'code'

        // Automatically popup code editor immediately for coding questions
        if (isCodeQ) {
          setShowCode(true)
          toast('💻 Coding Question! Code editor is ready for your solution.', { icon: '⚡', duration: 4500 })
        } else {
          setShowCode(false)
        }

        setCurrentQ(next)
        currentQRef.current = next  // keep live ref in sync
        setQIndex(payload.questionIndex)
        // Use conversationalText (with natural bridge phrase) if available, else raw question
        const displayText = next?.conversationalText || next?.question || ''
        setAiMessage(displayText)
        setMessageSeq(n => n + 1)
        setTranscript(p => [...p, { role: 'ai', content: displayText }])
        stt.reset()
        setUserAnswer('')
        setCode('')

        // Speak immediately — feedback stays visible alongside the question.
        tts.speak(displayText, () => {
          stt.start()
          sendMessage('QUESTION_STARTED', { questionId: next?.questionId })
        })
        break
      }

      case 'QUESTION_REPEATED': {
        cancelStreamingSpeech()
        streamHandledRef.current = false
        stt.stop()
        tts.stop()
        setAiMessage(payload.question)
        setMessageSeq(n => n + 1)
        setTranscript(p => [...p, { role: 'user', content: '[Asked to repeat question]' }, { role: 'ai', content: payload.question }])
        tts.speak(payload.question, () => stt.start())
        break
      }

      case 'AI_HINT': {
        setProcessingState(false)
        tts.stopThinking()
        cancelStreamingSpeech()
        stt.stop()
        const hintMsg = payload.message || payload.hint || "Here is a hint to guide you."
        setAiMessage(hintMsg)
        setMessageSeq(n => n + 1)
        setTranscript(p => [...p, { role: 'ai', content: hintMsg }])
        toast(payload.hint || hintMsg, { duration: 8000 })
        tts.speak(hintMsg, () => stt.start())
        break
      }

      case 'AI_CLARIFICATION': {
        setProcessingState(false)
        tts.stopThinking()
        cancelStreamingSpeech()
        stt.stop()
        const clarifyMsg = payload.message || payload.clarification || "Here is clarification on the question."
        setAiMessage(clarifyMsg)
        setMessageSeq(n => n + 1)
        setTranscript(p => [...p, { role: 'ai', content: clarifyMsg }])
        toast(payload.clarification || clarifyMsg, { duration: 8000 })
        tts.speak(clarifyMsg, () => stt.start())
        break
      }

      case 'AI_REASSURANCE': {
        setProcessingState(false)
        tts.stopThinking()
        cancelStreamingSpeech()
        stt.stop()
        const msg = payload.message || "Take your time! Whenever you're ready."
        toast(msg, { duration: 5000 })
        tts.speak(msg, () => stt.start())
        break
      }

      case 'FOCUS_GRACE_STARTED': {
        if (typeof payload.violationCount === 'number') setViolationCount(payload.violationCount)
        if (typeof payload.maxViolations === 'number') setMaxViolations(payload.maxViolations)
        break
      }

      case 'FOCUS_RESTORED': {
        if (typeof payload.violationCount === 'number') setViolationCount(payload.violationCount)
        if (typeof payload.maxViolations === 'number') setMaxViolations(payload.maxViolations)
        toast(payload.message || 'Welcome back. Stay in this tab until the interview ends.', {
          id: 'focus-restored',
          duration: 5000,
        })
        break
      }

      case 'SKIP_DENIED': {
        setProcessingState(false)
        toast.error(payload.message || 'Cannot skip')
        break
      }

      case 'VIOLATION_RECORDED': {
        const vCount = (typeof payload.violationCount === 'number' && !isNaN(payload.violationCount)) ? payload.violationCount : 1
        const maxV = (typeof payload.maxViolations === 'number' && !isNaN(payload.maxViolations)) ? payload.maxViolations : 100
        setViolationCount(vCount)
        setMaxViolations(maxV)
        const warnMsg = (payload.warning && !payload.warning.includes('NaN'))
          ? payload.warning
          : `Proctoring warning ${vCount}/${maxV}: ${payload.violationType || 'violation recorded'}`
        toast(warnMsg, { id: 'proctoring-warning', duration: 6000 })
        break
      }

      case 'INTERVIEW_AUTO_SUBMITTED': {
        cancelStreamingSpeech()
        stt.stop()
        tts.stop()
        setProcessingState(false)
        setCompletionReason(
          payload.message || 'The interview was submitted automatically because a proctoring rule was broken.'
        )
        setPhase('complete')
        toast.error('Interview submitted automatically', { id: 'auto-submitted', duration: 5000 })
        setTimeout(() => navigate(`/interview/${interviewId}/report`), 4000)
        break
      }

      case 'INTERVIEW_COMPLETE': {
        setProcessingState(false)
        tts.stopThinking()
        cancelStreamingSpeech()
        stt.stop()
        setCompletionReason(null)
        setPhase('complete')
        const closingMsg = payload.message || "Interview complete! Your report is being prepared."
        setAiMessage(closingMsg)
        setMessageSeq(n => n + 1)
        tts.speak(closingMsg)
        setTimeout(() => navigate(`/interview/${interviewId}/report`), 5000)
        break
      }

      case 'error': {
        setProcessingState(false)
        tts.stopThinking()
        const hadStream = Boolean(ttsStreamRef.current)
        if (hadStream) cancelStreamingSpeech()
        console.error('WS Error:', payload.message)
        toast.error(payload.message || 'An error occurred')
        // A failed evaluation on a streamed follow-up would otherwise leave the
        // microphone closed with no way to retry by voice.
        if (hadStream) stt.start()
        break
      }
    }
  // currentQ intentionally NOT in deps — we use currentQRef to avoid stale closures
  }, [tts, stt, sendMessage, navigate, interviewId, stopElaborateReminder, cancelStreamingSpeech])

  // ── Init ──────────────────────────────────────────────────────────
  useEffect(() => {
    const init = async () => {
      try {
        const res = await getInterview(interviewId)
        const iv = res.data.data
        if (['completed', 'auto_submitted'].includes(iv.status)) {
          navigate(`/interview/${interviewId}/report`)
          return
        }
        setInterview(iv)
        // Stay on 'check' phase — PreInterviewCheck.onComplete calls startCamera + setPhase('countdown')
      } catch {
        toast.error('Interview not found')
        navigate('/dashboard')
      }
    }
    init()

    return () => {
      intentionalCloseRef.current = true
      wsRef.current?.close(1000)
      timerRef.current && clearInterval(timerRef.current)
      ttsStreamRef.current?.abort()
      ttsStreamRef.current = null
      sttRef.current?.stop()
      ttsRef.current?.stop()
      proctoring.stopCamera()
    }
  }, [interviewId, proctoring.stopCamera])

  // ── Camera follows the active phase ────────────────────────────────
  useEffect(() => {
    if (phase === 'active') proctoring.startCamera()
    else proctoring.stopCamera()
  }, [phase, proctoring.startCamera, proctoring.stopCamera])

  // ── Auto-scroll transcript on new messages ─────────────────────────
  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [transcript])

  // ── Start after countdown ──────────────────────────────────────────
  const handleCountdownComplete = useCallback(() => {
    // Warm the voice engine while the room connects so the greeting starts
    // immediately instead of paying the first-utterance startup cost.
    ttsRef.current?.prime()
    connectWS()

    // Start total timer
    timerRef.current = setInterval(() => {
      setTimer(p => p + 1)
    }, 1000)
  }, [connectWS, proctoring])

  // ── Answer submission ──────────────────────────────────────────────

  const handleSubmitAnswer = useCallback((text = null, isAuto = false) => {
    const finalAnswer = (text || stt.stop() || userAnswer || '').trim()
    if (!finalAnswer && !code.trim()) {
      if (!isAuto) toast('Please provide an answer before submitting', { icon: 'ℹ️' })
      return
    }

    if (isAuto) {
      if (showCode) {
        // In coding round — only auto-submit if candidate said a completion/tool command.
        // Regular silence while typing code should NOT interrupt.
        const isDoneOrCommand = /(repeat|again|hint|clue|clarify|skip|done|finished|ready to submit|submitted)/i.test(finalAnswer)
        if (!isDoneOrCommand) {
          return  // candidate is still coding — keep mic on
        }
      } else {
        const words = finalAnswer.split(/\s+/).filter(Boolean).length
        const isConversational = /(repeat|again|hint|clue|clarify|skip)/i.test(finalAnswer)
        // Require at least 25 words OR a conversational command to auto-submit
        if (words < 25 && !isConversational) {
          toast(`Please elaborate more (${words}/25 words) to auto-submit, or click Submit Answer.`, {
            id: 'min-words-toast',
            icon: '🎙️',
            duration: 4000,
          })
          return  // too short — keep listening!
        }
      }
      toast.success('Silence detected — submitting answer...', { icon: '🚀', duration: 2500 })
    }

    // Real submission — stop listening and clear any pending reminder loop
    stt.stop()
    stt.reset()
    setUserAnswer('')
    setShortFeedback(null)
    stopElaborateReminder()

    setTranscript(p => [...p, { role: 'user', content: showCode ? `${finalAnswer}\n\n[Code]:\n${code}` : finalAnswer }])

    sendMessage('SUBMIT_ANSWER', {
      userAnswer: finalAnswer || userAnswer || '',
      code: showCode ? code : null,
    })
  }, [stt, userAnswer, code, showCode, sendMessage, stopElaborateReminder])

  handleSubmitAnswerRef.current = handleSubmitAnswer


  const handleSkip = useCallback(() => {
    if (processingState) return
    setProcessingState(true)
    streamInterruptedRef.current = true
    ttsStreamRef.current?.abort()
    ttsStreamRef.current = null
    stt.stop()
    stt.reset()
    setUserAnswer('')
    tts.stop()
    toast('Skipping question (Score: 0)...', { icon: '⏭️' })
    sendMessage('SKIP_QUESTION', {})
  }, [processingState, stt, tts, sendMessage])

  const handleRepeat = useCallback(() => {
    streamInterruptedRef.current = true
    ttsStreamRef.current?.abort()
    ttsStreamRef.current = null
    stt.stop()
    tts.stop()
    sendMessage('REPEAT_QUESTION', {})
  }, [stt, tts, sendMessage])

  const handleRequestHint = useCallback(() => {
    if (processingState) return
    streamInterruptedRef.current = true
    ttsStreamRef.current?.abort()
    ttsStreamRef.current = null
    toast('Requesting hint...', { icon: '💡' })
    sendMessage('REQUEST_HINT', { code: showCode ? code : '' })
  }, [processingState, showCode, code, sendMessage])

  const dismissFeedback = useCallback(() => setShortFeedback(null), [])

  // ── Timer display ─────────────────────────────────────────────────
  const fmtTime = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`

  const faceMeta = FACE_STATUS_META[proctoring.faceStatus] || FACE_STATUS_META.checking
  const faceTone = FACE_TONE_STYLES[faceMeta.tone] || FACE_TONE_STYLES.neutral
  const FaceIcon = FACE_STATUS_ICONS[proctoring.faceStatus] || ScanFace

  // ── Render ──────────────────────────────────────────────────────────
  if (phase === 'check') {
    return (
      <PreInterviewCheck
        onComplete={() => {
          setPhase('countdown')
        }}
      />
    )
  }

  if (phase === 'loading') return (
    <div className="grid min-h-dvh place-items-center bg-canvas">
      <Spinner size="lg" />
      <span className="sr-only" role="status">Loading your interview room</span>
    </div>
  )

  if (phase === 'countdown') return <Countdown onComplete={handleCountdownComplete} />

  if (phase === 'complete') return (
    <div className="grid min-h-dvh place-items-center bg-canvas px-6 text-ink">
      <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} className="w-full max-w-md text-center">
        {completionReason ? (
          <ShieldAlert className="mx-auto mb-4 h-14 w-14 text-warning-500" aria-hidden />
        ) : (
          <CheckCircle2 className="mx-auto mb-4 h-14 w-14 text-success-500" aria-hidden />
        )}
        <h1 className="t-h2">{completionReason ? 'Interview submitted' : 'Interview complete'}</h1>
        <p className="t-body mt-2 text-muted">
          {completionReason || 'Scoring your answers and building the report…'}
        </p>
        <Spinner className="mx-auto mt-5" />
        <Button
          variant="secondary"
          size="md"
          className="mt-5"
          onClick={() => navigate(`/interview/${interviewId}/report`)}
        >
          View report
        </Button>
      </motion.div>
    </div>
  )

  if (connectionLost) return (
    <div className="grid min-h-dvh place-items-center bg-canvas px-6 text-ink">
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="w-full max-w-md text-center">
        <span className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-danger-bg text-danger-500" aria-hidden>
          <WifiOff className="h-7 w-7" />
        </span>
        <h1 className="t-h2">Connection lost</h1>
        <p className="t-body mt-2 text-muted">
          The proctored session was interrupted. Without a connection, your interview is submitted
          automatically after 10 seconds.
        </p>
        <Button
          size="md"
          className="mt-5"
          onClick={() => navigate(`/interview/${interviewId}/report`)}
        >
          View report
        </Button>
      </motion.div>
    </div>
  )

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-canvas text-ink">
      {/* ── Top bar ─────────────────────────────────────────────────── */}
      <header className="flex-shrink-0 border-b border-hairline bg-surface px-3 py-2.5 sm:px-4">
        <div className="flex items-center justify-between gap-3">
          {/* Progress */}
          <div className="flex min-w-0 items-center gap-3">
            <div className="hidden items-center gap-1 sm:flex" aria-hidden>
              {Array.from({ length: totalQs }).map((_, i) => (
                <span key={i} className={`h-1.5 rounded-full transition-all duration-slow ease-out ${
                  i < qIndex ? 'w-4 bg-success-500' :
                  i === qIndex ? 'w-6 bg-accent' :
                  'w-4 bg-hairline-strong'
                }`} />
              ))}
            </div>
            <p className="num shrink-0 text-xs font-medium text-muted">
              Q{qIndex + 1}<span className="text-faint">/{totalQs}</span>
            </p>
            <progress
              className="h-1 w-16 shrink-0 accent-accent sm:hidden"
              value={qIndex}
              max={Math.max(totalQs - 1, 1)}
              aria-label={`Question ${qIndex + 1} of ${totalQs}`}
            />
          </div>

          {/* Status chips */}
          <div className="hidden items-center gap-1.5 md:flex">
            <Badge color="success">On-device voice AI</Badge>
            {(currentQ?.topic === 'Self Introduction' || currentQ?.questionId === 'q_intro') && (
              <Badge color="accent">Warm-up</Badge>
            )}
            {currentQ?.questionType === 'code' && (
              <Badge color="ai"><Code2 className="h-3 w-3" aria-hidden />Code round</Badge>
            )}
            {isFollowup && <Badge color="warning">Follow-up</Badge>}
            {pacingInfo?.urgency === 'tight' && (
              <Badge color="warning" className="num">{pacingInfo.minsPerRemainingQ}m/Q left</Badge>
            )}
            {pacingInfo?.urgency === 'critical' && <Badge color="danger">Final stretch</Badge>}
          </div>

          {/* Right — stats */}
          <div className="flex shrink-0 items-center gap-2">
            <ViolationBadge count={violationCount} max={maxViolations} />
            <p className="num flex items-center gap-1.5 rounded-md border border-hairline bg-inset px-2 py-1 text-xs font-medium text-muted">
              <Clock className="h-3.5 w-3.5 text-faint" aria-hidden />
              <span className="tabular-nums">{fmtTime(timer)}</span>
              <span className="sr-only">elapsed</span>
            </p>
            <IconButton
              className="lg:hidden"
              label={railOpen ? 'Close camera and transcript panel' : 'Open camera and transcript panel'}
              onClick={() => setRailOpen(p => !p)}
            >
              {railOpen ? <X className="h-4 w-4" aria-hidden /> : <PanelRight className="h-4 w-4" aria-hidden />}
            </IconButton>
          </div>
        </div>
      </header>

      {/* ── Fullscreen guard ────────────────────────────────────────── */}
      {!proctoring.isFullscreen && (
        <div className="flex flex-shrink-0 flex-wrap items-center justify-between gap-2 border-b border-warning-500/30 bg-warning-bg px-3 py-2 sm:px-4">
          <p className="flex items-center gap-2 text-xs font-medium text-warning-500">
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden />
            Fullscreen was exited — re-enter it to keep the session fully proctored.
          </p>
          <Button
            variant="secondary"
            size="xs"
            onClick={proctoring.enterFullscreen}
            icon={<Maximize2 className="h-3.5 w-3.5" aria-hidden />}
          >
            Re-enter fullscreen
          </Button>
        </div>
      )}

      {/* ── Main content ────────────────────────────────────────────── */}
      <div className="flex min-h-0 flex-1 overflow-hidden bg-canvas-inset">

        {/* ── Left: question, answer, controls ──────────────────────── */}
        <div className={`flex min-h-0 flex-1 flex-col gap-3 p-3 sm:p-4 ${showCode ? 'overflow-y-auto' : 'overflow-hidden'}`}>

          {/* AI message */}
          <motion.div
            key={messageSeq}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: prefersReducedMotion() ? 0 : 0.25, ease: 'easeOut' }}
            className="card flex-shrink-0 p-4 sm:p-5"
            aria-live="polite"
          >
            <div className="flex items-start gap-3 sm:gap-4">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-ai/25 bg-ai-soft text-ai" aria-hidden>
                <Radio className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="mb-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1">
                  <span className="text-sm font-semibold text-ink">AI interviewer</span>
                  {isFollowup && (
                    <Badge color={pacingInfo?.urgency === 'tight' || pacingInfo?.urgency === 'critical' ? 'warning' : 'default'}>
                      {pacingInfo?.urgency === 'tight' || pacingInfo?.urgency === 'critical' ? 'Quick follow-up' : 'Follow-up'}
                    </Badge>
                  )}
                  {processingState && (
                    <span className="flex items-center gap-1.5 text-xs font-medium text-muted">
                      <VoiceWave thinking size="sm" /> Evaluating
                    </span>
                  )}
                  {tts.speaking && !processingState && (
                    <span className="flex items-center gap-1.5 text-xs font-medium text-ai">
                      <VoiceWave speaking size="sm" /> Speaking
                    </span>
                  )}
                  {stt.listening && !tts.speaking && !processingState && (
                    <span className="flex items-center gap-1.5 text-xs font-semibold text-danger-500">
                      <span className="status-dot status-dot-off animate-pulse" aria-hidden /> Recording
                    </span>
                  )}
                </div>
                <p className="text-[0.9375rem] font-medium leading-relaxed text-ink">
                  {processingState
                    ? <span className="italic text-subtle">Evaluating your answer…</span>
                    : (aiMessage || <span className="italic text-subtle">Preparing the next question…</span>)}
                </p>
                {tts.speaking && !processingState && (
                  <p className="mt-2 text-2xs text-faint">
                    You can start speaking at any time — the interviewer will stop and listen.
                  </p>
                )}
                {currentQ && !processingState && (
                  <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-hairline pt-3">
                    <span className="chip">{currentQ.questionType?.replace('_', ' ')}</span>
                    <span className="chip capitalize">{currentQ.difficulty}</span>
                    {currentQ.topic && <span className="chip border-ai/25 bg-ai-soft text-ai">{currentQ.topic}</span>}
                    {lastScore != null && (
                      <span className="ml-auto flex items-center gap-1.5 text-2xs text-subtle">
                        Previous answer <ScorePill score={lastScore} />
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>
          </motion.div>

          {/* Code editor with integrated question prompt & robust typing */}
          <AnimatePresence>
            {showCode && (
              <motion.div
                initial={{ opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.98 }}
                className="flex-shrink-0"
              >
                <CodeEditor
                  value={code}
                  onChange={setCode}
                  question={currentQ}
                  questionText={currentQ?.question || aiMessage}
                  onClose={() => setShowCode(false)}
                />
              </motion.div>
            )}
          </AnimatePresence>

          {/* ── Live voice + accumulated answer ───────────────────────── */}
          <div className={`min-h-0 flex-1 overflow-hidden ${showCode ? 'flex flex-col gap-2' : 'grid grid-rows-2 gap-3'}`}>

            {/* Live STT */}
            <section className={`card flex min-h-0 flex-col overflow-hidden ${showCode ? 'max-h-24' : ''}`} aria-label="Live voice text">
              <div className="flex flex-shrink-0 items-center justify-between gap-2 border-b border-hairline bg-inset px-3 py-2">
                <p className="flex items-center gap-1.5 text-2xs font-semibold text-subtle">
                  <Mic className="h-3.5 w-3.5" aria-hidden /> Live voice text
                </p>
                {stt.listening && (
                  <span className="flex items-center gap-1.5 text-2xs font-semibold text-danger-500">
                    <span className="status-dot status-dot-off animate-pulse" aria-hidden /> Live
                  </span>
                )}
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto p-3">
                {stt.interimText ? (
                  <p className="text-sm italic leading-relaxed text-muted">{stt.interimText}</p>
                ) : stt.listening ? (
                  <p className="text-xs italic text-faint">Listening — speak your thought process while you code.</p>
                ) : (
                  <p className="text-xs italic text-faint">Press “Start speaking” to record your answer by voice.</p>
                )}
              </div>
            </section>

            {/* Accumulated answer */}
            <section className="card flex min-h-0 flex-1 flex-col overflow-hidden" aria-label="Your answer">
              <div className="flex flex-shrink-0 items-center justify-between gap-2 border-b border-hairline bg-inset px-3 py-2">
                <p className="flex items-center gap-1.5 text-2xs font-semibold text-subtle">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> Your answer so far
                </p>
                {(stt.transcript || userAnswer) && (() => {
                  const words = (stt.transcript || userAnswer).trim().split(/\s+/).filter(Boolean).length
                  const ready = words >= 25
                  return (
                    <span className={`num text-2xs font-semibold ${ready ? 'text-success-500' : 'text-subtle'}`}>
                      {words}/25 words{ready ? ' · ready' : ''}
                    </span>
                  )
                })()}
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto p-3">
                {stt.transcript || userAnswer ? (
                  <p className="whitespace-pre-wrap text-sm font-medium leading-relaxed text-ink">
                    {stt.transcript || userAnswer}
                  </p>
                ) : (
                  <p className="text-xs italic text-faint">Your spoken explanation and typed notes build up here.</p>
                )}
              </div>
              <textarea
                aria-label="Add typed notes to your answer"
                placeholder="Or type additional notes…"
                value={userAnswer}
                onChange={e => setUserAnswer(e.target.value)}
                className="flex-shrink-0 resize-none border-t border-hairline bg-transparent px-3 py-2 text-xs font-medium text-ink outline-none placeholder:text-faint focus:bg-accent-soft/30"
                rows={showCode ? 1 : 2}
              />
            </section>

          </div>

          {/* Live feedback */}
          <AnimatePresence>
            {shortFeedback && (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 4 }}
                transition={{ duration: prefersReducedMotion() ? 0 : 0.22 }}
                className="card flex-shrink-0 border-ai/25 p-4"
                role="status"
              >
                <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                    <Sparkles className="h-3.5 w-3.5 text-ai" aria-hidden /> Immediate feedback
                  </p>
                  <div className="flex items-center gap-2">
                    <ScorePill score={shortFeedback.score} />
                    <Button variant="ghost" size="xs" onClick={dismissFeedback}>Dismiss</Button>
                  </div>
                </div>
                <ul className="space-y-1.5">
                  <li className="flex items-start gap-2 text-sm text-muted">
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success-500" aria-hidden />
                    <span>{shortFeedback.shortFeedback}</span>
                  </li>
                  <li className="flex items-start gap-2 text-sm text-muted">
                    <X className="mt-0.5 h-3.5 w-3.5 shrink-0 text-danger-500" aria-hidden />
                    <span>{shortFeedback.brutalFeedback}</span>
                  </li>
                </ul>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Controls */}
          <div className="flex flex-shrink-0 flex-wrap items-center gap-2">
            <Button
              variant={stt.listening ? 'danger' : 'secondary'}
              size="md"
              onClick={() => {
                if (stt.listening) {
                  stt.stop()
                  return
                }
                if (tts.speaking) {
                  tts.interrupt()
                  toast('Mic is live — go ahead.', { id: 'mic-interrupt', duration: 2500 })
                }
                stt.start()
              }}
              disabled={processingState}
              icon={stt.listening ? <MicOff className="h-4 w-4" aria-hidden /> : <Mic className="h-4 w-4" aria-hidden />}
            >
              {stt.listening ? 'Stop recording' : tts.speaking ? 'Answer now' : 'Start speaking'}
            </Button>

            <Button variant="ghost" size="md" onClick={handleRepeat} disabled={processingState}
              icon={<RotateCcw className="h-4 w-4" aria-hidden />}>
              Repeat
            </Button>

            <Button variant="ghost" size="md" onClick={handleRequestHint} disabled={processingState}
              title="Ask the interviewer for a hint"
              icon={<Lightbulb className="h-4 w-4" aria-hidden />}>
              Hint
            </Button>

            <Button
              variant={showCode ? 'secondary' : 'ghost'}
              size="md"
              onClick={() => setShowCode(p => !p)}
              disabled={processingState}
              className={showCode ? 'text-accent ring-1 ring-accent/30' : ''}
              icon={<Code2 className="h-4 w-4" aria-hidden />}
            >
              {showCode ? 'Hide editor' : 'Code editor'}
            </Button>

            <div className="ml-auto flex items-center gap-2 max-sm:w-full">
              <Button variant="ghost" size="md" onClick={handleSkip} disabled={processingState}
                title="Skip this question — it scores zero"
                className="max-sm:flex-1"
                icon={<SkipForward className="h-4 w-4" aria-hidden />}>
                Skip
              </Button>

              <Button
                size="md"
                onClick={() => handleSubmitAnswer()}
                disabled={processingState || tts.speaking}
                className="max-sm:flex-1"
                icon={<Send className="h-4 w-4" aria-hidden />}
              >
                {showCode ? 'Submit code & answer' : 'Submit answer'}
              </Button>
            </div>
          </div>
        </div>

        {/* ── Right rail: camera, voice state, transcript ───────────── */}
        <aside
          aria-label="Camera and transcript"
          className={`${railOpen ? 'fixed inset-x-0 bottom-0 z-40 flex max-h-[72vh] overflow-y-auto rounded-t-2xl border-t border-hairline bg-surface p-3 shadow-4' : 'hidden'} min-h-0 flex-col gap-3 lg:static lg:z-auto lg:flex lg:max-h-none lg:w-72 lg:flex-shrink-0 lg:overflow-hidden lg:rounded-none lg:border-l lg:border-t-0 lg:bg-canvas-inset lg:p-4 lg:shadow-none xl:w-80`}
        >
          <button
            onClick={() => setRailOpen(false)}
            className="btn btn-ghost btn-sm w-full justify-between lg:hidden"
          >
            <span className="text-xs font-semibold">Camera &amp; transcript</span>
            <X className="h-4 w-4" aria-hidden />
          </button>

          {/* Webcam + live face proctoring */}
          <div className="flex-shrink-0">
            <div className="relative">
              <div className="aspect-video overflow-hidden rounded-lg border border-hairline bg-canvas-inset">
                <video ref={proctoring.videoRef} autoPlay muted playsInline className="h-full w-full object-cover" aria-label="Your camera preview" />
                {!proctoring.cameraReady && (
                  <div className="absolute inset-0 grid place-items-center bg-canvas-inset">
                    <div className="px-3 text-center">
                      <Camera className="mx-auto mb-1.5 h-5 w-5 text-faint" aria-hidden />
                      <p className="text-2xs font-medium text-subtle">
                        {proctoring.cameraError || 'Starting camera…'}
                      </p>
                    </div>
                  </div>
                )}
                <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-md border border-white/15 bg-black/55 px-1.5 py-0.5 text-[10px] font-semibold text-white backdrop-blur">
                  <ShieldCheck className="h-3 w-3" aria-hidden /> Proctored
                </span>
              </div>
              <span
                className={`absolute right-2 top-2 h-2.5 w-2.5 rounded-full ring-2 ring-surface ${
                  proctoring.faceStatus === 'ok'
                    ? 'bg-success-500'
                    : ['no_face', 'multiple_faces', 'camera_off'].includes(proctoring.faceStatus)
                      ? 'animate-pulse bg-danger-500'
                      : 'animate-pulse bg-warning-500'
                }`}
                aria-hidden
              />
            </div>

            <div className={`mt-2 flex items-start gap-2 rounded-lg border p-2.5 ${faceTone.wrap}`} role="status" aria-live="polite">
              <FaceIcon className={`mt-0.5 h-4 w-4 shrink-0 ${faceTone.text}`} aria-hidden />
              <div className="min-w-0 flex-1">
                <p className={`text-xs font-semibold ${faceTone.text}`}>
                  {proctoring.cameraReady ? faceMeta.label : 'Camera off'}
                </p>
                <p className="mt-0.5 text-2xs leading-relaxed text-subtle">
                  {proctoring.cameraReady
                    ? faceMeta.hint
                    : (proctoring.cameraError || 'Starting camera…')}
                </p>
                {proctoring.cameraReady && !proctoring.faceEngineReady && (
                  <p className="mt-1 text-2xs text-faint">Face model loading…</p>
                )}
              </div>
              {!proctoring.cameraReady && (
                <Button
                  variant="ghost"
                  size="xs"
                  className="shrink-0"
                  onClick={proctoring.startCamera}
                  icon={<RefreshCw className="h-3 w-3" aria-hidden />}
                >
                  Retry
                </Button>
              )}
            </div>
          </div>

          {/* Voice state */}
          <div className="flex flex-shrink-0 items-center gap-3 rounded-lg border border-hairline bg-surface p-3">
            <VoiceWave active={stt.listening} speaking={tts.speaking} thinking={processingState} size="md" />
            <p className="text-xs font-medium text-muted">
              {processingState ? 'Evaluating' : tts.speaking ? 'AI speaking' : stt.listening ? 'Listening' : 'Microphone off'}
            </p>
          </div>

          {/* Proctoring alert */}
          {violationCount > 0 && (
            <div className="flex flex-shrink-0 items-center gap-2 rounded-lg border border-warning-500/30 bg-warning-bg p-3">
              <AlertTriangle className="h-4 w-4 shrink-0 text-warning-500" aria-hidden />
              <p className="num text-xs font-medium text-warning-500">
                {violationCount} of {maxViolations} proctoring flags used
              </p>
            </div>
          )}

          {/* Interview metadata */}
          {interview && (
            <dl className="flex flex-shrink-0 flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border border-hairline bg-surface p-3 text-xs">
              <dt className="sr-only">Role</dt>
              <dd className="font-medium text-ink">{interview.role}</dd>
              <span className="text-faint" aria-hidden>·</span>
              <dt className="sr-only">Type</dt>
              <dd className="text-subtle">{interview.interviewType?.replace('_', ' ')}</dd>
            </dl>
          )}

          {/* Transcript */}
          <section className="card flex min-h-40 flex-1 flex-col overflow-hidden lg:min-h-0">
            <header className="flex flex-shrink-0 items-center gap-1.5 border-b border-hairline bg-inset px-3 py-2 text-2xs font-semibold text-subtle">
              <ScrollText className="h-3.5 w-3.5" aria-hidden /> Full transcript
            </header>
            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
              {transcript.length === 0 && (
                <p className="pt-2 text-center text-xs text-faint">Everything said in this session lands here.</p>
              )}
              {transcript.map((msg, i) => (
                <div key={i} className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}>
                  <span className="mb-1 text-3xs font-medium text-faint">{msg.role === 'user' ? 'You' : 'Interviewer'}</span>
                  <p className={`max-w-[95%] whitespace-pre-wrap rounded-lg px-3 py-2 text-[0.8125rem] leading-relaxed ${
                    msg.role === 'user'
                      ? 'border border-accent/20 bg-accent-soft/60 text-ink'
                      : 'border border-hairline bg-inset text-muted'
                  }`}>
                    {msg.content}
                  </p>
                </div>
              ))}
              <div ref={transcriptEndRef} />
            </div>
          </section>

        </aside>
      </div>

      <FocusLossOverlay loss={proctoring.focusLoss} />
    </div>
  )
}
