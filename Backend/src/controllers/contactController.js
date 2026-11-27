const { sendContactEmail } = require("../services/emailService");

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

exports.submitContactForm = async (req, res, next) => {
  try {
    const { email, message } = req.body;
    
    // 1. Validate Email
    if (!email || typeof email !== "string") {
      return res.status(400).json({ success: false, message: "A valid email address is required" });
    }
    const trimmedEmail = email.trim();
    if (!EMAIL_REGEX.test(trimmedEmail)) {
      return res.status(400).json({ success: false, message: "Please enter a valid email address" });
    }

    // 2. Validate Message
    if (!message || typeof message !== "string") {
      return res.status(400).json({ success: false, message: "Message content is required" });
    }
    const trimmedMessage = message.trim();
    if (trimmedMessage.length < 2) {
      return res.status(400).json({ success: false, message: "Message must be at least 2 characters long" });
    }
    if (trimmedMessage.length > 5000) {
      return res.status(400).json({ success: false, message: "Message cannot exceed 5000 characters" });
    }

    // 3. Check environment configuration
    if (!process.env.RESEND_API_KEY || process.env.RESEND_API_KEY.startsWith("your_")) {
      console.error("❌ RESEND_API_KEY is not configured in backend environment variables.");
      return res.status(500).json({
        success: false,
        message: "Unable to send your message. Please try again later.",
      });
    }

    // 4. Send email via Resend
    await sendContactEmail(trimmedEmail, trimmedMessage);

    return res.status(200).json({
      success: true,
      message: "Your message has been sent successfully! We'll get back to you soon.",
    });
  } catch (error) {
    console.error("❌ Error in submitContactForm:", error.message || error);
    return res.status(500).json({
      success: false,
      message: "Unable to send your message. Please try again later.",
    });
  }
};
