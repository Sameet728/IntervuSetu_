const { sendContactEmail } = require("../services/emailService");

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

exports.submitContactForm = async (req, res, next) => {
  try {
    const { email, message } = req.body;
    console.log(`[Contact] Contact form request received from IP: ${req.ip}`);

    // 1. Validate Email
    if (!email || typeof email !== "string") {
      console.warn("[Contact] Validation failed: Email missing or not a string");
      return res.status(400).json({ success: false, message: "A valid email address is required" });
    }
    const trimmedEmail = email.trim();
    if (!EMAIL_REGEX.test(trimmedEmail)) {
      console.warn(`[Contact] Validation failed: Invalid email format (${trimmedEmail})`);
      return res.status(400).json({ success: false, message: "Please enter a valid email address" });
    }

    // 2. Validate Message
    if (!message || typeof message !== "string") {
      console.warn("[Contact] Validation failed: Message missing or not a string");
      return res.status(400).json({ success: false, message: "Message content is required" });
    }
    const trimmedMessage = message.trim();
    if (trimmedMessage.length < 2) {
      console.warn("[Contact] Validation failed: Message too short (< 2 characters)");
      return res.status(400).json({ success: false, message: "Message must be at least 2 characters long" });
    }
    if (trimmedMessage.length > 5000) {
      console.warn("[Contact] Validation failed: Message too long (> 5000 characters)");
      return res.status(400).json({ success: false, message: "Message cannot exceed 5000 characters" });
    }

    console.log("[Contact] Email and message validation passed.");

    // 3. Check environment configuration
    if (!process.env.RESEND_API_KEY || process.env.RESEND_API_KEY.startsWith("your_")) {
      console.error("[Contact] Missing environment configuration: RESEND_API_KEY is not configured.");
      return res.status(500).json({
        success: false,
        message: "Unable to send your message. Please try again later.",
      });
    }

    if (!process.env.CONTACT_TO_EMAIL) {
      console.error("[Contact] Missing environment configuration: CONTACT_TO_EMAIL is not configured.");
      return res.status(500).json({
        success: false,
        message: "Unable to send your message. Please try again later.",
      });
    }

    // 4. Send email via Resend
    console.log("[Contact] Resend API request started...");
    const result = await sendContactEmail(trimmedEmail, trimmedMessage);
    console.log(`[Contact] Resend API response successful. Message ID: ${result?.id || "OK"}`);

    return res.status(200).json({
      success: true,
      message: "Your message has been sent successfully! We'll get back to you soon.",
    });
  } catch (error) {
    console.error("[Contact] Resend API failure:", error.message || error);
    return res.status(500).json({
      success: false,
      message: "Unable to send your message. Please try again later.",
    });
  }
};
