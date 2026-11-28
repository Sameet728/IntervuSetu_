const fs = require("fs");
const path = require("path");
const { generatePDF } = require("../utils/pdfGenerator");

/**
 * Generate the branded PDF report used for downloads and email attachments.
 * Uses the ultra-detailed template matching IntervuSetu Web UI.
 * Returns the absolute path to the generated PDF.
 */
const generateReportPdf = async (report, user, interview) => {
  const filename = `Report_${report.interviewId || report._id || Date.now()}.pdf`;
  const reportsDir = path.join(process.cwd(), "uploads", "reports");

  if (!fs.existsSync(reportsDir)) {
    fs.mkdirSync(reportsDir, { recursive: true });
  }

  const filePath = path.join(reportsDir, filename);
  const pdfBuffer = await generatePDF(report, user, interview);
  await fs.promises.writeFile(filePath, pdfBuffer);
  return filePath;
};

module.exports = { generateReportPdf };
