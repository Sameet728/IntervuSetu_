const Interview = require("../models/Interview");
const Report = require("../models/Report");
const InterviewTemplate = require("../models/InterviewTemplate");
const User = require("../models/User");
const { generateCandidateTags } = require("./geminiService");
const { generateFinalReportFallback } = require("./localAIService");
const { generateReportPdf } = require("./pdfGenerator");
const { sendReportEmail } = require("./emailService");
const { formatTranscriptText } = require("./memoryService");

const TECHNICAL_TYPES = new Set(["code", "theory", "system_design"]);
const PEOPLE_TYPES = new Set(["hr", "behavioral"]);

const TYPE_LABEL = {
  code: "Coding",
  theory: "Theory",
  hr: "HR",
  behavioral: "Behavioral",
  system_design: "System design",
};

const ROUND_LABEL = {
  technical: "Technical",
  hr: "HR",
  behavioral: "Behavioral",
  system_design: "System design",
  mixed: "Mixed",
};

const round1 = (value) => Math.round(Number(value) * 10) / 10;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

const mean = (values) => {
  const nums = values.filter((v) => Number.isFinite(v));
  if (!nums.length) return null;
  return nums.reduce((a, b) => a + b, 0) / nums.length;
};

const text = (value, max = 4000) => String(value || "").replace(/\s+/g, " ").trim().slice(0, max);

const wordCount = (value) =>
  String(value || "").split(/\s+/).filter(Boolean).length;

