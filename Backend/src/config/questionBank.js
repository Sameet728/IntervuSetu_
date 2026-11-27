// Curated, round-aware question bank. Used to guarantee that offline/local
// generation stays true to the selected round even when a small on-device
// model drifts back to generic technical questions.

const HR_QUESTIONS = [
  {
    topic: "Motivation",
    question: "What attracted you to this role, and which part of the work are you most excited to grow into?",
    expectedAnswer: "A specific reason for the role, connection to their strengths, and a credible growth direction.",
  },
  {
    topic: "Career Goals",
    question: "Where do you want your career to be in the next two to three years, and what would this role need to offer for that to happen?",
    expectedAnswer: "Clear, realistic goals and a link between the role and their development.",
  },
  {
    topic: "Teamwork",
    question: "Describe how you like to work within a team. What role do you naturally take when a group is under pressure?",
    expectedAnswer: "Self-aware collaboration style with a concrete example of behaviour under pressure.",
  },
  {
    topic: "Conflict",
    question: "Tell me about a disagreement with a colleague and how you handled it. What did you learn about working with others?",
    expectedAnswer: "Respectful handling of disagreement, listening, and a constructive resolution.",
  },
  {
    topic: "Feedback",
    question: "What is the most useful piece of feedback you have received, and what changed in the way you work afterwards?",
    expectedAnswer: "Openness to feedback, specific behavioural change, and self-awareness.",
  },
  {
    topic: "Ownership",
    question: "Tell me about something you owned end to end. How did you keep it moving without being asked?",
    expectedAnswer: "Clear ownership, initiative, follow-through, and measurable outcome.",
  },
  {
    topic: "Priorities",
    question: "How do you decide what to focus on when several people need something from you at the same time?",
    expectedAnswer: "A practical prioritisation approach with stakeholder communication and trade-offs.",
  },
  {
    topic: "Work Environment",
    question: "What kind of work environment brings out your best work, and what environment makes you less effective?",
    expectedAnswer: "Honest self-awareness and a mature view of fit rather than a list of demands.",
  },
  {
    topic: "Failure & Learning",
    question: "Tell me about a time you missed a commitment. What happened, and what did you change afterwards?",
    expectedAnswer: "Accountability, honest reflection, and a concrete improvement.",
  },
  {
    topic: "Communication",
    question: "How do you make sure a quiet teammate is heard, or a complex idea is understood by a non-technical audience?",
    expectedAnswer: "Empathy, inclusion, plain-language explanation, and checking understanding.",
  },
  {
    topic: "Adaptability",
    question: "How do you respond when priorities change suddenly or the requirements are not fully clear?",
    expectedAnswer: "Comfort with ambiguity, clarifying questions, and pragmatic re-planning.",
  },
  {
    topic: "Values",
    question: "What is a principle you will not compromise on at work, and how has it shaped a decision you made?",
    expectedAnswer: "A credible value supported by a real decision and its consequences.",
  },
];

