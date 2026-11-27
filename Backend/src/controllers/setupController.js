const { buildSetupQuestions } = require("../services/setupService");

/**
 * POST /api/interviews/setup-questions
 * Returns at most three quick calibration questions before generation. The
 * answers are optional and are fed into the question-generation prompt.
 */
const getSetupQuestions = (req, res) => {
  const {
    role = "Software Engineer",
    experienceLevel = "mid",
    interviewType = "mixed",
    difficulty = "adaptive",
    techStack = [],
    resumeProfile = null,
  } = req.body || {};

  const allowedTypes = ["technical", "hr", "behavioral", "system_design", "mixed"];
  const safeType = allowedTypes.includes(interviewType) ? interviewType : "mixed";
  const safeStack = Array.isArray(techStack)
    ? techStack.map((item) => String(item).trim()).filter(Boolean).slice(0, 10)
    : String(techStack || "").split(",").map((item) => item.trim()).filter(Boolean).slice(0, 10);

  const questions = buildSetupQuestions({
    role: String(role).slice(0, 100),
    experienceLevel,
    interviewType: safeType,
    difficulty,
    techStack: safeStack,
    resumeProfile: resumeProfile && typeof resumeProfile === "object" ? resumeProfile : null,
  });

  res.json({ success: true, data: { questions } });
};

module.exports = { getSetupQuestions };
