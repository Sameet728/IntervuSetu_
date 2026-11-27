/**
 * Groq AI Service for ultra-fast Question Generation & Final Report Synthesis.
 * Powered by Groq LPUs (Llama 3.3 70B / Llama 3.1 8B).
 */

const GROQ_API_URL = "https://api.groq.com/openai/v1/chat/completions";
const DEFAULT_MODEL = process.env.GROQ_MODEL || "openai/gpt-oss-120b";
const FALLBACK_MODELS = ["openai/gpt-oss-120b", "openai/gpt-oss-20b", "qwen/qwen3.8-27b"];

/**
 * Get active Groq API Key from options, process.env, or user settings
 */
function getApiKey(customKey) {
  if (customKey && customKey.trim().startsWith("gsk_")) {
    return customKey.trim();
  }
  if (process.env.GROQ_API_KEY && process.env.GROQ_API_KEY.trim().startsWith("gsk_")) {
    return process.env.GROQ_API_KEY.trim();
  }
  return customKey || process.env.GROQ_API_KEY || "";
}

/**
 * Test connectivity with Groq API key
 */
async function testGroqKey(apiKey) {
  const key = getApiKey(apiKey);
  if (!key) {
    return { success: false, message: "No Groq API key provided" };
  }

  try {
    const res = await fetch(GROQ_API_URL, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "openai/gpt-oss-20b",
        messages: [{ role: "user", content: "ping" }],
        max_tokens: 5,
      }),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      return {
        success: false,
        message: err.error?.message || `Groq API returned HTTP ${res.status}`,
      };
    }

    return { success: true, message: "Groq API connected successfully!" };
  } catch (error) {
    return { success: false, message: "Network error connecting to Groq: " + error.message };
  }
}

/**
 * Generate interview questions using Groq Cloud LPU
 */