const truncateWords = (value, max) => {
  const raw = text(value, max * 8);
  if (raw.length <= max) return raw;
  const cut = raw.slice(0, max);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).trim()}…`;
};

function isIntroQuestion(q) {
  return Boolean(
    q?.questionId === "q_intro" ||
    q?.topic === "Self Introduction" ||
    /^(introduce yourself|tell me about yourself|walk me through your (background|experience)|who are you)/i.test(q?.question || "")
  );
}

function buildTurns(q) {
  const answers = Array.isArray(q.answers) ? q.answers : [];
  return answers.map((a, i) => {
    const kind = i === 0 ? "main" : "followup";
    const question =
      i === 0
        ? q.question
        : answers[i - 1]?.followupQuestion || `Follow-up ${i}`;

    return {
      kind,
      question: text(question, 500),
      answer: text(a.answer, 12000),
      code: a.code ? String(a.code).slice(0, 12000) : "",
      score: Number.isFinite(a.score) ? round1(a.score) : null,
      askedAt: a.timestamp || null,
    };
  });
}

function resolveQuestionScore(q, turns) {
  if (q.status === "skipped") return 0;
  if (Number.isFinite(q.score)) return round1(q.score);
  const scoredTurns = turns.filter((t) => Number.isFinite(t.score));
  return scoredTurns.length ? scoredTurns[scoredTurns.length - 1].score : null;
}

function buildQuestionBreakdown(questions = []) {
  return questions
    .map((q, index) => ({ q, index }))
    .filter(
      ({ q }) =>
        ["completed", "skipped"].includes(q.status) ||
        (Array.isArray(q.answers) && q.answers.length > 0)
    )
    .map(({ q, index }) => {
      const skipped = q.status === "skipped";
      const turns = skipped ? [] : buildTurns(q);
      const mainTurn = turns[0];
      const score = resolveQuestionScore(q, turns);
      const incomplete = !skipped && q.status !== "completed";
      const answerCount = turns.filter((t) => t.answer || t.code).length;
      const codeCount = turns.filter((t) => t.code).length;

      let feedback = q.feedback || "";
      if (skipped) {
        feedback = "Question skipped by candidate. Skipped questions score 0/10.";
      } else if (incomplete && !feedback) {
        feedback = Number.isFinite(score)
          ? `The session ended while this question was still in progress. The last recorded answer scored ${score}/10.`
          : "The session ended before this question received a final evaluation.";
      }

      return {
        questionId: q.questionId || "",
        question: text(q.question, 1200),
        topic: text(q.topic, 120) || TYPE_LABEL[q.questionType] || "General",
        questionType: q.questionType || "theory",
        difficulty: q.difficulty || "medium",
        score,
        status: skipped ? "skipped" : incomplete ? "incomplete" : "completed",
        index: index + 1,
        isIntro: isIntroQuestion(q),
        feedback,
        idealAnswer: text(q.idealAnswer || q.expectedAnswer, 2500),
        userAnswer: skipped
          ? "[Question skipped by candidate]"
          : (mainTurn?.answer || ""),
        userCode: skipped ? "" : (turns.find((t) => t.code)?.code || ""),
        timeTaken: q.timeTaken || 0,
        followupCount: turns.filter((t) => t.kind === "followup").length,
        strengths: skipped ? [] : (q.strengths || []).map((s) => text(s, 400)).filter(Boolean),
        weaknesses: skipped
          ? ["Question skipped — no evidence to assess."]
          : (q.weaknesses || []).map((w) => text(w, 400)).filter(Boolean),
        answerCount,
        codeCount,
        turns,
      };
    });
}

function deriveCommunicationIndex(breakdown) {
  const answered = breakdown.filter((q) => !q.isIntro && q.status !== "skipped");
  const mainAnswers = answered
    .map((q) => q.turns.find((t) => t.kind === "main"))
    .filter(Boolean);

  if (!mainAnswers.length) return 0;

  const avgWords = mean(mainAnswers.map((t) => wordCount(t.answer))) || 0;
  const completeness = clamp(avgWords / 40, 0, 1) * 10;

  const followups = answered.flatMap((q) =>
    q.turns.filter((t) => t.kind === "followup")
  );
  const responsiveness = followups.length
    ? (followups.filter((t) => wordCount(t.answer) >= 8 || t.code).length / followups.length) * 10
    : null;

  const codeTurns = answered.flatMap((q) => q.turns.filter((t) => t.code));
  const codeExplanation = codeTurns.length
    ? (codeTurns.filter((t) => wordCount(t.answer) >= 12).length / codeTurns.length) * 10
    : null;

  const parts = [{ value: completeness, weight: 0.55 }];
  if (responsiveness != null) parts.push({ value: responsiveness, weight: 0.3 });
  if (codeExplanation != null) parts.push({ value: codeExplanation, weight: 0.15 });

  const weight = parts.reduce((sum, p) => sum + p.weight, 0);
  return round1(parts.reduce((sum, p) => sum + p.value * p.weight, 0) / weight);
}

function computeMetrics(interview, breakdown) {
  const scoredAll = breakdown.filter((q) => Number.isFinite(q.score));
  const substantive = scoredAll.filter((q) => !q.isIntro);
  const base = substantive.length ? substantive : scoredAll;

  const byType = (types) =>
    base.filter((q) => types.has(q.questionType)).map((q) => q.score);

  const technicalScores = byType(TECHNICAL_TYPES);
  const peopleScores = byType(PEOPLE_TYPES);
  const codingScores = base.filter((q) => q.questionType === "code").map((q) => q.score);
  const designScores = base
    .filter((q) => q.questionType === "system_design")
    .map((q) => q.score);
  const theoryScores = base.filter((q) => q.questionType === "theory").map((q) => q.score);

  const problemScores = codingScores.length || designScores.length
    ? [...codingScores, ...designScores]
    : theoryScores;

  const overall = base.length ? round1(mean(base.map((q) => q.score))) : 0;

  let communicationScore = null;
  let communicationNote = "";
  if (peopleScores.length) {
    communicationScore = round1(mean(peopleScores));
    communicationNote = `Mean of ${peopleScores.length} HR/behavioural response${peopleScores.length === 1 ? "" : "s"}.`;
  } else if (breakdown.length) {
    communicationScore = deriveCommunicationIndex(breakdown);
    communicationNote = "Derived from response completeness and follow-up responsiveness (no HR/behavioural round in this session).";
  }

  const allTurns = breakdown.flatMap((q) => q.turns);
  const mainTurns = allTurns.filter((t) => t.kind === "main");
  const scoredTurns = allTurns.filter((t) => Number.isFinite(t.score));
  const followupTurns = allTurns.filter((t) => t.kind === "followup");

  const totalTimeTaken = Number(interview.totalTimeTaken) || 0;
  const reviewed = breakdown.length;

  return {
    overallScore: overall,
    technicalScore: technicalScores.length ? round1(mean(technicalScores)) : null,
    communicationScore,
    problemSolvingScore: problemScores.length ? round1(mean(problemScores)) : null,
    hrScore: peopleScores.length ? round1(mean(peopleScores)) : null,
    codeQualityScore: codingScores.length ? round1(mean(codingScores)) : null,
    scoreNotes: {
      overall: substantive.length
        ? `Mean of ${substantive.length} evaluated question${substantive.length === 1 ? "" : "s"}, excluding the warm-up introduction.`
        : "Includes the warm-up introduction — too few substantive answers for a separated average.",
      technical: technicalScores.length
        ? `Mean of ${technicalScores.length} coding, theory and system-design question${technicalScores.length === 1 ? "" : "s"}.`
        : "No technical questions in this round.",
      communication: communicationNote || "No responses available.",
      problemSolving: problemScores.length
        ? `Mean of ${problemScores.length} problem-oriented question${problemScores.length === 1 ? "" : "s"} (coding, system design${problemScores.length === codingScores.length + designScores.length ? "" : ", theory"}).`
        : "No problem-solving evidence in this round.",
      hr: peopleScores.length
        ? `Mean of ${peopleScores.length} HR/behavioural question${peopleScores.length === 1 ? "" : "s"}.`
        : "No HR/behavioural questions in this round.",
      codeQuality: codingScores.length
        ? `Mean of ${codingScores.length} coding question${codingScores.length === 1 ? "" : "s"}.`
        : "No code submissions in this round.",
    },
    session: {
      totalQuestions: interview.questions?.length || reviewed,
      reviewedQuestions: reviewed,
      answeredQuestions: breakdown.filter((q) => q.answerCount > 0).length,
      skippedQuestions: breakdown.filter((q) => q.status === "skipped").length,
      scoredAnswers: scoredTurns.length,
      followUpQuestions: followupTurns.length,
      followUpAnswers: followupTurns.filter((t) => t.answer || t.code).length,
      codeSubmissions: allTurns.filter((t) => t.code).length,
      totalWords: allTurns.reduce((sum, t) => sum + wordCount(t.answer), 0),
      avgWordsPerMainAnswer: Math.round(mean(mainTurns.map((t) => wordCount(t.answer))) || 0),
      totalTimeTaken,
      avgSecondsPerQuestion: reviewed ? Math.round(totalTimeTaken / reviewed) : 0,
      targetDuration: interview.targetDuration || 0,
    },
  };
}

function recommendationFor(score) {
  if (score >= 8.5) return "strong_hire";
  if (score >= 7.2) return "hire";
  if (score >= 5.8) return "borderline";
  if (score >= 4) return "no_hire";
  return "strong_no_hire";
}

function buildSkillBreakdown(breakdown) {
  const groups = new Map();

  breakdown
    .filter((q) => !q.isIntro && Number.isFinite(q.score))
    .forEach((q) => {
      const skill = q.topic || TYPE_LABEL[q.questionType] || "General";
      if (!groups.has(skill)) groups.set(skill, []);
      groups.get(skill).push(q);
    });

  return Array.from(groups.entries())
    .map(([skill, questions]) => {
      const scores = questions.map((q) => q.score);
      const score = round1(mean(scores));
      const refs = questions.map((q) => `Q${q.index}`);
      const strongest = [...questions].sort((a, b) => b.score - a.score)[0];
      const weakest = [...questions].sort((a, b) => a.score - b.score)[0];
      const verdict =
        score >= 8 ? "Strong" :
        score >= 6.5 ? "Solid" :
        score >= 5 ? "Developing" : "Needs work";

      const evidenceSource = score >= 6.5 ? strongest : weakest;
      const evidence =
        score >= 6.5
          ? evidenceSource.strengths?.[0] || evidenceSource.feedback
          : evidenceSource.weaknesses?.[0] || evidenceSource.feedback;

      return {
        skill,
        score,
        questionCount: questions.length,
        questionRefs: refs,
        verdict,
        evidence: truncateWords(evidence, 190),
      };
    })
    .sort((a, b) => b.score - a.score);
}

function buildEvidenceLists(breakdown) {
  const scored = breakdown.filter((q) => !q.isIntro && Number.isFinite(q.score));
  const seen = new Set();

  const strengths = [];
  [...scored]
    .sort((a, b) => b.score - a.score)
    .forEach((q) => {
      (q.strengths || []).forEach((value) => {
        const key = text(value, 400).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
        if (!key || seen.has(key)) return;
        seen.add(key);
        const topic = q.topic ? ` · ${q.topic}` : "";
        strengths.push(`${truncateWords(value, 165)} — Q${q.index}${topic}`);
      });
    });

  if (!strengths.length) {
    [...scored]
      .sort((a, b) => b.score - a.score)
      .filter((q) => q.score >= 7)
      .slice(0, 3)
      .forEach((q) => {
        const topic = q.topic ? ` · ${q.topic}` : "";
        strengths.push(
          `Scored ${q.score}/10 on Q${q.index}${topic}${q.feedback ? `: ${truncateWords(q.feedback, 130)}` : "."}`
        );
      });
  }

  const seenWeak = new Set();
  const weaknesses = [];
  [...scored]
    .sort((a, b) => a.score - b.score)
    .forEach((q) => {
      (q.weaknesses || []).forEach((value) => {
        const key = text(value, 400).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
        if (!key || seenWeak.has(key)) return;
        seenWeak.add(key);
        const topic = q.topic ? ` · ${q.topic}` : "";
        weaknesses.push(`${truncateWords(value, 165)} — Q${q.index}${topic}`);
      });
    });

  if (!weaknesses.length) {
    [...scored]
      .sort((a, b) => a.score - b.score)
      .filter((q) => q.score < 7)
      .slice(0, 3)
      .forEach((q) => {
        const topic = q.topic ? ` · ${q.topic}` : "";
        weaknesses.push(
          `Q${q.index}${topic} scored ${q.score}/10${q.feedback ? `: ${truncateWords(q.feedback, 130)}` : "."}`
        );
      });
  }

  return { strengths: strengths.slice(0, 5), weaknesses: weaknesses.slice(0, 5) };
}

function buildImprovementAreas(breakdown, skills, skippedCount) {
  const weak = [...skills].sort((a, b) => a.score - b.score).filter((s) => s.score < 8);
  const areas = [];

  weak.slice(0, 3).forEach((skill) => {
    areas.push(
      `Revisit ${skill.skill} (${skill.score}/10 across ${skill.questionRefs.join(", ")}): ${truncateWords(skill.evidence, 150)} Re-answer ${skill.questionRefs[0]} and compare it with the model answer.`
    );
  });

  if (skippedCount > 0) {
    areas.push(
      `${skippedCount} question${skippedCount === 1 ? " was" : "s were"} skipped and scored 0. Practise time-boxing: state your structure in the first 20 seconds, then fill in detail.`
    );
  }

  if (!areas.length) {
    const weakest = [...breakdown]
      .filter((q) => Number.isFinite(q.score))
      .sort((a, b) => a.score - b.score)[0];

    if (weakest) {
      areas.push(
        `No material gap was recorded. To validate the strongest areas, re-attempt the hardest question (Q${weakest.index}, ${weakest.topic}) under a tighter time limit.`
      );
    }
  }

  return areas.slice(0, 5);
}

function buildTopics(breakdown, skills) {
  const topics = [];
  const seen = new Set();
  const push = (value) => {
    const topic = text(value, 120);
    const key = topic.toLowerCase();
    if (!topic || seen.has(key)) return;
    seen.add(key);
    topics.push(topic);
  };

  [...skills]
    .sort((a, b) => a.score - b.score)
    .filter((s) => s.score < 8)
    .forEach((s) => push(s.skill));

  breakdown
    .filter((q) => q.status === "skipped" && !q.isIntro)
    .forEach((q) => push(q.topic));

  [...breakdown]
    .filter((q) => !q.isIntro && Number.isFinite(q.score))
    .sort((a, b) => a.score - b.score)
    .forEach((q) => push(q.topic));

  return topics.slice(0, 6);
}

function formatDuration(seconds) {
  const total = Math.max(0, Math.round(Number(seconds) || 0));
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}m ${secs.toString().padStart(2, "0")}s`;
}

