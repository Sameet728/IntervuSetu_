const fs = require("fs");
const fsp = require("fs/promises");
const os = require("os");
const path = require("path");
const zlib = require("zlib");
const { execFile } = require("child_process");
const { promisify } = require("util");
const { PDFParse } = require("pdf-parse");

const execFileAsync = promisify(execFile);
const LOCAL_AI_URL = process.env.LOCAL_AI_URL || "http://127.0.0.1:5001";
const OCR_SCRIPT = path.join(__dirname, "..", "utils", "windowsOcr.ps1");
const MAX_TEXT = 12000;

const KNOWN_SKILLS = [
  "React", "React Native", "Next.js", "Vue", "Nuxt", "Angular", "Svelte",
  "JavaScript", "TypeScript", "HTML", "CSS", "Tailwind", "Sass", "Redux",
  "Node.js", "Express", "NestJS", "Django", "Flask", "FastAPI", "Spring Boot",
  "Java", "Kotlin", "Swift", "Objective-C", "C#", "C++", "C", "Go", "Rust",
  "Python", "Ruby", "Rails", "PHP", "Laravel", "Scala", "Elixir",
  "PostgreSQL", "MySQL", "SQLite", "MongoDB", "Redis", "Elasticsearch",
  "DynamoDB", "Firebase", "Supabase", "Prisma", "GraphQL", "REST", "gRPC",
  "Kafka", "RabbitMQ", "Celery", "Docker", "Kubernetes", "Terraform",
  "Ansible", "AWS", "GCP", "Azure", "Heroku", "Vercel", "Nginx",
  "Git", "GitHub Actions", "Jenkins", "CI/CD", "Linux", "Bash",
  "Jest", "Vitest", "Cypress", "Playwright", "Pytest", "JUnit",
  "TensorFlow", "PyTorch", "Keras", "Scikit-learn", "Pandas", "NumPy",
  "Spark", "Hadoop", "Airflow", "dbt", "Snowflake", "BigQuery",
  "Tableau", "Power BI", "Figma", "Jira", "Agile", "Scrum", "Kanban",
];

const ROLE_PATTERN = /\b(software engineer|software developer|frontend (engineer|developer)|backend (engineer|developer)|full[ -]?stack (engineer|developer)|data scientist|data analyst|machine learning (engineer|scientist)|ml engineer|devops engineer|site reliability engineer|sre|product manager|product owner|ui\/ux designer|ux designer|mobile (engineer|developer)|android developer|ios developer|cloud (engineer|architect)|security engineer|qa engineer|test engineer|engineering manager|technical lead|architect|consultant|analyst)\b/i;

const SKILL_SECTION = /^(technical\s+)?(skills|core competencies|technologies|tech stack|expertise)\b/i;
const EDUCATION_SECTION = /^(education|academic background|qualifications)\b/i;
const PROJECT_SECTION = /^(projects|selected projects|personal projects|project experience)\b/i;
const EXPERIENCE_SECTION = /^(experience|work experience|professional experience|employment)\b/i;

