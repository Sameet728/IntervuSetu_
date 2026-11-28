const mongoose = require("mongoose");

const proctoringViolationSchema = new mongoose.Schema(
  {
    type: { type: String },
    timestamp: { type: Date, default: Date.now },
    details: { type: String, default: "" },
  },
  { _id: false }
);

const reportSchema = new mongoose.Schema(
  {
    interviewId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Interview",
      required: true,
      unique: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    // ─── Organization linkage ───────────────────────────────────────
    templateId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "InterviewTemplate",
      default: null,
      index: true,
    },
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Organization",
      default: null,
    },

    // ─── AI-generated org context tags ─────────────────────────────
    candidateTags: [String],      // ["Strong in DSA", "Needs communication improvement"]
    strengthSummary: { type: String, default: "" },
    weaknessSummary: { type: String, default: "" },
    badge: {
      type: String,
      enum: ["Top Performer", "Fast Solver", "Strong Communicator", "Strong in DSA", null],
      default: null,
    },

    // ─── HR decision ─────────────────────────────────────────────
    candidateStatus: {
      type: String,
      enum: ["pending", "shortlisted", "selected", "rejected"],
      default: "pending",
    },

    // Candidate info
    role: String,
    candidateName: String,
    jobTitle: String,
    experienceLevel: String,
    techStack: [String],
    interviewType: {
      type: String,
      enum: ["technical", "hr", "behavioral", "system_design", "mixed"],
      default: "mixed",
    },
    difficulty: String,
    targetDuration: Number,
    startedAt: Date,
    completedAt: Date,

    // ─── What the candidate applied for ───────────────────────────
    appliedFor: {
      role: String,
      jobTitle: String,
      experienceLevel: String,
      techStack: [String],
      interviewType: String,
      difficulty: String,
      targetDuration: Number,
      company: String,
      yearsOfExperience: Number,
      resume: {
        headline: String,
        summary: String,
        skills: [String],
        experience: [{ title: String, company: String, period: String }],
        projects: [String],
        education: [String],
        yearsExperience: Number,
      },
      calibration: [{ question: String, answer: String }],
    },

    // Overall scores
    overallScore: { type: Number, default: 0 },     // 0–10
    communicationScore: { type: Number, default: 0 },
    technicalScore: { type: Number, default: 0 },
    problemSolvingScore: { type: Number, default: 0 },
    hrScore: { type: Number, default: 0 },
    codeQualityScore: { type: Number, default: 0 },

    // How each dimension was derived — keeps the report auditable.
    scoreNotes: { type: mongoose.Schema.Types.Mixed, default: {} },

    // Aggregated feedback
    strengths: [String],
    weaknesses: [String],
    overallFeedback: String,
    recommendation: {
      type: String,
      enum: ["strong_hire", "hire", "borderline", "no_hire", "strong_no_hire"],
    },
    recommendationRationale: String,

    // NEW: Improvement guidance
    improvementAreas: [String],
    topicsToStudy: [String],

    // NEW: Data-driven competency matrix
    skillBreakdown: [
      {
        skill: String,
        score: Number,
        questionCount: Number,
        questionRefs: [String],
        verdict: String,
        evidence: String,
      },
    ],

    // NEW: Session analytics
    session: {
      totalQuestions: Number,
      reviewedQuestions: Number,
      answeredQuestions: Number,
      skippedQuestions: Number,
      scoredAnswers: Number,
      followUpQuestions: Number,
      followUpAnswers: Number,
      codeSubmissions: Number,
      hintsUsed: Number,
      repeatsRequested: Number,
      clarificationsRequested: Number,
      totalWords: Number,
      avgWordsPerMainAnswer: Number,
      totalTimeTaken: Number,
      avgSecondsPerQuestion: Number,
      targetDuration: Number,
      violations: Number,
      autoSubmitted: Boolean,
    },

    // Per-question breakdown
    questionBreakdown: [
      {
        questionId: String,
        question: String,
        topic: String,
        questionType: String,
        difficulty: String,
        score: Number,
        feedback: String,
        idealAnswer: String,
        userAnswer: String,        // NEW: candidate's actual answer
        userCode: String,          // NEW: candidate's submitted code
        timeTaken: Number,
        followupCount: Number,
        status: String,
        index: Number,
        isIntro: Boolean,
        strengths: [String],
        weaknesses: [String],
        answerCount: Number,
        codeCount: Number,
        // Every turn in order: the main answer plus each follow-up answer.
        turns: [
          {
            kind: String,          // "main" | "followup"
            question: String,
            answer: String,
            code: String,
            score: Number,
            askedAt: Date,
          },
        ],
      },
    ],

    // Timing stats
    totalTimeTaken: Number,
    averageTimePerQuestion: Number,

    // Proctoring summary
    violationCount: Number,
    violations: [proctoringViolationSchema],
    autoSubmitted: Boolean,

    // Interview transcript (full)
    transcriptText: String,

    // Report synthesis state
    reportVersion: { type: Number, default: 2 },
    aiStatus: {
      type: String,
      enum: ["pending", "ready", "fallback"],
      default: "ready",
    },
    aiEngine: String,
    aiGeneratedAt: Date,

    // PDF path if generated
    pdfPath: String,
    pdfGeneratedAt: Date,
  },
  { timestamps: true }
);

reportSchema.index({ userId: 1, createdAt: -1 });

module.exports = mongoose.model("Report", reportSchema);