function buildDeterministicNarrative({ metrics, skills, breakdown, interview }) {
  const strongest = skills[0];
  const weakest = [...skills].sort((a, b) => a.score - b.score)[0];
  const substantive = breakdown.filter((q) => !q.isIntro && Number.isFinite(q.score));
  const skipped = metrics.session.skippedQuestions;
  const recommendation = recommendationFor(metrics.overallScore);
  const roundLabel = ROUND_LABEL[interview.interviewType] || "Interview";

  const sentences = [];
  sentences.push(
    `The candidate completed ${metrics.session.reviewedQuestions} of ${metrics.session.totalQuestions} questions in this ${roundLabel.toLowerCase()} round for the ${interview.role} role in ${formatDuration(metrics.session.totalTimeTaken)}${metrics.session.targetDuration ? ` against a ${metrics.session.targetDuration}-minute target` : ""}.`
  );
  sentences.push(
    substantive.length
      ? `Evaluated answers average ${metrics.overallScore}/10 across ${substantive.length} substantive question${substantive.length === 1 ? "" : "s"}, with ${metrics.session.followUpAnswers} of ${metrics.session.followUpQuestions} follow-up probe${metrics.session.followUpQuestions === 1 ? "" : "s"} answered.`
      : `No substantive answers were recorded, so the score reflects only the warm-up introduction.`
  );

  if (strongest) {
    sentences.push(
      `The strongest evidence came from ${strongest.skill} (${strongest.score}/10 across ${strongest.questionRefs.join(", ")})${strongest.evidence ? `, where the evaluator noted: ${truncateWords(strongest.evidence, 140)}` : "."}`
    );
  }

  if (weakest && weakest.skill !== strongest?.skill) {
    sentences.push(
      `The clearest gap was ${weakest.skill} (${weakest.score}/10 across ${weakest.questionRefs.join(", ")})${weakest.evidence ? `: ${truncateWords(weakest.evidence, 140)}` : "."}`
    );
  }

  if (metrics.session.codeSubmissions) {
    sentences.push(
      `The candidate submitted ${metrics.session.codeSubmissions} code solution${metrics.session.codeSubmissions === 1 ? "" : "s"} and used ${metrics.session.totalWords} words of spoken explanation across the session.`
    );
  }

  if (skipped) {
    sentences.push(
      `${skipped} question${skipped === 1 ? " was" : "s were"} skipped and scored 0, which lowers the overall average.`
    );
  }

  sentences.push(
    `Recommendation: ${recommendation.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())}.`
  );

  const evidence = buildEvidenceLists(breakdown);

  return {
    summary: sentences.join(" "),
    strengths: evidence.strengths,
    weaknesses: evidence.weaknesses,
    recommendation,
    recommendationRationale: `Overall ${metrics.overallScore}/10 from ${substantive.length || metrics.session.reviewedQuestions} scored question${(substantive.length || metrics.session.reviewedQuestions) === 1 ? "" : "s"}${strongest ? `, strongest in ${strongest.skill} (${strongest.score}/10)` : ""}${weakest && weakest.skill !== strongest?.skill ? ` and weakest in ${weakest.skill} (${weakest.score}/10)` : ""}.`,
  };
}

