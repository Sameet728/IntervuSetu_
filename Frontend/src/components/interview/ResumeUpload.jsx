import { useRef, useState } from 'react'
import {
  Upload, FileText, X, Loader2, AlertCircle, CheckCircle2,
  ScanText, User, Mail, CalendarDays, GraduationCap,
} from 'lucide-react'
import { Button } from '../ui/index'
import { extractResume } from '../../api/interviewAPI'

const ACCEPT = '.pdf,.docx,.txt,.md,.png,.jpg,.jpeg,.bmp'
const MAX_BYTES = 8 * 1024 * 1024
const ALLOWED = /\.(pdf|docx|txt|md|png|jpe?g|bmp)$/i

const METHOD_LABEL = {
  'pdf-text': 'PDF text',
  'pdf-ocr': 'PDF OCR',
  'docx-text': 'DOCX',
  'plain-text': 'Text',
  'image-ocr': 'Image OCR',
}

function initials(name = '') {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase()
}

export default function ResumeUpload({ value, onChange, disabled = false }) {
  const inputRef = useRef(null)
  const [uploading, setUploading] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [error, setError] = useState('')

  const pickFile = () => {
    if (uploading || disabled) return
    inputRef.current?.click()
  }

  const handleFile = async (file) => {
    if (!file) return
    if (!ALLOWED.test(file.name)) {
      setError('Upload a PDF, DOCX, TXT, MD, PNG, JPG or BMP file.')
      return
    }
    if (file.size > MAX_BYTES) {
      setError('That file is larger than 8 MB. Try a smaller file.')
      return
    }

    setError('')
    setUploading(true)
    try {
      const res = await extractResume(file)
      const data = res.data?.data
      if (!data?.profile) throw new Error('No profile could be read from this file.')
      onChange({ ...data, fileName: file.name })
    } catch (err) {
      setError(
        err.response?.data?.message ||
        err.message ||
        'Could not read this file. Try a text-based PDF or a clear image.'
      )
    } finally {
      setUploading(false)
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  const onDrop = (event) => {
    event.preventDefault()
    setDragging(false)
    if (uploading || disabled) return
    handleFile(event.dataTransfer?.files?.[0])
  }

  const remove = () => {
    setError('')
    onChange(null)
  }

  const profile = value?.profile
  const meta = value?.meta

  return (
    <div className="space-y-3">
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPT}
        className="sr-only"
        tabIndex={-1}
        onChange={(e) => handleFile(e.target.files?.[0])}
        aria-hidden
      />

      {value ? (
        <div className="rounded-xl border border-hairline bg-inset p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-start gap-3">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-accent-soft text-sm font-semibold text-accent">
                {initials(profile?.name) || <User className="h-5 w-5" aria-hidden />}
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-ink">
                  {profile?.name || 'Resume parsed'}
                </p>
                <p className="truncate text-2xs text-subtle">
                  {[profile?.headline || profile?.role, profile?.yearsExperience != null && `${profile.yearsExperience} yrs`]
                    .filter(Boolean)
                    .join(' · ') || value.fileName}
                </p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              {meta?.method && (
                <span className="badge badge-success gap-1">
                  {meta.ocrUsed ? <ScanText className="h-3 w-3" aria-hidden /> : <CheckCircle2 className="h-3 w-3" aria-hidden />}
                  {METHOD_LABEL[meta.method] || 'Parsed'}
                </span>
              )}
              <button
                type="button"
                onClick={remove}
                disabled={disabled}
                aria-label="Remove resume"
                className="grid h-7 w-7 place-items-center rounded-lg text-subtle transition-colors hover:bg-canvas hover:text-ink disabled:opacity-50"
              >
                <X className="h-4 w-4" aria-hidden />
              </button>
            </div>
          </div>

          {(profile?.role || profile?.yearsExperience != null || profile?.email) && (
            <dl className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 border-t border-hairline pt-3 text-2xs text-subtle">
              {profile?.role && (
                <div className="inline-flex items-center gap-1.5">
                  <User className="h-3 w-3 text-faint" aria-hidden />
                  <dt className="sr-only">Role</dt>
                  <dd className="text-muted">{profile.role}</dd>
                </div>
              )}
              {profile?.yearsExperience != null && (
                <div className="inline-flex items-center gap-1.5">
                  <CalendarDays className="h-3 w-3 text-faint" aria-hidden />
                  <dt className="sr-only">Experience</dt>
                  <dd className="num text-muted">{profile.yearsExperience} yrs</dd>
                </div>
              )}
              {profile?.email && (
                <div className="inline-flex min-w-0 items-center gap-1.5">
                  <Mail className="h-3 w-3 shrink-0 text-faint" aria-hidden />
                  <dt className="sr-only">Email</dt>
                  <dd className="truncate text-muted">{profile.email}</dd>
                </div>
              )}
            </dl>
          )}

          {profile?.skills?.length > 0 && (
            <ul className="mt-3 flex flex-wrap gap-1.5">
              {profile.skills.slice(0, 12).map((skill) => (
                <li key={skill} className="chip text-2xs">{skill}</li>
              ))}
              {profile.skills.length > 12 && (
                <li className="chip text-2xs text-subtle">+{profile.skills.length - 12} more</li>
              )}
            </ul>
          )}

          {profile?.education?.length > 0 && (
            <p className="mt-2.5 flex items-start gap-1.5 text-2xs text-subtle">
              <GraduationCap className="mt-0.5 h-3 w-3 shrink-0 text-faint" aria-hidden />
              <span className="line-clamp-2">{profile.education[0]}</span>
            </p>
          )}

          {meta?.warning && (
            <p className="mt-2.5 flex items-start gap-1.5 rounded-lg border border-warning-500/25 bg-warning-bg px-2.5 py-2 text-2xs text-warning-500">
              <AlertCircle className="mt-0.5 h-3 w-3 shrink-0" aria-hidden />
              <span>{meta.warning}</span>
            </p>
          )}

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-hairline pt-3">
            <p className="text-2xs text-subtle">
              {value.fileName}
              {meta?.characters ? ` · ${meta.characters.toLocaleString()} characters read` : ''}
            </p>
            <Button type="button" variant="ghost" size="sm" onClick={pickFile} disabled={disabled || uploading}>
              Replace file
            </Button>
          </div>
        </div>
      ) : (
        <div
          role="button"
          tabIndex={disabled ? -1 : 0}
          aria-label="Upload your resume"
          aria-disabled={disabled || uploading}
          onClick={pickFile}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pickFile() }
          }}
          onDragOver={(e) => { e.preventDefault(); if (!disabled && !uploading) setDragging(true) }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed px-5 py-8 text-center transition-colors duration-fast ${
            dragging
              ? 'border-accent/60 bg-accent-soft/40'
              : 'border-hairline-strong bg-inset hover:border-accent/40 hover:bg-canvas/60'
          } ${disabled || uploading ? 'pointer-events-none opacity-70' : ''}`}
        >
          <span className="grid h-11 w-11 place-items-center rounded-xl bg-accent-soft text-accent">
            {uploading ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <Upload className="h-5 w-5" aria-hidden />}
          </span>
          <p className="mt-3 text-sm font-semibold text-ink" aria-live="polite">
            {uploading ? 'Reading your CV…' : dragging ? 'Drop the file here' : 'Upload your CV'}
          </p>
          <p className="mt-1 max-w-sm text-2xs leading-relaxed text-subtle">
            {uploading
              ? 'Extracting text, then parsing with the on-device model. Scanned files can take up to a minute.'
              : 'PDF, DOCX, TXT, MD or a clear image. Text extraction and local AI parsing fill in your role, level and stack.'}
          </p>
          {!uploading && (
            <span className="mt-3 inline-flex items-center gap-1.5 text-2xs font-medium text-accent">
              <FileText className="h-3.5 w-3.5" aria-hidden />
              Choose a file or drag it in
            </span>
          )}
        </div>
      )}

      {error && (
        <p role="alert" className="flex items-start gap-1.5 rounded-lg border border-danger-500/25 bg-danger-bg px-3 py-2.5 text-2xs text-danger-500">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
          <span>{error}</span>
        </p>
      )}

      <p className="text-2xs text-subtle">
        Optional. Files are read on your own server for this session and are not stored as attachments.
      </p>
    </div>
  )
}
