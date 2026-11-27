# 🎯 IntervuSetu — Autonomous AI-Powered Technical Interview Platform

[![Live App](https://img.shields.io/badge/Live%20App-intervusetu.vercel.app-6366f1?style=for-the-badge&logo=vercel)](https://intervusetu.vercel.app)
[![Backend API](https://img.shields.io/badge/Backend%20API-onrender.com-06b6d4?style=for-the-badge&logo=render)](https://intervusetu-azp2.onrender.com)
[![License](https://img.shields.io/badge/License-MIT-10b981?style=for-the-badge)](LICENSE)
[![GitHub](https://img.shields.io/badge/GitHub-Sameet728%2FIntervuSetu__-18181b?style=for-the-badge&logo=github)](https://github.com/Sameet728/IntervuSetu_)

> **IntervuSetu** is an autonomous, production-grade technical interview platform designed to conduct realistic, real-time voice and coding interviews. It features a groundbreaking **Hybrid Cloud + Edge AI Architecture** that delivers **unlimited free technical mock interviews** by offloading real-time voice transcription and answer critique to lightweight neural models running directly on your CPU.

---

## 🌐 Live Deployments

* **Frontend Web Application:** [https://intervusetu.vercel.app](https://intervusetu.vercel.app)
* **Backend API Gateway:** [https://intervusetu-azp2.onrender.com](https://intervusetu-azp2.onrender.com)
* **GitHub Repository:** [https://github.com/Sameet728/IntervuSetu_](https://github.com/Sameet728/IntervuSetu_)
* **Official Verified Email Domain:** `elvaristech.online` (powered by Resend)

---

## ⚡ The Hybrid Cloud + Edge AI Architecture

IntervuSetu solves the prohibitive token costs of traditional AI interviewers by splitting the interview lifecycle into three purpose-built stages:

```
┌────────────────────────────────────────────────────────────────────────┐
│                   INTERVUSETU HYBRID ARCHITECTURE                      │
├────────────────────────────────────────────────────────────────────────┤
│ 1. SETUP (Cloud AI)                                                    │
│    Gemini 2.5 / Groq LPUs analyze candidate role, seniority & resume   │
│    to generate tailored questions and expected concept benchmarks.     │
│                                  ▼                                     │
│ 2. LIVE INTERVIEW (100% Local Edge AI — Sub-250ms Latency)             │
│    • Whistle STT / Whisper Tiny: Real-time speech-to-text on CPU.      │
│    • Qwen 2.5 (0.5B Instruct GGUF via llama.cpp): Instant answer       │
│      critique and probing cross-questions with $0.00 API cost.         │
│                                  ▼                                     │
│ 3. EXECUTIVE REPORT (Cloud AI)                                         │
│    Gemini 2.5 synthesizes complete transcript into multi-category      │
│    diagnostics, downloadable PDF scorecard, and MongoDB archive.       │
└────────────────────────────────────────────────────────────────────────┘
```

---

## ✨ Key Features

### 🎙️ Autonomous Voice Interviewer
* Real-time bidirectional voice conversation with visual audio waveform animations.
* Sub-250ms latency using local speech-to-text engines (Whistle STT / Whisper Tiny).
* Automatic pause detection and punctuation normalization.

### 💻 Integrated Monaco Code Editor
* Full-featured in-browser code editor with syntax highlighting for 10+ languages.
* Live code execution, custom test case runners, and real-time algorithmic complexity analysis.

### 🧠 Local Qwen 2.5 0.5B AI Engine
* Runs 100% locally on standard laptop CPUs using 4-bit quantized GGUF (`< 470 MB` RAM footprint).
* Formats responses using ChatML format for incisive, senior-level technical critiques.
* Provides graceful fallback to Groq Cloud LPUs (`openai/gpt-oss-120b`) if local engine is offline.

### 🛡️ Real-Time Proctoring & Anti-Cheat System
* Continuous webcam face monitoring and multi-face alerts.
* Tab-switch, window blur, and devtools inspection detection with configurable violation limits.

### 🏢 Recruiter & Organization Dashboard
* Create and customize multi-round technical assessments with custom pass thresholds.
* Send personalized interview invitations individually or in bulk via CSV uploads.
* Organization leaderboard with granular candidate breakdown and candidate audit trails.

### 📊 Comprehensive Diagnostic Scorecards
* Multi-axis competency radar charts across Problem Solving, Communication, Code Quality, and System Trade-offs.
* Automated PDF report generation with PDFKit and instant client-side download via jsPDF.

### ✉️ Production Resend Transactional Email System
* Verified custom domain: `elvaristech.online` with sender `IntervuSetu <support@elvaristech.online>`.
* High-contrast dark mode responsive email templates matching the platform UI.
* 6 automated email triggers: Signup OTP, Welcome Onboarding, Password Reset OTP, Single/Bulk Interview Invites, Completion Scorecard PDF, and Contact Us Notifications.

### 💳 Razorpay Sandbox Billing Flow
* Simulated 1-click test checkout and subscription upgrades.
* Automated webhook verification and tier entitlement tracking.

---

## 🛠️ Technology Stack

| Layer | Technologies |
|---|---|
| **Frontend** | React 18, Vite, Tailwind CSS, Framer Motion, Monaco Editor, Lucide Icons, Recharts, jsPDF, Axios |
| **Backend** | Node.js, Express, MongoDB Atlas, Mongoose, WebSockets (`ws`), Resend SDK, PDFKit, CORS |
| **Local AI Engine** | Python 3.10+, Flask, `llama-cpp-python` (AVX2 CPU C++), `openai-whisper`, `needle` (Cactus Compute), Hugging Face Hub |
| **Cloud AI Models** | Google Gemini 2.5 Pro / Flash, Groq LPUs (`openai/gpt-oss-120b`, `llama-3.3-70b-versatile`) |
| **Deployment** | Vercel (Frontend SPA), Render (Backend Node API), Cloud MongoDB Atlas |

---

## 🚀 Quick Start Guide

### Prerequisites
* **Node.js** v18+ or v20+
* **Python** 3.10+ (with `pip` added to PATH)
* **MongoDB** (Local instance or MongoDB Atlas URI)

---

### Option A: 1-Click Platform Startup (Windows)

Simply double-click the included root script:
```cmd
start_all_services.bat
```
This launcher automatically:
1. Detects and validates local Python and Node environments.
2. Checks for the local Qwen 2.5 GGUF model and auto-downloads it if missing.
3. Launches the **Local AI Engine** on port `5001`.
4. Launches the **Node.js Backend** on port `5000`.
5. Launches the **Frontend Dev Server** on port `5173`.
6. Opens `http://localhost:5173` in your default browser.

*(On Linux / macOS, run `./start_all_services.sh`)*

---

### Option B: Manual Setup

#### 1. Clone the Repository
```bash
git clone https://github.com/Sameet728/IntervuSetu_.git
cd IntervuSetu_
```

#### 2. Backend Setup
```bash
cd Backend
npm install

# Create environment file
cp .env.example .env
```

Configure `Backend/.env`:
```env
PORT=5000
NODE_ENV=development
CLIENT_URL=http://localhost:5173
FRONTEND_URL=http://localhost:5173
JWT_SECRET=your_jwt_secret_key
MONGO_URI=your_mongodb_connection_string

# Cloud AI
GEMINI_API_KEY=your_gemini_api_key
GROQ_API_KEY=your_groq_api_key

# Email (Resend)
RESEND_API_KEY=your_resend_api_key
RESEND_FROM=IntervuSetu <support@elvaristech.online>
CONTACT_TO_EMAIL=support@elvaristech.online
```

Start the backend:
```bash
npm run dev
```

#### 3. Local AI Microservice Setup
In a new terminal:
```bash
cd Backend
pip install flask flask-cors llama-cpp-python openai-whisper requests huggingface-hub
python whistle_server.py
```
*The local AI microservice will start listening on `http://127.0.0.1:5001`.*

#### 4. Frontend Setup
In a third terminal:
```bash
cd Frontend
npm install
npm run dev
```
*Access the web app at `http://localhost:5173`.*

---

## 📡 REST API & WebSocket Reference

### Authentication
* `POST /api/auth/register` — Register candidate account (triggers 6-digit OTP email)
* `POST /api/auth/verify-signup` — Validate signup OTP and activate account
* `POST /api/auth/login` — Authenticate and return JWT token
* `POST /api/auth/forgot-password` — Send password reset OTP email
* `POST /api/auth/reset-password` — Set new password using verified OTP

### Interviews
* `POST /api/interviews/create` — Initialize adaptive AI interview session
* `GET  /api/interviews/:id` — Fetch interview session details and current question
* `POST /api/interviews/:id/submit` — Finalize interview and generate AI scorecard
* `GET  /api/interviews/:id/report` — Retrieve finalized scorecard and feedback

### Organization & Recruiter
* `POST /api/org/auth/register` — Register enterprise recruiter account
* `POST /api/org/interviews/create` — Create custom multi-round assessment
* `POST /api/org/interviews/invite` — Send interview invitations (single or CSV bulk)
* `GET  /api/org/interviews/dashboard` — View organization metrics and candidate scores

### Local AI Microservice (`port 5001` & `/api/audio/local-ai`)
* `GET  /health` — Check STT and LLM readiness
* `GET  /models/status` — Return download and memory status of local models
* `POST /models/download` — Download and activate Qwen 2.5 GGUF pack
* `POST /ai/chat` — Real-time ChatML SSE streaming on local CPU
* `POST /interview/evaluate` — Sub-250ms answer critique & follow-up generator

### WebSocket Protocol
* `ws://localhost:5000/ws/interview` (or `wss://intervusetu-azp2.onrender.com/ws/interview`)
  * `AUDIO_CHUNK` — Stream raw mic audio chunks
  * `USER_ANSWER` — Send finalized user voice transcript
  * `QUESTION_NEXT` — Server dispatches next generated question
  * `PROCTORING_VIOLATION` — Log tab switches, multi-face detections, or blur events

---

## 📄 License

This project is licensed under the **MIT License** — see the [LICENSE](LICENSE) file for details.

---

## 👨‍💻 Author

Developed with ❤️ by **Sameet Pisal**  
* GitHub: [@Sameet728](https://github.com/Sameet728)  
* Platform: [https://intervusetu.vercel.app](https://intervusetu.vercel.app)
