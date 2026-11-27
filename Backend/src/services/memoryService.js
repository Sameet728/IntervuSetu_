const SHORT_TERM_LIMIT = 3; // number of recent Q/A to keep verbatim
const LONG_TERM_SUMMARY_LIMIT = 1200;

/**
 * Build a rolling summary synchronously. The previous implementation awaited
 * Gemini here, adding an unpredictable network round-trip to every question
 * after the third; a verbatim rolling window is instant and stays faithful.
 */
const buildFastSummary = (existingSummary, qa) => {
  const question = String(qa.question || "").replace(/\s+/g, " ").trim().slice(0, 180);
  const answer = String(qa.answer || "").replace(/\s+/g, " ").trim().slice(0, 260);
  const score = Number(qa.score);
  const line = `Q: ${question} | A: ${answer}${Number.isFinite(score) ? ` | Score: ${score}/10` : ""}`;
  const combined = existingSummary ? `${existingSummary}\n${line}` : line;

  if (combined.length <= LONG_TERM_SUMMARY_LIMIT) return combined;

  const trimmed = combined.slice(-LONG_TERM_SUMMARY_LIMIT);
  const firstBreak = trimmed.indexOf("\n");
  return firstBreak >= 0 ? trimmed.slice(firstBreak + 1) : trimmed;
};

/**
 * Update the short-term memory and trigger summarization for long-term memory.
 * Called after each question is completed.
 *
 * @param {Object} interview - Mongoose interview document
 * @param {Object} completedQA - { question, questionType, answer, score }
 * @returns {Object} - { shortTermMemory, longTermSummary }
 */
const updateMemory = async (interview, completedQA) => {
  const { shortTermMemory = [], longTermSummary = "" } = interview;

  // Add to short-term memory
  const updatedShortTerm = [
    ...shortTermMemory,
    {
      question: completedQA.question,
      questionType: completedQA.questionType,
      answer: completedQA.answer,
      score: completedQA.score,
    },
  ];

  let updatedLongTerm = longTermSummary;

  // Once short-term exceeds limit, move oldest entry to long-term summary
  if (updatedShortTerm.length > SHORT_TERM_LIMIT) {
    const oldest = updatedShortTerm.shift(); // remove and get oldest
    updatedLongTerm = buildFastSummary(longTermSummary, oldest);
  }

  return {
    shortTermMemory: updatedShortTerm,
    longTermSummary: updatedLongTerm,
  };
};

/**
 * Build the context payload to send to Gemini for evaluation.
 * Combines long-term summary and short-term verbatim Q/A.
 *
 * @param {Array} shortTermMemory
 * @param {String} longTermSummary
 * @returns {Object} - { contextSummary, recentQA }
 */
const buildContextPayload = (shortTermMemory = [], longTermSummary = "") => {
  return {
    contextSummary: longTermSummary,
    recentQA: shortTermMemory.map((m) => ({
      question: m.question,
      answer: m.answer,
      score: m.score,
    })),
  };
};

/**
 * Format full transcript as readable text for download/PDF
 */
const formatTranscriptText = (transcript = []) => {
  return transcript
    .map((entry) => {
      const d = entry.timestamp ? new Date(entry.timestamp) : new Date();
      const time = isNaN(d.getTime()) ? new Date().toLocaleTimeString() : d.toLocaleTimeString();
      const role = entry.role === "ai" ? "🤖 Interviewer" : "👤 Candidate";
      return `[${time}] ${role}:\n${entry.content}\n`;
    })
    .join("\n---\n\n");
};

module.exports = {
  updateMemory,
  buildContextPayload,
  formatTranscriptText,
};