const BEHAVIORAL_QUESTIONS = [
  {
    topic: "Ownership & Failure",
    question: "Tell me about a project that did not go as planned. What was your role, what went wrong, and what did you change?",
    expectedAnswer: "STAR structure, personal ownership, honest diagnosis, and a concrete correction.",
  },
  {
    topic: "Conflict & Collaboration",
    question: "Walk me through a time you disagreed with a teammate or manager. How did you move the decision forward?",
    expectedAnswer: "STAR plus listening, evidence-based influence, and a constructive outcome.",
  },
  {
    topic: "Leadership",
    question: "Describe a time you led a group without formal authority. What did you do to create alignment?",
    expectedAnswer: "STAR plus influence, clarity, delegation, and measurable team outcome.",
  },
  {
    topic: "Pressure",
    question: "Tell me about your highest-pressure deadline. How did you decide what to cut or protect?",
    expectedAnswer: "STAR plus prioritisation, communication, and a deliberate trade-off.",
  },
  {
    topic: "Ambiguity",
    question: "Describe a situation where the problem was ambiguous. How did you create clarity before acting?",
    expectedAnswer: "STAR plus clarifying questions, assumptions, and validation with stakeholders.",
  },
  {
    topic: "Feedback",
    question: "Tell me about a time you received difficult feedback. What was your first reaction, and what did you do next?",
    expectedAnswer: "STAR plus emotional awareness, reflection, and visible behaviour change.",
  },
  {
    topic: "Mentoring",
    question: "Describe a time you helped someone else grow. What did you change about your approach for them?",
    expectedAnswer: "STAR plus tailored coaching, patience, and a clear growth outcome.",
  },
  {
    topic: "Cross-functional",
    question: "Tell me about a time you had to align engineering, design, or business stakeholders with competing priorities.",
    expectedAnswer: "STAR plus stakeholder mapping, shared goals, and a documented decision.",
  },
  {
    topic: "Initiatives",
    question: "Describe a change you introduced that nobody asked for. Why did it matter, and how did you get it adopted?",
    expectedAnswer: "STAR plus initiative, value framing, adoption effort, and impact.",
  },
  {
    topic: "Mistakes",
    question: "Tell me about a mistake you made that affected someone else. How did you repair the situation?",
    expectedAnswer: "STAR plus accountability, transparency, repair, and prevention.",
  },
  {
    topic: "Ethics",
    question: "Describe a time you had to push back on a request that felt wrong. What did you say, and what happened?",
    expectedAnswer: "STAR plus professional courage, reasoning, and respect for consequences.",
  },
  {
    topic: "Growth",
    question: "Tell me about a skill you deliberately built over the last year. How did you measure whether it worked?",
    expectedAnswer: "STAR plus deliberate practice, feedback loops, and evidence of improvement.",
  },
];