function cleanText(raw = "") {
  return String(raw)
    .replace(/\u0000/g, " ")
    .replace(/\r\n?/g, "\n")
    .replace(/\u00a0/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function decodeXmlEntities(value = "") {
  return String(value)
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, num) => String.fromCodePoint(parseInt(num, 10)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

// Minimal ZIP reader for .docx. Avoids adding a dependency for one file type.
function readZipEntries(buffer) {
  const EOCD = 0x06054b50;
  const CENTRAL = 0x02014b50;
  const LOCAL = 0x04034b50;
  let eocdOffset = -1;

  for (let i = buffer.length - 22; i >= Math.max(0, buffer.length - 65557); i -= 1) {
    if (buffer.readUInt32LE(i) === EOCD) { eocdOffset = i; break; }
  }
  if (eocdOffset < 0) throw new Error("Not a valid DOCX archive");

  const entryCount = buffer.readUInt16LE(eocdOffset + 10);
  let offset = buffer.readUInt32LE(eocdOffset + 16);
  if (entryCount > 2000) throw new Error("DOCX archive has too many entries");

  const entries = new Map();
  let totalUncompressed = 0;

  for (let i = 0; i < entryCount; i += 1) {
    if (buffer.readUInt32LE(offset) !== CENTRAL) break;
    const method = buffer.readUInt16LE(offset + 10);
    const compressedSize = buffer.readUInt32LE(offset + 20);
    const uncompressedSize = buffer.readUInt32LE(offset + 24);
    const nameLength = buffer.readUInt16LE(offset + 28);
    const extraLength = buffer.readUInt16LE(offset + 30);
    const commentLength = buffer.readUInt16LE(offset + 32);
    const localOffset = buffer.readUInt32LE(offset + 42);
    const name = buffer.toString("utf8", offset + 46, offset + 46 + nameLength);

    if (buffer.readUInt32LE(localOffset) === LOCAL) {
      const localNameLength = buffer.readUInt16LE(localOffset + 26);
      const localExtraLength = buffer.readUInt16LE(localOffset + 28);
      const dataStart = localOffset + 30 + localNameLength + localExtraLength;
      const compressed = buffer.subarray(dataStart, dataStart + compressedSize);

      if (uncompressedSize > 20 * 1024 * 1024) throw new Error("DOCX entry is too large");
      totalUncompressed += uncompressedSize;
      if (totalUncompressed > 50 * 1024 * 1024) throw new Error("DOCX is too large to extract safely");

      let data;
      if (method === 0) data = Buffer.from(compressed);
      else if (method === 8) data = zlib.inflateRawSync(compressed);
      else data = null;
      if (data) entries.set(name, data);
    }

    offset += 46 + nameLength + extraLength + commentLength;
  }

  return entries;
}

function extractDocxText(buffer) {
  const entries = readZipEntries(buffer);
  const document = entries.get("word/document.xml");
  if (!document) throw new Error("DOCX does not contain document.xml");

  const xml = document.toString("utf8");
  const paragraphs = [...xml.matchAll(/<w:p\b[^>]*>([\s\S]*?)<\/w:p>/g)].map((match) => {
    const pieces = [...match[1].matchAll(/<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g)]
      .map((piece) => decodeXmlEntities(piece[1]));
    return pieces.join("").trim();
  }).filter(Boolean);

  return paragraphs.join("\n");
}

function ocrAvailable() {
  return process.platform === "win32" && fs.existsSync(OCR_SCRIPT);
}

async function runWindowsOcr(filePath, maxPages = 4) {
  if (!ocrAvailable()) throw new Error("OCR is only available on Windows in this build");
  const workDir = await fsp.mkdtemp(path.join(os.tmpdir(), "intervusetu-ocr-"));
  try {
    const { stdout } = await execFileAsync(
      "powershell.exe",
      [
        "-NoProfile",
        "-NonInteractive",
        "-ExecutionPolicy", "Bypass",
        "-File", OCR_SCRIPT,
        "-InputPath", filePath,
        "-OutDir", workDir,
        "-MaxPages", String(maxPages),
      ],
      { timeout: 60000, maxBuffer: 8 * 1024 * 1024, windowsHide: true }
    );

    return stdout
      .split(/\r?\n/)
      .filter((line) => !/^PAGES:\d+$/.test(line.trim()))
      .join("\n")
      .replace(/---PAGE \d+---/g, "\n")
      .trim();
  } finally {
    fsp.rm(workDir, { recursive: true, force: true }).catch(() => {});
  }
}

async function extractImageText(buffer, extension) {
  if (!ocrAvailable()) {
    throw new Error("This file is an image. OCR is unavailable on this server — upload a PDF or DOCX instead.");
  }
  const tempDir = await fsp.mkdtemp(path.join(os.tmpdir(), "intervusetu-resume-"));
  const tempFile = path.join(tempDir, `upload${extension}`);
  try {
    await fsp.writeFile(tempFile, buffer);
    return await runWindowsOcr(tempFile, 1);
  } finally {
    fsp.rm(tempDir, { recursive: true, force: true }).catch(() => {});
  }
}

async function extractPdfText(buffer) {
  const parser = new PDFParse({ data: buffer });
  try {
    const result = await parser.getText();
    return {
      text: cleanText(result?.text || ""),
      pages: result?.total || result?.pages?.length || 0,
    };
  } finally {
    await parser.destroy().catch(() => {});
  }
}

function splitSectionLines(lines, startIndex) {
  const output = [];
  for (let i = startIndex + 1; i < lines.length; i += 1) {
    const line = lines[i].trim();
    if (!line) {
      if (output.length) break;
      continue;
    }
    if (/^[A-Z][A-Za-z &/]{2,40}:?$/.test(line) && line.length < 45 && !/[,.]/.test(line)) break;
    output.push(line);
    if (output.length >= 6) break;
  }
  return output;
}

function parseSkills(text) {
  const found = new Map();
  KNOWN_SKILLS.forEach((skill) => {
    const escaped = skill.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const boundary = /^[A-Za-z]/.test(skill) ? `\\b${escaped}\\b` : escaped;
    if (new RegExp(boundary, "i").test(text)) found.set(skill.toLowerCase(), skill);
  });

  const lines = text.split("\n").map((line) => line.trim());
  lines.forEach((line, index) => {
    if (!SKILL_SECTION.test(line)) return;
    const candidates = [];
    const inline = line.replace(SKILL_SECTION, "").replace(/^[:\-–]\s*/, "").trim();
    if (inline) candidates.push(inline);
    candidates.push(...splitSectionLines(lines, index));

    candidates.join(", ").split(/[,|•·;/]+/).forEach((raw) => {
      const skill = raw.replace(/\([^)]*\)/g, "").replace(/[.:]+$/, "").trim();
      if (skill.length >= 2 && skill.length <= 28 && !/^(and|or|etc)$/i.test(skill)) {
        found.set(skill.toLowerCase(), skill.replace(/\b\w/g, (c) => c.toUpperCase()));
      }
    });
  });

  return [...found.values()].slice(0, 20);
}

function extractYears(text) {
  const explicit = text.match(/\b(\d{1,2})\+?\s*(?:years?|yrs?)\b/i);
  if (explicit) {
    const n = Number(explicit[1]);
    if (Number.isFinite(n) && n >= 0 && n <= 50) return n;
  }

  // Estimate from non-overlapping year ranges, without inventing precision.
  const years = [...text.matchAll(/\b(19\d{2}|20\d{2})\s*(?:-|–|—|to)\s*(19\d{2}|20\d{2}|present|current)\b/gi)]
    .map((match) => {
      const start = Number(match[1]);
      const end = /present|current/i.test(match[2]) ? new Date().getFullYear() : Number(match[2]);
      return end >= start ? end - start : 0;
    })
    .filter((n) => n > 0 && n <= 50);

  if (!years.length) return null;
  const total = years.reduce((sum, n) => sum + n, 0);
  return Math.min(50, total);
}

function parseResumeProfileFallback(text) {
  const lines = text.split("\n").map((line) => line.trim()).filter(Boolean);
  const email = text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)?.[0] || "";
  const phone =
    text.match(/(?:\+\d{1,3}[\s.-]?)?\d{5}[\s.-]?\d{5}\b/)?.[0] ||
    text.match(/(?:\+\d{1,3}[\s.-]?)?\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}\b/)?.[0] ||
    "";
  const linkedin =
    text.match(/https?:\/\/(?:www\.)?linkedin\.com\/[^\s)]+/i)?.[0] ||
    text.match(/(?:www\.)?linkedin\.com\/[^\s)]+/i)?.[0] ||
    "";

  let location = "";
  if (email) {
    const contactLine = lines.find((line) => line.includes(email));
    if (contactLine) {
      const parts = contactLine.split(/[|·•]/).map((part) => part.trim());
      location = parts.find((part) =>
        part.length >= 2 && part.length <= 32 &&
        /^[A-Za-z][A-Za-z .'-]+$/.test(part) &&
        !/@|linkedin|resume|curriculum/i.test(part)
      ) || "";
    }
  }

  let name = "";
  for (const line of lines.slice(0, 10)) {
    const candidate = line.split("|")[0].replace(/^(mr|ms|mrs|dr)\.?\s+/i, "").trim();
    if (!candidate || candidate.length > 55) continue;
    if (/[@/]|\d|resume|curriculum vitae|linkedin/i.test(candidate)) continue;
    const words = candidate.split(/\s+/).filter(Boolean);
    if (words.length >= 2 && words.length <= 4 && /^[A-Za-z][A-Za-z.'-]*$/.test(words[0])) {
      name = words.map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(" ");
      break;
    }
  }

  const headlineLine = lines.slice(0, 14).find((line) => ROLE_PATTERN.test(line) && line.length <= 100);
  const role = headlineLine?.match(ROLE_PATTERN)?.[0]
    ?.replace(/\b\w/g, (char) => char.toUpperCase()) || "";
  const headline = headlineLine && headlineLine.length <= 90
    ? headlineLine.replace(/^[•\-–]\s*/, "").trim()
    : role;

  const education = [];
  lines.forEach((line) => {
    if (education.length >= 3) return;
    if (/(university|college|institute|school of|b\.?tech|m\.?tech|bachelor|master|mba|ph\.?d|b\.?sc|m\.?sc)/i.test(line) && line.length <= 160) {
      education.push(line.replace(/^[•\-–]\s*/, "").trim());
    }
  });

  const projectLines = [];
  lines.forEach((line, index) => {
    if (PROJECT_SECTION.test(line)) {
      projectLines.push(...splitSectionLines(lines, index).slice(0, 3));
    }
  });

  const skills = parseSkills(text);
  const yearsExperience = extractYears(text);
  const summaryBits = [];
  if (role) summaryBits.push(`${role}${yearsExperience ? ` with about ${yearsExperience} year${yearsExperience === 1 ? "" : "s"} of experience` : ""}`);
  if (skills.length) summaryBits.push(`Works with ${skills.slice(0, 6).join(", ")}`);
  if (!summaryBits.length && lines.length) summaryBits.push(lines.slice(0, 2).join(" ").slice(0, 220));

  return {
    name,
    headline,
    role,
    email,
    phone,
    location,
    linkedin,
    yearsExperience,
    skills,
    education,
    experience: [],
    projects: projectLines.map((line) => line.slice(0, 220)),
    summary: summaryBits.join(". ").slice(0, 320),
    source: "local-parser",
  };
}

function sanitizeString(value, max = 200) {
  return String(value ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
}

function cleanRole(value, fallbackRole) {
  const cleaned = sanitizeString(value, 90)
    .replace(/\s*[|(]\s*(?:19|20)\d{2}.*$/i, "")
    .replace(/\s+(?:at|@)\s+.+$/i, "")
    .replace(/\s*[-–—|]\s+.*$/, "")
    .replace(/\s*\([^)]*\)\s*$/g, "")
    .trim();

  if (cleaned && cleaned.length <= 60 && ROLE_PATTERN.test(cleaned)) return cleaned;
  return fallbackRole || "";
}

function sanitizeProfile(raw, fallback) {
  const profile = raw && typeof raw === "object" ? raw : {};
  const rawSkills = Array.isArray(profile.skills) && profile.skills.length ? profile.skills : fallback.skills;
  const skills = rawSkills
    .flatMap((skill) => String(skill || "").split(/\s*[,;]\s*|\s*\/\s+(?=[A-Z])/))
    .map((skill) => sanitizeString(skill, 40))
    .filter(Boolean)
    .slice(0, 18);
  const education = Array.isArray(profile.education) && profile.education.length
    ? profile.education
        .map((item) => {
          if (item && typeof item === "object") {
            return sanitizeString(
              [item.degree || item.qualification, item.school || item.institution || item.university, item.period || item.year || item.yearOfStudy]
                .filter(Boolean)
                .join(", "),
              180
            );
          }
          return sanitizeString(item, 180);
        })
        .filter(Boolean)
        .slice(0, 4)
    : fallback.education;
  const projects = Array.isArray(profile.projects) && profile.projects.length
    ? profile.projects.map((item) => sanitizeString(item, 220)).filter(Boolean).slice(0, 4)
    : fallback.projects;

  const yearsValue = profile.yearsExperience == null || profile.yearsExperience === ""
    ? NaN
    : Number(profile.yearsExperience);
  const qwenYears = Number.isFinite(yearsValue) && yearsValue >= 0 && yearsValue <= 50
    ? Math.round(yearsValue * 10) / 10
    : null;
  // Date ranges in the CV are more trustworthy than the small model's count.
  const yearsExperience = fallback.yearsExperience != null ? fallback.yearsExperience : qwenYears;

  return {
    name: sanitizeString(profile.name, 80) || fallback.name,
    headline: sanitizeString(profile.headline, 140) || fallback.headline,
    role: cleanRole(profile.role, fallback.role),
    email: sanitizeString(profile.email, 120) || fallback.email,
    phone: sanitizeString(profile.phone, 40) || fallback.phone,
    location: sanitizeString(profile.location, 80) || fallback.location,
    linkedin: sanitizeString(profile.linkedin, 180) || fallback.linkedin,
    yearsExperience,
    skills: [...new Set(skills)].slice(0, 18),
    education,
    experience: Array.isArray(profile.experience)
      ? profile.experience.slice(0, 4).map((item) => ({
          title: sanitizeString(item?.title, 90),
          company: sanitizeString(item?.company, 90),
          period: sanitizeString(item?.period || item?.years, 40),
        })).filter((item) => item.title || item.company)
      : fallback.experience,
    projects,
    summary: sanitizeString(profile.summary, 360) || fallback.summary,
    source: raw ? "qwen" : "local-parser",
  };
}

async function parseProfileWithQwen(text) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 45000);
  try {
    const resp = await fetch(`${LOCAL_AI_URL}/resume/parse`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: text.slice(0, 3000) }),
      signal: controller.signal,
    });
    if (!resp.ok) return null;
    const data = await resp.json();
    if (data?.success && data.profile && typeof data.profile === "object") {
      return data.profile;
    }
    return null;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

