const { extractResume } = require("../services/resumeService");

/**
 * POST /api/interviews/resume/extract
 * Parses an uploaded CV into text + a structured profile. The file is held in
 * memory and discarded; nothing is written to the resume store.
 */
const extractResumeHandler = async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ success: false, message: "Attach a resume file to continue." });
  }

  try {
    const result = await extractResume({
      buffer: req.file.buffer,
      originalname: req.file.originalname,
      mimetype: req.file.mimetype,
    });

    res.json({
      success: true,
      data: {
        profile: result.profile,
        text: result.text,
        meta: result.meta,
      },
    });
  } catch (error) {
    const isInputError = /unsupported|legacy \.doc|could not read|empty|too short|ocr/i.test(error.message || "");
    res.status(isInputError ? 422 : 500).json({
      success: false,
      message: error.message || "Could not read this resume.",
    });
  }
};

module.exports = { extractResumeHandler };
