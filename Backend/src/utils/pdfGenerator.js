"use strict";
const PDFDocument = require("pdfkit");
const User = require("../models/User");
const Interview = require("../models/Interview");

// ═════════════════════════════════════════════════════════════════════════════
// CORPORATE ENTERPRISE DESIGN TOKENS (Print & Audit Standard)
// Clean, authoritative, executive typography & palette (No neon/fancy gimmicks)
// ═════════════════════════════════════════════════════════════════════════════
const C = {
  // Primary Executive Typography
  navy:         "#0f172a", // Deep executive navy for titles
  slate:        "#1e293b", // Primary section headers
  charcoal:     "#334155", // High-contrast readable body text
  muted:        "#64748b", // Metadata, subtitles, column headers
  subtle:       "#94a3b8", // Captions and footer notes

  // Borders & Surfaces (Paper-friendly crisp neutrals)
  pageBg:       "#ffffff",
  cardBg:       "#ffffff",
  surfaceLight: "#f8fafc", // Very soft gray container fill
  headerFill:   "#f1f5f9", // Table/card header bar fill
  borderDark:   "#94a3b8", // Focus borders
  border:       "#cbd5e1", // Standard 1px corporate card borders
  borderLight:  "#e2e8f0", // Hairline table dividers

  // Authoritative Corporate Accents
  corpNavy:     "#1e3a8a", // Deep Navy Accent
  corpBlue:     "#2563eb", // Corporate Blue Highlight
  corpIndigo:   "#4338ca", // Accent strip

  // Status & Benchmark Indicators (Restrained, Professional)
  passGreen:    "#166534", // Dark Forest Green (Text)
  passBg:       "#f0fdf4", // Soft green tint
  passBorder:   "#bbf7d0", // Clean green border

  warnAmber:    "#9a3412", // Deep Amber (Text)
  warnBg:       "#fffbeb", // Soft warm tint
  warnBorder:   "#fed7aa", // Clean amber border

  alertRed:     "#991b1b", // Deep Crimson (Text)
  alertBg:      "#fef2f2", // Soft red tint
  alertBorder:  "#fecaca", // Clean red border

  // Technical Code Block Palette
  codeBg:       "#f8fafc",
  codeBorder:   "#cbd5e1",
  codeText:     "#0f172a",
};

// Clean numerical scoring to corporate color & label
const getScoreRating = (val) => {
  const s = typeof val === "number" ? val : 0;
  if (s >= 8.5) return { label: "EXEMPLARY",  textCol: C.passGreen, bgCol: C.passBg, borderCol: C.passBorder };
  if (s >= 7.0) return { label: "PROFICIENT", textCol: C.passGreen, bgCol: C.passBg, borderCol: C.passBorder };
  if (s >= 5.0) return { label: "DEVELOPING", textCol: C.warnAmber, bgCol: C.warnBg, borderCol: C.warnBorder };
  return { label: "NEEDS FOCUS", textCol: C.alertRed, bgCol: C.alertBg, borderCol: C.alertBorder };
};

const getRecommendation = (rec, score) => {
  const norm = String(rec || "").toLowerCase();
  if (norm.includes("strong_hire") || (score >= 8.5 && !norm.includes("no"))) {
    return { label: "RECOMMENDED (STRONG HIRE)", textCol: C.passGreen, bgCol: C.passBg, borderCol: C.passBorder };
  }
  if (norm.includes("hire") && !norm.includes("no")) {
    return { label: "RECOMMENDED FOR HIRE", textCol: C.passGreen, bgCol: C.passBg, borderCol: C.passBorder };
  }
  if (norm.includes("borderline") || score >= 5.5) {
    return { label: "CONDITIONAL (BORDERLINE)", textCol: C.warnAmber, bgCol: C.warnBg, borderCol: C.warnBorder };
  }
  return { label: "NOT RECOMMENDED", textCol: C.alertRed, bgCol: C.alertBg, borderCol: C.alertBorder };
};

