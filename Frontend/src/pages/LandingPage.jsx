import { useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Mic, Code2, BarChart3, CheckCircle2, ArrowRight, Shield, Menu, X,
  FileText, Heart, Zap, Target, BookOpen, Moon, Sun, Sparkles, Building2,
  Star, Send, Waves, Quote, Users, Briefcase, GraduationCap, Check,
  Terminal, Lock, Camera, Play, FileSearch, ScanFace, Gauge,
  ChevronDown, Award, HelpCircle, CheckSquare, Layers, Laptop
} from 'lucide-react'
import { useTheme } from '../context/ThemeContext'
import { useAuth } from '../context/AuthContext'
import UpgradeModal from '../components/ui/UpgradeModal'
import BrandLogo from '../components/brand/BrandLogo'
import { IconButton, Input, Textarea, Button } from '../components/ui/index'
import toast from 'react-hot-toast'
import api from '../api/axios'
import { usePageEnter, useScrollReveal } from '../motion/index'

/* ════════════════════════════════════════════════════════════════════════════
   IntervuSetu Premium SaaS Landing Page
   Palette: Background (#080910), Surface (#111525), Primary Purple (#9185F7),
   Lavender (#B7A9FF), Success (#27C99A), Primary Text (#E7E9F2).
   ════════════════════════════════════════════════════════════════════════════ */

const NAV_LINKS = [
  ['#features', 'Features'],
  ['#showcase', 'Product Tour'],
  ['#how-it-works', 'How It Works'],
  ['#organizations', 'For Organizations'],
  ['#pricing', 'Pricing'],
  ['#faq', 'FAQ'],
]

const FOOTER_GROUPS = [
  {
    title: 'Product',
    links: [
      ['AI Interview Room', '#showcase'],
      ['Features', '#features'],
      ['How it works', '#how-it-works'],
      ['Aptitude Tests', '/aptitude'],
      ['Pricing', '#pricing'],
    ],
  },
  {
    title: 'Solutions',
    links: [
      ['For Universities', '#organizations'],
      ['For Hiring Teams', '#organizations'],
      ['Organization Portal', '/org/login'],
      ['Register Organization', '/org/register'],
    ],
  },
  {
    title: 'Company',
    links: [
      ['Why IntervuSetu', '#features'],
      ['Candidate Reviews', '#reviews'],
      ['Frequently Asked Questions', '#faq'],
      ['Contact Team', '#contact'],
    ],
  },
  {
    title: 'Legal',
    links: [
      ['Privacy Policy', '#'],
      ['Terms of Service', '#'],
      ['Security Standards', '#'],
    ],
  },
]

const ICON_TONE = {
  neutral: 'bg-inset text-muted',
  accent: 'bg-accent-soft text-accent',
  ai: 'bg-ai-soft text-ai',
  success: 'bg-success-soft text-success-500',
  warning: 'bg-warning-soft text-warning-500',
}

const FEATURES = [
  {
    icon: Waves,
    tone: 'ai',
    title: 'AI Mock Interviews',
    description: 'Speak naturally with an interviewer that listens, adapts in real time, and asks insightful follow-ups on your specific explanations.',
    span: 'lg:col-span-3',
    visual: 'wave',
    foot: 'Turn-taking · Voice-native dialogue · Interruption handling',
  },
  {
    icon: Code2,
    tone: 'accent',
    title: 'Built-in Code Editor',
    description: 'Solve algorithmic challenges while narrating trade-offs. The AI inspects your code live, testing time complexity and edge cases.',
    span: 'lg:col-span-3',
    visual: 'code',
    foot: 'Full syntax support · Real-time reasoning · Test validation',
  },
  {
    icon: BarChart3,
    tone: 'neutral',
    title: 'Performance Analytics',
    description: 'Detailed rubric covering technical depth, problem solving, communication, and code quality with transcript-linked citations.',
    span: 'lg:col-span-2',
    visual: 'meters',
    foot: '10-point scoring · Strengths & gaps',
  },
  {
    icon: Target,
    tone: 'accent',
    title: 'Aptitude Assessments',
    description: 'Master AMCAT-style screening tests with timed numerical, verbal, logical, and situational reasoning practice rounds.',
    span: 'lg:col-span-2',
    visual: 'chips',
    foot: 'Company tagged · Difficulty filters',
  },
  {
    icon: FileSearch,
    tone: 'ai',
    title: 'Resume-Aware Interviews',
    description: 'Upload your resume PDF to anchor interview rounds to your actual tech stack, past production experience, and claimed projects.',
    span: 'lg:col-span-2',
    visual: 'resume',
    foot: 'PDF parsing · Experience contextualization',
  },
]

const TRUST_METRICS = [
  { value: '9 Tracks', label: 'Specialized Domains', desc: 'Frontend to Distributed Systems' },
  { value: '10-Point', label: 'Evaluation Rubric', desc: 'Tied to exact transcript timestamps' },
  { value: 'Multi-Signal', label: 'Proctoring Suite', desc: 'Camera, fullscreen & focus detection' },
  { value: '< 2 Min', label: 'Setup to Interview', desc: 'Instant AI session generation' },
]

const PROCTOR_POINTS = [
  { icon: Lock, label: 'Fullscreen lock & anti-cheat' },
  { icon: Camera, label: 'AI video camera verification' },
  { icon: Mic, label: 'Audio volume & stream check' },
  { icon: ScanFace, label: 'Multiple-face & tab-switch flags' },
]

const ROUNDS = [
  'Frontend Engineering', 'Backend Systems', 'Full-Stack Architecture', 'Data Structures & Algorithms',
  'System Design', 'Behavioral & HR', 'DevOps & Cloud', 'Machine Learning', 'Campus Aptitude',
]

const STEPS = [
  {
    n: '01',
    icon: FileText,
    title: 'Configure your round',
    desc: 'Select your target role, difficulty, tech stack, and duration. Upload your resume to tailor questions to your actual projects.',
  },
  {
    n: '02',
    icon: Mic,
    title: 'Speak, code, and explain',
    desc: 'Engage in a voice-first session with an interactive code editor. Formulate your logic, address follow-ups, and tackle edge cases.',
  },
  {
    n: '03',
    icon: Gauge,
    title: 'Inspect actionable feedback',
    desc: 'Receive an instant 10-point evaluation breakdown, transcript evidence, and a personalized study blueprint for your next round.',
  },
]

const REVIEWS = [
  {
    quote: 'A revolutionary platform for academic institutions. It bridges the gap between classroom theory and real corporate technical rounds. Our students speak with tangible confidence during campus placements.',
    name: 'Dr. Satish Gajbhiv',
    role: 'Mentor & Training Head · Pune',
    initials: 'SG',
    avatar: 'bg-accent-soft text-accent',
  },
  {
    quote: 'The analytical rigor of the feedback reports is remarkable. It highlights edge-case omissions, architectural trade-offs, and communication patterns that typically require an experienced engineering director.',
    name: 'External Evaluator',
    role: 'Staff Systems Architect',
    initials: 'EE',
    avatar: 'bg-ai-soft text-ai',
  },
  {
    quote: 'Practicing on IntervuSetu eliminated my technical interview anxiety. The real-time voice interruptions and instant post-session analysis pinpointed exactly how to structure my answers before my actual FAANG rounds.',
    name: 'Placed Software Engineer',
    role: 'Senior Frontend Engineer at Tier-1 Unicorn',
    initials: 'PE',
    avatar: 'bg-success-soft text-success-500',
  },
]

const FAQS = [
  {
    q: 'How does the AI voice interaction work during interviews?',
    a: 'IntervuSetu uses real-time conversational voice turn-taking. You speak naturally into your microphone; the AI listens, detects natural speech pauses, and formulates relevant follow-up questions based on what you actually explained rather than relying on a static script.'
  },
  {
    q: 'Can I practice coding and system design live in the session?',
    a: 'Yes. The interview room combines a live, syntax-highlighted code editor with simultaneous voice dialogue. The AI evaluates your implementation in real time, asks you to narrate your design trade-offs, and probes edge cases.'
  },
  {
    q: 'How do resume-aware questions work?',
    a: 'When you upload your resume (PDF), our engine extracts your projects, technologies, and claimed experience. The AI interviewer then asks contextual scenario questions directly rooted in your background—simulating a thorough technical screening.'
  },
  {
    q: 'Is IntervuSetu free for individual candidates?',
    a: 'Yes. Every registered candidate receives 3 full mock interviews and access to aptitude practice rounds completely free with no credit card required. Candidates preparing for high-stakes interviews can upgrade to Pro for unlimited rounds and in-depth diagnostic PDFs.'
  },
  {
    q: 'How do colleges, universities, and hiring teams use IntervuSetu?',
    a: 'Organizations can create branded interview campaigns with custom roles, durations, and proctoring rules (camera check, fullscreen lock, focus tracking). Candidates join via a unique link, and organization administrators receive automated rankings and downloadable CSV scoreboards.'
  },
  {
    q: 'Are my practice sessions, code, and recordings private?',
    a: 'Yes. All interview transcripts, code submissions, audio recordings, and evaluation reports are strictly private to your authenticated account. You can review your past sessions or delete your records at any time from your dashboard.'
  }
]