const TECHNICAL_QUESTIONS = {
  frontend: [
    {
      topic: "Rendering & Reconciliation",
      question: "Walk me through how React reconciles a state update, and where that model starts to break down in a large application.",
      expectedAnswer: "Render phase versus commit phase, keyed reconciliation, memoisation limits, and profiling.",
    },
    {
      topic: "State Architecture",
      question: "How do you decide between local state, shared state, and server state in a complex frontend, and what goes wrong when that boundary is wrong?",
      expectedAnswer: "Ownership, caching, invalidation, derived state, and avoiding global state for everything.",
    },
    {
      topic: "Performance",
      question: "A product page is slow but the bundle is already small. How do you find and fix the real bottleneck?",
      expectedAnswer: "Profiling, rendering cost, network waterfall, image/font loading, long tasks, and Core Web Vitals.",
    },
    {
      topic: "Accessibility",
      question: "How would you audit and improve keyboard and screen-reader accessibility on a component library?",
      expectedAnswer: "Semantics, focus management, labels, contrast, keyboard paths, and automated plus manual testing.",
    },
    {
      topic: "Browser Internals",
      question: "Explain what happens between a user entering a URL and the page becoming interactive. Where would you optimise?",
      expectedAnswer: "DNS, TCP/TLS, HTML parsing, CSSOM, JS execution, hydration, and critical rendering path.",
    },
    {
      topic: "Security",
      question: "What frontend security risks would you check before shipping a user-generated content feature, and how do you mitigate them?",
      expectedAnswer: "XSS, CSP, sanitisation, safe rendering, CSRF assumptions, and third-party script risk.",
    },
    {
      topic: "Data Fetching",
      question: "How do you handle retries, cancellation, and stale data when several components request the same endpoint?",
      expectedAnswer: "Request deduplication, abort signals, cache keys, invalidation, and consistent loading/error states.",
    },
    {
      topic: "Testing",
      question: "What does a healthy frontend test suite look like to you, and which behaviours must never rely only on snapshots?",
      expectedAnswer: "Unit plus integration focus, user-centric queries, critical flows, and limited snapshot use.",
    },
    {
      topic: "SSR & Hydration",
      question: "When would you choose server rendering or static generation over a client-rendered app, and what new failure modes do you take on?",
      expectedAnswer: "Time-to-content, SEO, caching, hydration mismatches, and server cost.",
    },
    {
      topic: "CSS & Layout",
      question: "How do you debug a layout that is correct on desktop but breaks on small screens or with long translated text?",
      expectedAnswer: "Intrinsic sizing, flex/grid constraints, overflow, logical properties, and real-content testing.",
    },
  ],
  backend: [
    {
      topic: "Database Consistency",
      question: "Explain how you would choose between transactions, optimistic locking, and a queue for a workflow that updates the same record concurrently.",
      expectedAnswer: "Contention profile, correctness needs, retries, idempotency, and failure visibility.",
    },
    {
      topic: "API Design",
      question: "How do you design an endpoint that is safe to retry when the client times out after the server has already done the work?",
      expectedAnswer: "Idempotency keys, deduplication storage, consistent responses, and bounded retention.",
    },
    {
      topic: "Caching",
      question: "Walk me through a cache design for a read-heavy service. How do you avoid stale data and a thundering herd on expiry?",
      expectedAnswer: "Key design, TTLs, stampedes, request coalescing, invalidation, and observability.",
    },
    {
      topic: "Queues & Async Work",
      question: "When would you move work to a queue instead of doing it inline, and how do you handle duplicate or failed messages?",
      expectedAnswer: "Latency budgets, decoupling, idempotency, retries, dead-letter queues, and backpressure.",
    },
    {
      topic: "Concurrency",
      question: "Describe a race condition you have seen in a backend service. How was it detected and fixed?",
      expectedAnswer: "A concrete race, reproduction, atomicity/locking, and regression tests.",
    },
    {
      topic: "Observability",
      question: "A service is slow only for a small percentage of users. What signals would you inspect first?",
      expectedAnswer: "Structured logs, traces, percentiles, dependency latency, and correlations by region or version.",
    },
    {
      topic: "Security",
      question: "How would you design authentication and authorization for a multi-tenant API without leaking data across tenants?",
      expectedAnswer: "Identity, short-lived credentials, scoped authorization, tenancy filters, and auditability.",
    },
    {
      topic: "Testing",
      question: "Which parts of a backend service should be covered by integration tests rather than unit tests, and why?",
      expectedAnswer: "Database boundaries, serialization, auth, queues, and failure paths.",
    },
    {
      topic: "Scaling",
      question: "Your service is CPU-bound and latency is rising. What would you measure before adding more machines?",
      expectedAnswer: "Saturation, tail latency, query plans, allocations, traffic mix, and vertical bottlenecks.",
    },
    {
      topic: "Reliability",
      question: "How do you design a background job that must never silently disappear, while still allowing safe retries?",
      expectedAnswer: "Durable storage, leases, heartbeats, idempotent handlers, retries, and dead-letter handling.",
    },
  ],
  data: [
    {
      topic: "Model Evaluation",
      question: "How do you choose evaluation metrics for an imbalanced classification problem, and what failure modes do accuracy scores hide?",
      expectedAnswer: "Precision/recall trade-offs, class imbalance, calibration, and business cost of errors.",
    },
    {
      topic: "Feature Engineering",
      question: "How do you prevent leakage when building features from time-ordered data?",
      expectedAnswer: "Point-in-time joins, time-based splits, and avoiding future information.",
    },
    {
      topic: "Experimentation",
      question: "How would you design and interpret an A/B test for a change that affects only a small share of users?",
      expectedAnswer: "Power, randomisation, guardrail metrics, segment analysis, and practical significance.",
    },
    {
      topic: "Data Pipelines",
      question: "How do you make a daily data pipeline reliable when upstream files arrive late or incomplete?",
      expectedAnswer: "Idempotent runs, freshness checks, backfills, alerting, and data contracts.",
    },
    {
      topic: "Model Deployment",
      question: "What would you monitor after deploying a model to production, beyond its training accuracy?",
      expectedAnswer: "Input drift, output drift, latency, fallbacks, and delayed outcome metrics.",
    },
    {
      topic: "SQL & Scale",
      question: "A query that worked on a small dataset is now timing out. How do you diagnose and improve it?",
      expectedAnswer: "Query plan, indexes, cardinality, partitioning, and reducing data movement.",
    },
  ],
  devops: [
    {
      topic: "Deployments",
      question: "How would you design a deployment process that allows fast releases with a reliable rollback?",
      expectedAnswer: "Artifacts, immutable builds, staged rollout, health checks, and rollback triggers.",
    },
    {
      topic: "Infrastructure as Code",
      question: "How do you review infrastructure changes safely when several teams share the same cloud account?",
      expectedAnswer: "Plan review, ownership boundaries, policy checks, and drift detection.",
    },
    {
      topic: "Observability",
      question: "What would you put on a dashboard for a new service, and which alerts would actually wake someone up?",
      expectedAnswer: "SLOs, error rate, saturation, dependency health, and actionable burn-rate alerts.",
    },
    {
      topic: "Incident Response",
      question: "Walk me through your first ten minutes when a production deployment starts causing errors.",
      expectedAnswer: "Triage, blast-radius containment, rollback, communication, and evidence preservation.",
    },
    {
      topic: "Containers",
      question: "How do you keep container images small, reproducible, and free of secrets?",
      expectedAnswer: "Minimal base images, lockfiles, multi-stage builds, secret injection, and scanning.",
    },
    {
      topic: "Cost & Capacity",
      question: "How do you find and reduce cloud cost without degrading reliability?",
      expectedAnswer: "Attribution, idle capacity, right-sizing, storage lifecycle, and guardrails.",
    },
  ],
  product: [
    {
      topic: "Discovery",
      question: "How do you decide whether a requested feature is worth building before committing engineering time?",
      expectedAnswer: "Problem evidence, alternatives, opportunity size, and a cheap validation path.",
    },
    {
      topic: "Prioritisation",
      question: "How have you handled a situation where sales, engineering, and users all wanted different priorities?",
      expectedAnswer: "Explicit criteria, trade-offs, stakeholder alignment, and a documented decision.",
    },
    {
      topic: "Metrics",
      question: "Pick a product metric you would protect. How could it be gamed, and what guardrail would you add?",
      expectedAnswer: "Metric definition, perverse incentives, and paired quality or retention guardrails.",
    },
    {
      topic: "Experimentation",
      question: "When is an A/B test the wrong tool for a product decision, and what would you do instead?",
      expectedAnswer: "Low-traffic or long-term effects, qualitative research, staged launches, and holdouts.",
    },
    {
      topic: "Specification",
      question: "What belongs in a product spec, and what should be left for the engineering team to decide?",
      expectedAnswer: "Problem, constraints, outcomes, and non-goals versus implementation choices.",
    },
  ],
  general: [
    {
      topic: "Data Structures",
      question: "How do you choose between a hash map, a tree, and a sorted array for a lookup-heavy service, and what changes at scale?",
      expectedAnswer: "Complexity, memory, ordering, cache locality, and concurrency.",
    },
    {
      topic: "Networking",
      question: "What happens when an HTTP request is slow at the network layer, and which tools would you use to isolate it?",
      expectedAnswer: "DNS, connection setup, TLS, retransmits, proxies, and tracing.",
    },
    {
      topic: "Testing",
      question: "How do you decide what deserves a unit test, an integration test, and an end-to-end test?",
      expectedAnswer: "Risk, boundary ownership, feedback speed, and critical user journeys.",
    },
    {
      topic: "Security",
      question: "How would you review a feature for injection, authorization, and secret-handling risks before release?",
      expectedAnswer: "Input boundaries, parameterisation, least privilege, secret storage, and threat modelling.",
    },
    {
      topic: "Version Control",
      question: "How do you keep a large shared codebase reviewable when several engineers work on the same area?",
      expectedAnswer: "Small changes, clear contracts, feature flags, and review ownership.",
    },
    {
      topic: "Debugging",
      question: "Describe your process for debugging a bug that only appears in production under load.",
      expectedAnswer: "Reproduction, telemetry, hypothesis testing, isolation, and regression coverage.",
    },
    {
      topic: "Reliability",
      question: "What does idempotency mean in practice, and where have you needed it?",
      expectedAnswer: "Safe retries, deduplication, and consistent outcomes across failures.",
    },
    {
      topic: "Architecture",
      question: "How do you decide whether a new capability should be a module, a service, or part of an existing component?",
      expectedAnswer: "Ownership, change cadence, failure isolation, and operational cost.",
    },
  ],
};

