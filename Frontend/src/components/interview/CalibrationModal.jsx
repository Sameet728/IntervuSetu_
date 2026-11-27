import { useEffect, useMemo, useState } from 'react'
import { Sparkles, Check, PencilLine } from 'lucide-react'
import { Button, Modal } from '../ui/index'

function initialState(questions = []) {
  return Object.fromEntries(
    questions.map((q) => [q.id, { option: '', custom: '' }])
  )
}

export default function CalibrationModal({ open, onClose, onSkip, questions = [], onConfirm, loading = false }) {
  const [answers, setAnswers] = useState(() => initialState(questions))

  useEffect(() => {
    if (open) setAnswers(initialState(questions))
  }, [open, questions])

  const answeredCount = useMemo(
    () => questions.filter((q) => (answers[q.id]?.option || answers[q.id]?.custom?.trim())).length,
    [questions, answers]
  )
  const complete = questions.length > 0 && answeredCount === questions.length

  const choose = (id, option) => {
    setAnswers((prev) => ({ ...prev, [id]: { option, custom: '' } }))
  }

  const writeCustom = (id, custom) => {
    setAnswers((prev) => ({ ...prev, [id]: { option: '', custom } }))
  }

  const confirm = () => {
    const payload = questions.map((q) => ({
      question: q.question,
      answer: (answers[q.id]?.custom?.trim() || answers[q.id]?.option || '').slice(0, 300),
    }))
    onConfirm(payload)
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="A few quick answers first"
      description="The interviewer uses these to aim the round. Pick an option or write a one-liner — or skip."
      size="lg"
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={onSkip} disabled={loading}>
            Skip & generate
          </Button>
          <Button variant="primary" onClick={confirm} loading={loading} disabled={!complete || loading}>
            {loading ? 'Generating…' : 'Start interview'}
          </Button>
        </>
      }
    >
      <div className="mb-4 flex items-center gap-3 rounded-xl border border-hairline bg-inset px-3.5 py-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-ai-soft text-ai">
          <Sparkles className="h-4 w-4" aria-hidden />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-medium text-ink">Calibration</p>
          <p className="num text-2xs text-subtle">
            {answeredCount} of {questions.length} answered
          </p>
        </div>
        <div className="ml-auto h-1.5 w-24 overflow-hidden rounded-full bg-canvas" aria-hidden>
          <span
            className="block h-full rounded-full bg-ai transition-[width] duration-normal"
            style={{ width: `${questions.length ? (answeredCount / questions.length) * 100 : 0}%` }}
          />
        </div>
      </div>

      <div className="space-y-4">
        {questions.map((q, index) => {
          const state = answers[q.id] || { option: '', custom: '' }
          return (
            <fieldset key={q.id} className="rounded-xl border border-hairline bg-surface p-4">
              <legend className="flex items-start gap-2.5 px-1">
                <span className="num mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full border border-hairline bg-inset text-2xs font-semibold text-subtle">
                  {index + 1}
                </span>
                <span className="text-sm font-semibold text-ink">{q.question}</span>
              </legend>

              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {(q.options || []).map((option) => {
                  const active = state.option === option
                  return (
                    <button
                      key={option}
                      type="button"
                      aria-pressed={active}
                      onClick={() => choose(q.id, option)}
                      className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2.5 text-left text-xs transition-colors duration-fast ${
                        active
                          ? 'border-accent/45 bg-accent-soft/55 font-medium text-ink'
                          : 'border-hairline bg-inset text-muted hover:border-hairline-strong hover:text-ink'
                      }`}
                    >
                      <span>{option}</span>
                      {active && <Check className="h-3.5 w-3.5 shrink-0 text-accent" aria-hidden />}
                    </button>
                  )
                })}
              </div>

              {q.allowCustom !== false && (
                <label className="mt-2.5 flex items-center gap-2 rounded-lg border border-hairline bg-inset px-3 py-2 focus-within:border-accent/45 focus-within:ring-2 focus-within:ring-accent/15">
                  <PencilLine className="h-3.5 w-3.5 shrink-0 text-faint" aria-hidden />
                  <span className="sr-only">Your own answer</span>
                  <input
                    type="text"
                    maxLength={100}
                    value={state.custom}
                    onChange={(e) => writeCustom(q.id, e.target.value)}
                    placeholder={q.placeholder || 'Or write your own one-liner'}
                    className="w-full bg-transparent text-xs text-ink outline-none placeholder:text-faint"
                  />
                  {state.custom && <Check className="h-3.5 w-3.5 shrink-0 text-accent" aria-hidden />}
                </label>
              )}
            </fieldset>
          )
        })}
      </div>
    </Modal>
  )
}
