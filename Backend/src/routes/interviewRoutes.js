const express = require("express");
const router = express.Router();
const {
  getTemplateInfo,
  createInterview,
  getMyInterviews,
  getInterview,
  getTranscript,
  submitInterview,
  deleteInterview,
  getPrebuiltInterviews,
  startPrebuiltInterview,
} = require("../controllers/interviewController");
const { extractResumeHandler } = require("../controllers/resumeController");
const { getSetupQuestions } = require("../controllers/setupController");
const { protect } = require("../middlewares/authMiddleware");
const { createInterviewValidation } = require("../middlewares/validationMiddleware");
const { checkUserPlan } = require("../middlewares/planMiddleware");
const { resumeMemoryUpload } = require("../middlewares/uploadMiddleware");

const uploadResume = (req, res, next) => {
  resumeMemoryUpload.single("resume")(req, res, (error) => {
    if (error) {
      return res.status(400).json({ success: false, message: error.message || "Resume upload failed" });
    }
    next();
  });
};

// PUBLIC — no auth required
// GET /api/interviews/join/:shareCode → template info for join page
router.get("/join/:shareCode", getTemplateInfo);

// GET /api/interviews/prebuilt → list all ready-made interviews
router.get("/prebuilt", getPrebuiltInterviews);

// All routes below are protected
router.use(protect);

// POST   /api/interviews/prebuilt/:id/start → start ready-made interview instantly
router.post("/prebuilt/:id/start", checkUserPlan, startPrebuiltInterview);

// POST   /api/interviews/resume/extract → parse a CV (text + OCR + local LLM)
router.post("/resume/extract", uploadResume, extractResumeHandler);

// POST   /api/interviews/setup-questions → quick AI calibration before generation
router.post("/setup-questions", getSetupQuestions);

// POST   /api/interviews/create       → create interview + generate questions
router.post("/create", checkUserPlan, createInterviewValidation, createInterview);

// GET    /api/interviews               → list all user's interviews
router.get("/", getMyInterviews);

// GET    /api/interviews/:id           → get single interview
router.get("/:id", getInterview);

// GET    /api/interviews/:id/transcript → get full transcript
router.get("/:id/transcript", getTranscript);

// POST   /api/interviews/:id/submit   → manually submit interview
router.post("/:id/submit", submitInterview);

// DELETE /api/interviews/:id           → delete interview
router.delete("/:id", deleteInterview);

module.exports = router;

