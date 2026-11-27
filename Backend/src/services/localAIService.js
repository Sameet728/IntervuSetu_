// Local intelligent interview engine (fallback when Gemini API key is missing or offline)
// Ensures 100% reliable local testing with realistic questions and evaluations.

const ROLE_TEMPLATES = {
  frontend: [
    {
      questionType: "theory",
      topic: "React Architecture",
      question: "How does the virtual DOM work in modern React, and how does reconciliation differ between fiber and concurrent rendering?",
      expectedAnswer: "Virtual DOM represents UI in memory. Fiber architecture introduces incremental rendering with fiber nodes as units of work, prioritized updates, and time-slicing.",
      difficulty: "medium",
    },
    {
      questionType: "code",
      topic: "Custom Hooks & Async",
      question: "Implement a custom hook `useDebounce(value, delay)` in React. How do you prevent memory leaks when components unmount before the timer fires?",
      expectedAnswer: "Return debounced value using useState and useEffect with setTimeout. Return cleanup function clearTimeout(timer) to prevent memory leaks.",
      difficulty: "medium",
    },
    {
      questionType: "system_design",
      topic: "Web Performance",
      question: "Walk me through how you would optimize Core Web Vitals (LCP, FID/INP, CLS) for a high-traffic e-commerce landing page.",
      expectedAnswer: "Optimize LCP with image preloading and critical CSS. Optimize INP by reducing JavaScript main thread blocking, code-splitting, and web workers. Optimize CLS by setting explicit image dimensions.",
      difficulty: "hard",
    },
    {
      questionType: "behavioral",
      topic: "Technical Conflict",
      question: "Tell me about a time you disagreed with a senior engineer or product manager on a technical architecture decision. How did you resolve it?",
      expectedAnswer: "STAR method: Situation, Task, Action (used benchmarks/prototypes to present objective data), Result (aligned on optimal tradeoff).",
      difficulty: "easy",
    },
    {
      questionType: "hr",
      topic: "Collaboration & Growth",
      question: "What keeps you passionate about frontend engineering, and how do you stay updated with rapidly changing web standards?",
      expectedAnswer: "Interest in user experience and developer ergonomics, following RFCs, building prototypes, community blogs, and measuring real-world user impact.",
      difficulty: "easy",
    },
  ],
  backend: [
    {
      questionType: "theory",
      topic: "Database Concurrency",
      question: "Explain the difference between optimistic and pessimistic locking in relational databases. In which real-world scenario would you choose each?",
      expectedAnswer: "Optimistic locking checks version timestamps at commit, ideal for high read/low contention. Pessimistic locking acquires row locks up front, best for high-contention financial transactions.",
      difficulty: "medium",
    },
    {
      questionType: "code",
      topic: "Algorithms & API Design",
      question: "Design an in-memory Rate Limiter using the Token Bucket or Sliding Window algorithm. How would you handle race conditions in a distributed cluster?",
      expectedAnswer: "Token bucket with refill rate and bucket capacity. In distributed systems, use Redis with Lua scripts or Redis cell to guarantee atomicity.",
      difficulty: "hard",
    },
    {
      questionType: "system_design",
      topic: "Microservices & Message Queues",
      question: "How would you design an event-driven payment processing pipeline that guarantees idempotency and at-least-once delivery?",
      expectedAnswer: "Use unique idempotency keys, transactional outbox pattern, message broker like Kafka/RabbitMQ with dead letter queues and acknowledgment hooks.",
      difficulty: "hard",
    },
    {
      questionType: "behavioral",
      topic: "System Outage",
      question: "Describe an incident where a production service went down. How did you diagnose the issue under pressure and what was your post-mortem process?",
      expectedAnswer: "STAR method: Log correlation, rollback or mitigation first, root cause analysis, blameless post-mortem, and automated alerting improvements.",
      difficulty: "medium",
    },
    {
      questionType: "hr",
      topic: "Work Culture",
      question: "How do you balance shipping features quickly versus paying down technical debt and writing comprehensive test suites?",
      expectedAnswer: "Pragmatic approach: 80/20 rule, test pyramid for critical paths, allocate 20% sprint bandwidth to refactoring and stability.",
      difficulty: "easy",
    },
  ],
  general: [
    {
      questionType: "theory",
      topic: "System Scalability",
      question: "What are the key trade-offs between horizontal scaling and vertical scaling, and how does CAP theorem dictate database choices?",
      expectedAnswer: "Horizontal adds nodes (complex networking/state), vertical upgrades machine (single point of failure limit). CAP theorem: Consistency, Availability, Partition tolerance trade-offs.",
      difficulty: "medium",
    },
    {
      questionType: "code",
      topic: "Data Structures",
      question: "Write an algorithm to find the longest substring without repeating characters in O(n) time complexity.",
      expectedAnswer: "Sliding window technique using a hash map or set to track character indices and shrink window when duplicates occur.",
      difficulty: "medium",
    },
    {
      questionType: "system_design",
      topic: "Scalable Architecture",
      question: "How would you design a scalable URL shortener like bit.ly handling 100 million writes per month and 1 billion reads?",
      expectedAnswer: "Base62 encoding of auto-incrementing ID or hash, Redis caching layer with LRU eviction, distributed database with read replicas and CDN.",
      difficulty: "hard",
    },
    {
      questionType: "behavioral",
      topic: "Deadlines & Prioritization",
      question: "Give an example of a project where requirements shifted mid-way through development. How did you re-prioritize deliverables?",
      expectedAnswer: "Transparent stakeholder communication, MVP scoping, agile backlog grooming, and incremental milestone delivery.",
      difficulty: "easy",
    },
    {
      questionType: "hr",
      topic: "Career Aspirations",
      question: "Where do you see yourself making the most impact over the next 2-3 years, and what environment brings out your best work?",
      expectedAnswer: "Ownership of technical roadmap, mentoring peers, collaborative cross-functional team with autonomy and clear goals.",
      difficulty: "easy",
    },
  ],
};