async function generateQuestionsWithGroq({
  role = "Software Engineer",
  experienceLevel = "mid",
  techStack = [],
  count = 6,
  interviewType = "mixed",
  difficulty = "adaptive",
  resumeText = "",
  apiKey = null,
  model = DEFAULT_MODEL,
  codingQCount = 1,  // number of coding questions to include
  setupAnswers = [],
}) {
  const key = getApiKey(apiKey);
  if (!key) {
    throw new Error("GROQ_API_KEY is not configured. Please add it to .env or your settings.");
  }

  const techStr = Array.isArray(techStack) && techStack.length ? techStack.join(", ") : role;
  const countNum = Math.min(Math.max(Number(count) || 6, 3), 15);
  
  // Exclude the self-intro question (it's injected separately)
  const nonIntroCount = countNum - 1;
  const isPeopleRound = interviewType === "hr" || interviewType === "behavioral";
  const codingCap = interviewType === "system_design" ? 1 : 2;
  const actualCodingCount = isPeopleRound ? 0 : Math.min(codingQCount || 0, codingCap);

  const roundDirectives = {
    hr: `This is an HR round. Every question must cover motivation, values, culture fit, communication, teamwork, conflict, feedback, career goals, or workplace behaviour.
- Do NOT ask coding, algorithm, data structure, system design, architecture, database, API, or any technology/stack question.
- Do NOT mention the candidate's tech stack at all.
- Use plain, human language, like a real HR conversation.`,
    behavioral: `This is a behavioral round. Every question must ask for a real past example and be answerable with the STAR method.
- Focus on ownership, conflict, leadership, failure, pressure, ambiguity, feedback, collaboration, or ethics.
- Do NOT ask coding, algorithm, system design, database, API, or any technology/stack question.
- Do NOT mention the candidate's tech stack at all.`,
    technical: `This is a technical round. Ask about coding, debugging, language/runtime behaviour, data structures, APIs, databases, testing, and engineering trade-offs.
- Anchor the questions in the candidate's actual tech stack.
- Do NOT ask generic HR or culture-fit questions. A self-introduction is added separately.`,
    system_design: `This is a system design round. Ask architecture and design-scenario questions: scalability, reliability, data modelling, caching, queues, consistency, observability, and trade-offs.
- At most ${actualCodingCount} question may be a coding exercise.
- Do NOT ask generic HR or culture-fit questions.`,
    mixed: `This is a mixed round. Blend technical theory, system design, behavioral evidence, and ${actualCodingCount} coding question(s).
- Keep the people questions relevant to engineering collaboration, not generic HR filler.`,
  }[interviewType] || "";

  const calibration = Array.isArray(setupAnswers) && setupAnswers.length
    ? `\nCandidate calibration answers (honour these):\n${setupAnswers
        .slice(0, 4)
        .map((item) => `- ${String(item.question || "").slice(0, 120)} => ${String(item.answer || "").slice(0, 160)}`)
        .join("\n")}\n`
    : "";

  const prompt = `You are a Principal Interviewer designing a ${interviewType} round.
Generate exactly ${nonIntroCount} interview questions for:
- Role: ${role}
- Experience: ${experienceLevel}
- Tech Stack: ${isPeopleRound ? "(not relevant for this round)" : techStr}
- Interview Type: ${interviewType}
- Difficulty: ${difficulty}
${resumeText ? `- Candidate Resume Context: ${resumeText.slice(0, 1800)}` : ""}${calibration}

ROUND RULES:
${roundDirectives}

STRUCTURE RULES:
- Include exactly ${actualCodingCount} coding question(s) (type: "code"). Place them last.
${isPeopleRound
  ? `- Use type "hr" for motivation/values/culture questions and "behavioral" for STAR stories.`
  : interviewType === "system_design"
    ? `- Use type "system_design" for architecture questions and "theory" only for a foundational concept check.`
    : `- Use type "theory" for conceptual depth, "system_design" for architecture, "behavioral" for collaboration evidence, and include ${actualCodingCount} "code" question(s).`}
- Do NOT include a self-introduction question (it will be added separately).
- Progressive difficulty: warm-up → core depth → edge cases.
- Keep every question under 45 words. One focused question per item, no multi-part essays.

Rules:
1. Every question must fit the selected round. Do not drift into another round.
2. For coding/theory: include specific, real-world engineering scenarios.
3. For behavioral: ask for a specific past example; never ask hypothetical "what would you do" questions.
4. Questions should be answerable aloud in 2-5 minutes.
5. Output STRICTLY a valid JSON array and nothing else. No Markdown fences, no preface, no trailing text.

Format:
[
  {
    "questionId": "q1",
    "question": "Detailed question string",
    "questionType": "theory" | "code" | "system_design" | "behavioral" | "hr",
    "difficulty": "easy" | "medium" | "hard",
    "expectedAnswer": "Brief bulleted ideal technical response",
    "topic": "Specific Topic Name"
  }
]`;

  const candidateModels = [model, ...FALLBACK_MODELS].filter((m, i, arr) => m && arr.indexOf(m) === i);
  let lastError = null;

  for (const m of candidateModels) {
    try {
      const response = await fetch(GROQ_API_URL, {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${key}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: m,
          messages: [
            {
              role: "system",
              content: "You are an expert technical interviewer that outputs strictly raw JSON arrays of questions.",
            },
            { role: "user", content: prompt },
          ],
          temperature: 0.3,
          max_tokens: 2048,
        }),
      });

      if (!response.ok) {
        const errorJson = await response.json().catch(() => ({}));
        throw new Error(errorJson.error?.message || `Groq API error ${response.status}`);
      }

      const data = await response.json();
      const rawText = data.choices?.[0]?.message?.content || "";
      const cleaned = rawText.replace(/```json|```/g, "").trim();

      const questions = JSON.parse(cleaned);
      if (!Array.isArray(questions) || questions.length === 0) {
        throw new Error("Groq returned invalid question array format");
      }

      const normalized = questions.map((q, idx) => ({
        questionId: q.questionId || `q${idx + 1}`,
        question: String(q.question || "").trim().slice(0, 400),
        questionType: q.questionType || "theory",
        difficulty: q.difficulty || "medium",
        expectedAnswer: q.expectedAnswer || "",
        topic: q.topic || role,
      })).filter((q) => q.question);

      if (normalized.length <= nonIntroCount) return normalized;

      // The model sometimes over-delivers; keep the promised count while
      // preserving the requested coding exercises (they are generated last).
      const code = normalized.filter((q) => q.questionType === "code").slice(0, actualCodingCount);
      const rest = normalized.filter((q) => q.questionType !== "code");
      return [...rest.slice(0, Math.max(0, nonIntroCount - code.length)), ...code];
    } catch (err) {
      lastError = err;
      console.warn(`⚠️ Groq model '${m}' failed (${err.message}). Trying fallback model...`);
    }
  }

  throw lastError || new Error("All Groq candidate models failed");
}

/**
 * Generate comprehensive final scorecard and report using Groq
 */
