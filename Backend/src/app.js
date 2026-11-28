const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const morgan = require("morgan");
const rateLimit = require("express-rate-limit");
const path = require("path");

const authRoutes = require("./routes/authRoutes");
const interviewRoutes = require("./routes/interviewRoutes");
const reportRoutes = require("./routes/reportRoutes");
const orgAuthRoutes = require("./routes/orgAuthRoutes");
const orgInterviewRoutes = require("./routes/orgInterviewRoutes");
const orgCandidateRoutes = require("./routes/orgCandidateRoutes");
const scheduleRoutes = require("./routes/scheduleRoutes");
const orgAptitudeRoutes = require("./routes/orgAptitudeRoutes");
const paymentRoutes = require("./routes/paymentRoutes");
const aptitudeRoutes = require("./routes/aptitudeRoutes");
const adminRoutes = require("./routes/adminRoutes");
const contactRoutes = require("./routes/contactRoutes");
const audioRoutes = require("./routes/audioRoutes");
const { errorHandler, notFound } = require("./middlewares/errorMiddleware");

const app = express();

// Enable trust proxy for reverse proxies (Render, Vercel, Cloudflare, AWS)
app.set("trust proxy", 1);

// ─── Security Middleware ────────────────────────────────────────────
app.use(helmet({
  crossOriginResourcePolicy: { policy: "cross-origin" }, // allow static file serving
}));

const allowedOrigins = [
  process.env.CLIENT_URL,
  process.env.FRONTEND_URL,
  "https://intervusetu.vercel.app",
  "https://intervusetu.vercel.app/",
  "http://localhost:5173",
  "http://localhost:3000",
  "http://localhost:3001",
  "http://localhost:4000",
].filter(Boolean);

const isAllowedOrigin = (origin) => {
  if (!origin) return true;
  const normalized = origin.replace(/\/$/, "");
  if (allowedOrigins.some(o => o.replace(/\/$/, "") === normalized)) return true;
  // Allow all Vercel deployments (*.vercel.app)
  if (/^https:\/\/([a-zA-Z0-9-_]+\.)?vercel\.app$/.test(normalized)) return true;
  // Allow all Render services (*.onrender.com)
  if (/^https:\/\/([a-zA-Z0-9-_]+\.)?onrender\.com$/.test(normalized)) return true;
  // Allow local development ports
  if (process.env.NODE_ENV !== "production" || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(normalized)) return true;
  return false;
};

app.use(cors({
  origin: (origin, callback) => {
    if (isAllowedOrigin(origin)) {
      return callback(null, true);
    }
    console.warn(`[CORS Blocked] Request origin: ${origin}`);
    return callback(new Error(`CORS not allowed for origin: ${origin}`));
  },
  methods: ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization", "X-Requested-With", "Accept", "Origin", "Cache-Control"],
  exposedHeaders: ["Content-Disposition"],
  credentials: true,
}));

// ─── Rate Limiting ──────────────────────────────────────────────────
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 200,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: "Too many requests. Try again later." },
});
app.use("/api/auth", limiter);
app.use("/api/org/auth", limiter);

// ─── Body Parsing ───────────────────────────────────────────────────
app.use(express.json({
  limit: "10mb",
  verify: (req, _res, buf) => {
    req.rawBody = buf;
  },
}));
app.use(express.urlencoded({ extended: true }));

// ─── Static Files (resume uploads) ──────────────────────────────────
app.use("/uploads", express.static(path.join(process.cwd(), "uploads")));

// ─── Logging ────────────────────────────────────────────────────────
if (process.env.NODE_ENV === "development") {
  app.use(morgan("dev"));
}

// ─── Health Check ───────────────────────────────────────────────────
app.get(["/health", "/api/health"], (req, res) => {
  res.json({ status: "OK", timestamp: new Date().toISOString() });
});

// ─── API Routes ─────────────────────────────────────────────────────
const apiRouter = express.Router();

apiRouter.use("/auth", authRoutes);
apiRouter.use("/interviews", interviewRoutes);
apiRouter.use("/reports", reportRoutes);
apiRouter.use("/payment", paymentRoutes);
apiRouter.use("/aptitude", aptitudeRoutes);
apiRouter.use("/admin", adminRoutes);
apiRouter.use("/contact", contactRoutes);
apiRouter.use("/audio", audioRoutes);

// Org routes
apiRouter.use("/org/auth", orgAuthRoutes);
apiRouter.use("/org/interviews", orgInterviewRoutes);
apiRouter.use("/org/candidates", orgCandidateRoutes);
apiRouter.use("/org/aptitude", orgAptitudeRoutes);

// Scheduling routes
apiRouter.use("/schedule", scheduleRoutes);

// Mount on both /api and root to support different frontend configs
app.use("/api", apiRouter);
app.use("/", apiRouter);

// ─── Error Handlers ─────────────────────────────────────────────────
app.use(notFound);
app.use(errorHandler);

module.exports = app;