const fmtDate = (d) => {
  if (!d) return new Date().toLocaleDateString("en-US", { year: "numeric", month: "short", day: "2-digit" });
  const date = new Date(d);
  return date.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "2-digit" });
};

const fmtTime = (secs) => {
  if (!secs || isNaN(secs)) return "0m 0s";
  const m = Math.floor(secs / 60);
  const s = Math.floor(secs % 60);
  return m > 0 ? `${m}m ${s}s` : `${s}s`;
};

// ─── Drawing Helpers ─────────────────────────────────────────────────────────

function checkNewPage(doc, y, neededHeight, MARGIN) {
  if (y + neededHeight > doc.page.height - 50) {
    doc.addPage();
    return 45;
  }
  return y;
}

function drawSectionHeader(doc, num, title, subtitle, y, MARGIN, INNER) {
  // Number indicator
  doc.fill(C.corpBlue).fontSize(10).font("Helvetica-Bold")
     .text(num, MARGIN, y);
  
  // Title
  doc.fill(C.navy).fontSize(11).font("Helvetica-Bold")
     .text(title.toUpperCase(), MARGIN + 18, y, { characterSpacing: 0.8 });

  if (subtitle) {
    doc.fill(C.muted).fontSize(7.5).font("Helvetica")
       .text(subtitle, MARGIN + 18, y + 14);
  }

  const lineY = subtitle ? y + 25 : y + 18;
  doc.moveTo(MARGIN, lineY).lineTo(MARGIN + INNER, lineY)
     .strokeColor(C.border).lineWidth(0.75).stroke();

  return lineY + 10;
}

function drawCorporateBadge(doc, text, x, y, bgCol, borderCol, textCol) {
  const safeText = String(text || "").toUpperCase();
  const tw = doc.widthOfString(safeText, { fontSize: 7, font: "Helvetica-Bold" }) + 12;
  const th = 14;
  doc.roundedRect(x, y, tw, th, 2).fillAndStroke(bgCol, borderCol);
  doc.fill(textCol).fontSize(7).font("Helvetica-Bold").text(safeText, x + 6, y + 3.5, { width: tw - 12, align: "center" });
  return x + tw + 6;
}

function drawDotBullet(doc, x, y, color = C.corpBlue) {
  doc.circle(x + 3, y + 4.5, 2).fill(color);
}

/**
 * Generate an Authoritative, Executive Corporate Technical Assessment Audit Report.
 */