const SYSTEM_DESIGN_QUESTIONS = [
  {
    topic: "URL Shortener",
    question: "Design a URL shortener that serves 100 million redirects per day. Walk me through storage, key generation, caching, and abuse prevention.",
    expectedAnswer: "Key generation, read-heavy cache, expiry, rate limiting, and analytics.",
  },
  {
    topic: "News Feed",
    question: "Design a home feed for a social product. How do you balance fan-out on write versus fan-out on read?",
    expectedAnswer: "Hybrid fan-out, ranking, caching, consistency, and celebrity/hot-key handling.",
  },
  {
    topic: "Real-time Chat",
    question: "Design a real-time chat system that must deliver messages reliably across mobile and web clients.",
    expectedAnswer: "Connection management, ordering, delivery acknowledgements, offline sync, and presence.",
  },
  {
    topic: "Payments",
    question: "Design a payment flow that must never double-charge a customer, even when retries and partial failures occur.",
    expectedAnswer: "Idempotency keys, state machines, ledger consistency, webhooks, and reconciliation.",
  },
  {
    topic: "Rate Limiting",
    question: "Design a distributed rate limiter for an API used by thousands of tenants. How do you keep it fair and fast?",
    expectedAnswer: "Token bucket, central versus local limits, atomicity, and degradation strategy.",
  },
  {
    topic: "Notifications",
    question: "Design a notification platform that sends email, push, and SMS without spamming users during outages.",
    expectedAnswer: "Priority queues, deduplication, preferences, retries, and provider failover.",
  },
  {
    topic: "File Storage",
    question: "Design an upload and sharing service for large files. How do you handle resumability, access control, and cleanup?",
    expectedAnswer: "Chunking, presigned URLs, metadata store, virus scanning, and lifecycle policy.",
  },
  {
    topic: "Search",
    question: "Design search with autocomplete for a large catalogue. How do you keep suggestions fresh and relevant?",
    expectedAnswer: "Index design, prefixes, ranking signals, caching, and freshness trade-offs.",
  },
  {
    topic: "Ride Matching",
    question: "Design a ride-matching service for a city. What are the consistency and latency constraints, and where do they conflict?",
    expectedAnswer: "Geospatial indexing, dispatch, locking, availability, and fallback handling.",
  },
  {
    topic: "Multi-tenant SaaS",
    question: "Design a multi-tenant SaaS backend. How do you isolate tenant data, noisy neighbours, and per-tenant usage limits?",
    expectedAnswer: "Tenancy model, authorization, quotas, isolation, and migration strategy.",
  },
  {
    topic: "Cache Invalidation",
    question: "Design a cache layer for an application with frequent writes. How do you invalidate safely without serving stale data after a deploy?",
    expectedAnswer: "Versioned keys, write-through/invalidate strategy, deploy stamps, and failure fallbacks.",
  },
  {
    topic: "Observability Platform",
    question: "Design a service that ingests application logs and metrics at high volume. How do you handle backpressure and query cost?",
    expectedAnswer: "Buffering, partitioning, retention tiers, sampling, and indexing strategy.",
  },
];