async function extractResume({ buffer, originalname = "resume", mimetype = "" }) {
  const extension = path.extname(originalname).toLowerCase();
  const warnings = [];
  let text = "";
  let method = "text";
  let pages = 0;
  let ocrUsed = false;

  if (!buffer?.length) throw new Error("The uploaded file is empty.");

  if (extension === ".pdf" || mimetype === "application/pdf") {
    const parsed = await extractPdfText(buffer);
    text = parsed.text;
    pages = parsed.pages;
    method = "pdf-text";

    if (text.length < 80) {
      if (!ocrAvailable()) {
        warnings.push("This PDF has no readable text layer, and OCR is unavailable on this server.");
      } else {
        const tempDir = await fsp.mkdtemp(path.join(os.tmpdir(), "intervusetu-resume-"));
        const tempFile = path.join(tempDir, "resume.pdf");
        try {
          await fsp.writeFile(tempFile, buffer);
          const ocrText = await runWindowsOcr(tempFile, 4);
          if (ocrText.length > text.length) {
            text = cleanText(ocrText);
            method = "pdf-ocr";
            ocrUsed = true;
          }
          if (!text) warnings.push("OCR could not read any text from this PDF.");
        } catch (ocrError) {
          warnings.push(`OCR could not read this PDF: ${ocrError.message}`);
        } finally {
          fsp.rm(tempDir, { recursive: true, force: true }).catch(() => {});
        }
      }
    }
  } else if (extension === ".docx" || mimetype.includes("officedocument.wordprocessingml")) {
    text = cleanText(extractDocxText(buffer));
    method = "docx-text";
  } else if (extension === ".txt" || extension === ".md" || mimetype.startsWith("text/")) {
    text = cleanText(buffer.toString("utf8").replace(/^\uFEFF/, ""));
    method = "plain-text";
  } else if ([".png", ".jpg", ".jpeg", ".bmp"].includes(extension) || mimetype.startsWith("image/")) {
    text = cleanText(await extractImageText(buffer, extension || ".png"));
    method = "image-ocr";
    ocrUsed = true;
    pages = 1;
  } else if (extension === ".doc") {
    throw new Error("Legacy .doc files are not supported. Save the resume as PDF or DOCX and try again.");
  } else {
    throw new Error("Unsupported file type. Upload a PDF, DOCX, TXT, or a clear image of the resume.");
  }

  if (!text || text.length < 30) {
    throw new Error("Could not read enough text from this file. Try a text-based PDF or a clearer image.");
  }

  const trimmed = text.slice(0, MAX_TEXT);
  const fallback = parseResumeProfileFallback(trimmed);
  const qwenProfile = await parseProfileWithQwen(trimmed);
  const profile = sanitizeProfile(qwenProfile, fallback);

  if (trimmed.length < 120) {
    warnings.push("Only a small amount of text was extracted; review the details before generating.");
  }

  return {
    text: trimmed,
    profile,
    meta: {
      method,
      ocrUsed,
      pages,
      characters: trimmed.length,
      warning: warnings.join(" "),
    },
  };
}

module.exports = {
  extractResume,
  extractDocxText,
  extractPdfText,
  parseResumeProfileFallback,
  cleanText,
  ocrAvailable,
};