function buildResumeSnapshot(interview, user) {
  const profile =
    interview.resumeProfile && typeof interview.resumeProfile === "object"
      ? interview.resumeProfile
      : {};

  const skills = (Array.isArray(profile.skills) ? profile.skills : [])
    .map((s) => text(s, 60))
    .filter(Boolean)
    .slice(0, 12);

  const experience = (Array.isArray(profile.experience) ? profile.experience : [])
    .slice(0, 4)
    .map((item) => ({
      title: text(item?.title, 90),
      company: text(item?.company, 90),
      period: text(item?.period || item?.years, 40),
    }))
    .filter((item) => item.title || item.company);

  const projects = (Array.isArray(profile.projects) ? profile.projects : [])
    .map((p) => text(p, 220))
    .filter(Boolean)
    .slice(0, 3);

  const education = (Array.isArray(profile.education) ? profile.education : [])
    .map((e) => text(e, 180))
    .filter(Boolean)
    .slice(0, 3);

  const years = Number.isFinite(Number(profile.yearsExperience))
    ? Number(profile.yearsExperience)
    : (Number.isFinite(Number(user?.yearsOfExperience)) ? Number(user.yearsOfExperience) : null);

  return {
    headline: text(profile.headline, 140),
    summary: text(profile.summary, 420) || text(user?.resumeText, 420),
    skills,
    experience,
    projects,
    education,
    yearsExperience: years,
  };
}