async function generateFinalReportWithGroq({
  role = "Software Engineer",
  experienceLevel = "mid",
  techStack = [],
  interviewType = "mixed",
  questionsData = [],
  longTermSummary = "",
  apiKey = null,
  model = DEFAULT_MODEL,
}) {
  const key = getApiKey(apiKey);
  if (!key) {
    throw new Error("GROQ_API_KEY is not configured.");
  }

  const techStr = Array.isArray(techStack) && techStack.length ? techStack.join(", ") : role;

  const prompt = `You are a Senior Bar Raiser and Technical Hiring Committee Chair.
Synthesize a comprehensive final interview performance evaluation report for:
- Role: ${role} (${experienceLevel})
- Tech Stack: ${techStr}
- Interview Type: ${interviewType}

Candidate Question Performance Data:
${JSON.stringify(questionsData, null, 2)}

${longTermSummary ? `Conversation Summary Notes:\n${longTermSummary}\n` : ""}

Evaluate deeply and output STRICTLY a valid JSON object matching this exact schema:
{
  "overallScore": <number 0 to 10>,
  "technicalScore": <number 0 to 10>,
  "communicationScore": <number 0 to 10>,
  "problemSolvingScore": <number 0 to 10>,
  "hrScore": <number 0 to 10>,
  "strengths": ["<strength 1>", "<strength 2>", "<strength 3>"],
  "weaknesses": ["<area for improvement 1>", "<area for improvement 2>", "<area for improvement 3>"],
  "overallFeedback": "<detailed multi-paragraph breakdown of candidate's technical precision, depth, and communication style>",
  "recommendation": "strong_hire" | "hire" | "leaning_hire" | "leaning_no_hire" | "no_hire",
  "topicsToStudy": ["<specific topic 1>", "<specific topic 2>", "<specific topic 3>"],
  "improvementAreas": ["<actionable improvement 1>", "<actionable improvement 2>"],
  "skillBreakdown": [
    { "skill": "Core Language & Concepts", "score": <0-10>, "feedback": "<1 sentence>" },
    { "skill": "System Architecture & Scalability", "score": <0-10>, "feedback": "<1 sentence>" },
    { "skill": "Problem Solving & Trade-offs", "score": <0-10>, "feedback": "<1 sentence>" },
    { "skill": "Clarity & Communication", "score": <0-10>, "feedback": "<1 sentence>" }
  ]
}

No markdown wrappers. Output only the raw JSON.`;

  const candidateModels = [model, ...FALLBACK_MODELS].filter((m, i, arr) => m && arr.indexOf(m) === i);
  let lastError = null;

  for (const m of candidateModels) {
    try {
      const response = await fetch(GROQ_API_URL, {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${key}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: m,
          messages: [
            {
              role: "system",
              content: "You are an objective, rigorous tech hiring evaluator that outputs strictly raw JSON.",
            },
            { role: "user", content: prompt },
          ],
          temperature: 0.2,
          max_tokens: 2048,
        }),
      });

      if (!response.ok) {
        const errorJson = await response.json().catch(() => ({}));
        throw new Error(errorJson.error?.message || `Groq API error ${response.status}`);
      }

      const data = await response.json();
      const rawText = data.choices?.[0]?.message?.content || "";
      const cleaned = rawText.replace(/```json|```/g, "").trim();

      const parsed = JSON.parse(cleaned);
      return {
        overallScore: typeof parsed.overallScore === "number" ? parsed.overallScore : 8,
        technicalScore: typeof parsed.technicalScore === "number" ? parsed.technicalScore : 8,
        communicationScore: typeof parsed.communicationScore === "number" ? parsed.communicationScore : 8,
        problemSolvingScore: typeof parsed.problemSolvingScore === "number" ? parsed.problemSolvingScore : 8,
        hrScore: typeof parsed.hrScore === "number" ? parsed.hrScore : 8,
        overallFeedback: parsed.overallFeedback || parsed.detailedFeedback || "Candidate completed the interview successfully.",
        recommendation: (parsed.recommendation || parsed.hiringRecommendation || "hire").toLowerCase().replace(/\s+/g, "_"),
        strengths: Array.isArray(parsed.strengths) ? parsed.strengths : [],
        weaknesses: Array.isArray(parsed.weaknesses) ? parsed.weaknesses : [],
        topicsToStudy: Array.isArray(parsed.topicsToStudy) ? parsed.topicsToStudy : (Array.isArray(parsed.recommendations) ? parsed.recommendations : []),
        improvementAreas: Array.isArray(parsed.improvementAreas) ? parsed.improvementAreas : (Array.isArray(parsed.weaknesses) ? parsed.weaknesses : []),
        skillBreakdown: Array.isArray(parsed.skillBreakdown) ? parsed.skillBreakdown : [],
      };
    } catch (err) {
      lastError = err;
      console.warn(`⚠️ Groq model '${m}' failed in report generation (${err.message}). Trying fallback model...`);
    }
  }

  throw lastError || new Error("All Groq candidate models failed in report generation");
}

module.exports = {
  generateQuestionsWithGroq,
  generateFinalReportWithGroq,
  testGroqKey,
  getApiKey,
};
