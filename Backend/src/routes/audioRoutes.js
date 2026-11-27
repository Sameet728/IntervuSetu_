const express = require("express");
const path = require("path");
const fs = require("fs");
const router = express.Router();

const WHISTLE_URL = process.env.WHISTLE_URL || "http://127.0.0.1:5001";
const { ensureWhistleRunning, isWhistleHealthy } = require("../services/whistleProcessManager");

const { testGroqKey } = require("../services/groqService");

const DEFAULT_TECH_KEYWORDS = [
  "React", "Fiber", "Virtual DOM", "Node.js", "Express", "MongoDB",
  "SQL", "JWT", "TypeScript", "JavaScript", "Docker", "Kubernetes",
  "API", "REST", "GraphQL", "Redis", "Kafka", "PostgreSQL", "AWS",
  "Microservices", "State", "Hooks", "Redux", "Tailwind", "Next.js"
];

// ─── GET /api/audio/whistle/status ──────────────────────────────────
router.get("/whistle/status", async (req, res) => {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 2000);
    const resp = await fetch(`${WHISTLE_URL}/health`, { signal: controller.signal });
    clearTimeout(timeout);
    
    if (resp.ok) {
      const data = await resp.json();
      return res.json({
        available: true,
        stt: data.stt || { model: "whistle-16.9mb", ready: true },
        llm: data.llm || { model: "qwen2.5-0.5b", ready: true },
        model: (data.stt && data.stt.model) || data.model || "whistle-16.9mb",
        engine: "cactus-needle-cpu + llama-cpp-cpu",
        languages: ["en", "de", "fr", "es", "it", "nl", "pl"]
      });
    }
  } catch (err) {
    // Local AI server not reachable
  }

  return res.json({
    available: false,
    message: "Local AI microservice is offline or initializing"
  });
});

// ─── GET /api/audio/models/status ──────────────────────────────────
router.get("/models/status", async (req, res) => {
  const qwenPath = path.join(__dirname, "../../../Backend/models/qwen2.5-0.5b-instruct-q4_k_m.gguf");
  const modelExists = fs.existsSync(qwenPath) || fs.existsSync(path.join(__dirname, "../../models/qwen2.5-0.5b-instruct-q4_k_m.gguf"));

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 2000);
    const resp = await fetch(`${WHISTLE_URL}/models/status`, { signal: controller.signal });
    clearTimeout(timeout);
    if (resp.ok) {
      const data = await resp.json();
      return res.json(data);
    }
  } catch (err) {
    // Offline - trigger auto-start in background
    ensureWhistleRunning().catch(() => {});
  }

  return res.json({
    success: true,
    whistle: { name: "Whistle Neural STT", size_mb: 16.9, ready: false, offline_ready: true },
    qwen: {
      name: "Qwen 2.5 0.5B Instruct",
      size_mb: 468.6,
      ready: modelExists,
      file_exists: modelExists,
      offline_ready: modelExists
    },
    unlimited_interviews_ready: modelExists,
    isStarting: true,
    message: "Local AI server is starting up in the background. Refreshing status..."
  });
});

// ─── POST /api/audio/models/download ────────────────────────────────
router.post("/models/download", async (req, res) => {
  const qwenPath = path.join(__dirname, "../../../Backend/models/qwen2.5-0.5b-instruct-q4_k_m.gguf");
  const altPath = path.join(__dirname, "../../models/qwen2.5-0.5b-instruct-q4_k_m.gguf");
  const modelExists = (fs.existsSync(qwenPath) && fs.statSync(qwenPath).size > 400 * 1024 * 1024) ||
                      (fs.existsSync(altPath) && fs.statSync(altPath).size > 400 * 1024 * 1024);

  // If whistle is not responding, ensure it runs
  try {
    await ensureWhistleRunning();
  } catch {}

  try {
    const resp = await fetch(`${WHISTLE_URL}/models/download`, {
      method: "POST",
      headers: { "Content-Type": "application/json" }
    });
    const data = await resp.json();
    return res.status(resp.status).json(data);
  } catch (err) {
    if (modelExists) {
      return res.json({
        success: true,
        message: "Offline AI Pack is already present on local disk!",
        state: { percent: 100, status: "completed", downloaded_mb: 468.6, total_mb: 485.5 }
      });
    }
    return res.status(500).json({ success: false, error: "Could not trigger model download: " + err.message });
  }
});

// ─── GET /api/audio/download-client-pack ────────────────────────────
router.get("/download-client-pack", (req, res) => {
  const platform = req.query.platform || "windows";
  const scriptPath = platform === "windows"
    ? path.join(__dirname, "../../scripts/setup_local_ai.bat")
    : path.join(__dirname, "../../scripts/setup_local_ai.sh");

  if (!fs.existsSync(scriptPath)) {
    return res.status(404).json({ success: false, message: "Setup script not found" });
  }

  const filename = platform === "windows" ? "setup_local_ai.bat" : "setup_local_ai.sh";
  res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
  res.setHeader("Content-Type", "application/octet-stream");
  fs.createReadStream(scriptPath).pipe(res);
});

// ─── POST /api/audio/local-ai/evaluate ──────────────────────────────
router.post("/local-ai/evaluate", async (req, res) => {
  try {
    const resp = await fetch(`${WHISTLE_URL}/interview/evaluate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(req.body)
    });
    const data = await resp.json();
    return res.status(resp.status).json(data);
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// ─── POST /api/audio/local-ai/cross-question ────────────────────────
router.post("/local-ai/cross-question", async (req, res) => {
  try {
    const resp = await fetch(`${WHISTLE_URL}/interview/cross-question`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(req.body)
    });
    const data = await resp.json();
    return res.status(resp.status).json(data);
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// ─── POST /api/audio/local-ai/chat ──────────────────────────────────
router.post("/local-ai/chat", async (req, res) => {
  try {
    const resp = await fetch(`${WHISTLE_URL}/ai/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(req.body)
    });

    const contentType = resp.headers.get("content-type") || "";
    if (contentType.includes("text/event-stream") && resp.body) {
      res.setHeader("Content-Type", "text/event-stream");
      res.setHeader("Cache-Control", "no-cache");
      res.setHeader("Connection", "keep-alive");
      const { Readable } = require("stream");
      Readable.fromWeb(resp.body).pipe(res);
      return;
    }

    const data = await resp.json();
    return res.status(resp.status).json(data);
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// ─── POST /api/audio/whistle/transcribe ─────────────────────────────
router.post("/whistle/transcribe", async (req, res) => {
  try {
    const { audio_base64, keywords = [], language = "en", word_timestamps = true } = req.body;

    if (!audio_base64) {
      return res.status(400).json({ success: false, message: "audio_base64 is required" });
    }

    const mergedKeywords = Array.from(new Set([...DEFAULT_TECH_KEYWORDS, ...(keywords || [])]));

    const resp = await fetch(`${WHISTLE_URL}/transcribe-base64`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        audio_base64,
        keywords: mergedKeywords,
        language,
        word_timestamps
      })
    });

    if (!resp.ok) {
      const errData = await resp.json().catch(() => ({}));
      return res.status(resp.status).json({
        success: false,
        message: errData.error || "Whistle transcription failed"
      });
    }

    const data = await resp.json();
    return res.json(data);
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: "Could not connect to Whistle transcription service: " + err.message
    });
  }
});

module.exports = router;