const PLANS = [
  {
    name: 'Candidate Starter',
    price: 'Free',
    note: 'Everything needed to prepare for your upcoming interview.',
    cta: 'Start Practicing Free',
    features: [
      '3 full-length AI mock interviews',
      'Instant post-round feedback summary',
      'Core technical question bank (9 domains)',
      'Voice & code editor integration',
      'AMCAT-style aptitude practice',
    ],
  },
  {
    name: 'Candidate Pro',
    price: '₹499',
    note: 'One-time upgrade. Full access to advanced features.',
    cta: 'Upgrade to Pro',
    primary: true,
    features: [
      'Unlimited AI mock interviews',
      'Resume-anchored scenario questions',
      'Comprehensive diagnostic PDF report',
      'Advanced system design & concurrency tracks',
      'Detailed transcript timestamp citations',
      'Priority AI engine processing',
    ],
  },
  {
    name: 'Organization & Campus',
    price: 'Custom',
    note: 'For colleges, bootcamps, and hiring teams.',
    cta: 'Launch Organization Portal',
    to: '/org/register',
    features: [
      'Custom role & assessment templates',
      'Shareable candidate invitation links',
      'Proctoring suite (camera, tab, focus flags)',
      'Automated leaderboard & score ranking',
      'One-click CSV candidate data export',
      'Dedicated institutional account support',
    ],
  },
]

const SNAPSHOT_METRICS = [
  { label: 'System Design & Scalability', value: 9.0 },
  { label: 'Communication & Narration', value: 8.5 },
  { label: 'Code Quality & Robustness', value: 8.8 },
  { label: 'Technical Depth & Knowledge', value: 9.2 },
]
const SNAPSHOT_OVERALL = '8.8'

const WAVE_HEIGHTS = [38, 64, 88, 46, 96, 58, 78, 34, 70, 92, 44, 60]

const scoreTone = (s) => (s >= 8 ? 'success' : s >= 5 ? 'warning' : 'danger')
const SCORE_TONE = {
  success: { text: 'text-success-500', bar: 'bg-success-500' },
  warning: { text: 'text-warning-500', bar: 'bg-warning-500' },
  danger: { text: 'text-danger-500', bar: 'bg-danger-500' },
}

function NavLink({ href, children, onNavigate, className = '' }) {
  return (
    <a
      href={href}
      onClick={onNavigate}
      className={`rounded-full px-3.5 py-1.5 text-[0.8125rem] font-medium text-muted transition-colors duration-fast hover:bg-inset hover:text-ink focus-visible:text-ink ${className}`}
    >
      {children}
    </a>
  )
}

function SectionHead({ eyebrow, title, description, align = 'center', id }) {
  const centered = align === 'center'
  return (
    <div data-reveal className={`${centered ? 'mx-auto max-w-2xl text-center' : 'max-w-xl'} mb-10 sm:mb-14`}>
      <p className={`eyebrow mb-3 flex items-center gap-2 ${centered ? 'justify-center' : ''}`}>
        <span aria-hidden className="h-px w-6 bg-accent/60" />
        {eyebrow}
      </p>
      <h2 id={id} className="t-h1 text-balance text-ink">{title}</h2>
      {description && <p className="t-lead mt-4">{description}</p>}
    </div>
  )
}

/* ── Hero Mockup ─────────────────────────────────────────────────────────── */

function HeroMock() {
  return (
    <div className="relative mx-auto w-full max-w-[32rem] lg:max-w-none">
      <div aria-hidden className="absolute -inset-8 -z-10 rounded-[2.5rem] bg-gradient-to-tr from-accent/20 via-ai/15 to-transparent blur-3xl" />

      <div className="relative">
        <div className="overflow-hidden rounded-2xl border border-hairline bg-surface shadow-4">
          <div className="flex items-center gap-2 border-b border-hairline bg-surface-2 px-4 py-2.5" aria-hidden>
            <span className="h-2.5 w-2.5 rounded-full bg-hairline-strong" />
            <span className="h-2.5 w-2.5 rounded-full bg-hairline-strong" />
            <span className="h-2.5 w-2.5 rounded-full bg-hairline-strong" />
            <span className="ml-2 truncate text-2xs font-mono text-subtle">intervusetu.ai/room/live</span>
            <span className="ml-auto inline-flex shrink-0 items-center gap-1.5 rounded-full bg-success-soft px-2.5 py-0.5 text-2xs font-semibold text-success-500">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-success-500" />
              Live Round
            </span>
          </div>

          <div className="space-y-4 p-4 sm:p-5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-gradient-to-br from-ai to-accent text-white shadow-1">
                  <Sparkles className="h-4 w-4" aria-hidden />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-ink">AI Evaluator</p>
                  <p className="truncate text-2xs text-subtle">Senior Full-Stack · Round 2</p>
                </div>
              </div>
              <span className="num shrink-0 text-2xs font-medium text-faint">Question 03 / 08</span>
            </div>

            <div className="max-w-[94%] rounded-xl rounded-tl-sm border border-hairline bg-surface-2 p-3.5 shadow-sm">
              <p className="text-xs leading-relaxed text-muted">
                “Your resume outlines architecting a distributed event bus. How did you guarantee
                idempotency and order preservation during partition recovery?”
              </p>
            </div>

            <div className="ml-8 rounded-xl rounded-tr-sm bg-accent-soft p-3.5 ring-1 ring-inset ring-accent/25 sm:ml-10">
              <p className="text-xs leading-relaxed text-ink font-medium">
                “We decoupled partition offsets using monotonic sequence numbers, buffering
                uncommitted transactions in an in-memory sliding log…”
              </p>
              <div className="mt-3 flex h-4 items-end gap-[3px]" aria-hidden>
                {WAVE_HEIGHTS.slice(0, 16).map((h, i) => (
                  <span
                    key={i}
                    className="animate-wave w-1 origin-bottom rounded-full bg-accent/70"
                    style={{ height: `${Math.max(h / 3, 24)}%`, animationDelay: `${i * 0.08}s` }}
                  />
                ))}
              </div>
            </div>

            <div className="overflow-hidden rounded-lg border border-hairline bg-canvas-inset">
              <div className="flex items-center gap-2 border-b border-hairline px-3 py-2 text-2xs text-faint">
                <Terminal className="h-3 w-3 text-ai" aria-hidden />
                <span className="font-mono text-ink">partitionBuffer.ts</span>
                <span className="ml-auto inline-flex items-center gap-1.5 text-success-500">
                  <span className="h-1 w-1 rounded-full bg-success-500" aria-hidden />
                  syntax valid
                </span>
              </div>
              <pre className="overflow-x-auto p-3 font-mono text-[10px] leading-relaxed text-muted" aria-hidden>
{`const log = new PartitionLog({ maxLatencyMs: 15 });
await log.reconcileOffsets(sequenceId);`}
              </pre>
            </div>

            <div className="flex items-center justify-between border-t border-hairline pt-3 text-2xs text-subtle">
              <span className="inline-flex items-center gap-1.5">
                <Waves className="h-3.5 w-3.5 text-ai" aria-hidden />
                Voice stream synchronized
              </span>
              <span className="num font-mono">14:28</span>
            </div>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-2xs text-faint">Sample Session Simulation (Illustrative)</p>
          <span className="inline-flex items-center gap-2 rounded-full border border-hairline bg-surface/90 px-3 py-1.5 text-2xs font-medium text-muted shadow-1 backdrop-blur">
            <FileSearch className="h-3.5 w-3.5 text-ai" aria-hidden />
            Resume-anchored context active
          </span>
        </div>
      </div>
    </div>
  )
}

/* ── Interactive Product Showcase ────────────────────────────────────────── */

function ProductShowcase() {
  const [activeTab, setActiveTab] = useState('room')

  const tabs = [
    { id: 'room', label: 'AI Interview Room', icon: Mic },
    { id: 'editor', label: 'In-Session Code Editor', icon: Code2 },
    { id: 'report', label: '10-Point Scored Report', icon: Gauge },
    { id: 'dashboard', label: 'Candidate Dashboard', icon: Layers },
  ]

  return (
    <div className="mt-12">
      {/* Tab controls */}
      <div className="mx-auto flex max-w-3xl flex-wrap justify-center gap-2 rounded-2xl border border-hairline bg-surface/70 p-1.5 backdrop-blur-md">
        {tabs.map((tab) => {
          const Icon = tab.icon
          const isActive = activeTab === tab.id
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-medium transition-all duration-fast ${
                isActive
                  ? 'bg-accent text-accent-on shadow-2'
                  : 'text-muted hover:bg-inset hover:text-ink'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {tab.label}
            </button>
          )
        })}
      </div>

      {/* Tab contents */}
      <div className="mt-8 transition-opacity duration-base">
        {activeTab === 'room' && <RoomPreview />}
        {activeTab === 'editor' && <CodeEditorPreview />}
        {activeTab === 'report' && <ReportPreview />}
        {activeTab === 'dashboard' && <DashboardPreview />}
      </div>
    </div>
  )
}

