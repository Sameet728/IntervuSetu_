import { useId } from 'react'
import { Link } from 'react-router-dom'

const MARK_SIZES = {
  xs: 'h-7 w-7',
  sm: 'h-8 w-8',
  md: 'h-10 w-10',
  lg: 'h-12 w-12',
}

const TEXT_SIZES = {
  xs: 'text-sm',
  sm: 'text-[0.95rem]',
  md: 'text-[1.0625rem]',
  lg: 'text-lg',
}

// Distinctive S-Curve intertwining conversation bubble geometry with Setu (bridge) nexus
const S_PATH =
  'M44 20C44 13 38.5 8 31.5 8C24.5 8 19 13 19 20C19 27.5 25 32 32 32.5C39 33 45 37.5 45 45C45 52 39.5 57 32 57C24.5 57 19 52 19 45'

const cx = (...parts) => parts.filter(Boolean).join(' ')

/* Flat mark for lockups: Letter S + Conversation Bubble + AI Bridge nexus.
   Stops resolve from the theme tokens (--mark-a, --mark-b, --mark-c). */
export function BrandMark({ className = MARK_SIZES.sm, inverse = false }) {
  const raw = useId()
  const id = raw.replace(/:/g, '')
  const gradient = `${id}-s`

  return (
    <svg
      viewBox="0 0 64 64"
      className={cx(className, inverse && 'brand-mark-inverse')}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={gradient} x1="16" y1="58" x2="48" y2="6" gradientUnits="userSpaceOnUse">
          <stop style={{ stopColor: 'rgb(var(--mark-a))' }} />
          <stop offset=".5" style={{ stopColor: 'rgb(var(--mark-b))' }} />
          <stop offset="1" style={{ stopColor: 'rgb(var(--mark-c))' }} />
        </linearGradient>
      </defs>
      {/* Upper conversation tail accent */}
      <path
        d="M44 14L49 9"
        stroke={`url(#${gradient})`}
        strokeWidth="3"
        strokeLinecap="round"
        opacity="0.8"
      />
      {/* Primary S curve */}
      <path
        d={S_PATH}
        fill="none"
        stroke={`url(#${gradient})`}
        strokeWidth="8"
        strokeLinecap="round"
      />
      {/* Central AI bridge spark / nexus */}
      <circle
        cx="32"
        cy="32.5"
        r="3"
        fill="rgb(var(--mark-c))"
      />
    </svg>
  )
}

/* Standalone app icon: obsidian plate (#111525), ambient glow, lit conversation S. */
export function BrandIcon({ className = 'h-10 w-10' }) {
  const raw = useId()
  const id = raw.replace(/:/g, '')
  const tile = `${id}-tile`
  const glow = `${id}-glow`
  const gradient = `${id}-s`

  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={tile} x1="8" y1="60" x2="56" y2="2" gradientUnits="userSpaceOnUse">
          <stop stopColor="#111525" />
          <stop offset="1" stopColor="#080910" />
        </linearGradient>
        <radialGradient id={glow} cx="0" cy="0" r="1" gradientTransform="translate(49 9) rotate(130) scale(44)">
          <stop stopColor="#9185F7" stopOpacity=".4" />
          <stop offset="1" stopColor="#9185F7" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={gradient} x1="20" y1="56" x2="45" y2="9" gradientUnits="userSpaceOnUse">
          <stop stopColor="#9185F7" />
          <stop offset=".5" stopColor="#B7A9FF" />
          <stop offset="1" stopColor="#27C99A" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="17" fill={`url(#${tile})`} />
      <rect width="64" height="64" rx="17" fill={`url(#${glow})`} />
      <rect x=".75" y=".75" width="62.5" height="62.5" rx="16.25" fill="none" stroke="#FFFFFF" strokeOpacity=".12" strokeWidth="1.5" />
      <g transform="translate(32 32) scale(.75) translate(-32 -32.5)">
        <path d="M44 14L49 9" stroke={`url(#${gradient})`} strokeWidth="3" strokeLinecap="round" opacity="0.8" />
        <path d={S_PATH} fill="none" stroke={`url(#${gradient})`} strokeWidth="8" strokeLinecap="round" />
        <circle cx="32" cy="32.5" r="3" fill="#27C99A" />
      </g>
    </svg>
  )
}

export default function BrandLogo({
  to,
  size = 'sm',
  badge,
  inverse = false,
  className = '',
  wordmarkClassName = '',
  onClick,
}) {
  const mark = MARK_SIZES[size] || MARK_SIZES.sm
  const text = TEXT_SIZES[size] || TEXT_SIZES.sm

  const content = (
    <>
      <BrandMark
        inverse={inverse}
        className={cx(mark, 'shrink-0 motion-safe:transition-transform motion-safe:duration-200 motion-safe:ease-out motion-safe:group-hover:scale-[1.04]')}
      />
      <span className={cx('whitespace-nowrap font-display font-semibold tracking-[-0.035em]', text, inverse ? 'text-white' : 'text-ink', wordmarkClassName)}>
        IntervuSetu
      </span>
      {badge && (
        <span
          className={cx(
            'ml-0.5 shrink-0 rounded-full border px-2 py-0.5 text-[0.625rem] font-semibold uppercase tracking-[0.12em]',
            inverse
              ? 'border-white/15 bg-white/[0.06] text-white/65'
              : 'border-accent/20 bg-accent-soft text-accent'
          )}
        >
          {badge}
        </span>
      )}
    </>
  )

  const classes = cx('group inline-flex min-w-0 items-center gap-2.5 rounded-md', className)

  if (!to) return <span className={classes}>{content}</span>

  return (
    <Link to={to} onClick={onClick} className={classes} aria-label="IntervuSetu home">
      {content}
    </Link>
  )
}