function buildAppliedFor(interview, user, resume) {
  return {
    role: interview.role,
    jobTitle: interview.jobTitle || "",
    experienceLevel: interview.experienceLevel,
    techStack: interview.techStack || [],
    interviewType: interview.interviewType || "mixed",
    difficulty: interview.difficulty || "adaptive",
    targetDuration: interview.targetDuration || 0,
    company: user?.company || "",
    yearsOfExperience: resume.yearsExperience,
    resume,
    calibration: (Array.isArray(interview.setupAnswers) ? interview.setupAnswers : [])
      .filter((item) => item?.answer)
      .slice(0, 3)
      .map((item) => ({
        question: text(item.question, 240),
        answer: text(item.answer, 300),
      })),
  };
}

function buildAiContext({ interview, user, appliedFor, metrics, breakdown, skills }) {
  const resume = appliedFor.resume;
  const resumeSummary = [
    resume.headline,
    resume.summary,
    resume.skills?.length ? `Skills: ${resume.skills.join(", ")}` : "",
    resume.experience?.length
      ? `Experience: ${resume.experience.map((e) => [e.title, e.company, e.period].filter(Boolean).join(" · ")).join("; ")}`
      : "",
    resume.projects?.length ? `Projects: ${resume.projects.join("; ")}` : "",
  ].filter(Boolean).join(" | ");

  return {
    mode: "narrative",
    candidateName: user?.name || "Candidate",
    role: interview.role,
    jobTitle: interview.jobTitle || "",
    experienceLevel: interview.experienceLevel,
    techStack: interview.techStack || [],
    interviewType: interview.interviewType || "mixed",
    difficulty: interview.difficulty || "adaptive",
    targetDuration: interview.targetDuration || 0,
    company: user?.company || "",
    yearsOfExperience: appliedFor.yearsOfExperience,
    resumeSummary: truncateWords(resumeSummary, 1200),
    calibration: appliedFor.calibration,
    metrics: {
      overallScore: metrics.overallScore,
      technicalScore: metrics.technicalScore,
      communicationScore: metrics.communicationScore,
      problemSolvingScore: metrics.problemSolvingScore,
      hrScore: metrics.hrScore,
      codeQualityScore: metrics.codeQualityScore,
      scoreNotes: metrics.scoreNotes,
      session: metrics.session,
      strongest: skills[0]
        ? { skill: skills[0].skill, score: skills[0].score, refs: skills[0].questionRefs }
        : null,
      weakest: skills.length
        ? (() => {
            const w = [...skills].sort((a, b) => a.score - b.score)[0];
            return { skill: w.skill, score: w.score, refs: w.questionRefs };
          })()
        : null,
    },
    questionsData: breakdown.map((q) => ({
      ref: `Q${q.index}`,
      topic: q.topic,
      questionType: q.questionType,
      difficulty: q.difficulty,
      score: q.score,
      status: q.status,
      isIntro: q.isIntro,
      feedback: truncateWords(q.feedback, 320),
      strengths: q.strengths.slice(0, 2),
      weaknesses: q.weaknesses.slice(0, 2),
      turns: q.turns.map((t) => ({
        kind: t.kind,
        question: truncateWords(t.question, 300),
        answer: truncateWords(t.answer, 1100),
        // Preserve code line structure for the model's code reasoning.
        code: t.code ? String(t.code).slice(0, 1100) : "",
        score: t.score,
      })),
    })),
  };
}