function getTemplateCategory(role = "") {
  const r = role.toLowerCase();
  if (r.includes("front") || r.includes("react") || r.includes("ui") || r.includes("web")) return "frontend";
  if (r.includes("back") || r.includes("node") || r.includes("api") || r.includes("python") || r.includes("java")) return "backend";
  return "general";
}

const LOCAL_AI_URL = process.env.LOCAL_AI_URL || "http://127.0.0.1:5001";

const TECHNICAL_PATTERN = /\b(react|vue|angular|node|javascript|typescript|python|java|sql|database|api|algorithm|complexity|code|coding|system design|microservice|kubernetes|docker|cloud|frontend|backend|compiler|memory leak)\b/i;
const PEOPLE_PATTERN = /\b(motivat|team|conflict|feedback|colleague|manager|career|values|culture|stakeholder|leadership|disagree|failure|mistake|pressure|ownership|growth)\b/i;

function normalizeText(text = "") {
  return String(text).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function classifyGeneratedQuestion(text = "", interviewType = "mixed") {
  const q = String(text);

  if (interviewType === "hr" || interviewType === "behavioral") {
    return interviewType === "hr" ? "hr" : "behavioral";
  }
  if (interviewType === "system_design") {
    return /\b(implement|write (a|an)|function|algorithm|big-o|time complexity)\b/i.test(q)
      ? "code"
      : "system_design";
  }
  if (/\b(implement|write (a|an) (function|method)|algorithm|big-o|time complexity|code)\b/i.test(q)) return "code";
  if (/\b(design|architect|scale|scalab|throughput|latency|microservice|system)\b/i.test(q)) return "system_design";
  if (interviewType === "technical") return "theory";
  if (PEOPLE_PATTERN.test(q) && !TECHNICAL_PATTERN.test(q)) return "hr";
  return "theory";
}

function isQuestionAppropriate(text = "", interviewType = "mixed") {
  const q = String(text);

  if (interviewType === "hr" || interviewType === "behavioral") {
    // HR and behavioral rounds must not drift into stack or coding trivia.
    return !TECHNICAL_PATTERN.test(q) && !/\b(implement|algorithm|complexity|database|code)\b/i.test(q);
  }

  if (interviewType === "technical") {
    // Drop pure people questions from a technical round; the intro already
    // covers warm-up and the bank keeps the arc coherent.
    return !(PEOPLE_PATTERN.test(q) && !TECHNICAL_PATTERN.test(q));
  }

  return true;
}

function mergeWithCurated(curated, generated, target, interviewType, codingQCount) {
  const result = curated.slice(0, target);
  const seen = new Set(result.map((q) => normalizeText(q.question).slice(0, 90)));

  const quota = interviewType === "hr" || interviewType === "behavioral"
    ? Math.ceil(target * 0.4)
    : Math.ceil(target * 0.6);
  let used = 0;

  for (const candidate of generated) {
    if (used >= quota) break;
    const text = String(candidate.question || "").trim();
    if (!text || text.length < 20) continue;
    const key = normalizeText(text).slice(0, 90);
    if (seen.has(key)) continue;

    const questionType = classifyGeneratedQuestion(text, interviewType);
    if (interviewType !== "mixed" && interviewType !== "technical" && questionType === "code" && interviewType !== "system_design") {
      continue;
    }

    const replaceIdx = result.findIndex((q) => {
      if (q.questionType !== questionType) return false;
      if (questionType === "code" && interviewType === "technical") return false;
      return true;
    });
    if (replaceIdx < 0) continue;

    if (questionType === "code") {
      const codeCount = result.filter((q) => q.questionType === "code").length;
      if (codeCount >= Math.max(1, codingQCount || 1)) continue;
    }

    result[replaceIdx] = {
      questionId: `qi_${used + 1}`,
      question: text,
      questionType,
      difficulty: candidate.difficulty || result[replaceIdx].difficulty,
      expectedAnswer: candidate.expectedAnswer || result[replaceIdx].expectedAnswer,
      topic: candidate.topic || result[replaceIdx].topic,
    };
    seen.add(key);
    used += 1;
  }

  return result.map((q, i) => ({ ...q, questionId: `q${i + 1}` }));
}

async function generateQuestionsFallback({
  role,
  count = 5,
  techStack = [],
  difficulty = "medium",
  experienceLevel = "mid",
  interviewType = "mixed",
  resumeText = "",
  setupAnswers = [],
  codingQCount = 1,
}) {
  const { buildCuratedQuestions } = require("../config/questionBank");
  const target = Math.max(2, Math.min(Number(count) || 5, 18));
  const curated = buildCuratedQuestions({
    role,
    techStack,
    resumeText,
    count: target,
    interviewType,
    difficulty,
    codingQCount,
  });

  // 1. Try Qwen 2.5 0.5B Local Microservice. The small on-device model is
  // best used for a handful of role-specific variations; the curated bank
  // guarantees the round's identity and the requested distribution.
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20000);
    const qwenCount = Math.min(target, 5);
    const resp = await fetch(`${LOCAL_AI_URL}/interview/generate-questions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        role,
        count: qwenCount,
        techStack,
        difficulty,
        experienceLevel,
        interviewType,
        resumeText: String(resumeText || "").slice(0, 2000),
        setupAnswers,
      }),
      signal: controller.signal,
    });
    clearTimeout(timeout);
    if (resp.ok) {
      const data = await resp.json();
      const generated = Array.isArray(data.questions)
        ? data.questions.filter((q) => q && q.question && isQuestionAppropriate(q.question, interviewType))
        : [];
      if (generated.length) {
        console.log(`🤖 Qwen contributed ${generated.length} round-aware question(s); merging with curated ${interviewType} bank.`);
        return mergeWithCurated(curated, generated, target, interviewType, codingQCount);
      }
    }
  } catch (err) {
    // Local server offline or busy; the curated round-specific bank is enough.
  }

  // 2. Curated round-aware bank fallback
  return curated;
}

async function evaluateAnswerFallback({ question, questionType = "technical", expectedAnswer = "", topic = "", userAnswer = "", code = "", role = "Software Engineer", techStack = [] }) {
  const isPeopleRound = questionType === "hr" || questionType === "behavioral";
  // 1. Try Local Qwen 2.5 0.5B Engine (sub-second CPU inference)
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    const resp = await fetch(`${LOCAL_AI_URL}/interview/evaluate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question, questionType, expectedAnswer, topic, userAnswer, code, role, techStack }),
      signal: controller.signal
    });
    clearTimeout(timeout);
    if (resp.ok) {
      const data = await resp.json();
      if (data.success && data.score) {
        console.log(`🤖 Answer evaluated with Local Qwen 2.5 0.5B (${data.latency_ms}ms)`);
        let score = data.score;
        let brutalFeedback = data.brutalFeedback;
        if (isPeopleRound) {
          const words = (userAnswer || "").trim().split(/\s+/).filter(Boolean).length;
          if (words < 8) {
            score = Math.min(score, 4.5);
            brutalFeedback = "Answer was too brief to assess — a specific situation, your own actions, and the result are needed.";
          } else if (words < 20) {
            score = Math.min(score, 6.5);
          }
        }
        return {
          score,
          shortFeedback: data.shortFeedback,
          brutalFeedback,
          crossQuestion: data.crossQuestion,
          strength: isPeopleRound
            ? (data.shortFeedback || "Clear, relevant answer with a readable structure")
            : (code ? "Clear implementation logic and structured code approach" : (data.shortFeedback || "Clear articulation of relevant technical details")),
          weakness: data.brutalFeedback,
          idealAnswer: expectedAnswer || (isPeopleRound
            ? "A strong answer tells a specific story: the situation, what you personally did, the outcome, and what you learned."
            : "A comprehensive answer covers operational scaling, race conditions, and production observability."),
        };
      }
    }
  } catch (err) {
    // Local server offline or timed out, fallback gracefully below
  }

  // 2. Deterministic Fallback if local model is offline
  const combined = (userAnswer + " " + (code || "")).trim();
  const wordCount = combined.split(/\s+/).filter(Boolean).length;

  let score = 7;
  if (wordCount < 10 && !code) score = 4;
  else if (wordCount < 25 && !code) score = 5.5;
  else if (wordCount > 60 || (code && code.length > 50)) score = 8.5;
  else score = 7.5;

  if (code && code.trim().length > 20) {
    score = Math.min(9.5, score + 1);
  }

  const topicName = topic || (question ? question.slice(0, 45).trim() + "..." : "this topic");
  const shortFeedback = isPeopleRound
    ? (wordCount > 25
      ? `Relevant answer with a clear point of view on ${topicName}.`
      : `A starting point on ${topicName}, but the example needs more substance.`)
    : (code
      ? `Code structure is cleanly outlined for ${topicName} and targets the core functional requirements.`
      : (wordCount > 25
        ? `Solid and clear answer addressing key concepts and practical tradeoffs in ${topicName}.`
        : `Good starting point on ${topicName}, but could benefit from deeper technical detail and concrete examples.`));

  const brutalFeedback = isPeopleRound
    ? (wordCount < 30
      ? "The answer stayed general. Add the situation, what you personally did, and the measurable result."
      : "Could sharpen the outcome and what you changed afterwards.")
    : (code
      ? `Consider testing edge cases such as empty inputs, boundary values, and optimal space complexity for ${topicName}.`
      : (wordCount < 30
        ? `Lacked depth on edge cases, scaling limitations, and architectural rationale for ${topicName}.`
        : `Could be more structured using quantifiable metrics and trade-offs for ${topicName}.`));

  return {
    score: Math.round(score * 10) / 10,
    shortFeedback,
    brutalFeedback,
    crossQuestion: isPeopleRound
      ? "Can you make that concrete — what did you personally do, and what was the result?"
      : (code
        ? "What is the time complexity of your solution, and how would you optimize it?"
        : `What trade-offs or failure modes would you consider for ${topicName}?`),
    strength: isPeopleRound
      ? `Clear communication and relevant evidence in ${topicName}`
      : (code ? `Strong code implementation and logical structure for ${topicName}` : `Clear communication and relevant grasp of ${topicName}`),
    weakness: isPeopleRound
      ? `Could make the example more concrete with actions, numbers, and reflection for ${topicName}`
      : `Could delve deeper into production failure modes and trade-offs for ${topicName}`,
    idealAnswer: expectedAnswer || (isPeopleRound
      ? "A strong answer covers the situation, your personal actions, the outcome, and what you took away from it."
      : "A comprehensive answer covers the underlying mechanism, operational complexity, edge cases, and architectural best practices."),
  };
}

