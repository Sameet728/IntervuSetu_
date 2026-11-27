const { body } = require("express-validator");

const registerValidation = [
  body("name")
    .trim()
    .notEmpty().withMessage("Name is required")
    .isLength({ min: 2, max: 50 }).withMessage("Name must be 2–50 characters"),
  body("email")
    .trim()
    .isEmail().withMessage("Valid email is required")
    .normalizeEmail({ gmail_remove_dots: false }),
  body("password")
    .isLength({ min: 6 }).withMessage("Password must be at least 6 characters"),
];

const loginValidation = [
  body("email").trim().isEmail().withMessage("Valid email is required").normalizeEmail({ gmail_remove_dots: false }),
  body("password").notEmpty().withMessage("Password is required"),
];

const createInterviewValidation = [
  body("role")
    .trim()
    .notEmpty().withMessage("Role is required")
    .isLength({ max: 100 }).withMessage("Role must be under 100 characters"),
  body("experienceLevel")
    .isIn(["fresher", "junior", "mid", "senior", "lead"])
    .withMessage("Experience level must be: fresher, junior, mid, senior, or lead"),
  body("techStack")
    .optional({ nullable: true, checkFalsy: true })
    .custom((val) => {
      const items = Array.isArray(val) ? val : String(val || "").split(",");
      if (items.length > 15) throw new Error("Tech stack can include at most 15 items");
      return true;
    }),
  body("resumeText")
    .optional({ nullable: true, checkFalsy: true })
    .isString().withMessage("Resume text must be a string")
    .isLength({ max: 12000 }).withMessage("Resume text is too long"),
  body("setupAnswers")
    .optional({ nullable: true })
    .isArray({ max: 3 }).withMessage("At most 3 calibration answers are allowed"),
  body("questionCount")
    .optional({ nullable: true, checkFalsy: true })
    .custom((val) => {
      if (val === undefined || val === null || val === "" || val === 0 || val === "0") return true;
      const n = Number(val);
      if (isNaN(n) || n < 3 || n > 20) {
        throw new Error("Question count must be between 3 and 20");
      }
      return true;
    }),
  body("interviewType")
    .optional()
    .isIn(["technical", "hr", "behavioral", "system_design", "mixed"])
    .withMessage("Invalid interview type"),
  body("difficulty")
    .optional()
    .isIn(["easy", "medium", "hard", "adaptive"])
    .withMessage("Invalid difficulty"),
  body("targetDuration")
    .optional()
    .isInt({ min: 10, max: 180 })
    .withMessage("Duration must be 10–180 minutes"),
];

module.exports = { registerValidation, loginValidation, createInterviewValidation };
