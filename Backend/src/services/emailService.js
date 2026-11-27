const { Resend } = require("resend");
const fs = require("fs");

// Lazily initialize Resend client
let _resend = null;
let _cachedKey = null;

const getResend = () => {
  const currentKey = process.env.RESEND_API_KEY;
  if (!currentKey || currentKey.startsWith("your_")) {
    throw new Error("RESEND_API_KEY is not configured. Add it to your .env file.");
  }
  if (!_resend || _cachedKey !== currentKey) {
    _resend = new Resend(currentKey);
    _cachedKey = currentKey;
  }
  return _resend;
};

const FROM_EMAIL = process.env.RESEND_FROM || "IntervuSetu <support@elvaristech.online>";
const APP_URL = process.env.CLIENT_URL || "https://intervusetu.vercel.app";

/**
 * Helper to escape HTML characters in email content
 */
function escapeHtml(str) {
  if (!str) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

/**
 * Universal email wrapper providing dark mode tokens, typography, and mobile responsiveness
 */
function wrapEmailHtml({ preheader = "", badgeText = "INTERVUSETU · AI PLATFORM", headerTitle, headerSubtitle = "", contentHtml }) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(headerTitle)}</title>
  <style>
    body, table, td, p, a, li, blockquote { -webkit-text-size-adjust: 100%; -ms-text-size-adjust: 100%; }
    table, td { mso-table-lspace: 0pt; mso-table-rspace: 0pt; }
    img { -ms-interpolation-mode: bicubic; }
    body { margin: 0; padding: 0; width: 100% !important; background-color: #090d16; }
    @media screen and (max-width: 600px) {
      .email-container { width: 100% !important; border-radius: 0 !important; }
      .content-padding { padding: 24px 20px !important; }
      .header-padding { padding: 28px 20px !important; }
      .otp-digit { font-size: 28px !important; letter-spacing: 8px !important; }
      .button-cta { display: block !important; width: 100% !important; box-sizing: border-box !important; }
    }
  </style>
</head>
<body style="margin: 0; padding: 0; background-color: #090d16; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #e2e8f0; -webkit-font-smoothing: antialiased;">
  <!-- Preheader text for inbox preview -->
  <div style="display: none; font-size: 1px; color: #090d16; line-height: 1px; max-height: 0px; max-width: 0px; opacity: 0; overflow: hidden;">
    ${escapeHtml(preheader)}
  </div>

  <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #090d16; padding: 32px 12px;">
    <tr>
      <td align="center">
        <!-- Main Card Container -->
        <table role="presentation" class="email-container" width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width: 580px; background-color: #0f1629; border: 1px solid #1e293b; border-radius: 16px; overflow: hidden; box-shadow: 0 20px 40px rgba(0, 0, 0, 0.45);">
          
          <!-- Brand Header Banner -->
          <tr>
            <td class="header-padding" style="background: linear-gradient(135deg, #6366f1 0%, #8b5cf6 50%, #06b6d4 100%); padding: 36px 32px; text-align: center;">
              <table role="presentation" border="0" cellspacing="0" cellpadding="0" align="center" style="margin: 0 auto 12px auto;">
                <tr>
                  <td style="background: rgba(255, 255, 255, 0.16); border: 1px solid rgba(255, 255, 255, 0.25); border-radius: 100px; padding: 5px 14px; text-align: center;">
                    <span style="color: #ffffff; font-size: 11px; font-weight: 700; letter-spacing: 1.5px; text-transform: uppercase;">${escapeHtml(badgeText)}</span>
                  </td>
                </tr>
              </table>
              <h1 style="color: #ffffff; margin: 0; font-size: 24px; font-weight: 800; letter-spacing: -0.5px; line-height: 1.3;">${escapeHtml(headerTitle)}</h1>
              ${headerSubtitle ? `<p style="color: rgba(255, 255, 255, 0.9); font-size: 14px; margin: 8px 0 0 0; line-height: 1.5;">${escapeHtml(headerSubtitle)}</p>` : ""}
            </td>
          </tr>

          <!-- Email Content Body -->
          <tr>
            <td class="content-padding" style="padding: 32px 32px 24px 32px; background-color: #0f1629;">
              ${contentHtml}
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="border-top: 1px solid #1e293b; background-color: #090d16; padding: 24px 32px; text-align: center;">
              <p style="color: #64748b; font-size: 12px; margin: 0 0 8px 0; line-height: 1.6;">
                <strong style="color: #94a3b8;">IntervuSetu</strong> · The Autonomous Next-Gen AI Technical Interview Platform
              </p>
              <p style="color: #475569; font-size: 11px; margin: 0; line-height: 1.5;">
                <a href="${APP_URL}" style="color: #6366f1; text-decoration: none;">Visit Website</a> &nbsp;•&nbsp; 
                <a href="${APP_URL}/dashboard" style="color: #6366f1; text-decoration: none;">Candidate Dashboard</a> &nbsp;•&nbsp; 
                <a href="mailto:support@elvaristech.online" style="color: #06b6d4; text-decoration: none;">Support</a>
              </p>
              <p style="color: #334155; font-size: 10px; margin: 12px 0 0 0;">
                © ${new Date().getFullYear()} IntervuSetu · All rights reserved.
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

/**
 * 1. Send OTP for email verification on candidate signup.
 */
const sendSignupOtpEmail = async ({ to, name, otp }) => {
  const safeName = escapeHtml(name || "there");
  const contentHtml = `
    <p style="color: #94a3b8; font-size: 15px; margin-top: 0; margin-bottom: 12px;">Hello ${safeName},</p>
    <p style="color: #e2e8f0; font-size: 15px; line-height: 1.6; margin-bottom: 24px;">
      Welcome to <strong style="color: #6366f1;">IntervuSetu</strong>! You're just one step away from practicing realistic AI technical interviews, receiving instant code critique, and accelerating your tech career.
    </p>

    <!-- OTP Code Box -->
    <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="margin: 28px 0;">
      <tr>
        <td align="center">
          <div style="background-color: #131c33; border: 1px dashed #6366f1; border-radius: 12px; padding: 22px 28px; max-width: 320px; box-shadow: 0 8px 24px rgba(99, 102, 241, 0.15);">
            <div style="color: #94a3b8; font-size: 11px; text-transform: uppercase; letter-spacing: 1.5px; font-weight: 700; margin-bottom: 8px;">Your Verification Code</div>
            <div class="otp-digit" style="color: #38bdf8; font-size: 36px; font-weight: 800; letter-spacing: 12px; font-family: 'SF Mono', Consolas, Menlo, Monaco, monospace; text-align: center; text-shadow: 0 0 12px rgba(56, 189, 248, 0.35);">
              ${escapeHtml(otp)}
            </div>
          </div>
        </td>
      </tr>
    </table>

    <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #131c33; border: 1px solid #1e293b; border-radius: 10px; padding: 14px 18px; margin: 24px 0;">
      <tr>
        <td style="color: #94a3b8; font-size: 13px; line-height: 1.5;">
          ⏱️ This code is valid for <strong>15 minutes</strong>. If you did not create an IntervuSetu account, you can safely disregard this message.
        </td>
      </tr>
    </table>
  `;

  const html = wrapEmailHtml({
    preheader: `Your verification code is ${otp}. Complete your IntervuSetu signup.`,
    badgeText: "SECURITY VERIFICATION",
    headerTitle: "Verify Your Email Address",
    headerSubtitle: "Enter this code to activate your IntervuSetu account",
    contentHtml,
  });

  try {
    const { data, error } = await getResend().emails.send({
      from: FROM_EMAIL,
      to: Array.isArray(to) ? to : [to],
      subject: `Verify your IntervuSetu account: ${otp}`,
      html,
    });
    if (error) {
      console.error("[Resend] Signup OTP API Error:", error.message);
      return { success: false, error: error.message };
    }
    return { success: true, data };
  } catch (error) {
    console.error("[Resend] Signup OTP exception:", error.message);
    return { success: false, error: error.message };
  }
};

/**
 * 2. Send Welcome Email after successful signup & OTP verification.
 */
const sendWelcomeEmail = async ({ to, name }) => {
  const safeName = escapeHtml(name || "Engineer");
  const dashboardUrl = `${APP_URL}/dashboard`;

  const contentHtml = `
    <p style="color: #94a3b8; font-size: 15px; margin-top: 0; margin-bottom: 12px;">Welcome aboard, ${safeName}! 🎉</p>
    <p style="color: #e2e8f0; font-size: 15px; line-height: 1.6; margin-bottom: 24px;">
      Your IntervuSetu account has been successfully verified. You now have full access to our hybrid AI-powered interview environment.
    </p>

    <!-- Highlight Cards -->
    <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #131c33; border: 1px solid #1e293b; border-radius: 12px; margin-bottom: 24px; overflow: hidden;">
      <tr>
        <td style="padding: 16px 20px; border-bottom: 1px solid #1e293b;">
          <strong style="color: #6366f1; font-size: 14px;">🎯 Real-Time Voice &amp; Code Interviewer</strong>
          <p style="color: #94a3b8; font-size: 13px; margin: 4px 0 0 0; line-height: 1.5;">Practice with live AI interviewers that cross-question your answers and probe deep system trade-offs.</p>
        </td>
      </tr>
      <tr>
        <td style="padding: 16px 20px; border-bottom: 1px solid #1e293b;">
          <strong style="color: #06b6d4; font-size: 14px;">⚡ Sub-250ms Local AI Engine</strong>
          <p style="color: #94a3b8; font-size: 13px; margin: 4px 0 0 0; line-height: 1.5;">Enjoy unlimited free interview sessions powered by Whistle STT and Qwen 2.5 running on your laptop.</p>
        </td>
      </tr>
      <tr>
        <td style="padding: 16px 20px;">
          <strong style="color: #10b981; font-size: 14px;">📊 Comprehensive Multi-Category Diagnostics</strong>
          <p style="color: #94a3b8; font-size: 13px; margin: 4px 0 0 0; line-height: 1.5;">Get granular feedback on algorithm complexity, communication clarity, edge cases, and download executive PDF reports.</p>
        </td>
      </tr>
    </table>

    <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="margin: 28px 0 12px 0;">
      <tr>
        <td align="center">
          <a href="${dashboardUrl}" class="button-cta" style="background: linear-gradient(135deg, #6366f1 0%, #06b6d4 100%); color: #ffffff; text-decoration: none; padding: 14px 34px; border-radius: 10px; font-weight: 700; font-size: 15px; display: inline-block; box-shadow: 0 6px 20px rgba(99, 102, 241, 0.4);">
            Open Candidate Dashboard →
          </a>
        </td>
      </tr>
    </table>
  `;

  const html = wrapEmailHtml({
    preheader: `Welcome to IntervuSetu, ${safeName}! Your account is active. Start your first mock interview.`,
    badgeText: "ONBOARDING COMPLETE",
    headerTitle: "Welcome to IntervuSetu!",
    headerSubtitle: "Your gateway to mastering technical interviews with autonomous AI",
    contentHtml,
  });

  try {
    const { data, error } = await getResend().emails.send({
      from: FROM_EMAIL,
      to: Array.isArray(to) ? to : [to],
      subject: `Welcome to IntervuSetu, ${safeName}! 🚀`,
      html,
    });
    if (error) {
      console.error("[Resend] Welcome API Error:", error.message);
      return { success: false, error: error.message };
    }
    return { success: true, data };
  } catch (error) {
    console.error("[Resend] Welcome exception:", error.message);
    return { success: false, error: error.message };
  }
};

/**
 * 3. Send OTP for password reset.
 */
const sendOtpEmail = async ({ to, name, otp }) => {
  const safeName = escapeHtml(name || "there");
  const contentHtml = `
    <p style="color: #94a3b8; font-size: 15px; margin-top: 0; margin-bottom: 12px;">Hello ${safeName},</p>
    <p style="color: #e2e8f0; font-size: 15px; line-height: 1.6; margin-bottom: 24px;">
      We received a request to reset the password for your IntervuSetu account. Use the authorization code below to securely set up a new password.
    </p>

    <!-- OTP Code Box -->
    <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="margin: 28px 0;">
      <tr>
        <td align="center">
          <div style="background-color: #131c33; border: 1px dashed #6366f1; border-radius: 12px; padding: 22px 28px; max-width: 320px; box-shadow: 0 8px 24px rgba(99, 102, 241, 0.15);">
            <div style="color: #94a3b8; font-size: 11px; text-transform: uppercase; letter-spacing: 1.5px; font-weight: 700; margin-bottom: 8px;">Password Reset Code</div>
            <div class="otp-digit" style="color: #38bdf8; font-size: 36px; font-weight: 800; letter-spacing: 12px; font-family: 'SF Mono', Consolas, Menlo, Monaco, monospace; text-align: center; text-shadow: 0 0 12px rgba(56, 189, 248, 0.35);">
              ${escapeHtml(otp)}
            </div>
          </div>
        </td>
      </tr>
    </table>

    <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #131c33; border: 1px solid #1e293b; border-radius: 10px; padding: 14px 18px; margin: 24px 0;">
      <tr>
        <td style="color: #94a3b8; font-size: 13px; line-height: 1.5;">
          🔒 This code expires in <strong>15 minutes</strong>. If you did not request a password reset, you can safely ignore this email — your account remains completely secure.
        </td>
      </tr>
    </table>
  `;

  const html = wrapEmailHtml({
    preheader: `Your password reset code is ${otp}. Valid for 15 minutes.`,
    badgeText: "SECURITY ALERT",
    headerTitle: "Reset Your Password",
    headerSubtitle: "Authorization code to create a new password",
    contentHtml,
  });

  try {
    const { data, error } = await getResend().emails.send({
      from: FROM_EMAIL,
      to: Array.isArray(to) ? to : [to],
      subject: `Reset your IntervuSetu password (${otp})`,
      html,
    });
    if (error) {
      console.error("[Resend] Password OTP API Error:", error.message);
      return { success: false, error: error.message };
    }
    return { success: true, data };
  } catch (error) {
    console.error("[Resend] Password OTP exception:", error.message);
    return { success: false, error: error.message };
  }
};

/**
 * 4. Send single interview invitation email.
 */
const sendInviteEmail = async ({ to, orgName, interviewTitle, role, joinUrl, deadline }) => {
  const safeOrg = escapeHtml(orgName || "Hiring Team");
  const safeTitle = escapeHtml(interviewTitle || "Technical Assessment");
  const safeRole = escapeHtml(role || "Software Engineer");
  const safeJoinUrl = escapeHtml(joinUrl);
  const deadlineStr = deadline ? new Date(deadline).toLocaleDateString("en-US", { dateStyle: "long" }) : null;

  const contentHtml = `
    <p style="color: #94a3b8; font-size: 15px; margin-top: 0; margin-bottom: 12px;">Hello,</p>
    <p style="color: #e2e8f0; font-size: 15px; line-height: 1.6; margin-bottom: 24px;">
      <strong style="color: #6366f1;">${safeOrg}</strong> has invited you to complete an AI-evaluated technical interview for the position of <strong style="color: #06b6d4;">${safeRole}</strong>.
    </p>

    <!-- Interview Details Card -->
    <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #131c33; border: 1px solid #1e293b; border-radius: 12px; margin: 20px 0; overflow: hidden;">
      <tr>
        <td style="padding: 16px 20px; border-bottom: 1px solid #1e293b;">
          <span style="color: #64748b; font-size: 11px; text-transform: uppercase; letter-spacing: 1px; font-weight: 700; display: block; margin-bottom: 4px;">Assessment Title</span>
          <span style="color: #ffffff; font-size: 16px; font-weight: 700;">${safeTitle}</span>
        </td>
      </tr>
      <tr>
        <td style="padding: 16px 20px; border-bottom: 1px solid #1e293b;">
          <span style="color: #64748b; font-size: 11px; text-transform: uppercase; letter-spacing: 1px; font-weight: 700; display: block; margin-bottom: 4px;">Target Role</span>
          <span style="color: #38bdf8; font-size: 15px; font-weight: 600;">${safeRole}</span>
        </td>
      </tr>
      ${deadlineStr ? `
      <tr>
        <td style="padding: 16px 20px;">
          <span style="color: #64748b; font-size: 11px; text-transform: uppercase; letter-spacing: 1px; font-weight: 700; display: block; margin-bottom: 4px;">Completion Deadline</span>
          <span style="color: #f59e0b; font-size: 14px; font-weight: 600;">⏰ ${deadlineStr}</span>
        </td>
      </tr>` : ""}
    </table>

    <!-- Call to action button -->
    <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="margin: 28px 0;">
      <tr>
        <td align="center">
          <a href="${safeJoinUrl}" class="button-cta" style="background: linear-gradient(135deg, #6366f1 0%, #06b6d4 100%); color: #ffffff; text-decoration: none; padding: 14px 34px; border-radius: 10px; font-weight: 700; font-size: 15px; display: inline-block; box-shadow: 0 6px 20px rgba(99, 102, 241, 0.4);">
            Start Interview Assessment →
          </a>
        </td>
      </tr>
    </table>

    <p style="color: #64748b; font-size: 12px; text-align: center; word-break: break-all; margin-top: 16px;">
      Direct link: <a href="${safeJoinUrl}" style="color: #6366f1;">${safeJoinUrl}</a>
    </p>
  `;

  const html = wrapEmailHtml({
    preheader: `${safeOrg} invited you to an interview for ${safeRole}.`,
    badgeText: "INTERVIEW INVITATION",
    headerTitle: "You're Invited to Interview",
    headerSubtitle: `${safeOrg} · Role: ${safeRole}`,
    contentHtml,
  });

  try {
    const { data, error } = await getResend().emails.send({
      from: FROM_EMAIL,
      to: Array.isArray(to) ? to : [to],
      subject: `Interview Invitation: ${safeRole} at ${safeOrg}`,
      html,
    });
    if (error) {
      console.error("[Resend] Invite API Error:", error.message);
      return { success: false, error: error.message };
    }
    return { success: true, data };
  } catch (error) {
    console.error("[Resend] Invite exception:", error.message);
    return { success: false, error: error.message };
  }
};

/**
 * Send bulk invite emails (from candidate list).
 */
const sendBulkInvites = async ({ emails, orgName, interviewTitle, role, joinUrl, deadline }) => {
  const results = await Promise.allSettled(
    emails.map((email) =>
      sendInviteEmail({ to: email, orgName, interviewTitle, role, joinUrl, deadline })
    )
  );

  const sent = results.filter((r) => r.status === "fulfilled" && r.value.success).length;
  const failed = results.length - sent;

  return { sent, failed, total: results.length };
};

/**
 * 5. Send interview completion scorecard & diagnostic report.
 */
const sendReportEmail = async ({ to, candidateName, role, overallScore, summary, joinUrl, pdfPath }) => {
  const safeName = escapeHtml(candidateName || "Candidate");
  const safeRole = escapeHtml(role || "Software Engineer");
  const safeSummary = escapeHtml(summary || "The candidate completed the full interview lifecycle.");
  const safeDashboardUrl = escapeHtml(joinUrl || `${APP_URL}/dashboard`);

  const scoreNum = Number(overallScore) || 0;
  const scoreColor = scoreNum >= 7 ? "#10b981" : scoreNum >= 5 ? "#f59e0b" : "#ef4444";

  const contentHtml = `
    <p style="color: #94a3b8; font-size: 15px; margin-top: 0; margin-bottom: 12px;">Hello,</p>
    <p style="color: #e2e8f0; font-size: 15px; line-height: 1.6; margin-bottom: 24px;">
      The technical evaluation for <strong style="color: #ffffff;">${safeName}</strong> applying for <strong style="color: #06b6d4;">${safeRole}</strong> is complete. The detailed AI scorecard is ready.
    </p>

    <!-- Score Card -->
    <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #131c33; border: 1px solid #1e293b; border-radius: 12px; margin: 24px 0; overflow: hidden;">
      <tr>
        <td align="center" style="padding: 24px 20px; border-bottom: 1px solid #1e293b;">
          <div style="color: #94a3b8; font-size: 11px; text-transform: uppercase; letter-spacing: 1.5px; font-weight: 700; margin-bottom: 6px;">Overall Proficiency Score</div>
          <div style="color: ${scoreColor}; font-size: 44px; font-weight: 800; line-height: 1;">
            ${overallScore}<span style="font-size: 20px; color: #64748b;"> / 10</span>
          </div>
        </td>
      </tr>
      <tr>
        <td style="padding: 20px;">
          <span style="color: #64748b; font-size: 11px; text-transform: uppercase; letter-spacing: 1px; font-weight: 700; display: block; margin-bottom: 8px;">Executive Summary</span>
          <div style="color: #cbd5e1; font-size: 14px; line-height: 1.6;">
            ${safeSummary}
          </div>
        </td>
      </tr>
    </table>

    <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="margin: 28px 0 16px 0;">
      <tr>
        <td align="center">
          <a href="${safeDashboardUrl}" class="button-cta" style="background: linear-gradient(135deg, #6366f1 0%, #06b6d4 100%); color: #ffffff; text-decoration: none; padding: 14px 34px; border-radius: 10px; font-weight: 700; font-size: 15px; display: inline-block; box-shadow: 0 6px 20px rgba(99, 102, 241, 0.4);">
            View Interactive Scorecard →
          </a>
        </td>
      </tr>
    </table>

    <p style="color: #64748b; font-size: 12px; text-align: center; margin-top: 14px;">
      📎 The comprehensive PDF audit report has been attached directly to this email.
    </p>
  `;

  const html = wrapEmailHtml({
    preheader: `Interview evaluation completed for ${safeName}. Overall score: ${overallScore}/10.`,
    badgeText: "EVALUATION COMPLETE",
    headerTitle: "Interview Diagnostic Report",
    headerSubtitle: `${safeName} · ${safeRole}`,
    contentHtml,
  });

  let attachments = [];
  if (pdfPath && fs.existsSync(pdfPath)) {
    const fileContent = fs.readFileSync(pdfPath);
    attachments.push({
      filename: `Report_${candidateName.replace(/\s+/g, "_")}_${role.replace(/\s+/g, "_")}.pdf`,
      content: fileContent,
    });
  }

  try {
    const { data, error } = await getResend().emails.send({
      from: FROM_EMAIL,
      to: Array.isArray(to) ? to : [to],
      subject: `Diagnostic Report: ${safeName} (${overallScore}/10) – ${safeRole}`,
      html,
      attachments,
    });
    if (error) {
      console.error("[Resend] Report API Error:", error.message);
      return { success: false, error: error.message };
    }
    return { success: true, data };
  } catch (error) {
    console.error("[Resend] Report email exception:", error.message);
    return { success: false, error: error.message };
  }
};

/**
 * 6. Send contact form submission email.
 */
const sendContactEmail = async (param1, param2) => {
  const visitorEmail = typeof param1 === "object" ? param1.email : param1;
  const rawMessage = typeof param1 === "object" ? param1.message : param2;

  const senderEmail = FROM_EMAIL;
  const recipientEmail = process.env.CONTACT_TO_EMAIL || "support@elvaristech.online";

  const safeEmail = escapeHtml(visitorEmail);
  const safeMessage = escapeHtml(rawMessage);
  const submissionDate = new Date().toLocaleString("en-US", {
    dateStyle: "full",
    timeStyle: "long",
  });

  const contentHtml = `
    <p style="color: #94a3b8; font-size: 14px; margin-top: 0; margin-bottom: 20px;">
      You received a new inquiry from the IntervuSetu landing page contact form.
    </p>

    <!-- Metadata Card -->
    <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #131c33; border: 1px solid #1e293b; border-radius: 12px; margin-bottom: 24px; overflow: hidden;">
      <tr>
        <td style="padding: 16px 20px; border-bottom: 1px solid #1e293b;">
          <span style="color: #64748b; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 1px; display: block; margin-bottom: 4px;">Visitor Email</span>
          <a href="mailto:${safeEmail}" style="color: #38bdf8; font-size: 15px; font-weight: 600; text-decoration: none;">${safeEmail}</a>
        </td>
      </tr>
      <tr>
        <td style="padding: 16px 20px;">
          <span style="color: #64748b; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 1px; display: block; margin-bottom: 4px;">Date &amp; Time</span>
          <span style="color: #e2e8f0; font-size: 14px;">${submissionDate}</span>
        </td>
      </tr>
    </table>

    <!-- Message Content Box -->
    <div style="background-color: #131c33; border: 1px solid #1e293b; border-radius: 12px; padding: 20px; margin-bottom: 28px;">
      <span style="color: #64748b; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 1px; display: block; margin-bottom: 10px;">Message Body</span>
      <div style="color: #f1f5f9; font-size: 15px; line-height: 1.7; white-space: pre-wrap; word-break: break-word;">${safeMessage}</div>
    </div>

    <!-- Reply Button -->
    <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0">
      <tr>
        <td align="center">
          <a href="mailto:${safeEmail}?subject=Re:%20Inquiry%20regarding%20IntervuSetu" class="button-cta" style="background: linear-gradient(135deg, #6366f1 0%, #06b6d4 100%); color: #ffffff; text-decoration: none; padding: 13px 30px; border-radius: 10px; font-weight: 700; font-size: 14px; display: inline-block; box-shadow: 0 4px 16px rgba(99, 102, 241, 0.35);">
            Reply Directly to ${safeEmail} →
          </a>
        </td>
      </tr>
    </table>
  `;

  const html = wrapEmailHtml({
    preheader: `New inquiry from ${safeEmail}: ${safeMessage.slice(0, 80)}...`,
    badgeText: "INCOMING INQUIRY",
    headerTitle: "New Contact Submission",
    headerSubtitle: `Sender: ${safeEmail}`,
    contentHtml,
  });

  try {
    const { data, error } = await getResend().emails.send({
      from: senderEmail,
      to: [recipientEmail],
      replyTo: visitorEmail,
      reply_to: visitorEmail,
      subject: `New Contact Submission from ${safeEmail}`,
      html,
    });

    if (error) {
      console.error("[Resend] Contact API Error:", error.message);
      throw new Error(error.message);
    }
    return data;
  } catch (error) {
    console.error("[Resend] Failed to send contact email:", error.message || error);
    throw error;
  }
};

module.exports = {
  sendInviteEmail,
  sendBulkInvites,
  sendReportEmail,
  sendOtpEmail,
  sendSignupOtpEmail,
  sendWelcomeEmail,
  sendContactEmail,
};