async function generateFollowupFallback({
  question,
  questionType = "theory",
  userAnswer = "",
  code = "",
  role = "Software Engineer",
  techStack = [],
  pacing = null,
}) {
  const isPeopleRound = questionType === "hr" || questionType === "behavioral";
  const isShort = pacing?.targetFollowupSize === "short" || pacing?.urgency === "tight" || pacing?.urgency === "critical";
  const maxWords = pacing?.maxFollowupWords || (isShort ? 14 : 25);

  // 1. Try Local Qwen 2.5 0.5B Engine for sharp cross-questioning
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 6000);
    const resp = await fetch(`${LOCAL_AI_URL}/interview/cross-question`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        question,
        questionType,
        userAnswer,
        code,
        role,
        techStack,
        urgency: pacing?.urgency || "normal",
        targetSize: pacing?.targetFollowupSize || "standard",
        maxWords,
      }),
      signal: controller.signal
    });
    clearTimeout(timeout);
    if (resp.ok) {
      const data = await resp.json();
      const q = data.followupQuestion || data.crossQuestion;
      if (data.success && q) {
        console.log(`🤖 Cross-question generated with Local Qwen 2.5 0.5B (${data.latency_ms}ms, brevity: ${isShort ? 'short' : 'standard'})`);
        return q;
      }
    }
  } catch (err) {}

  // 2. Deterministic Fallback based on pacing and code context
  if (isPeopleRound) {
    const people = isShort
      ? [
          "In one sentence, what did you personally do there?",
          "What was the single biggest thing you learned from that?",
          "What would you do differently next time?",
        ]
      : [
          "Can you make that concrete — what was the situation, what did you personally do, and what was the result?",
          "What was the hardest part of that for you, and how did you handle it?",
          "What feedback did you get afterwards, and what did you change?",
          "How did you know your approach worked? What was the measurable outcome?",
        ];
    return people[Math.abs((userAnswer || "").length) % people.length];
  }

  if (isShort) {
    if (code && code.trim().length > 10) {
      const shortCodeFollowups = [
        "In one sentence, what is the Big-O time complexity of your solution?",
        "Quickly, how does your implementation handle an empty or null input?",
        "What is the single biggest bottleneck if traffic scales 10x?",
      ];
      return shortCodeFollowups[Math.floor(Math.random() * shortCodeFollowups.length)];
    }
    const shortFollowups = [
      "In one sentence, what is the primary architectural trade-off here?",
      "Quick question: how would you handle a race condition in this scenario?",
      "What key metric would you monitor in production for this?",
      "What is the biggest failure mode you would protect against?",
    ];
    return shortFollowups[Math.floor(Math.random() * shortFollowups.length)];
  }

  if (code && code.trim().length > 10) {
    const codeFollowups = [
      "What is the Big-O time and space complexity of your code implementation, and could it be improved?",
      "How does your code handle boundary edge cases, such as an empty input or extremely large datasets?",
      "If this function were called concurrently by 10,000 users per second, where would the bottleneck be?",
    ];
    return codeFollowups[Math.floor(Math.random() * codeFollowups.length)];
  }

  const followups = [
    "How would you monitor and measure this in production to catch performance bottlenecks early?",
    "What edge cases or failure modes would you watch out for if user traffic suddenly spiked 10x?",
    "Could you walk me through the trade-offs between that solution and a simpler alternative?",
    "How would you approach automated testing and continuous validation for this implementation?",
  ];
  const idx = Math.abs((userAnswer || "").length) % followups.length;
  return followups[idx];
}

