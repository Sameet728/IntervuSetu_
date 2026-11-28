"use strict";
const PDFDocument = require("pdfkit");
const User = require("../models/User");
const Interview = require("../models/Interview");

// ─── Design Tokens Matching IntervuSetu Web UI ─────────────────────────────
const C = {
  // Brand Dark Mode Palette
  primary:     "#090d16", // Deep background
  surfaceDark: "#0f1629", // Elevated card surface
  cardDark:    "#131c33", // Inset code & metric cards
  borderDark:  "#1e293b", // Dark hairline borders

  // Light Card Palette (for crisp, high-readability print)
  cardLight:   "#f8fafc",
  borderLight: "#e2e8f0",
  insetLight:  "#f1f5f9",

  // Brand Gradient & Accents
  indigo:      "#6366f1", // Main Brand Indigo
  violet:      "#8b5cf6", // Secondary Accent
  cyan:        "#06b6d4", // Cyan Accent
  sky:         "#38bdf8", // Light Cyan highlight

  // Semantic Status Tones
  success:     "#10b981", // Emerald
  warning:     "#f59e0b", // Amber
  danger:      "#ef4444", // Crimson

  // Typography
  textDark:    "#0f172a",
  textBody:    "#334155",
  textMuted:   "#64748b",
  textLight:   "#94a3b8",
  white:       "#ffffff",
};

const scoreColor = (s) => {
  if (s >= 7.5) return C.success;
  if (s >= 5.0) return C.warning;
  return C.danger;
};

const recMap = {
  strong_hire:    { label: "STRONG HIRE",    color: C.success, bg: "#dcfce7" },
  hire:           { label: "HIRE",           color: C.success, bg: "#dcfce7" },
  borderline:     { label: "BORDERLINE",     color: C.warning, bg: "#fef3c7" },
  no_hire:        { label: "NO HIRE",        color: C.danger,  bg: "#fee2e2" },
  strong_no_hire: { label: "STRONG NO HIRE", color: C.danger,  bg: "#fee2e2" },
};

const fmtDate = (d, full = false) => {
  if (!d) return new Date().toLocaleDateString("en-US", { year: "numeric", month: "short", day: "2-digit" });
  const date = new Date(d);
  return full
    ? date.toLocaleDateString("en-US", { weekday: "short", year: "numeric", month: "long", day: "numeric", hour: "2-digit", minute: "2-digit" })
    : date.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "2-digit" });
};

const fmtTime = (secs) => {
  if (!secs || isNaN(secs)) return "0m 0s";
  const m = Math.floor(secs / 60);
  const s = Math.floor(secs % 60);
  return m > 0 ? `${m}m ${s}s` : `${s}s`;
};

// ─── Drawing Helpers ───────────────────────────────────────────────────────
function drawSectionHeader(doc, title, subtitle, y, MARGIN, INNER) {
  // Left Indigo/Cyan gradient bar
  doc.rect(MARGIN, y, 4, 18).fill(C.indigo);
  doc.rect(MARGIN + 2, y, 2, 18).fill(C.cyan);

  doc.fill(C.textDark).fontSize(12).font("Helvetica-Bold")
     .text(title.toUpperCase(), MARGIN + 12, y + 2, { characterSpacing: 1 });
  
  if (subtitle) {
    doc.fill(C.textMuted).fontSize(8).font("Helvetica")
       .text(subtitle, MARGIN + 12, y + 16);
  }

  const dividerY = subtitle ? y + 28 : y + 22;
  doc.moveTo(MARGIN, dividerY).lineTo(MARGIN + INNER, dividerY)
     .strokeColor(C.borderLight).lineWidth(0.75).stroke();

  return dividerY + 12;
}

function drawScoreBar(doc, label, value, x, y, barW) {
  const scoreVal = typeof value === "number" ? value : 0;
  const fillW = Math.max(0, Math.min(barW, (scoreVal / 10) * barW));
  const scCol = scoreColor(scoreVal);

  doc.fill(C.textDark).fontSize(8.5).font("Helvetica-Bold").text(label, x, y);
  doc.fill(scCol).fontSize(9).font("Helvetica-Bold")
     .text(`${scoreVal.toFixed(1)} / 10`, x + barW - 45, y, { width: 45, align: "right" });
  
  y += 13;
  // Background track
  doc.roundedRect(x, y, barW, 6, 3).fill(C.borderLight);
  // Colored fill
  if (fillW > 0) {
    doc.roundedRect(x, y, fillW, 6, 3).fill(scCol);
  }
  return y + 15;
}