const enrichmentJobs = new Set();

async function enrichReportWithAI(reportId, context) {
  const key = String(reportId);
  if (enrichmentJobs.has(key)) return;
  enrichmentJobs.add(key);

  try {
    const narrative = await generateFinalReportFallback(context);

    if (!narrative || narrative.usedFallback) {
      await Report.findByIdAndUpdate(reportId, { aiStatus: "fallback" });
      return;
    }

    const update = {
      aiStatus: "ready",
      aiEngine: narrative.engine || "qwen_local",
      aiGeneratedAt: new Date(),
    };

    if (narrative.summary) update.overallFeedback = narrative.summary;
    if (narrative.strengths?.length) update.strengths = narrative.strengths;
    if (narrative.weaknesses?.length) update.weaknesses = narrative.weaknesses;
    if (narrative.improvementAreas?.length) update.improvementAreas = narrative.improvementAreas;
    if (narrative.topicsToStudy?.length) update.topicsToStudy = narrative.topicsToStudy;

    await Report.findByIdAndUpdate(reportId, update);
    console.log(`✅ Detailed AI narrative saved for report ${reportId}`);
  } catch (error) {
    console.error("Report AI enrichment failed:", error.message);
    try {
      await Report.findByIdAndUpdate(reportId, { aiStatus: "fallback" });
    } catch {
      /* report may have been removed */
    }
  } finally {
    enrichmentJobs.delete(key);
  }
}

/**
 * Build and save the final interview report.
 * The deterministic analysis is written immediately; the local LLM then
 * enriches the narrative in the background so submit/room flows stay fast.
 */