function sanitizeFollowupText(raw = "", fallback = "") {
  let text = String(raw || "")
    .replace(/<\|im_end\|>/g, " ")
    .replace(/^\s*(?:FOLLOWUP|CROSS_QUESTION)\s*:\s*/i, "")
    .replace(/```[a-z]*/gi, " ")
    .replace(/```/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^["'`]+|["'`]+$/g, "")
    .trim();

  if (text && !/[?.!]$/.test(text)) text += "?";
  return text || fallback || "";
}

/**
 * Token-stream a local follow-up question. Deltas are coalesced so the WebSocket
 * is not flooded by single-token frames, while sentence-final chunks flush
 * immediately so the client can start speaking them.
 */
async function streamFollowupFallback(
  { question, questionType = "theory", userAnswer = "", code = "", role = "Software Engineer", techStack = [], pacing = null },
  onDelta
) {
  if (typeof onDelta !== "function") return null;

  const isShort = pacing?.targetFollowupSize === "short" || pacing?.urgency === "tight" || pacing?.urgency === "critical";
  const maxWords = pacing?.maxFollowupWords || (isShort ? 14 : 25);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);

  let raw = "";
  let pending = "";
  let emitted = false;
  let lastFlush = 0;

  const flush = (force = false) => {
    if (!pending) return;
    const now = Date.now();
    const ready =
      force ||
      now - lastFlush >= 55 ||
      pending.length >= 140 ||
      /[.!?…]\s*$/.test(pending);
    if (!ready) return;
    const chunk = pending;
    pending = "";
    lastFlush = now;
    emitted = true;
    try {
      onDelta(chunk);
    } catch {
      /* client disconnected; keep draining */
    }
  };

  try {
    const resp = await fetch(`${LOCAL_AI_URL}/interview/cross-question`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        question,
        questionType,
        userAnswer,
        code,
        role,
        techStack,
        urgency: pacing?.urgency || "normal",
        targetSize: pacing?.targetFollowupSize || "standard",
        maxWords,
        stream: true,
      }),
      signal: controller.signal,
    });

    if (!resp.ok || !resp.body) return null;

    const reader = resp.body.getReader();
    const decoder = new TextDecoder();
    let lineBuffer = "";
    let serverQuestion = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      lineBuffer += decoder.decode(value, { stream: true });

      let newline;
      while ((newline = lineBuffer.indexOf("\n")) >= 0) {
        const line = lineBuffer.slice(0, newline).trim();
        lineBuffer = lineBuffer.slice(newline + 1);
        if (!line.startsWith("data:")) continue;

        const payloadText = line.slice(5).trim();
        if (!payloadText) continue;

        let event;
        try {
          event = JSON.parse(payloadText);
        } catch {
          continue;
        }

        if (event.delta) {
          raw += event.delta;
          pending += event.delta;
          flush(false);
        }
        if (event.done && event.followupQuestion) {
          serverQuestion = event.followupQuestion;
        }
      }
    }

    flush(true);
    const text = sanitizeFollowupText(serverQuestion || raw, "");
    console.log(
      `⚡ Streamed cross-question via on-device AI (${emitted ? "deltas sent" : "no deltas"}, ${text.split(/\s+/).filter(Boolean).length} words)`
    );
    return { text, emitted };
  } catch (err) {
    flush(true);
    const text = sanitizeFollowupText(raw, "");
    if (text) return { text, emitted };
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

async function generateHintFallback({ question, code = "", role = "Software Engineer" }) {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 6000);
    const resp = await fetch(`${LOCAL_AI_URL}/interview/hint`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question, code, role }),
      signal: controller.signal
    });
    clearTimeout(timeout);
    if (resp.ok) {
      const data = await resp.json();
      if (data.success && data.hint) {
        console.log(`💡 Hint generated with Local Qwen 2.5 0.5B (${data.latency_ms}ms)`);
        return data.hint;
      }
    }
  } catch (e) {}

  return "Think about the simplest base case first, or consider what data structure (like a hash map or two-pointer approach) gives you optimal lookup time.";
}