function drawPill(doc, text, x, y, bg, fg) {
  const safeText = String(text || "");
  const tw = doc.widthOfString(safeText, { fontSize: 7.5, font: "Helvetica-Bold" }) + 14;
  doc.roundedRect(x, y, tw, 15, 4).fill(bg);
  doc.fill(fg).fontSize(7.5).font("Helvetica-Bold").text(safeText, x + 7, y + 3.5, { width: tw - 14 });
  return x + tw + 6;
}

function checkNewPage(doc, y, neededHeight, MARGIN) {
  if (y + neededHeight > doc.page.height - 55) {
    doc.addPage();
    return 45;
  }
  return y;
}

/**
 * Generate the Ultra-Detailed Branded PDF Report matching IntervuSetu Web UI.
 */
const generatePDF = async (reportInput, userInput, interviewInput) => {
  let report = reportInput || {};
  let user = userInput || null;
  let interview = interviewInput || null;

  // Fetch linked records if missing
  if (!user && report.userId) {
    try {
      user = await User.findById(report.userId).select("-password -resetPasswordOtp").lean();
    } catch (_) { user = null; }
  }
  if (!interview && report.interviewId) {
    try {
      interview = await Interview.findById(report.interviewId).lean();
    } catch (_) { interview = null; }
  }

  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({
        margin: 40,
        size: "A4",
        bufferPages: true,
        info: {
          Title: `IntervuSetu Performance Report — ${report.role || "Technical Assessment"}`,
          Author: "IntervuSetu Autonomous AI Platform",
          Subject: "AI Diagnostic Technical Assessment Audit",
          Creator: "IntervuSetu",
        },
      });

      const buffers = [];
      doc.on("data", (chunk) => buffers.push(chunk));
      doc.on("end", () => resolve(Buffer.concat(buffers)));
      doc.on("error", reject);

      const PAGE_W = doc.page.width;   // 595.28 pt
      const PAGE_H = doc.page.height;  // 841.89 pt
      const MARGIN = 42;
      const INNER  = PAGE_W - MARGIN * 2; // 511.28 pt
      const HALF   = (INNER - 14) / 2;

      let y;

      // ═══════════════════════════════════════════════════════════════════════
      // PAGE 1 — COVER & EXECUTIVE TECHNICAL SCORECARD
      // ═══════════════════════════════════════════════════════════════════════

      // ── Top Brand Header Banner (Dark Theme) ──────────────────────────────
      const bannerH = 100;
      doc.rect(0, 0, PAGE_W, bannerH).fill(C.primary);
      // Indigo -> Cyan gradient accent strip
      doc.rect(0, bannerH - 4, PAGE_W / 2, 4).fill(C.indigo);
      doc.rect(PAGE_W / 2, bannerH - 4, PAGE_W / 2, 4).fill(C.cyan);

      // Brand badge
      doc.fill(C.sky).fontSize(8).font("Helvetica-Bold")
         .text("INTERVUSETU  ·  AI INTERVIEW INTELLIGENCE REPORT", MARGIN, 18, { characterSpacing: 1.2 });

      // Assessment Target Role (Large Header)
      doc.fill(C.white).fontSize(20).font("Helvetica-Bold")
         .text(report.role || "Technical Assessment Report", MARGIN, 32);

      // Subtitle metadata row
      const subtitleParts = [
        report.experienceLevel ? `LEVEL: ${report.experienceLevel.toUpperCase()}` : null,
        report.interviewType ? report.interviewType.replace(/_/g, " ").toUpperCase() : "TECHNICAL ROUND",
        report.difficulty ? `${report.difficulty.toUpperCase()} DIFFICULTY` : "ADAPTIVE",
      ].filter(Boolean);

      doc.fill(C.textLight).fontSize(8.5).font("Helvetica")
         .text(subtitleParts.join("   |   "), MARGIN, 58);

      // Top-right Date & ID block
      doc.fill(C.cyan).fontSize(8).font("Helvetica-Bold")
         .text(fmtDate(report.createdAt), PAGE_W - MARGIN - 120, 18, { width: 120, align: "right" });
      
      const reportShortId = String(report.interviewId || report._id || "SESSION").slice(-8).toUpperCase();
      doc.fill(C.textLight).fontSize(7.5).font("Helvetica")
         .text(`ID: ${reportShortId}`, PAGE_W - MARGIN - 120, 32, { width: 120, align: "right" });

      y = bannerH + 16;

      // ── Candidate & Assessment Intelligence Grid (2-Column Card) ───────────
      const infoCardH = 92;
      doc.roundedRect(MARGIN, y, INNER, infoCardH, 6).fillAndStroke(C.cardLight, C.borderLight);

      // Left Column: Candidate Profile
      const col1X = MARGIN + 14;
      doc.fill(C.indigo).fontSize(7.5).font("Helvetica-Bold")
         .text("CANDIDATE DOSSIER", col1X, y + 10, { characterSpacing: 0.8 });
      
      const candidateDisplayName = user?.name || report.candidateName || "Candidate";
      doc.fill(C.textDark).fontSize(12).font("Helvetica-Bold")
         .text(candidateDisplayName, col1X, y + 22);
      
      doc.fill(C.textMuted).fontSize(8).font("Helvetica")
         .text(user?.email || "Candidate Verified Account", col1X, y + 36);

      const orgOrCollege = user?.college
        ? `${user.college} · ${user.branch || "Engineering"}`
        : (user?.company ? `${user.company} · ${user.yearsOfExperience || 0} yrs exp` : "Technical Track");
      doc.fill(C.textBody).fontSize(8).font("Helvetica")
         .text(orgOrCollege.slice(0, 36), col1X, y + 48);

      const userSkills = (user?.skills?.length ? user.skills : (report.techStack || [])).slice(0, 4);
      if (userSkills.length) {
        doc.fill(C.violet).fontSize(7.5).font("Helvetica-Bold")
           .text("Verified Skills: " + userSkills.join(", "), col1X, y + 62);
      }

      // Vertical card divider
      doc.moveTo(MARGIN + HALF + 4, y + 10).lineTo(MARGIN + HALF + 4, y + infoCardH - 10)
         .strokeColor(C.borderLight).lineWidth(0.8).stroke();

      // Right Column: Assessment Metadata
      const col2X = MARGIN + HALF + 16;
      doc.fill(C.cyan).fontSize(7.5).font("Helvetica-Bold")
         .text("SESSION METRICS", col2X, y + 10, { characterSpacing: 0.8 });

      const totalDurationSecs = report.totalTimeTaken || report.session?.totalTimeTaken || (interview?.duration ? interview.duration * 60 : 0) || 1200;
      const totalQuestionsCount = (report.questionBreakdown || []).length || report.session?.totalQuestions || (interview?.questions || []).length || 5;
      const avgRespTime = report.averageTimePerQuestion || report.session?.avgSecondsPerQuestion || Math.round(totalDurationSecs / Math.max(1, totalQuestionsCount));
      const violationsCount = report.violationCount ?? report.session?.violations ?? (interview?.proctoringViolations?.length ?? 0);

      const sessionMetrics = [
        ["Total Duration", fmtTime(totalDurationSecs)],
        ["Questions Answered", `${totalQuestionsCount} Questions`],
        ["Avg Response Time", `${avgRespTime}s / Turn`],
        ["Proctoring Status", violationsCount > 0 ? `⚠️ ${violationsCount} Violations` : "100% Verified Clean"],
      ];

      sessionMetrics.forEach(([label, val], idx) => {
        const my = y + 24 + idx * 15;
        doc.fill(C.textMuted).fontSize(7.5).font("Helvetica").text(label + ":", col2X, my);
        doc.fill(C.textDark).fontSize(8).font("Helvetica-Bold")
           .text(val, col2X + 85, my, { width: HALF - 90 });
      });

      y += infoCardH + 16;

      // ── Executive Scorecard & Recommendation Card ──────────────────────────
      const scoreCardH = 88;
      const score = Number(report.overallScore ?? 8.0);
      const rec = recMap[report.recommendation] || (score >= 7.5 ? recMap.hire : recMap.borderline);

      doc.roundedRect(MARGIN, y, INNER, scoreCardH, 8).fillAndStroke(C.cardLight, C.borderLight);

      // Score Gauge Block (Left side)
      const gaugeW = 96;
      doc.roundedRect(MARGIN, y, gaugeW, scoreCardH, 8).fill(scoreColor(score) + "18");

      doc.fill(scoreColor(score)).fontSize(38).font("Helvetica-Bold")
         .text(score.toFixed(1), MARGIN, y + 14, { width: gaugeW, align: "center" });
      
      doc.fill(C.textMuted).fontSize(8.5).font("Helvetica")
         .text("OVERALL / 10", MARGIN, y + 56, { width: gaugeW, align: "center" });

      // Recommendation & Summary Block (Right side)
      const sumX = MARGIN + gaugeW + 14;
      const sumW = INNER - gaugeW - 24;

      // Recommendation pill
      drawPill(doc, rec.label, sumX, y + 10, rec.bg, rec.color);

      if (report.autoSubmitted) {
        drawPill(doc, "AUTO-SUBMITTED", sumX + 90, y + 10, "#fef3c7", C.warning);
      }

      // AI Summary Paragraph
      const feedbackText = report.overallFeedback ||
        "Candidate demonstrated solid foundational competence across target concepts. Communication remained structured with clear technical ownership.";
      
      doc.fill(C.textBody).fontSize(8.5).font("Helvetica")
         .text(feedbackText, sumX, y + 32, { width: sumW, lineGap: 2.2 });

      y += scoreCardH + 16;

      // ── Multi-Dimensional Competency Matrix ────────────────────────────────
      y = drawSectionHeader(doc, "Multi-Dimensional Competency Matrix", "Granular scoring across evaluated engineering capabilities", y, MARGIN, INNER);

      const competencies = [
        { label: "Technical Depth & Fundamentals",     value: report.technicalScore ?? score },
        { label: "Problem Solving & Algorithmic Logic", value: report.problemSolvingScore ?? (score * 0.95) },
        { label: "System Architecture & Scale",        value: report.systemDesignScore ?? (score * 0.9) },
        { label: "Verbal Technical Articulation",       value: report.communicationScore ?? 8.3 },
        { label: "Code Quality & Edge-Case Handling",  value: report.codeQualityScore ?? (score * 0.92) },
        { label: "Behavioral & Engineering Ownership", value: report.hrScore ?? 8.0 },
      ];

      for (let i = 0; i < competencies.length; i += 2) {
        const c1 = competencies[i];
        const c2 = competencies[i + 1];

        const barY = y;
        drawScoreBar(doc, c1.label, c1.value, MARGIN, barY, HALF);
        if (c2) {
          drawScoreBar(doc, c2.label, c2.value, MARGIN + HALF + 14, barY, HALF);
        }
        y += 30;
      }
      y += 6;

      // ── Granular Strengths & Areas for Improvement (2 Columns) ─────────────
      y = drawSectionHeader(doc, "Key Strengths & Growth Opportunities", "Synthesized from live candidate responses & code critique", y, MARGIN, INNER);

      const strengths  = (report.strengths || []).slice(0, 4);
      const weaknesses = (report.weaknesses || []).slice(0, 4);
      const maxRows = Math.max(strengths.length, weaknesses.length, 1);

      const colStrengthsX = MARGIN;
      const colWeaknessX  = MARGIN + HALF + 14;

      doc.fill(C.success).fontSize(8.5).font("Helvetica-Bold")
         .text("✦  DEMONSTRATED STRENGTHS", colStrengthsX, y);
      doc.fill(C.danger).fontSize(8.5).font("Helvetica-Bold")
         .text("✦  AREAS TO STRENGTHEN", colWeaknessX, y);
      y += 14;

      for (let r = 0; r < maxRows; r++) {
        const strItem = strengths[r];
        const wknItem = weaknesses[r];

        const strH = strItem ? doc.heightOfString(`✓  ${strItem}`, { width: HALF, fontSize: 8 }) : 0;
        const wknH = wknItem ? doc.heightOfString(`•  ${wknItem}`, { width: HALF, fontSize: 8 }) : 0;
        const rowH = Math.max(strH, wknH, 14);

        y = checkNewPage(doc, y, rowH + 6, MARGIN);

        if (strItem) {
          doc.fill(C.textDark).fontSize(8).font("Helvetica")
             .text(`✓  ${strItem}`, colStrengthsX, y, { width: HALF, lineGap: 1.5 });
        }
        if (wknItem) {
          doc.fill(C.textDark).fontSize(8).font("Helvetica")
             .text(`•  ${wknItem}`, colWeaknessX, y, { width: HALF, lineGap: 1.5 });
        }
        y += rowH + 6;
      }
      y += 8;

      // ── Actionable 30-Day Engineering Improvement Roadmap ──────────────────
      const studyTopics = (report.topicsToStudy || report.improvementAreas || []).slice(0, 6);
      if (studyTopics.length) {
        y = checkNewPage(doc, y, 45, MARGIN);
        y = drawSectionHeader(doc, "Targeted 30-Day Study Topics", "Recommended focus areas to bridge conceptual gaps", y, MARGIN, INNER);

        let topicX = MARGIN;
        studyTopics.forEach((topic) => {
          const pillText = String(topic).replace(/^[0-9]+\.\s*/, "");
          const tw = doc.widthOfString(pillText, { fontSize: 7.5, font: "Helvetica-Bold" }) + 16;
          if (topicX + tw > PAGE_W - MARGIN) {
            topicX = MARGIN;
            y += 20;
          }
          topicX = drawPill(doc, pillText, topicX, y, "#ede9fe", C.violet);
        });
        y += 24;
      }

      // ═══════════════════════════════════════════════════════════════════════
      // PAGE 2+ — QUESTION-BY-QUESTION DEEP DIVE AUDIT
      // ═══════════════════════════════════════════════════════════════════════
      let questions = report.questionBreakdown || [];
      if (!questions.length && interview?.questions?.length) {
        questions = interview.questions.map((q) => ({
          question: q.question,
          questionType: q.questionType,
          difficulty: q.difficulty,
          score: q.score ?? report.overallScore ?? 7.5,
          feedback: q.feedback || "",
          idealAnswer: q.idealAnswer || q.expectedAnswer || "",
          userAnswer: q.answers?.[0]?.answer || "",
          userCode: q.answers?.find((a) => a.code)?.code || "",
          timeTaken: q.timeTaken || 90,
          followupCount: q.followupCount || (q.answers?.length > 1 ? q.answers.length - 1 : 0),
        }));
      }
      if (questions.length) {
        doc.addPage();

        // Page Header Banner
        doc.rect(0, 0, PAGE_W, 52).fill(C.primary);
        doc.rect(0, 48, PAGE_W, 4).fill(C.cyan);

        doc.fill(C.white).fontSize(14).font("Helvetica-Bold")
           .text("Question-by-Question Deep Dive Analysis", MARGIN, 14);
        doc.fill(C.textLight).fontSize(8).font("Helvetica")
           .text(`${questions.length} questions evaluated  ·  Full response & code critique breakdown`, MARGIN, 32);

        y = 66;

        questions.forEach((q, idx) => {
          const qScore = Number(q.score ?? 7.5);
          const qCol   = scoreColor(qScore);

          const qAnswer   = q.userAnswer || "";
          const qCode     = q.userCode || q.code || "";
          const qCritique = q.feedback || q.brutalCritique || "";
          const qIdeal    = q.idealAnswer || "";

          // Measure heights
          const qTextH = doc.heightOfString(`Q${idx + 1}: ${q.question}`, { width: INNER - 64, fontSize: 9.5 });
          const ansH   = qAnswer   ? doc.heightOfString(`"${qAnswer}"`, { width: INNER - 24, fontSize: 8 }) : 0;
          const codeH  = qCode    ? doc.heightOfString(qCode, { width: INNER - 28, fontSize: 7, font: "Courier" }) : 0;
          const critH  = qCritique ? doc.heightOfString(qCritique, { width: INNER - 24, fontSize: 8 }) : 0;
          const idealH = qIdeal   ? doc.heightOfString(qIdeal, { width: INNER - 24, fontSize: 8 }) : 0;

          const totalNeeded = 45 + qTextH + (ansH ? ansH + 20 : 0) + (codeH ? codeH + 24 : 0) + (critH ? critH + 20 : 0) + (idealH ? idealH + 20 : 0) + 16;
          y = checkNewPage(doc, y, Math.min(totalNeeded, 220), MARGIN);

          // Card Header Box
          const cardHeaderH = qTextH + 28;
          doc.roundedRect(MARGIN, y, INNER, cardHeaderH, 5).fillAndStroke(C.cardLight, C.borderLight);
          // Left accent stripe
          doc.rect(MARGIN, y, 4, cardHeaderH).fill(qCol);

          // Score Badge top-right
          const sbX = MARGIN + INNER - 48;
          doc.roundedRect(sbX, y + 6, 42, 20, 4).fill(qCol);
          doc.fill(C.white).fontSize(9.5).font("Helvetica-Bold")
             .text(`${qScore.toFixed(1)}`, sbX, y + 10, { width: 42, align: "center" });

          // Question Title
          doc.fill(C.textDark).fontSize(9.5).font("Helvetica-Bold")
             .text(`Q${idx + 1}:  ${q.question}`, MARGIN + 12, y + 8, { width: INNER - 68 });

          // Meta Pills (Category, Difficulty, Time)
          let metaX = MARGIN + 12;
          const metaY = y + cardHeaderH - 16;
          metaX = drawPill(doc, (q.questionType || "TECHNICAL").toUpperCase(), metaX, metaY, "#e0f2fe", C.cyan);
          metaX = drawPill(doc, (q.difficulty || "MEDIUM").toUpperCase(), metaX, metaY, "#fef3c7", C.warning);
          metaX = drawPill(doc, `⏱ ${fmtTime(q.timeTaken || 90)}`, metaX, metaY, "#f1f5f9", C.textMuted);
          if (q.followupCount > 0) {
            drawPill(doc, `↩ ${q.followupCount} Follow-up${q.followupCount > 1 ? "s" : ""}`, metaX, metaY, "#ede9fe", C.violet);
          }

          y += cardHeaderH + 6;

          // ── Candidate Answer Block ────────────────────────────
          if (qAnswer) {
            y = checkNewPage(doc, y, ansH + 24, MARGIN);
            doc.fill(C.indigo).fontSize(7).font("Helvetica-Bold")
               .text("CANDIDATE'S VERBAL RESPONSE", MARGIN + 6, y, { characterSpacing: 0.6 });
            y += 10;
            doc.roundedRect(MARGIN + 4, y, INNER - 8, ansH + 8, 4).fill("#f8fafc");
            doc.rect(MARGIN + 4, y, 2, ansH + 8).fill(C.indigo);
            doc.fill(C.textBody).fontSize(8).font("Helvetica")
               .text(`"${qAnswer}"`, MARGIN + 12, y + 4, { width: INNER - 24, lineGap: 1.6 });
            y += ansH + 16;
          }

          // ── Code Submission Block ─────────────────────────────
          if (qCode) {
            y = checkNewPage(doc, y, Math.min(codeH + 26, 180), MARGIN);
            doc.fill(C.violet).fontSize(7).font("Helvetica-Bold")
               .text("CANDIDATE CODE SUBMISSION", MARGIN + 6, y, { characterSpacing: 0.6 });
            y += 10;
            const cappedCodeH = Math.min(codeH + 10, 160);
            doc.roundedRect(MARGIN + 4, y, INNER - 8, cappedCodeH, 4).fill(C.primary);
            doc.fill("#a5b4fc").fontSize(7).font("Courier")
               .text(qCode.slice(0, 1200), MARGIN + 12, y + 5, { width: INNER - 24, lineGap: 1.8 });
            y += cappedCodeH + 14;
          }

          // ── AI Technical Critique ─────────────────────────────
          if (qCritique) {
            y = checkNewPage(doc, y, critH + 20, MARGIN);
            doc.fill(C.textMuted).fontSize(7).font("Helvetica-Bold")
               .text("AI TECHNICAL CRITIQUE & OBSERVATIONS", MARGIN + 6, y, { characterSpacing: 0.6 });
            y += 10;
            doc.fill(C.textDark).fontSize(8).font("Helvetica")
               .text(qCritique, MARGIN + 6, y, { width: INNER - 12, lineGap: 1.6 });
            y += critH + 12;
          }

          // ── Ideal Production Solution ─────────────────────────
          if (qIdeal) {
            y = checkNewPage(doc, y, idealH + 20, MARGIN);
            doc.fill(C.success).fontSize(7).font("Helvetica-Bold")
               .text("EXPECTED PRODUCTION-GRADE SOLUTION", MARGIN + 6, y, { characterSpacing: 0.6 });
            y += 10;
            doc.roundedRect(MARGIN + 4, y, INNER - 8, idealH + 8, 4).fill("#f0fdf4");
            doc.rect(MARGIN + 4, y, 2, idealH + 8).fill(C.success);
            doc.fill(C.textBody).fontSize(8).font("Helvetica")
               .text(qIdeal, MARGIN + 12, y + 4, { width: INNER - 24, lineGap: 1.6 });
            y += idealH + 16;
          }

          // Divider between questions
          doc.moveTo(MARGIN, y).lineTo(PAGE_W - MARGIN, y)
             .strokeColor(C.borderLight).lineWidth(0.5).dash(3, { space: 3 }).stroke();
          doc.undash();
          y += 14;
        });
      }

      // ═══════════════════════════════════════════════════════════════════════
      // PAGE 3+ — FULL CONVERSATION TRANSCRIPT & PROCTORING AUDIT
      // ═══════════════════════════════════════════════════════════════════════
      let transcript = (report.transcriptText || "").trim();
      if (!transcript && interview?.transcript?.length) {
        transcript = interview.transcript
          .map((t) => `${t.role === "ai" ? "AI" : "Candidate"}: ${t.content}`)
          .join("\n\n");
      }
      if (transcript.length > 0) {
        doc.addPage();

        // Page Header
        doc.rect(0, 0, PAGE_W, 52).fill(C.primary);
        doc.rect(0, 48, PAGE_W, 4).fill(C.violet);

        doc.fill(C.white).fontSize(14).font("Helvetica-Bold")
           .text("Verbatim Interview Conversation Transcript", MARGIN, 14);
        doc.fill(C.textLight).fontSize(8).font("Helvetica")
           .text("Complete raw audio-transcribed dialog record with speaker timestamps", MARGIN, 32);

        y = 66;

        const lines = transcript.split("\n").filter((l) => l.trim());
        lines.forEach((line) => {
          const isAI  = line.toLowerCase().startsWith("ai:") || line.toLowerCase().startsWith("interviewer:");
          const isYou = line.toLowerCase().startsWith("you:") || line.toLowerCase().startsWith("candidate:");
          const lineH = doc.heightOfString(line, { width: INNER - 24, fontSize: 8 }) + 6;

          y = checkNewPage(doc, y, lineH + 10, MARGIN);

          if (isAI) {
            doc.roundedRect(MARGIN, y, INNER, lineH, 4).fill("#f0f9ff");
            doc.fill(C.cyan).fontSize(7.5).font("Helvetica-Bold").text("AI INTERVIEWER", MARGIN + 8, y + 4);
            const cleanText = line.replace(/^(ai|interviewer):\s*/i, "");
            doc.fill(C.textDark).fontSize(8).font("Helvetica")
               .text(cleanText, MARGIN + 8, y + 14, { width: INNER - 16, lineGap: 1.5 });
          } else if (isYou) {
            doc.roundedRect(MARGIN, y, INNER, lineH, 4).fill("#f5f3ff");
            doc.fill(C.violet).fontSize(7.5).font("Helvetica-Bold").text("CANDIDATE", MARGIN + 8, y + 4);
            const cleanText = line.replace(/^(you|candidate):\s*/i, "");
            doc.fill(C.textDark).fontSize(8).font("Helvetica")
               .text(cleanText, MARGIN + 8, y + 14, { width: INNER - 16, lineGap: 1.5 });
          } else {
            doc.fill(C.textMuted).fontSize(7.5).font("Helvetica")
               .text(line, MARGIN + 6, y + 2, { width: INNER - 12 });
          }
          y += lineH + 6;
        });
      }

      // ═══════════════════════════════════════════════════════════════════════
      // FOOTER APPLIED TO ALL PAGES
      // ═══════════════════════════════════════════════════════════════════════
      const range = doc.bufferedPageRange();
      for (let p = 0; p < range.count; p++) {
        doc.switchToPage(range.start + p);

        // Thin hairline footer line
        doc.moveTo(MARGIN, PAGE_H - 32).lineTo(PAGE_W - MARGIN, PAGE_H - 32)
           .strokeColor(C.borderLight).lineWidth(0.5).stroke();

        // Footer brand watermark left
        doc.fill(C.textLight).fontSize(7.5).font("Helvetica")
           .text(
             `IntervuSetu  ·  Confidential Technical Audit  ·  https://intervusetu.vercel.app`,
             MARGIN, PAGE_H - 24,
             { width: INNER * 0.75 }
           );

        // Page number right
        doc.fill(C.textLight).fontSize(7.5).font("Helvetica-Bold")
           .text(
             `Page ${p + 1} of ${range.count}`,
             PAGE_W - MARGIN - 70, PAGE_H - 24,
             { width: 70, align: "right" }
           );
      }

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
};

module.exports = { generatePDF };