const buildReport = async (interviewId) => {
  const interview = await Interview.findById(interviewId).lean();
  if (!interview) throw new Error("Interview not found");

  const user = await User.findById(interview.userId)
    .select("name email company yearsOfExperience resumeText preferredAIEngine")
    .lean();

  const questions = Array.isArray(interview.questions) ? interview.questions : [];
  const breakdown = buildQuestionBreakdown(questions);
  const metrics = computeMetrics({ ...interview, questions }, breakdown);
  const skills = buildSkillBreakdown(breakdown);
  const evidence = buildEvidenceLists(breakdown);
  const deterministic = buildDeterministicNarrative({
    metrics,
    skills,
    breakdown,
    interview,
  });

  const transcript = Array.isArray(interview.transcript) ? interview.transcript : [];
  const countEntries = (type) => transcript.filter((t) => t.entryType === type).length;

  metrics.session.hintsUsed = countEntries("hint");
  metrics.session.repeatsRequested = countEntries("repeat");
  metrics.session.clarificationsRequested = countEntries("clarification");
  metrics.session.violations = interview.violationCount || 0;
  metrics.session.autoSubmitted = Boolean(interview.autoSubmitted);

  const totalTime =
    Number(interview.totalTimeTaken) ||
    (interview.completedAt && interview.startedAt
      ? Math.round((new Date(interview.completedAt) - new Date(interview.startedAt)) / 1000)
      : 0);
  const reviewed = breakdown.length;
  metrics.session.totalTimeTaken = totalTime;
  metrics.session.avgSecondsPerQuestion = reviewed ? Math.round(totalTime / reviewed) : 0;

  const resume = buildResumeSnapshot(interview, user);
  const appliedFor = buildAppliedFor(interview, user, resume);

  const existing = await Report.findOne({ interviewId: interview._id }).lean();

  const reportData = {
    interviewId: interview._id,
    userId: interview.userId,
    role: interview.role,
    candidateName: user?.name || "Candidate",
    jobTitle: interview.jobTitle || "",
    experienceLevel: interview.experienceLevel,
    techStack: interview.techStack || [],
    interviewType: interview.interviewType || "mixed",
    difficulty: interview.difficulty || "adaptive",
    targetDuration: interview.targetDuration || 0,
    startedAt: interview.startedAt || null,
    completedAt: interview.completedAt || null,
    appliedFor,

    overallScore: metrics.overallScore,
    communicationScore: metrics.communicationScore,
    technicalScore: metrics.technicalScore,
    problemSolvingScore: metrics.problemSolvingScore,
    hrScore: metrics.hrScore,
    codeQualityScore: metrics.codeQualityScore,
    scoreNotes: metrics.scoreNotes,

    strengths: evidence.strengths,
    weaknesses: evidence.weaknesses,
    overallFeedback: deterministic.summary,
    recommendation: deterministic.recommendation,
    recommendationRationale: deterministic.recommendationRationale,
    improvementAreas: buildImprovementAreas(
      breakdown,
      skills,
      metrics.session.skippedQuestions
    ),
    topicsToStudy: buildTopics(breakdown, skills),

    skillBreakdown: skills,
    session: metrics.session,
    questionBreakdown: breakdown,

    totalTimeTaken: totalTime,
    averageTimePerQuestion: metrics.session.avgSecondsPerQuestion,

    violationCount: interview.violationCount || 0,
    violations: (interview.violations || []).slice(0, 40).map((v) => ({
      type: typeof v === "object" ? (v?.type || "violation") : String(v || "violation"),
      timestamp: v?.timestamp || new Date(),
      details: text(typeof v === "object" ? v?.details : "", 240),
    })),
    autoSubmitted: Boolean(interview.autoSubmitted),
    transcriptText: formatTranscriptText(transcript),

    reportVersion: 2,
    aiStatus: existing?.aiGeneratedAt ? existing.aiStatus || "ready" : "pending",
    aiEngine: existing?.aiEngine || null,
    aiGeneratedAt: existing?.aiGeneratedAt || null,
  };

  // A re-build must never clobber an already synthesised narrative.
  if (existing?.aiGeneratedAt) {
    if (existing.overallFeedback) reportData.overallFeedback = existing.overallFeedback;
    if (existing.strengths?.length) reportData.strengths = existing.strengths;
    if (existing.weaknesses?.length) reportData.weaknesses = existing.weaknesses;
    if (existing.improvementAreas?.length) reportData.improvementAreas = existing.improvementAreas;
    if (existing.topicsToStudy?.length) reportData.topicsToStudy = existing.topicsToStudy;
  }

  const report = await Report.findOneAndUpdate(
    { interviewId: interview._id },
    reportData,
    { upsert: true, new: true }
  );

  await Interview.findByIdAndUpdate(interview._id, { reportId: report._id });

  // Synthesise the narrative after the report is already available.
  if (!existing?.aiGeneratedAt) {
    const context = buildAiContext({
      interview,
      user,
      appliedFor,
      metrics,
      breakdown,
      skills,
    });
    enrichReportWithAI(report._id, context).catch((e) =>
      console.error("Report enrichment dispatch failed:", e.message)
    );
  }

  // ── Org enrichment (async, non-blocking) ─────────────────────────
  if (interview.templateId && interview.organizationId) {
    enrichOrgReport(report, interview).catch((e) =>
      console.error("Org enrichment error:", e.message)
    );
  }

  // Generate PDF & send email asynchronously
  (async () => {
    try {
      if (user && user.email) {
        const pdfPath = await generateReportPdf(report, user, interview);
        const joinUrl = `${process.env.CLIENT_URL}/interview/${interview._id}/report`;

        await sendReportEmail({
          to: user.email,
          candidateName: user.name,
          role: interview.role,
          overallScore: report.overallScore,
          summary: report.overallFeedback,
          joinUrl,
          pdfPath,
        });
      }
    } catch (e) {
      console.error("Error sending report email:", e.message);
    }
  })();

  return report;
};