async function clarifyQuestionFallback({ question, query = "", role = "Software Engineer" }) {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 6000);
    const resp = await fetch(`${LOCAL_AI_URL}/interview/clarify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question, query, role }),
      signal: controller.signal
    });
    clearTimeout(timeout);
    if (resp.ok) {
      const data = await resp.json();
      if (data.success && data.clarification) {
        console.log(`🔍 Clarification generated with Local Qwen 2.5 0.5B (${data.latency_ms}ms)`);
        return data.clarification;
      }
    }
  } catch (e) {}

  return "You may assume standard input types with valid data, and focus on optimal algorithmic time and space complexity.";
}

function classifyCandidateIntent(userAnswer = "") {
  const text = (userAnswer || "").trim().toLowerCase();
  if (!text) return { intent: "answer" };

  const wordCount = text.split(/\s+/).filter(Boolean).length;

  // 1. Repeat intent
  if (/(can you |could you |please )?(repeat|say (that|it) again|pardon|what (is|was) the question|read (the question|it) again|didn't (hear|catch)|come again)/i.test(text) && wordCount < 15) {
    return { intent: "repeat" };
  }

  // 2. Hint intent
  if (/(give me (a |some )?hint|any hint|can i have a hint|need a hint|give (me )?a clue|i'm stuck.*hint|stuck on this.*hint|can you help.*start)/i.test(text) && wordCount < 18) {
    return { intent: "hint" };
  }

  // 3. Clarification intent
  if (/(can you clarify|what do you mean by|are we allowed to|can i use|should (it|i) return|is the input|does it have duplicates)/i.test(text) && wordCount < 25) {
    return { intent: "clarify", query: text };
  }

  // 4. Wait / thinking intent
  if (/^(give me a |wait a |just a |need a |one )?(sec|second|min|minute|moment)|(let me |just )?think|thinking through|hold on|bear with me/i.test(text) && wordCount < 16) {
    return { intent: "wait" };
  }

  // 5. Skip intent
  if (/\bskip\b/i.test(text) && wordCount < 12) {
    if (/(can (i|we)|could we|i want to|let's|please|skip this|skip to the next|skip question|want to skip)/i.test(text) || text === "skip") {
      return { intent: "skip" };
    }
  }
  if ((/^(i don't know|no idea|pass on this|move on to next|next question please)/i.test(text) && wordCount < 10)) {
    return { intent: "skip" };
  }

  return { intent: "answer" };
}

function cleanNarrativeText(value, max = 600) {
  return String(value || "")
    .replace(/<\|im_end\|>/g, " ")
    .replace(/^\s*(?:SUMMARY|STRENGTHS|WEAKNESSES|GAPS|ROADMAP|TOPICS|RECOMMENDATION)\s*:\s*/i, "")
    .replace(/^\s*[-•*\d.)]+\s+/, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

function cleanNarrativeList(value, { maxItems = 5, maxChars = 260 } = {}) {
  const items = Array.isArray(value)
    ? value
    : String(value || "")
        .split(/\n+/)
        .map((line) => line.replace(/^\s*[-•*\d.)]+\s*/, "").trim());

  const seen = new Set();
  return items
    .map((item) => cleanNarrativeText(item, maxChars))
    .filter((item) => {
      if (item.length < 12) return false;
      if (/^(n\/a|none|no data|not available|<.*>)$/i.test(item)) return false;
      const key = item.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, maxItems);
}

/**
 * Ask the on-device model for the narrative sections of the final report.
 * The full transcript (every question, answer, follow-up and code submission)
 * is supplied. Quantitative scores are computed in reportService from real
 * evaluations and are never delegated to the model.
 */
async function generateFinalReportFallback(context = {}) {
  if (!context || context.mode !== "narrative" || !Array.isArray(context.questionsData)) {
    return { usedFallback: true };
  }

  const controller = new AbortController();
  // Runs in the background after the report is already usable, so the full
  // dossier + 700-token narrative on CPU is allowed to take its time.
  const timeout = setTimeout(() => controller.abort(), 180000);

  try {
    const resp = await fetch(`${LOCAL_AI_URL}/interview/generate-report`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(context),
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (!resp.ok) return { usedFallback: true };

    const data = await resp.json();
    if (!data.success) return { usedFallback: true };

    const narrative = data.narrative || {};
    const summary = cleanNarrativeText(narrative.summary, 1800);
    const strengths = cleanNarrativeList(narrative.strengths, { maxItems: 5 });
    const weaknesses = cleanNarrativeList(narrative.weaknesses, { maxItems: 5 });
    const improvementAreas = cleanNarrativeList(narrative.improvementAreas, { maxItems: 5, maxChars: 320 });
    const topicsToStudy = cleanNarrativeList(narrative.topicsToStudy, { maxItems: 6, maxChars: 80 });

    // Guard against truncated or copied placeholder output: a usable narrative
    // must at least contain a real paragraph and one strength or gap.
    if (summary.length < 120 || strengths.length + weaknesses.length < 2) {
      return { usedFallback: true, engine: data.engine };
    }

    console.log(
      `🤖 Detailed report narrative generated with Local Qwen 2.5 0.5B (${data.latency_ms}ms)`
    );

    return {
      engine: data.engine || "qwen2.5-0.5b-local",
      summary,
      strengths,
      weaknesses,
      improvementAreas,
      topicsToStudy,
      usedFallback: false,
    };
  } catch (err) {
    return { usedFallback: true };
  } finally {
    clearTimeout(timeout);
  }
}

module.exports = {
  generateQuestionsFallback,
  evaluateAnswerFallback,
  generateFollowupFallback,
  streamFollowupFallback,
  sanitizeFollowupText,
  generateHintFallback,
  clarifyQuestionFallback,
  classifyCandidateIntent,
  generateFinalReportFallback,
};
