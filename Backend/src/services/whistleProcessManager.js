const { spawn } = require("child_process");
const path = require("path");

let whistleProcess = null;
let isStarting = false;
let startPromise = null;

const WHISTLE_PORT = process.env.WHISTLE_PORT || 5001;
const WHISTLE_HEALTH_URL = `http://127.0.0.1:${WHISTLE_PORT}/health`;
const WHISTLE_SCRIPT = path.join(__dirname, "../../whistle_server.py");

/**
 * Check if the Whistle local AI server is currently listening and healthy
 */
async function isWhistleHealthy(timeoutMs = 1500) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const resp = await fetch(WHISTLE_HEALTH_URL, { signal: controller.signal });
    clearTimeout(timer);
    return resp.ok;
  } catch {
    return false;
  }
}

/**
 * Ensure whistle_server.py is running. If not, spawns it as a background process.
 */
function ensureWhistleRunning() {
  if (startPromise) return startPromise;

  startPromise = (async () => {
    // 1. If already listening, return true immediately
    if (await isWhistleHealthy(1000)) {
      console.log(`⚡ Whistle Neural STT & Qwen 2.5 already active on port ${WHISTLE_PORT}`);
      isStarting = false;
      return true;
    }

    // 2. Check if running in a cloud deployment environment (Render, Vercel, etc.)
    const isCloudDeploy = Boolean(
      process.env.RENDER ||
      process.env.VERCEL ||
      process.env.RAILWAY_ENVIRONMENT ||
      process.env.FLY_APP_NAME ||
      (process.env.NODE_ENV === "production" && !process.env.ENABLE_LOCAL_WHISTLE)
    );

    if (isCloudDeploy) {
      console.log(`☁️ Cloud environment detected (${process.env.RENDER ? "Render" : "Production"}). Local Edge AI runs on candidate devices; Cloud AI fallback (Groq & Gemini) active on server.`);
      isStarting = false;
      return false;
    }

    if (isStarting) return true;
    isStarting = true;

    console.log(`🚀 Auto-starting Whistle Neural STT & Qwen 2.5 server on port ${WHISTLE_PORT}...`);

    let processExited = false;
    // Choose python executable
    const pythonCmd = process.platform === "win32" ? "python" : "python3";

    try {
      whistleProcess = spawn(pythonCmd, [WHISTLE_SCRIPT], {
        cwd: path.join(__dirname, "../.."),
        env: { ...process.env, PYTHONUNBUFFERED: "1" },
        stdio: ["ignore", "pipe", "pipe"],
        detached: false,
      });

      whistleProcess.stdout.on("data", (chunk) => {
        const text = chunk.toString();
        if (text.includes("[OK]") || text.includes("Running on") || text.includes("Serving Flask")) {
          process.stdout.write(`[Whistle AI] ${text}`);
        }
      });

      whistleProcess.stderr.on("data", (chunk) => {
        const text = chunk.toString();
        if (!text.includes("DeprecationWarning") && !text.includes("Developer Mode")) {
          process.stderr.write(`[Whistle AI Warning] ${text}`);
        }
      });

      whistleProcess.on("exit", (code, signal) => {
        processExited = true;
        if (code !== 0 && code !== null) {
          console.warn(`[Whistle AI] Local AI process stopped (code ${code}). Cloud fallback active.`);
        }
        whistleProcess = null;
        isStarting = false;
        startPromise = null;
      });

      // Poll until healthy (up to 15 seconds), or abort immediately if process died
      const startTime = Date.now();
      while (Date.now() - startTime < 15000) {
        if (processExited) break;
        await new Promise((r) => setTimeout(r, 600));
        if (await isWhistleHealthy(800)) {
          console.log(`✅ Whistle Neural STT & Qwen 2.5 successfully online on port ${WHISTLE_PORT}!`);
          isStarting = false;
          return true;
        }
      }

      if (!processExited) {
        console.warn(`⚠️ Whistle startup timed out, continuing in background.`);
      }
      isStarting = false;
      return false;
    } catch (err) {
      console.warn(`ℹ️ Note: Whistle local server could not be started (${err.message}). Cloud AI active.`);
      isStarting = false;
      startPromise = null;
      return false;
    }
  })();

  return startPromise;
}

/**
 * Gracefully stop the Whistle server process if spawned by Node
 */
function stopWhistleServer() {
  if (whistleProcess) {
    try {
      console.log(`🛑 Stopping Whistle child process (PID: ${whistleProcess.pid})...`);
      whistleProcess.kill("SIGTERM");
    } catch {}
    whistleProcess = null;
  }
}

// Clean up child process on Node exit
process.on("exit", stopWhistleServer);
process.on("SIGINT", () => {
  stopWhistleServer();
  process.exit(0);
});
process.on("SIGTERM", () => {
  stopWhistleServer();
  process.exit(0);
});

module.exports = {
  isWhistleHealthy,
  ensureWhistleRunning,
  stopWhistleServer,
};