const CODING_QUESTIONS = [
  {
    topic: "LRU Cache",
    question: "Implement an LRU cache with O(1) get and put. Explain the data structures and what happens under concurrent access.",
    expectedAnswer: "Hash map plus doubly linked list, eviction, and concurrency or locking considerations.",
  },
  {
    topic: "Debounce",
    question: "Implement a debounce utility with cancel and flush support. What edge cases would you test?",
    expectedAnswer: "Timer handling, this/args preservation, cancel/flush, and cleanup on unmount.",
  },
  {
    topic: "Promise Pool",
    question: "Implement a function that runs async tasks with a concurrency limit. How do you handle a rejected task without stalling the queue?",
    expectedAnswer: "Worker pool, queue, rejection isolation, and result ordering.",
  },
  {
    topic: "Rate Limiter",
    question: "Implement a token-bucket rate limiter in memory. How would the design change for a distributed service?",
    expectedAnswer: "Refill logic, atomicity, distributed store, and clock drift.",
  },
  {
    topic: "Top K Frequent",
    question: "Given a stream of values, return the top K most frequent efficiently. Explain the complexity and memory trade-offs.",
    expectedAnswer: "Hash counts plus heap or bucket selection, and streaming memory bounds.",
  },
  {
    topic: "Sliding Window",
    question: "Find the longest substring without repeating characters. Explain your invariants and complexity.",
    expectedAnswer: "Two pointers plus last-seen map, shrinking window, and O(n) time.",
  },
  {
    topic: "Event Emitter",
    question: "Implement a small event emitter with on, off, and once. What happens if a listener removes another listener during emit?",
    expectedAnswer: "Subscription storage, snapshot iteration, cleanup, and error isolation.",
  },
  {
    topic: "Deep Clone",
    question: "Implement a deep clone that handles objects, arrays, dates, maps, and cycles. What should not be cloned?",
    expectedAnswer: "Recursion with a seen map, type handling, functions, and prototype considerations.",
  },
  {
    topic: "Retry with Backoff",
    question: "Implement retry with exponential backoff and jitter. How do you avoid retry storms and duplicate side effects?",
    expectedAnswer: "Backoff cap, jitter, idempotency, and max-attempt policy.",
  },
  {
    topic: "Flatten",
    question: "Write a function that flattens a nested object into dot-separated keys. How do you handle arrays and empty objects?",
    expectedAnswer: "Recursive traversal, key construction, arrays, and collision handling.",
  },
  {
    topic: "Virtual List",
    question: "Implement the core calculation for a virtualised list. How do you keep scrolling stable when item heights vary?",
    expectedAnswer: "Viewport range, measurement cache, overscan, and scroll anchoring.",
  },
  {
    topic: "Interval Merge",
    question: "Merge overlapping intervals from an unsorted list. Explain the sort, the merge invariant, and edge cases.",
    expectedAnswer: "Sort by start, sweep, adjacency, and empty/single input handling.",
  },
];

