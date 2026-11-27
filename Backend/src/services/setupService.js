const { categoryForRole } = require("../config/questionBank");

const LEVELS = [
  { value: "fresher", label: "Fresher (0 yrs)" },
  { value: "junior", label: "Junior (1–2 yrs)" },
  { value: "mid", label: "Mid (3–5 yrs)" },
  { value: "senior", label: "Senior (5–8 yrs)" },
  { value: "lead", label: "Lead (8+ yrs)" },
];

const LEVEL_INDEX = { fresher: 0, junior: 1, mid: 2, senior: 3, lead: 4 };

function levelFromYears(years) {
  if (!Number.isFinite(years)) return null;
  if (years < 1) return "fresher";
  if (years < 3) return "junior";
  if (years < 5) return "mid";
  if (years < 8) return "senior";
  return "lead";
}

function uniqueOptions(options) {
  return [...new Set(options.map((option) => String(option).trim()).filter(Boolean))].slice(0, 5);
}

function buildSetupQuestions({
  role = "Software Engineer",
  experienceLevel = "mid",
  interviewType = "mixed",
  difficulty = "adaptive",
  techStack = [],
  resumeProfile = null,
} = {}) {
  const questions = [];
  const stack = (Array.isArray(techStack) ? techStack : []).map((item) => String(item).trim()).filter(Boolean);
  const resumeSkills = Array.isArray(resumeProfile?.skills)
    ? resumeProfile.skills.map((skill) => String(skill).trim()).filter(Boolean)
    : [];
  const resumeYears = Number(resumeProfile?.yearsExperience);
  const isTechnicalRound = ["technical", "system_design", "mixed"].includes(interviewType);

  // 1 ── Round emphasis
  if (interviewType === "hr") {
    questions.push({
      id: "emphasis",
      type: "mcq",
      question: "What should this HR round emphasise?",
      options: [
        "Motivation and role fit",
        "Teamwork and conflict",
        "Career goals and growth",
        "A balanced HR round",
      ],
      allowCustom: true,
      placeholder: "Or describe the focus in one line",
    });
    questions.push({
      id: "answer_style",
      type: "mcq",
      question: "What should I listen for in your answers?",
      options: [
        "Specific examples",
        "Honest reflection",
        "Values and judgement",
        "A mix of all three",
      ],
      allowCustom: true,
      placeholder: "Or add your own one-line preference",
    });
  } else if (interviewType === "behavioral") {
    questions.push({
      id: "emphasis",
      type: "mcq",
      question: "Which behavioural theme matters most for this role?",
      options: [
        "Ownership and failure",
        "Conflict and collaboration",
        "Leadership and influence",
        "A balanced behavioural round",
      ],
      allowCustom: true,
      placeholder: "Or describe the theme in one line",
    });
    questions.push({
      id: "seniority_of_examples",
      type: "mcq",
      question: "What level should the examples be calibrated to?",
      options: [
        "Individual contributor",
        "Technical lead",
        "People manager",
        "No preference",
      ],
      allowCustom: true,
      placeholder: "Or describe the context in one line",
    });
  } else if (interviewType === "system_design") {
    questions.push({
      id: "design_focus",
      type: "mcq",
      question: "Which design scenario should anchor the round?",
      options: [
        "Scalable API",
        "Data-heavy pipeline",
        "Real-time service",
        "Interviewer's choice",
      ],
      allowCustom: true,
      placeholder: "Or name a system you want to design",
    });
    questions.push({
      id: "depth",
      type: "mcq",
      question: "How deep should we go?",
      options: [
        "Broad architecture first",
        "Deep on one bottleneck",
        "Trade-offs and failure modes",
        "Balanced depth",
      ],
      allowCustom: true,
      placeholder: "Or describe the depth in one line",
    });
  } else if (interviewType === "mixed") {
    questions.push({
      id: "mix",
      type: "mcq",
      question: "What should the mixed round lean toward?",
      options: [
        "Coding-heavy",
        "Architecture-heavy",
        "Debugging and fundamentals",
        "A balanced mix",
      ],
      allowCustom: true,
      placeholder: "Or describe your preferred mix",
    });
    questions.push({
      id: "depth",
      type: "mcq",
      question: "How should difficulty progress?",
      options: [
        "Start easy, ramp up",
        "Consistently challenging",
        "Probe senior edge cases",
        "Adapt while we talk",
      ],
      allowCustom: true,
      placeholder: "Or describe the difficulty arc",
    });
  } else {
    questions.push({
      id: "focus",
      type: "mcq",
      question: "Where should the technical round go deepest?",
      options: stack.length
        ? uniqueOptions(stack.slice(0, 3).map((item) => `${item} depth`).concat("A balanced stack round"))
        : [
            "Core language and fundamentals",
            "Debugging and performance",
            "APIs and data modelling",
            "A balanced technical round",
          ],
      allowCustom: true,
      placeholder: "Or name the area you want to focus on",
    });
    questions.push({
      id: "depth",
      type: "mcq",
      question: "How should difficulty progress?",
      options: [
        "Start easy, ramp up",
        "Consistently challenging",
        "Probe senior edge cases",
        "Adapt while we talk",
      ],
      allowCustom: true,
      placeholder: "Or describe the difficulty arc",
    });
  }

  // 2 ── Resume-derived focus, only when it actually adds signal
  if (resumeProfile && resumeSkills.length) {
    const stackLower = new Set(stack.map((item) => item.toLowerCase()));
    const extraSkills = resumeSkills.filter((skill) => !stackLower.has(skill.toLowerCase())).slice(0, 4);

    if (extraSkills.length >= 2 && isTechnicalRound) {
      questions.push({
        id: "resume_focus",
        type: "mcq",
        question: `Your CV also shows ${extraSkills.join(", ")}. Should I bring them into the round?`,
        options: [
          "Yes, weave them in",
          "Keep to my selected stack",
          "Use the CV as background only",
        ],
        allowCustom: false,
      });
    }

    // 3 ── Level mismatch is worth one quick check
    const cvLevel = levelFromYears(resumeYears);
    if (
      isTechnicalRound &&
      cvLevel &&
      Number.isFinite(resumeYears) &&
      Math.abs(LEVEL_INDEX[cvLevel] - (LEVEL_INDEX[experienceLevel] ?? 2)) >= 1
    ) {
      const cvLabel = LEVELS[LEVEL_INDEX[cvLevel]]?.label || cvLevel;
      questions.push({
        id: "level_fit",
        type: "mcq",
        question: `Your CV suggests about ${resumeYears} year${resumeYears === 1 ? "" : "s"} (${cvLabel}). Which level should I calibrate to?`,
        options: LEVELS.map((level) => level.label),
        allowCustom: false,
      });
    }
  } else if (isTechnicalRound) {
    // No CV: offer a one-line scope prompt only when the role is broad.
    const category = categoryForRole(role);
    if (category === "general" && !stack.length) {
      questions.push({
        id: "scope",
        type: "text",
        question: "Is there a specific project or area you want the interviewer to probe?",
        options: [],
        allowCustom: true,
        placeholder: "One line is enough, or leave it blank",
        optional: true,
        maxLength: 140,
      });
    }
  }

  return questions.slice(0, 3);
}

module.exports = { buildSetupQuestions, levelFromYears };