function RoomPreview() {
  return (
    <div className="relative mx-auto max-w-4xl">
      <div aria-hidden className="absolute -inset-5 -z-10 rounded-[2.5rem] bg-gradient-to-tr from-accent/20 via-ai/15 to-transparent blur-3xl" />
      <div className="overflow-hidden rounded-2xl border border-hairline bg-surface shadow-4">
        <div className="flex items-center gap-2 border-b border-hairline bg-surface-2 px-4 py-2.5">
          <span className="h-2.5 w-2.5 rounded-full bg-hairline-strong" />
          <span className="h-2.5 w-2.5 rounded-full bg-hairline-strong" />
          <span className="h-2.5 w-2.5 rounded-full bg-hairline-strong" />
          <span className="ml-2 font-mono text-2xs text-subtle">session://sample-room-preview</span>
          <span className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-2.5 py-0.5 text-2xs font-semibold text-accent">
            Sample Preview
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-success-soft px-2.5 py-0.5 text-2xs font-semibold text-success-500">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-success-500" /> Proctoring Active
          </span>
        </div>

        <div className="grid lg:grid-cols-2">
          <div className="space-y-4 border-b border-hairline p-5 lg:border-b-0 lg:border-r">
            <div className="flex items-center gap-3">
              <span className="grid h-8 w-8 place-items-center rounded-full bg-gradient-to-br from-ai to-accent text-white">
                <Sparkles className="h-4 w-4" />
              </span>
              <div>
                <p className="text-xs font-semibold text-ink">AI Interviewer</p>
                <p className="text-2xs text-subtle">System Architecture Round</p>
              </div>
            </div>

            <div className="rounded-xl rounded-tl-sm border border-hairline bg-surface-2 p-3.5">
              <p className="text-xs leading-relaxed text-muted">
                “Walk me through how you would architect a sliding window rate limiter for a public API.
                Which distributed storage structure avoids race conditions?”
              </p>
            </div>

            <div className="ml-6 rounded-xl rounded-tr-sm bg-accent-soft p-3.5 ring-1 ring-inset ring-accent/25">
              <p className="text-xs leading-relaxed text-ink">
                “I would deploy Redis sorted sets where member scores represent epoch millisecond timestamps.
                We execute an atomic ZREMRANGEBYSCORE pipeline…”
              </p>
            </div>

            <div className="flex h-7 items-center gap-[3px]" aria-hidden>
              {WAVE_HEIGHTS.map((h, i) => (
                <span
                  key={i}
                  className="animate-wave w-full origin-center rounded-full bg-accent/65"
                  style={{ height: `${Math.max(h / 2, 22)}%`, animationDelay: `${i * 0.09}s` }}
                />
              ))}
            </div>
          </div>

          <div className="flex flex-col justify-between p-5 bg-canvas-inset">
            <div className="space-y-3 font-mono text-[11px] leading-relaxed">
              <div className="flex items-center justify-between text-2xs text-subtle">
                <span className="flex items-center gap-1.5"><Terminal className="h-3.5 w-3.5" /> rateLimiter.ts</span>
                <span className="text-accent">TypeScript</span>
              </div>
              <p className="text-subtle">{'// Atomic sliding window pipeline'}</p>
              <p className="text-ink"><span className="text-ai">export async function</span> checkLimit(key: string): Promise&lt;boolean&gt; {'{'}</p>
              <p className="pl-4 text-muted"><span className="text-ai">const</span> now = Date.now();</p>
              <p className="pl-4 text-muted"><span className="text-ai">const</span> windowStart = now - 60000;</p>
              <p className="pl-4 text-muted"><span className="text-ai">const</span> count = <span className="text-ai">await</span> redis.zcount(key, windowStart, now);</p>
              <p className="pl-4 text-muted"><span className="text-ai">return</span> count &lt; MAX_RPM;</p>
              <p className="text-ink">{'}'}</p>
            </div>

            <div className="mt-4 rounded-xl border border-accent/20 bg-accent-soft/70 p-3 text-2xs text-ink">
              <span className="font-semibold text-accent">Interviewer Follow-up:</span> “What happens if multiple application nodes fire concurrent pipeline calls simultaneously?”
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4 border-t border-hairline px-4 py-2.5 text-2xs text-subtle">
          <span className="inline-flex items-center gap-1.5"><Mic className="h-3 w-3 text-success-500" /> Microphone connected</span>
          <span className="inline-flex items-center gap-1.5"><Camera className="h-3 w-3 text-success-500" /> Video stream verified</span>
          <span className="inline-flex items-center gap-1.5"><Shield className="h-3 w-3 text-accent" /> Strict focus mode on</span>
          <span className="ml-auto num font-mono">18:45</span>
        </div>
      </div>
    </div>
  )
}