/**
 * Async enrichment: AI tags + template stats update
 */
const enrichOrgReport = async (report, interview) => {
  try {
    const tagResult = await generateCandidateTags({
      role: interview.role,
      overallScore: report.overallScore,
      technicalScore: report.technicalScore,
      communicationScore: report.communicationScore,
      problemSolvingScore: report.problemSolvingScore,
      strengths: report.strengths,
      weaknesses: report.weaknesses,
      timeTaken: interview.totalTimeTaken,
      interviewType: interview.interviewType,
    });

    let badge = null;
    if (report.overallScore >= 8.5) badge = "Top Performer";
    else if (report.communicationScore >= 8) badge = "Strong Communicator";
    else if (report.technicalScore >= 8.5) badge = "Strong in DSA";

    const candidateTags = [
      ...(tagResult.strengths || []).slice(0, 2).map((s) => `Strong in: ${s}`),
      ...(tagResult.weaknesses || []).slice(0, 2).map((w) => `Weak in: ${w}`),
    ];

    await Report.findByIdAndUpdate(report._id, {
      templateId: interview.templateId,
      organizationId: interview.organizationId,
      candidateTags,
      badge,
      strengthSummary: tagResult.summary || "",
    });

    const allReports = await Report.find({
      templateId: interview.templateId,
      overallScore: { $gt: 0 },
    }).select("overallScore").lean();

    const scores = allReports.map((r) => r.overallScore);
    const avgScore = scores.length > 0 ? scores.reduce((a, b) => a + b, 0) / scores.length : 0;
    const highestScore = scores.length > 0 ? Math.max(...scores) : 0;

    const totalAttempts = await Interview.countDocuments({ templateId: interview.templateId });
    const completedAttempts = await Interview.countDocuments({
      templateId: interview.templateId,
      status: { $in: ["completed", "auto_submitted"] },
    });

    await InterviewTemplate.findByIdAndUpdate(interview.templateId, {
      "stats.totalAttempts": totalAttempts,
      "stats.completedAttempts": completedAttempts,
      "stats.avgScore": Math.round(avgScore * 10) / 10,
      "stats.highestScore": Math.round(highestScore * 10) / 10,
      "stats.completionRate": totalAttempts > 0 ? Math.round((completedAttempts / totalAttempts) * 100) : 0,
    });

    console.log(`✅ Org report enriched for interview ${interview._id}`);
  } catch (error) {
    console.error("Enrichment failed:", error.message);
  }
};

/**
 * Get report by interview ID
 */
const getReportByInterviewId = async (interviewId) => {
  return Report.findOne({ interviewId }).lean();
};

module.exports = {
  buildReport,
  getReportByInterviewId,
  // exported for focused tests
  buildQuestionBreakdown,
  computeMetrics,
  buildSkillBreakdown,
  recommendationFor,
};