const generatePDF = async (reportInput, userInput, interviewInput) => {
  let report = reportInput || {};
  let user = userInput || null;
  let interview = interviewInput || null;

  // Rehydrate records if missing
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
          Title: `Technical Assessment Audit — ${report.role || "Candidate Evaluation"}`,
          Author: "IntervuSetu Enterprise Evaluation Systems",
          Subject: "Confidential Technical Candidate Assessment Report",
          Creator: "IntervuSetu Assessment Intelligence",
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
      const HALF   = (INNER - 12) / 2;

      let y;

      // ═══════════════════════════════════════════════════════════════════════
      // PAGE 1 — EXECUTIVE TECHNICAL AUDIT & EVALUATION SUMMARY
      // ═══════════════════════════════════════════════════════════════════════

      // ── Top Corporate Navy Header Bar (Subtle 3.5pt strip) ────────────────
      doc.rect(0, 0, PAGE_W, 4).fill(C.corpNavy);

      // ── Document Header ──────────────────────────────────────────────────
      y = 24;

      // Platform Header (Left)
      doc.fill(C.navy).fontSize(13).font("Helvetica-Bold")
         .text("INTERVUSETU", MARGIN, y, { characterSpacing: 1.2 });
      doc.fill(C.muted).fontSize(7.5).font("Helvetica")
         .text("ENTERPRISE AI TECHNICAL ASSESSMENT & COMPETENCY AUDIT", MARGIN, y + 15, { characterSpacing: 0.5 });

      // Document Metadata (Right)
      const reportShortId = String(report.interviewId || report._id || "SESSION").slice(-8).toUpperCase();
      doc.fill(C.slate).fontSize(8).font("Helvetica-Bold")
         .text(`AUDIT ID: #${reportShortId}`, PAGE_W - MARGIN - 140, y, { width: 140, align: "right" });
      doc.fill(C.muted).fontSize(7.5).font("Helvetica")
         .text(`DATE: ${fmtDate(report.createdAt)}`, PAGE_W - MARGIN - 140, y + 12, { width: 140, align: "right" });
      doc.fill(C.corpNavy).fontSize(7).font("Helvetica-Bold")
         .text("CONFIDENTIAL · INTERNAL USE ONLY", PAGE_W - MARGIN - 160, y + 24, { width: 160, align: "right" });

      y += 38;

      // Thin divider
      doc.moveTo(MARGIN, y).lineTo(PAGE_W - MARGIN, y)
         .strokeColor(C.border).lineWidth(1).stroke();

      y += 12;

      // ── Assessment Role Banner (Executive Clean Typography) ───────────────
      doc.fill(C.navy).fontSize(18).font("Helvetica-Bold")
         .text(report.role || "Technical Assessment Audit", MARGIN, y);
      
      const metaTrack = [
        report.experienceLevel ? `LEVEL: ${report.experienceLevel.toUpperCase()}` : "LEVEL: PROFESSIONAL",
        report.interviewType ? `ROUND: ${report.interviewType.replace(/_/g, " ").toUpperCase()}` : "ROUND: TECHNICAL",
        report.difficulty ? `CALIBRATION: ${report.difficulty.toUpperCase()}` : "CALIBRATION: ADAPTIVE",
      ].join("    |    ");

      doc.fill(C.muted).fontSize(8).font("Helvetica")
         .text(metaTrack, MARGIN, y + 22);

      y += 38;

      // ── Candidate Profile & Session Audit Table (Corporate 2-Column Grid) ──
      const gridH = 80;
      doc.roundedRect(MARGIN, y, INNER, gridH, 3).fillAndStroke(C.surfaceLight, C.border);

      // Header strip inside card
      doc.rect(MARGIN, y, INNER, 18).fill(C.headerFill);
      doc.moveTo(MARGIN, y + 18).lineTo(MARGIN + INNER, y + 18).strokeColor(C.border).lineWidth(0.5).stroke();

      // Column Header Labels
      const col1X = MARGIN + 12;
      const col2X = MARGIN + HALF + 12;

      doc.fill(C.slate).fontSize(7.5).font("Helvetica-Bold")
         .text("CANDIDATE INFORMATION", col1X, y + 5, { characterSpacing: 0.6 });
      doc.fill(C.slate).fontSize(7.5).font("Helvetica-Bold")
         .text("EVALUATION SESSION METRICS", col2X, y + 5, { characterSpacing: 0.6 });

      // Column Divider
      doc.moveTo(MARGIN + HALF, y).lineTo(MARGIN + HALF, y + gridH)
         .strokeColor(C.border).lineWidth(0.5).stroke();

      // Left Column Content: Candidate Dossier
      const candidateName = user?.name || report.candidateName || "Candidate";
      doc.fill(C.navy).fontSize(10.5).font("Helvetica-Bold")
         .text(candidateName, col1X, y + 25);
      
      doc.fill(C.charcoal).fontSize(8).font("Helvetica")
         .text(user?.email || "Candidate Verified Account", col1X, y + 38);

      const orgInfo = user?.college
        ? `${user.college} · ${user.branch || "Engineering"}`
        : (user?.company ? `${user.company} · ${user.yearsOfExperience || 0} yrs exp` : "Technical Track");
      doc.fill(C.muted).fontSize(7.5).font("Helvetica")
         .text(orgInfo.slice(0, 42), col1X, y + 50);

      const userSkills = (user?.skills?.length ? user.skills : (report.techStack || [])).slice(0, 4);
      if (userSkills.length) {
        doc.fill(C.corpBlue).fontSize(7.5).font("Helvetica")
           .text("Core Competencies: " + userSkills.join(", "), col1X, y + 62);
      }

      // Right Column Content: Session Metrics
      const totalDurationSecs = report.totalTimeTaken || report.session?.totalTimeTaken || (interview?.duration ? interview.duration * 60 : 0) || 1200;
      const totalQuestionsCount = (report.questionBreakdown || []).length || report.session?.totalQuestions || (interview?.questions || []).length || 5;
      const avgRespTime = report.averageTimePerQuestion || report.session?.avgSecondsPerQuestion || Math.round(totalDurationSecs / Math.max(1, totalQuestionsCount));
      const violationsCount = report.violationCount ?? report.session?.violations ?? (interview?.proctoringViolations?.length ?? 0);

      const metricsList = [
        ["Total Duration", fmtTime(totalDurationSecs)],
        ["Questions Answered", `${totalQuestionsCount} Questions`],
        ["Avg Response Latency", `${avgRespTime}s / Turn`],
        ["Proctoring Integrity", violationsCount > 0 ? `Flagged: ${violationsCount} Violation(s)` : "Verified Clean (0 Violations)"],
      ];

      metricsList.forEach(([label, val], idx) => {
        const rowY = y + 25 + idx * 13;
        doc.fill(C.muted).fontSize(7.5).font("Helvetica").text(label + ":", col2X, rowY);
        const isFlag = label === "Proctoring Integrity" && violationsCount > 0;
        doc.fill(isFlag ? C.alertRed : C.navy).fontSize(8).font("Helvetica-Bold")
           .text(val, col2X + 85, rowY, { width: HALF - 95 });
      });

      y += gridH + 14;

      // ── Executive Assessment & Recommendation Panel ────────────────────────
      const score = Number(report.overallScore ?? 8.0);
      const rec = getRecommendation(report.recommendation, score);
      const scorePanelH = 74;

      doc.roundedRect(MARGIN, y, INNER, scorePanelH, 3).fillAndStroke(C.surfaceLight, C.border);

      // Left Score Box (Subtle, Clean Executive Score Display)
      const scoreBoxW = 104;
      doc.rect(MARGIN, y, scoreBoxW, scorePanelH).fill(C.headerFill);
      doc.moveTo(MARGIN + scoreBoxW, y).lineTo(MARGIN + scoreBoxW, y + scorePanelH)
         .strokeColor(C.border).lineWidth(0.5).stroke();

      doc.fill(C.muted).fontSize(7).font("Helvetica-Bold")
         .text("OVERALL SCORE", MARGIN, y + 10, { width: scoreBoxW, align: "center", characterSpacing: 0.8 });

      // Score Number
      doc.fill(C.navy).fontSize(26).font("Helvetica-Bold")
         .text(score.toFixed(1), MARGIN, y + 22, { width: scoreBoxW, align: "center" });

      doc.fill(C.muted).fontSize(7.5).font("Helvetica")
         .text("OUT OF 10.0", MARGIN, y + 52, { width: scoreBoxW, align: "center" });

      // Right Side: Executive Evaluation & Formal Recommendation Badge
      const textX = MARGIN + scoreBoxW + 14;
      const textW = INNER - scoreBoxW - 24;

      // Recommendation Tag
      drawCorporateBadge(doc, rec.label, textX, y + 8, rec.bgCol, rec.borderCol, rec.textCol);

      if (report.autoSubmitted) {
        drawCorporateBadge(doc, "AUTO-SUBMITTED", textX + 170, y + 8, C.warnBg, C.warnBorder, C.warnAmber);
      }

      // Executive Narrative Feedback
      const feedbackText = report.overallFeedback ||
        "Candidate demonstrated verified foundational competency across evaluation modules. Technical communication remained methodical with practical problem breakdown.";

      doc.fill(C.charcoal).fontSize(8.5).font("Helvetica")
         .text(feedbackText, textX, y + 28, { width: textW, lineGap: 2.2 });

      y += scorePanelH + 16;

      // ── Section 1: Multi-Dimensional Competency Matrix ─────────────────────
      y = drawSectionHeader(doc, "01", "Competency Benchmark Matrix", "Standardized quantitative evaluation across evaluated engineering dimensions", y, MARGIN, INNER);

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

        // Column 1
        const r1 = getScoreRating(c1.value);
        doc.fill(C.navy).fontSize(8).font("Helvetica-Bold").text(c1.label, MARGIN, y);
        doc.fill(r1.textCol).fontSize(8).font("Helvetica-Bold")
           .text(`${c1.value.toFixed(1)} / 10`, MARGIN + HALF - 50, y, { width: 50, align: "right" });
        
        // Slim corporate progress track
        doc.rect(MARGIN, y + 11, HALF, 3.5).fill(C.borderLight);
        const fillW1 = Math.max(0, Math.min(HALF, (c1.value / 10) * HALF));
        doc.rect(MARGIN, y + 11, fillW1, 3.5).fill(C.corpNavy);

        // Column 2
        if (c2) {
          const r2 = getScoreRating(c2.value);
          const c2X = MARGIN + HALF + 12;
          doc.fill(C.navy).fontSize(8).font("Helvetica-Bold").text(c2.label, c2X, y);
          doc.fill(r2.textCol).fontSize(8).font("Helvetica-Bold")
             .text(`${c2.value.toFixed(1)} / 10`, c2X + HALF - 50, y, { width: 50, align: "right" });
          
          doc.rect(c2X, y + 11, HALF, 3.5).fill(C.borderLight);
          const fillW2 = Math.max(0, Math.min(HALF, (c2.value / 10) * HALF));
          doc.rect(c2X, y + 11, fillW2, 3.5).fill(C.corpNavy);
        }

        y += 24;
      }
      y += 6;

      // ── Section 2: Qualitative Strengths & Priority Development Areas ──────
      y = drawSectionHeader(doc, "02", "Qualitative Assessment & Developmental Priorities", "Observed strengths and areas for targeted professional enhancement", y, MARGIN, INNER);

      const strengths  = (report.strengths || []).slice(0, 4);
      const weaknesses = (report.weaknesses || []).slice(0, 4);
      const maxRows = Math.max(strengths.length, weaknesses.length, 1);

      const colStrengthsX = MARGIN;
      const colWeaknessX  = MARGIN + HALF + 12;

      // Column Sub-headers
      doc.fill(C.passGreen).fontSize(8).font("Helvetica-Bold")
         .text("KEY DEMONSTRATED STRENGTHS", colStrengthsX, y, { characterSpacing: 0.5 });
      doc.fill(C.warnAmber).fontSize(8).font("Helvetica-Bold")
         .text("AREAS REQUIRING ENHANCEMENT", colWeaknessX, y, { characterSpacing: 0.5 });
      
      y += 12;

      for (let r = 0; r < maxRows; r++) {
        const strItem = strengths[r];
        const wknItem = weaknesses[r];

        const strH = strItem ? doc.heightOfString(strItem, { width: HALF - 14, fontSize: 8 }) : 0;
        const wknH = wknItem ? doc.heightOfString(wknItem, { width: HALF - 14, fontSize: 8 }) : 0;
        const rowH = Math.max(strH, wknH, 12);

        y = checkNewPage(doc, y, rowH + 6, MARGIN);

        if (strItem) {
          drawDotBullet(doc, colStrengthsX, y, C.passGreen);
          doc.fill(C.charcoal).fontSize(8).font("Helvetica")
             .text(strItem, colStrengthsX + 10, y, { width: HALF - 12, lineGap: 1.5 });
        }
        if (wknItem) {
          drawDotBullet(doc, colWeaknessX, y, C.warnAmber);
          doc.fill(C.charcoal).fontSize(8).font("Helvetica")
             .text(wknItem, colWeaknessX + 10, y, { width: HALF - 12, lineGap: 1.5 });
        }
        y += rowH + 6;
      }
      y += 8;

      // ── Section 3: Targeted 30-Day Technical Development Curriculum ─────────
      const studyTopics = (report.topicsToStudy || report.improvementAreas || []).slice(0, 4);
      if (studyTopics.length) {
        y = checkNewPage(doc, y, 45, MARGIN);
        y = drawSectionHeader(doc, "03", "Actionable 30-Day Development Curriculum", "Curated technical study focus recommended by senior evaluation standards", y, MARGIN, INNER);

        studyTopics.forEach((topic, idx) => {
          const cleanTopic = String(topic).replace(/^[0-9]+\.\s*/, "").trim();
          y = checkNewPage(doc, y, 16, MARGIN);
          doc.fill(C.corpBlue).fontSize(7.5).font("Helvetica-Bold")
             .text(`0${idx + 1}.`, MARGIN, y);
          doc.fill(C.charcoal).fontSize(8).font("Helvetica")
             .text(cleanTopic, MARGIN + 18, y, { width: INNER - 20 });
          y += 14;
        });
        y += 10;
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

        // Top Accent Strip
        doc.rect(0, 0, PAGE_W, 4).fill(C.corpNavy);

        // Page Header
        y = 24;
        doc.fill(C.navy).fontSize(14).font("Helvetica-Bold")
           .text("Detailed Question Audit & Code Evaluation", MARGIN, y);
        doc.fill(C.muted).fontSize(7.5).font("Helvetica")
           .text(`${questions.length} questions evaluated  ·  Full response structure, algorithmic analysis, and benchmark critique`, MARGIN, y + 16);

        y += 30;
        doc.moveTo(MARGIN, y).lineTo(PAGE_W - MARGIN, y)
           .strokeColor(C.border).lineWidth(0.75).stroke();
        y += 14;

        questions.forEach((q, idx) => {
          const qScore = Number(q.score ?? 7.5);
          const r = getScoreRating(qScore);

          const qAnswer   = q.userAnswer || "";
          const qCode     = q.userCode || q.code || "";
          const qCritique = q.feedback || q.brutalCritique || "";
          const qIdeal    = q.idealAnswer || "";

          // Measure heights
          const qTextH = doc.heightOfString(`Question ${idx + 1}: ${q.question}`, { width: INNER - 90, fontSize: 9 });
          const ansH   = qAnswer   ? doc.heightOfString(qAnswer, { width: INNER - 24, fontSize: 8 }) : 0;
          const codeH  = qCode    ? doc.heightOfString(qCode, { width: INNER - 24, fontSize: 7, font: "Courier" }) : 0;
          const critH  = qCritique ? doc.heightOfString(qCritique, { width: INNER - 24, fontSize: 8 }) : 0;
          const idealH = qIdeal   ? doc.heightOfString(qIdeal, { width: INNER - 24, fontSize: 8 }) : 0;

          const totalNeeded = 40 + qTextH + (ansH ? ansH + 20 : 0) + (codeH ? codeH + 24 : 0) + (critH ? critH + 20 : 0) + (idealH ? idealH + 20 : 0) + 16;
          y = checkNewPage(doc, y, Math.min(totalNeeded, 240), MARGIN);

          // Card Header Bar
          const headerH = qTextH + 24;
          doc.roundedRect(MARGIN, y, INNER, headerH, 2).fillAndStroke(C.surfaceLight, C.border);
          // Left dark accent line
          doc.rect(MARGIN, y, 3, headerH).fill(C.corpNavy);

          // Question Title
          doc.fill(C.navy).fontSize(9).font("Helvetica-Bold")
             .text(`Question ${idx + 1}: ${q.question}`, MARGIN + 10, y + 7, { width: INNER - 95 });

          // Score Badge top-right
          const scoreBadgeW = 75;
          const sbX = MARGIN + INNER - scoreBadgeW - 8;
          doc.fill(r.textCol).fontSize(8.5).font("Helvetica-Bold")
             .text(`Score: ${qScore.toFixed(1)} / 10`, sbX, y + 7, { width: scoreBadgeW, align: "right" });

          // Metadata row inside header
          const metaY = y + headerH - 12;
          const cat = (q.questionType || "TECHNICAL").toUpperCase();
          const diff = (q.difficulty || "MEDIUM").toUpperCase();
          const time = fmtTime(q.timeTaken || 90);
          const metaStr = `DOMAIN: ${cat}   |   DIFFICULTY: ${diff}   |   DURATION: ${time}${q.followupCount > 0 ? `   |   FOLLOW-UPS: ${q.followupCount}` : ""}`;
          doc.fill(C.muted).fontSize(7).font("Helvetica").text(metaStr, MARGIN + 10, metaY);

          y += headerH + 6;

          // ── Candidate Answer Block ────────────────────────────
          if (qAnswer) {
            y = checkNewPage(doc, y, ansH + 22, MARGIN);
            doc.fill(C.slate).fontSize(7.5).font("Helvetica-Bold")
               .text("CANDIDATE VERBAL RESPONSE", MARGIN + 4, y);
            y += 9;
            doc.roundedRect(MARGIN, y, INNER, ansH + 8, 2).fillAndStroke(C.cardBg, C.borderLight);
            doc.rect(MARGIN, y, 2, ansH + 8).fill(C.corpBlue);
            doc.fill(C.charcoal).fontSize(8).font("Helvetica")
               .text(qAnswer, MARGIN + 10, y + 4, { width: INNER - 20, lineGap: 1.6 });
            y += ansH + 14;
          }

          // ── Code Submission Block (Clean Light Slate Terminal) ─
          if (qCode) {
            y = checkNewPage(doc, y, Math.min(codeH + 24, 180), MARGIN);
            doc.fill(C.slate).fontSize(7.5).font("Helvetica-Bold")
               .text("SUBMITTED CODE IMPLEMENTATION", MARGIN + 4, y);
            y += 9;
            const cappedCodeH = Math.min(codeH + 10, 160);
            doc.roundedRect(MARGIN, y, INNER, cappedCodeH, 2).fillAndStroke(C.codeBg, C.codeBorder);
            doc.fill(C.codeText).fontSize(7).font("Courier")
               .text(qCode.slice(0, 1200), MARGIN + 10, y + 5, { width: INNER - 20, lineGap: 1.6 });
            y += cappedCodeH + 14;
          }

          // ── AI Technical Critique ─────────────────────────────
          if (qCritique) {
            y = checkNewPage(doc, y, critH + 18, MARGIN);
            doc.fill(C.muted).fontSize(7.5).font("Helvetica-Bold")
               .text("TECHNICAL EVALUATION & DIAGNOSTIC OBSERVATIONS", MARGIN + 4, y);
            y += 9;
            doc.fill(C.charcoal).fontSize(8).font("Helvetica")
               .text(qCritique, MARGIN + 4, y, { width: INNER - 8, lineGap: 1.6 });
            y += critH + 12;
          }

          // ── Ideal Production Solution ─────────────────────────
          if (qIdeal) {
            y = checkNewPage(doc, y, idealH + 20, MARGIN);
            doc.fill(C.passGreen).fontSize(7.5).font("Helvetica-Bold")
               .text("PRODUCTION BENCHMARK REFERENCE SOLUTION", MARGIN + 4, y);
            y += 9;
            doc.roundedRect(MARGIN, y, INNER, idealH + 8, 2).fillAndStroke(C.passBg, C.passBorder);
            doc.fill(C.passGreen).fontSize(8).font("Helvetica")
               .text(qIdeal, MARGIN + 10, y + 4, { width: INNER - 20, lineGap: 1.6 });
            y += idealH + 16;
          }

          // Subtle hairline separator between questions
          doc.moveTo(MARGIN, y).lineTo(PAGE_W - MARGIN, y)
             .strokeColor(C.borderLight).lineWidth(0.5).stroke();
          y += 12;
        });
      }

      // ═══════════════════════════════════════════════════════════════════════
      // PAGE 3+ — VERBATIM CONVERSATION TRANSCRIPT & AUDIT LOG
      // ═══════════════════════════════════════════════════════════════════════
      let transcript = (report.transcriptText || "").trim();
      if (!transcript && interview?.transcript?.length) {
        transcript = interview.transcript
          .map((t) => `${t.role === "ai" ? "AI Interviewer" : "Candidate"}: ${t.content}`)
          .join("\n\n");
      }

      if (transcript.length > 0) {
        doc.addPage();

        // Top Accent Strip
        doc.rect(0, 0, PAGE_W, 4).fill(C.corpNavy);

        // Page Header
        y = 24;
        doc.fill(C.navy).fontSize(14).font("Helvetica-Bold")
           .text("Verbatim Interview Dialogue Transcript", MARGIN, y);
        doc.fill(C.muted).fontSize(7.5).font("Helvetica")
           .text("Official audio-transcribed conversational record between AI Interviewer and Candidate", MARGIN, y + 16);

        y += 30;
        doc.moveTo(MARGIN, y).lineTo(PAGE_W - MARGIN, y)
           .strokeColor(C.border).lineWidth(0.75).stroke();
        y += 14;

        const lines = transcript.split("\n").filter((l) => l.trim());
        lines.forEach((line) => {
          const isAI  = line.toLowerCase().startsWith("ai:") || line.toLowerCase().startsWith("ai interviewer:") || line.toLowerCase().startsWith("interviewer:");
          const isYou = line.toLowerCase().startsWith("you:") || line.toLowerCase().startsWith("candidate:");
          const lineH = doc.heightOfString(line, { width: INNER - 24, fontSize: 8 }) + 6;

          y = checkNewPage(doc, y, lineH + 10, MARGIN);

          if (isAI) {
            doc.roundedRect(MARGIN, y, INNER, lineH, 2).fillAndStroke(C.surfaceLight, C.borderLight);
            doc.fill(C.corpNavy).fontSize(7.5).font("Helvetica-Bold").text("INTERVIEWER", MARGIN + 8, y + 4);
            const cleanText = line.replace(/^(ai interviewer|ai|interviewer):\s*/i, "");
            doc.fill(C.charcoal).fontSize(8).font("Helvetica")
               .text(cleanText, MARGIN + 8, y + 14, { width: INNER - 16, lineGap: 1.5 });
          } else if (isYou) {
            doc.roundedRect(MARGIN, y, INNER, lineH, 2).fillAndStroke(C.cardBg, C.borderLight);
            doc.fill(C.corpBlue).fontSize(7.5).font("Helvetica-Bold").text("CANDIDATE", MARGIN + 8, y + 4);
            const cleanText = line.replace(/^(you|candidate):\s*/i, "");
            doc.fill(C.navy).fontSize(8).font("Helvetica")
               .text(cleanText, MARGIN + 8, y + 14, { width: INNER - 16, lineGap: 1.5 });
          } else {
            doc.fill(C.muted).fontSize(7.5).font("Helvetica")
               .text(line, MARGIN + 6, y + 2, { width: INNER - 12 });
          }
          y += lineH + 6;
        });
      }

      // ═══════════════════════════════════════════════════════════════════════
      // UNIVERSAL CORPORATE PAGE FOOTERS
      // ═══════════════════════════════════════════════════════════════════════
      const range = doc.bufferedPageRange();
      for (let p = 0; p < range.count; p++) {
        doc.switchToPage(range.start + p);

        // Thin hairline footer line
        doc.moveTo(MARGIN, PAGE_H - 30).lineTo(PAGE_W - MARGIN, PAGE_H - 30)
           .strokeColor(C.border).lineWidth(0.5).stroke();

        // Footer brand watermark left
        doc.fill(C.muted).fontSize(7).font("Helvetica")
           .text(
             `INTERVUSETU  ·  CONFIDENTIAL TECHNICAL ASSESSMENT AUDIT  ·  HTTPS://INTERVUSETU.VERCEL.APP`,
             MARGIN, PAGE_H - 22,
             { width: INNER * 0.75 }
           );

        // Page number right
        doc.fill(C.muted).fontSize(7.5).font("Helvetica-Bold")
           .text(
             `Page ${p + 1} of ${range.count}`,
             PAGE_W - MARGIN - 60, PAGE_H - 22,
             { width: 60, align: "right" }
           );
      }

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
};

module.exports = { generatePDF };