function CodeEditorPreview() {
  return (
    <div className="relative mx-auto max-w-4xl">
      <div className="overflow-hidden rounded-2xl border border-hairline bg-surface shadow-4">
        <div className="flex items-center justify-between border-b border-hairline bg-surface-2 px-4 py-2.5">
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-hairline-strong" />
            <span className="h-2.5 w-2.5 rounded-full bg-hairline-strong" />
            <span className="h-2.5 w-2.5 rounded-full bg-hairline-strong" />
            <span className="ml-2 font-mono text-2xs text-subtle">Workspace / Coding Assessment (Sample Preview)</span>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-success-soft px-2.5 py-0.5 text-2xs font-semibold text-success-500">
            <CheckCircle2 className="h-3 w-3" /> All 4 Test Cases Passing
          </span>
        </div>

        <div className="grid lg:grid-cols-[1.1fr_0.9fr]">
          <div className="border-b border-hairline p-5 font-mono text-xs leading-relaxed bg-canvas-inset lg:border-b-0 lg:border-r">
            <div className="mb-3 flex items-center justify-between text-2xs text-faint">
              <span>LRUCache.ts</span>
              <span>Memory: 41.2 MB</span>
            </div>
            <pre className="overflow-x-auto text-[11px] text-muted">
{`class LRUCache<K, V> {
  private capacity: number;
  private map = new Map<K, V>();

  constructor(capacity: number) {
    this.capacity = capacity;
  }

  get(key: K): V | undefined {
    if (!this.map.has(key)) return undefined;
    const value = this.map.get(key)!;
    this.map.delete(key);
    this.map.set(key, value);
    return value;
  }

  put(key: K, value: V): void {
    if (this.map.has(key)) this.map.delete(key);
    else if (this.map.size >= this.capacity) {
      const oldestKey = this.map.keys().next().value;
      if (oldestKey !== undefined) this.map.delete(oldestKey);
    }
    this.map.set(key, value);
  }
}`}
            </pre>
          </div>

          <div className="flex flex-col justify-between p-5 space-y-4">
            <div>
              <p className="eyebrow mb-1">Live Evaluation</p>
              <h4 className="text-sm font-semibold text-ink">Algorithmic Trade-off Inspection</h4>
              <p className="t-body mt-2 text-xs leading-relaxed">
                The AI analyzes code complexity in real time. For this LRU implementation, O(1) retrieval and eviction are confirmed.
              </p>
            </div>

            <div className="space-y-2 rounded-xl border border-hairline bg-surface-2 p-3.5">
              <p className="text-2xs font-semibold text-ink">Automated Verification Suite:</p>
              <div className="flex items-center justify-between text-2xs text-muted">
                <span>Test 1: Sequential insertions</span>
                <span className="text-success-500">PASS (0.8ms)</span>
              </div>
              <div className="flex items-center justify-between text-2xs text-muted">
                <span>Test 2: Eviction order retention</span>
                <span className="text-success-500">PASS (1.1ms)</span>
              </div>
              <div className="flex items-center justify-between text-2xs text-muted">
                <span>Test 3: Duplicate key update</span>
                <span className="text-success-500">PASS (0.6ms)</span>
              </div>
            </div>

            <div className="rounded-xl border border-ai/20 bg-ai-soft/50 p-3 text-2xs text-ink">
              <span className="font-semibold text-ai">Voice Probe Prompt:</span> “Now explain how you would introduce thread safety if multiple worker threads access this cache concurrently.”
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

const RADAR_AXES = [
  ['Communication', 0.85],
  ['Problem solving', 0.82],
  ['Technical depth', 0.92],
  ['Code quality', 0.88],
  ['System design', 0.90],
  ['Pacing & structure', 0.84],
]

function radarPoint(cx, cy, radius, index, total, value = 1) {
  const angle = (Math.PI * 2 * index) / total - Math.PI / 2
  return [cx + Math.cos(angle) * radius * value, cy + Math.sin(angle) * radius * value]
}

function radarPolygon(cx, cy, radius, values) {
  return values
    .map(([, v], i) => radarPoint(cx, cy, radius, i, values.length, v).join(','))
    .join(' ')
}

function ReportPreview() {
  const cx = 160
  const cy = 138
  const radius = 86
  const rings = [0.33, 0.66, 1]

  return (
    <figure className="relative mx-auto max-w-4xl">
      <div className="overflow-hidden rounded-2xl border border-hairline bg-surface p-5 sm:p-7 shadow-4">
        <div className="flex items-start justify-between gap-4 border-b border-hairline pb-5">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-ai-soft text-ai">
              <Gauge className="h-5 w-5" strokeWidth={1.75} aria-hidden />
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-ink">Evaluation Report & Diagnostics</p>
              <p className="truncate text-2xs text-subtle">Sample Candidate Diagnostic Report (Simulated Data)</p>
            </div>
          </div>
          <span className="shrink-0 rounded-full bg-accent-soft px-3 py-1 text-2xs font-semibold text-accent">
            Sample Preview
          </span>
        </div>

        <div className="mt-6 grid gap-6 sm:grid-cols-[1.1fr_0.9fr] sm:items-center">
          <svg
            viewBox="0 0 320 276"
            role="img"
            aria-label="Radar chart displaying candidate competency across six dimensions"
            className="mx-auto w-full max-w-[19rem]"
          >
            <defs>
              <linearGradient id="landing-radar-fill" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="rgb(var(--accent))" stopOpacity="0.4" />
                <stop offset="100%" stopColor="rgb(var(--ai))" stopOpacity="0.15" />
              </linearGradient>
            </defs>

            {rings.map((ring) => (
              <polygon
                key={ring}
                points={radarPolygon(cx, cy, radius, RADAR_AXES.map(() => [null, ring]))}
                fill="none"
                className="stroke-hairline"
                strokeWidth="1"
              />
            ))}

            {RADAR_AXES.map(([label], i) => {
              const [x, y] = radarPoint(cx, cy, radius, i, RADAR_AXES.length)
              const [lx, ly] = radarPoint(cx, cy, radius + 22, i, RADAR_AXES.length)
              return (
                <g key={label}>
                  <line x1={cx} y1={cy} x2={x} y2={y} className="stroke-hairline" strokeWidth="1" />
                  <text
                    x={lx}
                    y={ly}
                    textAnchor={lx > cx + 8 ? 'start' : lx < cx - 8 ? 'end' : 'middle'}
                    dominantBaseline="middle"
                    className="fill-current text-[9px] font-medium text-subtle"
                  >
                    {label}
                  </text>
                </g>
              )
            })}

            <polygon
              points={radarPolygon(cx, cy, radius, RADAR_AXES)}
              fill="url(#landing-radar-fill)"
              className="stroke-accent"
              strokeWidth="2"
            />
            {RADAR_AXES.map(([, v], i) => {
              const [x, y] = radarPoint(cx, cy, radius, i, RADAR_AXES.length, v)
              return <circle key={i} cx={x} cy={y} r="3" className="fill-accent" />
            })}
          </svg>

          <div className="min-w-0">
            <p className="text-2xs font-semibold uppercase tracking-[0.14em] text-faint">Overall Interview Score</p>
            <p className="num-xl mt-1 text-ink">{SNAPSHOT_OVERALL}<span className="text-sm font-medium text-faint"> / 10</span></p>
            <ul className="mt-4 space-y-3">
              {SNAPSHOT_METRICS.map((m) => {
                const tone = SCORE_TONE[scoreTone(m.value)]
                return (
                  <li key={m.label}>
                    <div className="mb-1 flex items-baseline justify-between gap-2">
                      <span className="text-2xs text-muted">{m.label}</span>
                      <span className={`num text-2xs font-semibold ${tone.text}`}>{m.value.toFixed(1)}</span>
                    </div>
                    <div
                      className="h-1.5 overflow-hidden rounded-full bg-canvas"
                      role="meter"
                      aria-valuenow={m.value}
                      aria-valuemin={0}
                      aria-valuemax={10}
                    >
                      <span className={`block h-full rounded-full ${tone.bar}`} style={{ width: `${m.value * 10}%` }} />
                    </div>
                  </li>
                )
              })}
            </ul>
          </div>
        </div>

        <div className="mt-6 flex items-center gap-3 rounded-xl border border-hairline bg-inset p-3.5">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-ai-soft text-ai">
            <Zap className="h-4 w-4" strokeWidth={1.75} />
          </span>
          <p className="text-2xs leading-relaxed text-muted">
            <span className="font-semibold text-ink">Actionable Feedback:</span> Excellent distributed transaction framing. Recommend reinforcing cache eviction policies and boundary race conditions before final round.
          </p>
        </div>
        <p className="mt-2 text-right text-[11px] text-faint">
          * Illustrative sample data. Individual candidate performance reports are strictly private.
        </p>
      </div>
    </figure>
  )
}

function DashboardPreview() {
  return (
    <div className="relative mx-auto max-w-4xl">
      <div className="overflow-hidden rounded-2xl border border-hairline bg-surface p-5 sm:p-7 shadow-4">
        <div className="flex items-center justify-between border-b border-hairline pb-5">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-accent-soft text-accent">
              <Laptop className="h-5 w-5" />
            </span>
            <div>
              <p className="text-sm font-semibold text-ink">Candidate Preparation Hub</p>
              <p className="text-2xs text-subtle">Target Role: Senior Full-Stack Engineer · Sample Candidate Data (Illustrative)</p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-hairline bg-surface-2 px-3 py-1 text-2xs font-medium text-ink">
            <Award className="h-3.5 w-3.5 text-accent" /> Sample Readiness: 86/100
          </span>
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-hairline bg-canvas-inset p-4">
            <p className="text-2xs font-medium text-subtle">Mock Interviews Completed</p>
            <p className="num-xl mt-1 text-ink">6 <span className="text-xs text-success-500 font-sans font-normal">+2 this week</span></p>
          </div>
          <div className="rounded-xl border border-hairline bg-canvas-inset p-4">
            <p className="text-2xs font-medium text-subtle">Average Technical Score</p>
            <p className="num-xl mt-1 text-ink">8.7 <span className="text-xs text-faint">/ 10</span></p>
          </div>
          <div className="rounded-xl border border-hairline bg-canvas-inset p-4">
            <p className="text-2xs font-medium text-subtle">Aptitude Test Accuracy</p>
            <p className="num-xl mt-1 text-ink">92% <span className="text-xs text-ai font-sans font-normal">Top percentile</span></p>
          </div>
        </div>

        <div className="mt-6 space-y-2.5">
          <p className="text-2xs font-semibold uppercase tracking-wider text-faint">Recent Completed Sessions</p>
          <div className="space-y-2">
            {[
              { role: 'Full Stack Engineering (React & Node)', score: '8.8 / 10', date: 'Yesterday', status: 'Completed' },
              { role: 'Distributed Systems & Database Sharding', score: '8.4 / 10', date: '3 days ago', status: 'Completed' },
              { role: 'AMCAT Aptitude: Numerical & Logical Reasoning', score: '94%', date: '4 days ago', status: 'Passed' },
            ].map((item, idx) => (
              <div key={idx} className="flex items-center justify-between rounded-xl border border-hairline bg-surface-2 p-3 text-xs">
                <span className="font-medium text-ink truncate pr-2">{item.role}</span>
                <div className="flex shrink-0 items-center gap-3">
                  <span className="font-semibold text-accent">{item.score}</span>
                  <span className="text-2xs text-faint hidden sm:inline">{item.date}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

/* ── Feature Cards ───────────────────────────────────────────────────────── */

function FeatureVisual({ kind }) {
  if (kind === 'wave') {
    return (
      <div className="mt-6 rounded-xl border border-hairline bg-canvas-inset p-4" aria-hidden>
        <div className="flex h-16 items-center justify-center gap-1.5 sm:gap-2.5">
          {WAVE_HEIGHTS.map((h, i) => (
            <span
              key={i}
              className="animate-wave w-1.5 shrink-0 origin-center rounded-full bg-gradient-to-t from-ai/40 to-ai sm:w-2"
              style={{ height: `${h}%`, animationDelay: `${i * 0.1}s` }}
            />
          ))}
        </div>
        <div className="mt-3 flex items-center justify-between text-2xs text-subtle">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-ai" />
            Voice Dialogue
          </span>
          <span className="num font-mono">Real-time</span>
        </div>
      </div>
    )
  }

  if (kind === 'code') {
    return (
      <div className="mt-6 overflow-hidden rounded-xl border border-hairline bg-canvas-inset" aria-hidden>
        <div className="flex items-center gap-1.5 border-b border-hairline px-3 py-2 text-2xs text-faint">
          <Terminal className="h-3 w-3 text-accent" />
          <span className="font-mono text-ink">solution.ts</span>
        </div>
        <pre className="overflow-x-auto p-3.5 font-mono text-[10px] leading-relaxed text-muted">
{`function twoSum(nums: number[], target: number) {
  const seen = new Map<number, number>();
  for (let i = 0; i < nums.length; i++) {
    const diff = target - nums[i];
    if (seen.has(diff)) return [seen.get(diff)!, i];
    seen.set(nums[i], i);
  }
}`}
        </pre>
      </div>
    )
  }

  if (kind === 'meters') {
    return (
      <div className="mt-6 space-y-3" aria-hidden>
        {[
          ['Technical depth', 'w-[92%]', 'bg-accent'],
          ['Communication', 'w-[85%]', 'bg-ai'],
          ['Code quality', 'w-[88%]', 'bg-success-500'],
        ].map(([label, width, tone]) => (
          <div key={label}>
            <div className="mb-1.5 flex items-center justify-between text-2xs text-subtle">
              <span>{label}</span>
              <span className="h-1 w-1 rounded-full bg-hairline-strong" />
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-canvas">
              <span className={`block h-full rounded-full ${width} ${tone}`} />
            </div>
          </div>
        ))}
      </div>
    )
  }

  if (kind === 'chips') {
    return (
      <div className="mt-6 flex flex-wrap gap-2" aria-hidden>
        {['Numerical reasoning', 'Verbal ability', 'Logical deduction', 'Situational judgment', 'Company filters'].map((topic, i) => (
          <span
            key={topic}
            className={`rounded-full border px-2.5 py-1 text-2xs font-medium ${
              i === 0
                ? 'border-accent/30 bg-accent-soft text-accent'
                : 'border-hairline bg-inset text-muted'
            }`}
          >
            {topic}
          </span>
        ))}
      </div>
    )
  }

  return (
    <div className="relative mt-6 rounded-xl border border-hairline bg-canvas-inset p-4" aria-hidden>
      <div className="flex items-start gap-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-ai-soft text-ai">
          <FileText className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1 space-y-2 pt-1">
          <span className="block h-1.5 w-[75%] rounded-full bg-ink/20" />
          <span className="block h-1.5 w-[90%] rounded-full bg-ink/15" />
          <span className="block h-1.5 w-[60%] rounded-full bg-ink/15" />
        </div>
      </div>
      <span className="absolute right-3 top-3 rounded-full bg-ai-soft px-2 py-0.5 text-2xs font-semibold text-ai">
        PDF Parsed
      </span>
    </div>
  )
}

function FeatureCard({ icon: Icon, tone = 'neutral', title, description, foot, span = '', visual }) {
  return (
    <article
      data-reveal
      className={`card-interactive group relative flex flex-col overflow-hidden p-6 sm:p-7 ${span}`}
    >
      <div className="flex items-start justify-between gap-4">
        <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${ICON_TONE[tone]}`} aria-hidden>
          <Icon className="h-5 w-5" strokeWidth={1.75} />
        </span>
        <ArrowRight
          className="h-4 w-4 -translate-x-1 text-faint opacity-0 transition-[opacity,transform] duration-base ease-out group-hover:translate-x-0 group-hover:opacity-100"
          aria-hidden
        />
      </div>
      <h3 className="t-h3 mt-5 text-ink">{title}</h3>
      <p className="t-body mt-2">{description}</p>
      {visual && <FeatureVisual kind={visual} />}
      {foot && <p className="mt-5 text-2xs font-medium uppercase tracking-[0.12em] text-faint">{foot}</p>}
    </article>
  )
}

function ReviewCard({ quote, name, role, initials, avatar }) {
  return (
    <figure data-reveal className="card flex h-full flex-col gap-5 p-6 sm:p-7">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-0.5" role="img" aria-label="Rated 5 out of 5">
          {[0, 1, 2, 3, 4].map((i) => (
            <Star key={i} className="h-3.5 w-3.5 fill-current text-warning-400" aria-hidden />
          ))}
        </div>
        <Quote className="h-5 w-5 text-hairline-strong" aria-hidden />
      </div>
      <blockquote className="flex-1 text-sm leading-relaxed text-muted">{quote}</blockquote>
      <figcaption className="flex items-center gap-3 border-t border-hairline pt-5">
        <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-full text-xs font-semibold ${avatar}`} aria-hidden>
          {initials}
        </span>
        <span className="min-w-0">
          <span className="block truncate text-sm font-semibold text-ink">{name}</span>
          <span className="block truncate text-2xs text-subtle">{role}</span>
        </span>
      </figcaption>
    </figure>
  )
}

function PriceCard({ name, price, note, features, primary, cta, to, onCtaClick }) {
  const body = (
    <div className={`flex h-full flex-col p-6 sm:p-8 ${primary ? 'rounded-[19px] bg-surface' : ''}`}>
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-semibold text-ink">{name}</h3>
        {primary && (
          <span className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2.5 py-1 text-2xs font-semibold uppercase tracking-wider text-accent">
            <Sparkles className="h-3 w-3" aria-hidden />
            Most Popular
          </span>
        )}
      </div>

      <p className="mt-5 flex flex-wrap items-end gap-1">
        <span className="num-xl text-ink">{price}</span>
        {price !== 'Free' && price !== 'Custom' && <span className="mb-1 text-xs text-subtle">one-time</span>}
      </p>
      <p className="mt-2 text-xs text-subtle">{note}</p>

      <ul className="mt-6 flex flex-1 flex-col gap-3">
        {features.map((f) => (
          <li key={f} className="flex items-start gap-2.5 text-sm text-muted">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success-500" strokeWidth={1.75} aria-hidden />
            {f}
          </li>
        ))}
      </ul>

      <div className="mt-8">
        {to ? (
          <Link to={to} className={`btn btn-lg w-full ${primary ? 'btn-primary' : 'btn-secondary'}`}>{cta}</Link>
        ) : (
          <button type="button" onClick={onCtaClick} className={`btn btn-lg w-full ${primary ? 'btn-primary' : 'btn-secondary'}`}>
            {cta}
          </button>
        )}
      </div>
    </div>
  )

  if (primary) {
    return (
      <div data-reveal className="relative rounded-[var(--r-2xl)] bg-gradient-to-b from-accent/70 via-ai/45 to-hairline p-px shadow-3">
        {body}
      </div>
    )
  }

  return (
    <div data-reveal className="card-interactive h-full p-px">
      {body}
    </div>
  )
}

function FaqItem({ item, isOpen, onToggle }) {
  return (
    <div className="border-b border-hairline py-4">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isOpen}
        className="flex w-full items-center justify-between gap-4 text-left font-medium text-ink hover:text-accent transition-colors"
      >
        <span className="text-sm font-semibold">{item.q}</span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-muted transition-transform duration-fast ${
            isOpen ? 'rotate-180 text-accent' : ''
          }`}
        />
      </button>
      {isOpen && (
        <div className="mt-3 text-sm leading-relaxed text-muted">
          {item.a}
        </div>
      )}
    </div>
  )
}

/* ── Main Landing Page ───────────────────────────────────────────────────── */

export default function LandingPage() {
  const { theme, setTheme } = useTheme()
  const { user } = useAuth()
  const navigate = useNavigate()
  const [menuOpen, setMenuOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const [showUpgradeModal, setShowUpgradeModal] = useState(false)
  const [openFaq, setOpenFaq] = useState(0)

  const handleUpgradeClick = () => {
    if (!user) {
      navigate('/login', { state: { from: '/dashboard?upgrade=true' } })
      return
    }
    if (user.plan === 'pro') {
      navigate('/dashboard')
      return
    }
    setShowUpgradeModal(true)
  }

  // Contact form state
  const [contactEmail, setContactEmail] = useState('')
  const [contactMessage, setContactMessage] = useState('')
  const [sendingContact, setSendingContact] = useState(false)

  const enterRef = usePageEnter([])
  const revealRef = useScrollReveal([])

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    document.body.style.overflow = menuOpen ? 'hidden' : ''
    return () => { document.body.style.overflow = '' }
  }, [menuOpen])

  const toggleTheme = () => setTheme(theme === 'dark' ? 'light' : 'dark')
  const themeLabel = theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'

  const handleContactSubmit = async (e) => {
    e.preventDefault()
    if (sendingContact) return

    const trimmedEmail = contactEmail.trim()
    const trimmedMessage = contactMessage.trim()

    if (!trimmedEmail || !trimmedMessage) {
      toast.error('Please fill in all fields.')
      return
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    if (!emailRegex.test(trimmedEmail)) {
      toast.error('Please enter a valid email address.')
      return
    }

    setSendingContact(true)
    try {
      const res = await api.post('/contact', { email: trimmedEmail, message: trimmedMessage })
      if (res.data?.success) {
        toast.success(res.data?.message || "Your message has been sent successfully! We'll get back to you soon.")
        setContactEmail('')
        setContactMessage('')
      } else {
        toast.error("Unable to send your message. Please try again later.")
      }
    } catch (err) {
      const serverMsg = err.response?.data?.message
      toast.error(serverMsg || "Unable to send your message. Please try again later.")
    } finally {
      setSendingContact(false)
    }
  }

  return (
    <div className="page-shell text-ink">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-md focus:border focus:border-hairline-strong focus:bg-surface focus:px-3 focus:py-2 focus:text-sm focus:text-ink"
      >
        Skip to content
      </a>

      {/* ── 1. Navbar ─────────────────────────────────────────────────── */}
      <header
        className={`fixed inset-x-0 top-0 z-50 transition-[background-color,border-color,box-shadow,backdrop-filter] duration-base ease-out ${
          scrolled || menuOpen
            ? 'border-b border-hairline bg-canvas/85 shadow-1 backdrop-blur-xl'
            : 'border-b border-transparent bg-transparent'
        }`}
      >
        <div className="container-page mx-auto flex h-nav max-w-6xl items-center justify-between gap-3">
          <BrandLogo to="/" size="sm" className="tap-link shrink-0" />

          <nav aria-label="Primary" className="hidden items-center rounded-full border border-hairline bg-surface/60 p-1 backdrop-blur-md lg:flex">
            {NAV_LINKS.map(([href, label]) => (
              <NavLink key={href} href={href}>{label}</NavLink>
            ))}
          </nav>

          <div className="hidden items-center gap-2 lg:flex">
            <IconButton label={themeLabel} onClick={toggleTheme}>
              {theme === 'dark' ? <Sun className="h-4 w-4" aria-hidden /> : <Moon className="h-4 w-4" aria-hidden />}
            </IconButton>
            {user ? (
              <Link to="/dashboard" className="btn btn-primary btn-sm">
                Dashboard <ArrowRight className="h-3.5 w-3.5" aria-hidden />
              </Link>
            ) : (
              <>
                <Link to="/org/login" className="btn btn-ghost btn-sm">
                  <Building2 className="h-3.5 w-3.5" aria-hidden /> For organizations
                </Link>
                <span aria-hidden className="mx-1 h-4 w-px bg-hairline" />
                <Link to="/login" className="btn btn-ghost btn-sm">Sign in</Link>
                <Link to="/register" className="btn btn-primary btn-sm shadow-1">
                  Start free <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                </Link>
              </>
            )}
          </div>

          <div className="flex items-center gap-1.5 lg:hidden">
            <IconButton label={themeLabel} onClick={toggleTheme}>
              {theme === 'dark' ? <Sun className="h-4 w-4" aria-hidden /> : <Moon className="h-4 w-4" aria-hidden />}
            </IconButton>
            <IconButton
              label={menuOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={menuOpen}
              aria-controls="mobile-menu"
              onClick={() => setMenuOpen((p) => !p)}
            >
              {menuOpen ? <X className="h-5 w-5" aria-hidden /> : <Menu className="h-5 w-5" aria-hidden />}
            </IconButton>
          </div>
        </div>

        {menuOpen && (
          <div
            id="mobile-menu"
            className="animate-slide-up max-h-[calc(100dvh-var(--nav-h))] overflow-y-auto border-t border-hairline bg-canvas px-4 pb-6 pt-4 lg:hidden"
          >
            <nav aria-label="Mobile" className="flex flex-col">
              {NAV_LINKS.map(([href, label]) => (
                <a
                  key={href}
                  href={href}
                  onClick={() => setMenuOpen(false)}
                  className="flex items-center justify-between border-b border-hairline-soft py-3.5 text-sm font-medium text-muted transition-colors hover:text-ink"
                >
                  {label}
                  <ArrowRight className="h-4 w-4 text-faint" aria-hidden />
                </a>
              ))}
            </nav>
            <div className="mt-5 flex flex-col gap-2">
              {user ? (
                <Link to="/dashboard" onClick={() => setMenuOpen(false)} className="btn btn-primary btn-lg w-full">Dashboard</Link>
              ) : (
                <>
                  <Link to="/register" onClick={() => setMenuOpen(false)} className="btn btn-primary btn-lg w-full">
                    Start free <ArrowRight className="h-4 w-4" aria-hidden />
                  </Link>
                  <Link to="/login" onClick={() => setMenuOpen(false)} className="btn btn-secondary btn-lg w-full">Sign in</Link>
                  <Link to="/org/login" onClick={() => setMenuOpen(false)} className="btn btn-ghost btn-lg w-full">
                    <Building2 className="h-4 w-4" aria-hidden /> For organizations
                  </Link>
                </>
              )}
            </div>
          </div>
        )}
      </header>

      <main id="main" ref={revealRef} className="overflow-x-clip">
        {/* ── 2. Hero Section ───────────────────────────────────────────── */}
        <section
          aria-labelledby="hero-heading"
          ref={enterRef}
          className="relative overflow-hidden pb-16 pt-[calc(var(--nav-h)+3rem)] sm:pb-24 sm:pt-[calc(var(--nav-h)+4.5rem)]"
        >
          <div aria-hidden className="pointer-events-none absolute inset-0">
            <div className="absolute inset-x-0 top-0 h-[36rem] line-grid opacity-50 [mask-image:radial-gradient(ellipse_65%_60%_at_50%_0%,black_35%,transparent_100%)]" />
            <div className="absolute -left-24 top-16 h-72 w-72 rounded-full bg-accent/20 blur-[100px]" />
            <div className="absolute -right-20 top-0 h-80 w-80 rounded-full bg-ai/15 blur-[110px]" />
          </div>

          <div className="container-page relative mx-auto grid max-w-6xl items-center gap-14 lg:grid-cols-[1.02fr_0.98fr] lg:gap-12">
            <div className="min-w-0">
              <a
                data-enter
                href="#showcase"
                className="tap-link group inline-flex max-w-full items-center gap-2 rounded-full border border-hairline bg-surface/80 px-3.5 py-1.5 text-xs font-medium text-muted shadow-1 backdrop-blur transition-colors duration-fast hover:border-hairline-strong hover:text-ink"
              >
                <span className="flex h-2 w-2 rounded-full bg-accent animate-pulse" />
                <span className="truncate">The AI interview room</span>
                <span aria-hidden className="h-3 w-px bg-hairline" />
                <span className="shrink-0 text-accent font-semibold">Explore platform</span>
                <ArrowRight className="h-3 w-3 shrink-0 text-accent transition-transform duration-fast group-hover:translate-x-0.5" aria-hidden />
              </a>

              <h1 data-enter id="hero-heading" className="t-display mt-6 text-balance">
                Interview practice
                <br className="hidden sm:block" /> that{' '}
                <span className="gradient-text">talks back.</span>
              </h1>

              <p data-enter className="t-lead mt-5 max-w-xl text-muted">
                The premier AI interview platform for engineering candidates and modern hiring teams.
                Experience conversational voice mock rounds, integrated live coding, resume-anchored questions,
                and deep 10-point analytics without scheduling friction.
              </p>

              <div data-enter className="mt-8 flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
                <Link to={user ? "/interview/create" : "/register"} className="btn btn-primary btn-xl w-full sm:w-auto shadow-2">
                  Start Practicing <ArrowRight className="h-4 w-4" aria-hidden />
                </Link>
                <a href="#showcase" className="btn btn-secondary btn-xl w-full sm:w-auto">
                  <Play className="h-4 w-4 text-accent" aria-hidden /> Explore Platform
                </a>
              </div>

              <ul data-enter className="mt-7 flex flex-wrap gap-x-5 gap-y-2.5 text-xs text-muted">
                {[
                  'Voice-native turn-taking',
                  'In-browser code editor',
                  'Resume-aware questioning',
                  'Instant 10-point scored report',
                ].map((t) => (
                  <li key={t} className="inline-flex items-center gap-1.5 font-medium">
                    <Check className="h-3.5 w-3.5 text-success-500" strokeWidth={2.5} aria-hidden />
                    {t}
                  </li>
                ))}
              </ul>
            </div>

            <div data-enter className="min-w-0">
              <HeroMock />
            </div>
          </div>
        </section>

        {/* ── 3. Trust Indicators Bar ───────────────────────────────────── */}
        <section aria-label="Platform Highlights" className="relative border-y border-hairline bg-surface/60 backdrop-blur-sm">
          <div className="container-page mx-auto max-w-6xl py-8">
            <div className="grid grid-cols-2 gap-6 sm:grid-cols-4 sm:gap-8">
              {TRUST_METRICS.map((metric) => (
                <div key={metric.label} className="flex flex-col items-center sm:items-start text-center sm:text-left">
                  <span className="text-2xl sm:text-3xl font-extrabold tracking-tight text-ink font-mono bg-gradient-to-r from-ink via-accent to-ai bg-clip-text text-transparent">
                    {metric.value}
                  </span>
                  <span className="text-xs font-semibold text-ink mt-0.5">{metric.label}</span>
                  <span className="text-2xs text-subtle mt-0.5">{metric.desc}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ── Simulated Rounds Strip ─────────────────────────────────────── */}
        <section aria-labelledby="rounds-heading" className="border-b border-hairline bg-canvas-inset/50 py-4">
          <div className="container-page mx-auto flex max-w-6xl flex-col gap-3 sm:flex-row sm:items-center sm:gap-6">
            <p id="rounds-heading" className="shrink-0 text-2xs font-semibold uppercase tracking-[0.16em] text-faint">
              Specialized Tracks
            </p>
            <ul className="flex flex-wrap items-center gap-1.5">
              {ROUNDS.map((round) => (
                <li
                  key={round}
                  className="rounded-full border border-hairline bg-surface px-3 py-1 text-2xs font-medium text-muted hover:border-hairline-strong transition-colors"
                >
                  {round}
                </li>
              ))}
            </ul>
            <span className="hidden shrink-0 items-center gap-1.5 text-2xs text-subtle sm:ml-auto sm:flex">
              <Waves className="h-3.5 w-3.5 text-ai" aria-hidden />
              Real-time voice &amp; code synchronization
            </span>
          </div>
        </section>

        {/* ── 4. Product Showcase ───────────────────────────────────────── */}
        <section id="showcase" aria-labelledby="showcase-heading" className="container-page max-w-6xl scroll-mt-28 py-16 sm:py-24">
          <SectionHead
            id="showcase-heading"
            eyebrow="Interactive Tour"
            title="A closer look inside the platform."
            description="Explore the live interview room, in-session code workspace, diagnostic score reports, and preparation dashboard."
          />
          <ProductShowcase />
        </section>

        {/* ── 5. Feature Cards ──────────────────────────────────────────── */}
        <section id="features" aria-labelledby="features-heading" className="border-t border-hairline bg-inset py-16 sm:py-24">
          <div className="container-page max-w-6xl scroll-mt-28">
            <SectionHead
              id="features-heading"
              eyebrow="Core Architecture"
              title="Everything a real technical round demands."
              description="Conversational audio, live code execution, resume intelligence, and structured evaluation—unified into a seamless loop."
            />

            <div className="grid gap-5 lg:grid-cols-6">
              {FEATURES.map((f) => <FeatureCard key={f.title} {...f} />)}

              <article data-reveal className="card relative overflow-hidden p-6 sm:p-8 lg:col-span-6 border-accent/20 bg-gradient-to-br from-surface via-surface to-accent-soft/30">
                <div aria-hidden className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-accent/15 blur-3xl" />
                <div className="relative grid gap-8 lg:grid-cols-[1.1fr_0.9fr] lg:items-center">
                  <div className="min-w-0">
                    <span className={`grid h-11 w-11 place-items-center rounded-xl ${ICON_TONE.success}`} aria-hidden>
                      <Shield className="h-5 w-5" strokeWidth={1.75} />
                    </span>
                    <h3 className="t-h2 mt-5 text-balance text-ink">Comprehensive Proctoring &amp; Integrity Suite</h3>
                    <p className="t-body mt-3 max-w-xl text-muted">
                      Engineered for colleges, bootcamps, and hiring teams administering screenings at scale.
                      Enforce strict fullscreen rules, verify webcams, flag focus drops, and ensure authentic assessment results.
                    </p>
                    <div className="mt-6 flex flex-wrap gap-2">
                      {PROCTOR_POINTS.map(({ icon: Icon, label }) => (
                        <span
                          key={label}
                          className="inline-flex items-center gap-2 rounded-full border border-hairline bg-surface px-3 py-1.5 text-2xs font-medium text-muted"
                        >
                          <Icon className="h-3.5 w-3.5 text-success-500" aria-hidden />
                          {label}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="relative mx-auto flex aspect-[4/3] w-full max-w-sm items-center justify-center rounded-2xl border border-hairline bg-canvas-inset" aria-hidden>
                    <span className="absolute h-40 w-40 rounded-full border border-accent/20" />
                    <span className="absolute h-28 w-28 rounded-full border border-accent/30" />
                    <span className="absolute h-16 w-16 rounded-full border border-accent/40" />
                    <span className="relative grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-accent to-ai text-white shadow-3">
                      <Shield className="h-6 w-6" strokeWidth={1.75} />
                    </span>
                    <span className="absolute left-5 top-5 rounded-full border border-hairline bg-surface px-2.5 py-1 text-2xs text-muted">Full screen locked</span>
                    <span className="absolute bottom-5 right-5 inline-flex items-center gap-1.5 rounded-full border border-hairline bg-surface px-2.5 py-1 text-2xs text-muted">
                      <span className="h-1.5 w-1.5 rounded-full bg-success-500" /> Active Video Stream
                    </span>
                  </div>
                </div>
              </article>
            </div>
          </div>
        </section>

        {/* ── 6. How it works ───────────────────────────────────────────── */}
        <section id="how-it-works" aria-labelledby="how-heading" className="container-page max-w-6xl scroll-mt-28 py-16 sm:py-24">
          <SectionHead
            id="how-heading"
            eyebrow="The Practice Loop"
            title="Three steps to interview mastery."
            description="Sit a comprehensive mock round without scheduling delays, peer coordination, or awkward calendar invites."
          />

          <ol className="relative grid gap-5 lg:grid-cols-3">
            <span aria-hidden className="absolute left-[16.6%] right-[16.6%] top-16 hidden border-t border-dashed border-hairline-strong lg:block" />
            {STEPS.map((s) => (
              <li key={s.n} data-reveal className="card-interactive group relative flex flex-col p-6 sm:p-7">
                <div className="flex items-center justify-between">
                  <span className="grid h-12 w-12 place-items-center rounded-2xl border border-hairline bg-surface-2 text-accent shadow-1" aria-hidden>
                    <s.icon className="h-5 w-5" strokeWidth={1.75} />
                  </span>
                  <span className="num text-4xl font-semibold text-hairline-strong transition-colors duration-base group-hover:text-accent/40" aria-hidden>
                    {s.n}
                  </span>
                </div>
                <h3 className="t-h3 mt-6 text-ink">{s.title}</h3>
                <p className="t-body mt-2">{s.desc}</p>
              </li>
            ))}
          </ol>

          <div data-reveal className="mt-12 flex flex-col items-center justify-between gap-5 rounded-2xl border border-hairline bg-gradient-to-r from-accent-soft/70 via-surface to-ai-soft/50 p-6 sm:flex-row sm:p-8 shadow-2">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-ink">Ready to simulate your next engineering round?</p>
              <p className="mt-1 text-sm text-muted">Select your target stack and begin a mock interview in under two minutes.</p>
            </div>
            <Link to={user ? "/interview/create" : "/register"} className="btn btn-primary btn-lg w-full shrink-0 sm:w-auto shadow-1">
              Start Free Practice <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          </div>
        </section>

        {/* ── 7. Organization Solutions ─────────────────────────────────── */}
        <section id="organizations" aria-labelledby="org-heading" className="border-y border-hairline bg-inset py-16 sm:py-24">
          <div className="container-page max-w-6xl scroll-mt-28">
            <div className="grid items-center gap-12 lg:grid-cols-[1fr_1fr]">
              <div data-reveal>
                <p className="eyebrow mb-3 flex items-center gap-2">
                  <span aria-hidden className="h-px w-6 bg-accent/60" />
                  Universities &amp; Hiring Teams
                </p>
                <h2 id="org-heading" className="t-h1 text-balance text-ink">
                  Standardized screening and placement prep at scale.
                </h2>
                <p className="t-lead mt-4 text-muted">
                  Empower college placement departments, technical bootcamps, and talent acquisition teams
                  to conduct automated, proctored assessments with instant candidate ranking.
                </p>

                <div className="mt-8 space-y-4">
                  {[
                    ['Branded Campaign Links', 'Generate shareable join codes with custom time limits, questions, and difficulty.'],
                    ['Automated Scorecards', 'Receive instant 10-point candidate evaluations and code quality diagnostics.'],
                    ['Leaderboards & CSV Export', 'Filter candidates by score, review violation alerts, and export data in one click.'],
                    ['Built-in Proctoring', 'Detect fullscreen exits, tab switches, and webcam stream anomalies automatically.'],
                  ].map(([title, desc]) => (
                    <div key={title} className="flex items-start gap-3">
                      <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-accent-soft text-accent">
                        <Check className="h-3 w-3" strokeWidth={2.5} />
                      </span>
                      <div>
                        <p className="text-sm font-semibold text-ink">{title}</p>
                        <p className="text-2xs text-muted mt-0.5">{desc}</p>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="mt-8 flex flex-wrap gap-3">
                  <Link to="/org/register" className="btn btn-primary btn-lg">
                    Register Organization <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link to="/org/login" className="btn btn-secondary btn-lg">
                    Sign in to Portal
                  </Link>
                </div>
              </div>

              <div data-reveal className="relative">
                <div aria-hidden className="absolute -inset-4 -z-10 rounded-[2rem] bg-gradient-to-tr from-accent/20 via-ai/15 to-transparent blur-2xl" />
                <div className="overflow-hidden rounded-2xl border border-hairline bg-surface p-5 sm:p-6 shadow-3">
                  <div className="flex items-center justify-between border-b border-hairline pb-4">
                    <div>
                      <p className="text-xs font-semibold text-ink">Sample Campus Campaign Preview (Simulated Data)</p>
                      <p className="text-2xs text-subtle">Batch of 2026 · Software Engineering Screening</p>
                    </div>
                    <span className="rounded-full bg-accent-soft px-2.5 py-0.5 text-2xs font-semibold text-accent">
                      Campaign Simulation
                    </span>
                  </div>

                  <div className="mt-5 space-y-3">
                    <p className="text-2xs font-semibold uppercase tracking-wider text-faint">Sample Candidate Leaderboard (Illustrative)</p>
                    {[
                      { name: 'Aarav Mehta', score: '9.2 / 10', violations: 0, status: 'Recommended', color: 'text-success-500' },
                      { name: 'Priya Sharma', score: '8.8 / 10', violations: 0, status: 'Recommended', color: 'text-success-500' },
                      { name: 'Rohan Gupta', score: '8.3 / 10', violations: 1, status: 'Reviewed', color: 'text-warning-500' },
                      { name: 'Ananya Iyer', score: '7.9 / 10', violations: 0, status: 'Qualified', color: 'text-accent' },
                    ].map((cand, idx) => (
                      <div key={idx} className="flex items-center justify-between rounded-xl border border-hairline bg-surface-2 p-3 text-xs">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-canvas text-2xs font-mono font-semibold text-faint">
                            #{idx + 1}
                          </span>
                          <span className="font-medium text-ink truncate">{cand.name}</span>
                        </div>
                        <div className="flex shrink-0 items-center gap-3">
                          <span className="font-semibold text-ink font-mono">{cand.score}</span>
                          <span className={`text-2xs font-semibold ${cand.color}`}>{cand.status}</span>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="mt-5 flex items-center justify-between border-t border-hairline pt-4 text-2xs text-subtle">
                    <span>Campaign Join Code: <strong className="font-mono text-ink">ENG-2026-CAMPUS</strong></span>
                    <span className="text-accent hover:underline cursor-pointer">Export CSV</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ── 8. Testimonials ───────────────────────────────────────────── */}
        <section id="reviews" aria-labelledby="reviews-heading" className="container-page max-w-6xl scroll-mt-28 py-16 sm:py-24">
          <SectionHead
            id="reviews-heading"
            eyebrow="Proven Impact"
            title="Trusted by mentors, evaluators, and candidates."
            description="Real feedback from academic advisors and engineers who elevated their technical interview performance."
          />
          <div className="grid gap-5 md:grid-cols-3">
            {REVIEWS.map((r) => <ReviewCard key={r.name} {...r} />)}
          </div>
        </section>

        {/* ── 9. Pricing ────────────────────────────────────────────────── */}
        <section id="pricing" aria-labelledby="pricing-heading" className="border-y border-hairline bg-inset py-16 sm:py-24">
          <div className="container-page max-w-6xl scroll-mt-28">
            <SectionHead
              id="pricing-heading"
              eyebrow="Transparent Plans"
              title="Start free. Scale when you're ready."
              description="Transparent tiers for individual job-seekers and campus placement departments."
            />

            <div className="mx-auto grid max-w-5xl items-stretch gap-6 md:grid-cols-3">
              <PriceCard {...PLANS[0]} to={user ? '/dashboard' : '/register'} />
              <PriceCard
                {...PLANS[1]}
                cta={user?.plan === 'pro' ? 'Current Plan (Pro)' : 'Upgrade to Pro'}
                onCtaClick={handleUpgradeClick}
              />
              <PriceCard {...PLANS[2]} />
            </div>

            <p className="mt-8 text-center text-2xs text-subtle">
              Individual Candidate Pro is a one-time upgrade in INR. Organization campaigns feature custom billing, tailored evaluation templates, and institutional support.
            </p>
          </div>
        </section>

        {/* ── 10. FAQ Section ───────────────────────────────────────────── */}
        <section id="faq" aria-labelledby="faq-heading" className="container-page max-w-3xl scroll-mt-28 py-16 sm:py-24">
          <SectionHead
            id="faq-heading"
            eyebrow="Common Questions"
            title="Frequently asked questions."
            description="Everything you need to know about our voice AI, live coding environment, resume intelligence, and security."
          />

          <div className="divide-y divide-hairline rounded-2xl border border-hairline bg-surface p-6 sm:p-8 shadow-2">
            {FAQS.map((item, idx) => (
              <FaqItem
                key={idx}
                item={item}
                isOpen={openFaq === idx}
                onToggle={() => setOpenFaq(openFaq === idx ? -1 : idx)}
              />
            ))}
          </div>
        </section>

        {/* ── 11. Final Call To Action ──────────────────────────────────── */}
        <section aria-labelledby="cta-heading" className="border-t border-hairline bg-gradient-to-b from-canvas to-surface-2 py-16 sm:py-24">
          <div className="container-page mx-auto max-w-4xl text-center">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-accent/25 bg-accent-soft px-3.5 py-1 text-xs font-semibold text-accent">
              <Sparkles className="h-3.5 w-3.5" /> Start practicing today
            </span>
            <h2 id="cta-heading" className="t-display mt-6 text-balance text-ink">
              Your next tech interview is the one you can repeat.
            </h2>
            <p className="t-lead mx-auto mt-4 max-w-xl text-muted">
              Stop guessing how you come across. Experience high-fidelity technical mock rounds,
              real-time voice dialogue, and detailed diagnostic reports today.
            </p>

            <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
              <Link to={user ? "/interview/create" : "/register"} className="btn btn-primary btn-xl shadow-2">
                Start Practicing Free <ArrowRight className="h-4 w-4" />
              </Link>
              <Link to="/org/register" className="btn btn-secondary btn-xl">
                <Building2 className="h-4 w-4 text-accent" /> Organization Workspace
              </Link>
            </div>

            <p className="mt-4 text-2xs text-subtle">
              3 free mock rounds · No credit card required · Instant setup in under 2 minutes
            </p>
          </div>
        </section>

        {/* ── 12. Contact Form ──────────────────────────────────────────── */}
        <section id="contact" aria-labelledby="contact-heading" className="container-page max-w-6xl scroll-mt-28 py-16 sm:py-20 border-t border-hairline">
          <div data-reveal className="overflow-hidden rounded-[var(--r-2xl)] border border-hairline bg-surface shadow-2">
            <div className="grid lg:grid-cols-[0.95fr_1.05fr]">
              <div className="relative overflow-hidden border-b border-hairline bg-gradient-to-br from-accent-soft/80 via-surface to-ai-soft/60 p-7 sm:p-9 lg:border-b-0 lg:border-r">
                <div aria-hidden className="pointer-events-none absolute -right-12 -top-12 h-52 w-52 rounded-full bg-accent/15 blur-3xl" />
                <p className="eyebrow mb-3">Get in Touch</p>
                <h2 id="contact-heading" className="t-h2 text-balance text-ink">
                  Questions? We&apos;re here to help.
                </h2>
                <p className="t-body mt-3 max-w-md text-muted">
                  Whether you&apos;re an engineering candidate preparing for interviews, an educator organizing
                  campus placement drives, or an enterprise engineering team looking for custom evaluations—reach out to us directly.
                </p>

                <ul className="mt-8 space-y-4">
                  {[
                    [GraduationCap, 'Engineering Candidates', 'Simulate company-specific rounds and refine your communication.'],
                    [Building2, 'Universities & Colleges', 'Conduct standardized batch screening with automated evaluation.'],
                    [Briefcase, 'Enterprise Hiring Teams', 'Deploy proctored interview pipelines with integrated code assessment.'],
                  ].map(([Icon, title, desc]) => (
                    <li key={title} className="flex items-start gap-3">
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-hairline bg-surface/80 text-accent shadow-sm" aria-hidden>
                        <Icon className="h-4 w-4" strokeWidth={1.75} />
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-ink">{title}</p>
                        <p className="mt-0.5 text-2xs leading-relaxed text-subtle">{desc}</p>
                      </div>
                    </li>
                  ))}
                </ul>

                <div className="mt-8 flex items-center gap-2 text-2xs text-subtle">
                  <Users className="h-3.5 w-3.5 text-accent" aria-hidden />
                  Replies sent via Resend API directly to your email inbox.
                </div>
              </div>

              <div className="p-7 sm:p-9">
                <form onSubmit={handleContactSubmit} className="flex flex-col gap-4">
                  <Input
                    type="email"
                    label="Email Address"
                    placeholder="you@example.com"
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                    disabled={sendingContact}
                    required
                  />
                  <Textarea
                    label="Message"
                    placeholder="Tell us about the role, batch, or company requirements you're preparing for..."
                    rows={5}
                    value={contactMessage}
                    onChange={(e) => setContactMessage(e.target.value)}
                    disabled={sendingContact}
                    required
                  />
                  <Button type="submit" size="lg" loading={sendingContact} disabled={sendingContact} icon={<Send className="h-4 w-4" aria-hidden />}>
                    {sendingContact ? 'Sending Message…' : 'Send Message'}
                  </Button>
                  <p className="text-2xs leading-relaxed text-faint">
                    Messages are delivered directly to the IntervuSetu engineering team. No marketing spam.
                  </p>
                </form>
              </div>
            </div>
          </div>
        </section>
      </main>

      <UpgradeModal isOpen={showUpgradeModal} onClose={() => setShowUpgradeModal(false)} />

      {/* ── Footer ────────────────────────────────────────────────────── */}
      <footer className="border-t border-hairline bg-canvas">
        <div className="container-page mx-auto max-w-6xl py-12 sm:py-16">
          <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1fr]">
            <div className="max-w-sm">
              <BrandLogo to="/" size="md" className="tap-link w-fit" />
              <p className="mt-4 text-sm leading-relaxed text-muted">
                The premier AI interview platform for engineering candidates and modern hiring teams. Practice voice-first dialogue, live code execution, and in-depth performance analysis.
              </p>
              <div className="mt-5 flex items-center gap-2 text-2xs text-subtle">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-hairline bg-surface px-2.5 py-1">
                  <span className="h-1.5 w-1.5 rounded-full bg-success-500" aria-hidden />
                  All Systems Operational
                </span>
              </div>
            </div>

            {FOOTER_GROUPS.map((group) => (
              <nav key={group.title} aria-label={group.title}>
                <p className="text-2xs font-semibold uppercase tracking-[0.14em] text-faint">{group.title}</p>
                <ul className="mt-4 space-y-2.5">
                  {group.links.map(([label, href]) => (
                    <li key={label}>
                      {href.startsWith('#') ? (
                        <a
                          href={href}
                          className="tap-link rounded-sm text-xs text-muted transition-colors duration-fast hover:text-ink focus-visible:text-ink"
                        >
                          {label}
                        </a>
                      ) : (
                        <Link
                          to={href}
                          className="tap-link rounded-sm text-xs text-muted transition-colors duration-fast hover:text-ink focus-visible:text-ink"
                        >
                          {label}
                        </Link>
                      )}
                    </li>
                  ))}
                </ul>
              </nav>
            ))}
          </div>

          <div className="mt-12 flex flex-col items-start justify-between gap-4 border-t border-hairline pt-6 sm:flex-row sm:items-center">
            <p className="text-2xs text-subtle">© {new Date().getFullYear()} IntervuSetu. All rights reserved.</p>
            <p className="flex items-center gap-1.5 text-2xs text-subtle">
              Engineered for candidates and organizations
              <Heart className="h-3.5 w-3.5 text-accent" aria-hidden />
            </p>
          </div>
        </div>
      </footer>
    </div>
  )
}