function categoryForRole(role = "") {
  const r = String(role).toLowerCase();
  if (/(data scientist|machine learning|ml engineer|data analyst|analytics|ai engineer)/.test(r)) return "data";
  if (/(devops|sre|site reliability|platform engineer|cloud engineer|infrastructure)/.test(r)) return "devops";
  if (/(product manager|product owner|program manager)/.test(r)) return "product";
  if (/(front|react|vue|angular|ui|ux|web)/.test(r)) return "frontend";
  if (/(back|node|java|python|golang|go engineer|api|server|full.?stack)/.test(r)) return "backend";
  return "general";
}

function normalizeKey(text = "") {
  return String(text).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function shuffle(items, rng = Math.random) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function resolveStack(techStack = [], resumeText = "") {
  const stack = (Array.isArray(techStack) ? techStack : [])
    .map((item) => String(item).trim())
    .filter(Boolean);

  if (stack.length) return stack;

  const fromResume = [];
  const haystack = String(resumeText || "").toLowerCase();
  const known = [
    "React", "Vue", "Angular", "Node.js", "Express", "Next.js", "TypeScript", "JavaScript",
    "Python", "Django", "Flask", "FastAPI", "Java", "Spring Boot", "Go", "Rust", "C++",
    "PostgreSQL", "MySQL", "MongoDB", "Redis", "Kafka", "Docker", "Kubernetes", "AWS",
    "GCP", "Azure", "GraphQL", "REST", "TensorFlow", "PyTorch", "Pandas", "Spark",
  ];
  known.forEach((skill) => {
    if (haystack.includes(skill.toLowerCase())) fromResume.push(skill);
  });
  return fromResume.slice(0, 5);
}

function stackLabel(stack = []) {
  if (!stack.length) return "";
  if (stack.length === 1) return stack[0];
  return `${stack[0]} and ${stack[1]}`;
}

function withStack(question, stack = []) {
  const label = stackLabel(stack);
  if (!label) return question;
  if (/\{stack\}/.test(question)) return question.replace(/\{stack\}/g, label);
  return question;
}

function tagDifficulty(question, difficulty = "medium", index = 0) {
  if (["easy", "medium", "hard"].includes(difficulty)) return difficulty;
  const arc = ["easy", "medium", "medium", "hard", "hard"];
  return arc[index % arc.length];
}

function makeQuestion(entry, questionType, difficulty, index, stack = []) {
  return {
    questionId: `qb_${questionType}_${index + 1}`,
    question: withStack(entry.question, stack),
    questionType,
    difficulty: tagDifficulty(entry, difficulty, index),
    expectedAnswer: entry.expectedAnswer || "",
    topic: entry.topic || questionType,
  };
}

function takeUnique(pool, count, used, mapper) {
  if (count <= 0) return [];
  const picked = [];
  for (const entry of shuffle(pool)) {
    if (picked.length >= count) break;
    const key = normalizeKey(entry.question).slice(0, 80);
    if (used.has(key)) continue;
    used.add(key);
    picked.push(mapper(entry, picked.length));
  }
  return picked;
}

function buildCuratedQuestions({
  role = "Software Engineer",
  techStack = [],
  resumeText = "",
  count = 5,
  interviewType = "mixed",
  difficulty = "adaptive",
  codingQCount = 1,
} = {}) {
  const wanted = Math.max(2, Math.min(Number(count) || 5, 18));
  const type = ["technical", "hr", "behavioral", "system_design", "mixed"].includes(interviewType)
    ? interviewType
    : "mixed";
  const stack = resolveStack(techStack, resumeText);
  const category = categoryForRole(role);
  const used = new Set();
  const output = [];

  const push = (items) => output.push(...items);

  if (type === "hr") {
    push(takeUnique(HR_QUESTIONS, Math.ceil(wanted * 0.75), used, (entry, i) => makeQuestion(entry, "hr", difficulty, i)));
    push(takeUnique(BEHAVIORAL_QUESTIONS, wanted - output.length, used, (entry, i) => makeQuestion(entry, "behavioral", difficulty, i + output.length)));
  } else if (type === "behavioral") {
    push(takeUnique(BEHAVIORAL_QUESTIONS, Math.ceil(wanted * 0.8), used, (entry, i) => makeQuestion(entry, "behavioral", difficulty, i)));
    push(takeUnique(HR_QUESTIONS, wanted - output.length, used, (entry, i) => makeQuestion(entry, "hr", difficulty, i + output.length)));
  } else if (type === "system_design") {
    const designCount = Math.max(1, wanted - Math.min(1, codingQCount || 0));
    push(takeUnique(SYSTEM_DESIGN_QUESTIONS, designCount, used, (entry, i) => makeQuestion(entry, "system_design", difficulty, i, stack)));
    if ((codingQCount || 0) > 0 && output.length < wanted) {
      push(takeUnique(CODING_QUESTIONS, 1, used, (entry, i) => makeQuestion(entry, "code", difficulty, i, stack)));
    }
  } else if (type === "technical") {
    const codingCount = Math.max(0, Math.min(Number(codingQCount) || 0, 2));
    const theoryCount = Math.max(1, wanted - codingCount);
    const rolePool = TECHNICAL_QUESTIONS[category] || TECHNICAL_QUESTIONS.general;
    const split = Math.ceil(theoryCount * 0.65);
    push(takeUnique(rolePool, split, used, (entry, i) => makeQuestion(entry, "theory", difficulty, i, stack)));
    push(takeUnique(TECHNICAL_QUESTIONS.general, theoryCount - output.length, used, (entry, i) => makeQuestion(entry, "theory", difficulty, i + output.length, stack)));
    push(takeUnique(CODING_QUESTIONS, codingCount, used, (entry, i) => makeQuestion(entry, "code", difficulty, i + output.length, stack)));
  } else {
    // Mixed: a real blend of people, architecture, theory and code.
    const codingCount = Math.max(1, Math.min(Number(codingQCount) || 1, 2));
    const hrCount = Math.max(1, Math.round(wanted * 0.15));
    const behavioralCount = Math.max(1, Math.round(wanted * 0.15));
    const designCount = Math.max(1, Math.round(wanted * 0.2));
    const rolePool = TECHNICAL_QUESTIONS[category] || TECHNICAL_QUESTIONS.general;

    push(takeUnique(HR_QUESTIONS, hrCount, used, (entry, i) => makeQuestion(entry, "hr", difficulty, i)));
    push(takeUnique(BEHAVIORAL_QUESTIONS, behavioralCount, used, (entry, i) => makeQuestion(entry, "behavioral", difficulty, i + output.length)));
    push(takeUnique(SYSTEM_DESIGN_QUESTIONS, designCount, used, (entry, i) => makeQuestion(entry, "system_design", difficulty, i + output.length, stack)));
    const theoryCount = Math.max(1, wanted - output.length - codingCount);
    push(takeUnique(rolePool, Math.ceil(theoryCount * 0.6), used, (entry, i) => makeQuestion(entry, "theory", difficulty, i + output.length, stack)));
    push(takeUnique(TECHNICAL_QUESTIONS.general, theoryCount - Math.floor(theoryCount * 0.6), used, (entry, i) => makeQuestion(entry, "theory", difficulty, i + output.length, stack)));
    push(takeUnique(CODING_QUESTIONS, codingCount, used, (entry, i) => makeQuestion(entry, "code", difficulty, i + output.length, stack)));
  }

  // Anchor the technical round in the candidate's actual stack. HR and
  // behavioral rounds deliberately never see the stack.
  if (stack.length && (type === "technical" || type === "mixed") && output.length) {
    const label = stackLabel(stack);
    const anchor = {
      questionId: "qb_stack_1",
      question: `You will be working primarily with ${label}. Walk me through a production decision you made with one of those technologies, the trade-offs you considered, and what you would do differently now.`,
      questionType: "theory",
      difficulty: tagDifficulty({}, difficulty, 0),
      expectedAnswer: "A concrete production decision, alternatives considered, measurable trade-offs, and reflection.",
      topic: "Applied Stack",
    };
    const replaceIdx = output.findIndex((q) => q.questionType === "theory");
    if (replaceIdx >= 0) output[replaceIdx] = anchor;
    else {
      output.unshift(anchor);
      output.pop();
    }
  }

  // Refill from the broadest appropriate pool if a type ran short.
  if (output.length < wanted) {
    const refillPool = type === "hr"
      ? [...HR_QUESTIONS, ...BEHAVIORAL_QUESTIONS]
      : type === "behavioral"
        ? [...BEHAVIORAL_QUESTIONS, ...HR_QUESTIONS]
        : type === "system_design"
          ? [...SYSTEM_DESIGN_QUESTIONS, ...TECHNICAL_QUESTIONS.general]
          : [...(TECHNICAL_QUESTIONS[category] || TECHNICAL_QUESTIONS.general), ...TECHNICAL_QUESTIONS.general, ...SYSTEM_DESIGN_QUESTIONS];
    const refillType = type === "hr" ? "hr" : type === "behavioral" ? "behavioral" : "theory";
    push(takeUnique(refillPool, wanted - output.length, used, (entry, i) => makeQuestion(entry, refillType, difficulty, i + output.length, stack)));
  }

  return output.slice(0, wanted).map((q, i) => ({ ...q, questionId: `q${i + 1}` }));
}

module.exports = {
  HR_QUESTIONS,
  BEHAVIORAL_QUESTIONS,
  TECHNICAL_QUESTIONS,
  SYSTEM_DESIGN_QUESTIONS,
  CODING_QUESTIONS,
  buildCuratedQuestions,
  categoryForRole,
  resolveStack,
};
