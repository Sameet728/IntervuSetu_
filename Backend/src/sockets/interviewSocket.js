const { WebSocketServer, WebSocket } = require("ws");
const jwt = require("jsonwebtoken");
const url = require("url");
const {
  startInterview,
  submitAnswer,
  recordViolation,
  markQuestionStarted,
  updateQuestionTimer,
  getCurrentQuestion,
  skipQuestion,
  repeatQuestion,
  provideHint,
  clarifyQuestion,
  autoSubmitInterview,
} = require("../services/interviewService");
const { handleCandidateInteraction } = require("../services/geminiService");
const Interview = require("../models/Interview");
const mongoose = require("mongoose");

// Track active connections: interviewId → WebSocket
const activeSessions = new Map();
const markAlive = function markAlive() {
  this.isAlive = true;
};

/**
 * Authenticate WebSocket connection via JWT query param
 */
const authenticateWS = (request) => {
  const { query } = url.parse(request.url, true);
  const token = query.token;
  if (!token || token === "null" || token === "undefined") {
    return null;
  }

  if (!process.env.JWT_SECRET) {
    return null;
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    if (!decoded || !decoded.id || decoded.orgId || decoded.role === "organization") return null;
    return decoded;
  } catch {
    return null;
  }
};

/**
 * Send a structured message to a WebSocket client
 */
const send = (ws, type, payload) => {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({ type, payload, timestamp: new Date().toISOString() }));
  }
};

// ── Focus-loss enforcement ───────────────────────────────────────────
// The client tells us when the interview tab/window loses focus. The
// candidate gets a strict 10 seconds to return; the server owns the timer
// so background-tab throttling can never stretch the grace period.
const FOCUS_GRACE_MS = 10_000;
const focusPenalties = new Map(); // interviewId → { timer, startedAt, deadline, ... }

const clearFocusPenalty = (interviewId) => {
  const entry = focusPenalties.get(interviewId);
  if (!entry) return null;
  clearTimeout(entry.timer);
  focusPenalties.delete(interviewId);
  return entry;
};

const scheduleFocusPenalty = (interviewId, violationType, counts = {}, fallbackSocket = null) => {
  const existing = focusPenalties.get(interviewId);
  if (existing) return existing;

  const startedAt = Date.now();
  const entry = {
    startedAt,
    deadline: startedAt + FOCUS_GRACE_MS,
    violationType,
    violationCount: counts.violationCount,
    maxViolations: counts.maxViolations,
    timer: null,
  };

  entry.timer = setTimeout(async () => {
    focusPenalties.delete(interviewId);
    try {
      const result = await autoSubmitInterview(
        interviewId,
        `Focus was not restored within ${FOCUS_GRACE_MS / 1000} seconds`
      );
      if (!result?.autoSubmitted) return;

      const target = activeSessions.get(interviewId) || fallbackSocket;
      if (target && target.readyState === WebSocket.OPEN) {
        send(target, "INTERVIEW_AUTO_SUBMITTED", {
          message: `Interview submitted automatically — you did not return within ${FOCUS_GRACE_MS / 1000} seconds.`,
          reason: "focus_lost",
          violationType,
          violationCount: result.violationCount,
          maxViolations: result.maxViolations,
          graceMs: FOCUS_GRACE_MS,
        });
        setTimeout(() => {
          try { target.close(1000, "Auto submitted"); } catch { /* already closed */ }
        }, 1500);
      }
    } catch (error) {
      console.error("Focus auto-submit error:", error.message);
    }
  }, FOCUS_GRACE_MS);
  entry.timer.unref?.();

  focusPenalties.set(interviewId, entry);
  return entry;
};

/**
 * Initialize WebSocket server attached to HTTP server
 */
const initializeSocket = (server) => {
  const wss = new WebSocketServer({ server, path: "/ws/interview" });

  wss.on("connection", (ws, request) => {
    ws.isAlive = true;
    ws.on("pong", markAlive);

    // Authenticate
    const user = authenticateWS(request);
    if (!user) {
      send(ws, "error", { message: "Unauthorized: Invalid or missing token" });
      ws.close(4001, "Unauthorized");
      return;
    }

    const { query } = url.parse(request.url, true);
    const interviewId = query.interviewId;

    if (!interviewId) {
      send(ws, "error", { message: "interviewId required" });
      ws.close(4002, "Missing interviewId");
      return;
    }

    if (!mongoose.Types.ObjectId.isValid(interviewId)) {
      send(ws, "error", { message: "Interview not found" });
      ws.close(4003, "Not found");
      return;
    }

    // Async wrapper for DB validation
    (async () => {
      try {
        const interviewRecord = await Interview.findById(interviewId).select("userId").lean();
        if (!interviewRecord) {
          send(ws, "error", { message: "Interview not found" });
          ws.close(4003, "Not found");
          return;
        }

        // Verify that the interview has an owner and the authenticated candidate owns this interview
        if (!interviewRecord.userId || interviewRecord.userId.toString() !== user.id.toString()) {
          send(ws, "error", { message: "Unauthorized: You do not own this interview session" });
          ws.close(4003, "Forbidden");
          return;
        }

        // Register session
        ws.userId = user.id;
        ws.interviewId = interviewId;
        ws.isAuthenticated = true; // flag to allow messages
        activeSessions.set(interviewId, ws);

        console.log(`✅ WS connected: user=${user.id} interview=${interviewId}`);
        send(ws, "connected", { message: "Connected to interview session", interviewId });
      } catch (err) {
        console.error("WS validation error:", err);
        ws.close(1011, "Internal Error");
      }
    })();

    // ── Message Dispatcher ───────────────────────────────────────────
    ws.on("message", async (raw) => {
      if (!ws.isAuthenticated) {
        send(ws, "error", { message: "Connection not fully authenticated yet" });
        return;
      }
      let msg;
      try {
        msg = JSON.parse(raw);
      } catch {
        send(ws, "error", { message: "Invalid JSON" });
        return;
      }

      const { type, payload = {} } = msg;

      try {
        switch (type) {
          // ── START INTERVIEW ──────────────────────────────────────
          case "START_INTERVIEW": {
            // Returning after a short disconnect/reload cancels the pending
            // focus grace timer — the candidate is back in the room.
            clearFocusPenalty(interviewId);
            const result = await startInterview(interviewId, payload.candidateName);
            send(ws, "INTERVIEW_STARTED", {
              greeting: result.greeting,
              firstQuestion: result.firstQuestion,
              totalQuestions: result.totalQuestions,
              interviewType: result.interviewType,
              difficulty: result.difficulty,
            });
            break;
          }

          // ── QUESTION STARTED (frontend tracking) ─────────────────
          case "QUESTION_STARTED": {
            await markQuestionStarted(interviewId);
            send(ws, "QUESTION_ACKNOWLEDGED", { questionId: payload.questionId });
            break;
          }

          // ── SUBMIT ANSWER ────────────────────────────────────────
          case "SUBMIT_ANSWER": {
            const { userAnswer, code = null } = payload;

            if (!userAnswer && !code) {
              send(ws, "error", { message: "Answer is required" });
              break;
            }

            console.log(`📝 Processing answer or conversational interaction for interview ${interviewId}`);

            try {
              // 1. Check if candidate uttered a conversational command (repeat, hint, clarify, wait, skip)
              const interviewDoc = await Interview.findById(interviewId);
              if (interviewDoc && interviewDoc.status === "active") {
                const currentQ = interviewDoc.questions[interviewDoc.currentQuestionIndex || 0];
                const interaction = await handleCandidateInteraction({
                  userAnswer: userAnswer || "",
                  code: code || "",
                  currentQuestion: currentQ,
                  role: interviewDoc.role,
                  techStack: interviewDoc.techStack,
                });

                if (interaction.action === "repeat") {
                  console.log(`🔁 Candidate asked to repeat question via conversational tool`);
                  const repeated = await repeatQuestion(interviewId);
                  send(ws, "QUESTION_REPEATED", {
                    question: repeated.question,
                    type: repeated.type,
                    message: interaction.message || repeated.question,
                  });
                  break;
                }

                if (interaction.action === "hint") {
                  console.log(`💡 Candidate requested a hint via conversational tool`);
                  const hintRes = await provideHint(interviewId, code || "");
                  send(ws, "AI_HINT", {
                    hint: hintRes.hint,
                    message: hintRes.message,
                  });
                  break;
                }

                if (interaction.action === "clarify") {
                  console.log(`💬 Candidate requested clarification via conversational tool`);
                  const clarifyRes = await clarifyQuestion(interviewId, userAnswer);
                  send(ws, "AI_CLARIFICATION", {
                    clarification: clarifyRes.clarification,
                    message: clarifyRes.message,
                  });
                  break;
                }

                if (interaction.action === "wait") {
                  console.log(`⏳ Candidate asked for a moment to think`);
                  send(ws, "AI_REASSURANCE", {
                    message: interaction.message,
                  });
                  break;
                }

                if (interaction.action === "skip") {
                  console.log(`⏭ Candidate asked to skip question via conversational tool`);
                  try {
                    const result = await skipQuestion(interviewId);
                    if (result.action === "next") {
                      send(ws, "NEXT_QUESTION", {
                        question: result.nextQuestion,
                        questionIndex: result.questionIndex,
                        totalQuestions: result.totalQuestions,
                        prevEvaluation: null,
                        skipUsed: true,
                        wasSkipped: true,
                      });
                    } else if (result.action === "complete") {
                      send(ws, "INTERVIEW_COMPLETE", {
                        message: result.message,
                        evaluation: null,
                      });
                    }
                  } catch (skipError) {
                    send(ws, "SKIP_DENIED", { message: skipError.message });
                  }
                  break;
                }
              }

              // 2. Candidate submitted a technical answer / code
              send(ws, "PROCESSING", { message: "Evaluating your answer..." });

              // Progressive protocol: feedback arrives as soon as evaluation
              // finishes, and a follow-up question streams token-by-token.
              let followupStreamOpen = false;
              const streamEvents = {
                onEvaluation: (evaluation) => {
                  send(ws, "AI_EVALUATION", evaluation);
                },
                onFollowupStart: (meta) => {
                  followupStreamOpen = true;
                  send(ws, "FOLLOWUP_STREAM_START", meta || {});
                },
                onFollowupDelta: (delta) => {
                  if (delta) send(ws, "FOLLOWUP_STREAM_DELTA", { delta });
                },
                onFollowupEnd: (question) => {
                  if (!followupStreamOpen) return;
                  send(ws, "FOLLOWUP_STREAM_END", { question: question || "" });
                  followupStreamOpen = false;
                },
              };

              let result;
              try {
                result = await submitAnswer(interviewId, userAnswer, code, streamEvents);
              } catch (submitError) {
                // Never leave the client waiting for a stream tail that will
                // not arrive; finalize it so speech ends and the mic reopens.
                if (followupStreamOpen) {
                  send(ws, "FOLLOWUP_STREAM_END", { question: "", aborted: true });
                  followupStreamOpen = false;
                }
                throw submitError;
              }

              console.log(`✅ Answer processed, action: ${result.action}`);

              if (result.action === "followup") {
                send(ws, "FOLLOWUP_QUESTION", {
                  question: result.followupQuestion,
                  evaluation: result.evaluation,
                  streamed: Boolean(result.streamed),
                });
              } else if (result.action === "next") {
                send(ws, "NEXT_QUESTION", {
                  question: result.nextQuestion,
                  questionIndex: result.questionIndex,
                  totalQuestions: result.totalQuestions,
                  prevEvaluation: result.prevEvaluation || result.evaluation,
                  skipUsed: result.skipUsed,
                  wasSkipped: result.wasSkipped || false,
                });
              } else if (result.action === "complete") {
                send(ws, "INTERVIEW_COMPLETE", {
                  message: result.message,
                  evaluation: result.evaluation,
                });
              }
            } catch (submitError) {
              console.error(`❌ Submit answer error:`, submitError);
              send(ws, "error", { message: submitError.message || "Failed to process answer" });
            }
            break;
          }

          // ── SKIP QUESTION ─────────────────────────────────────────
          case "SKIP_QUESTION": {
            console.log(`⏭ Skip request for interview ${interviewId}`);
            try {
              const result = await skipQuestion(interviewId);

              if (result.action === "next") {
                send(ws, "NEXT_QUESTION", {
                  question: result.nextQuestion,
                  questionIndex: result.questionIndex,
                  totalQuestions: result.totalQuestions,
                  prevEvaluation: null,
                  skipUsed: true,
                  wasSkipped: true,
                });
              } else if (result.action === "complete") {
                send(ws, "INTERVIEW_COMPLETE", {
                  message: result.message,
                  evaluation: null,
                });
              }
            } catch (skipError) {
              console.error(`❌ Skip error:`, skipError);
              send(ws, "SKIP_DENIED", { message: skipError.message });
            }
            break;
          }

          // ── REPEAT QUESTION ──────────────────────────────────────
          case "REPEAT_QUESTION": {
            console.log(`🔁 Repeat request for interview ${interviewId}`);
            try {
              const repeated = await repeatQuestion(interviewId);
              send(ws, "QUESTION_REPEATED", { 
                question: repeated.question,
                type: repeated.type
              });
            } catch (err) {
              send(ws, "error", { message: err.message || "Failed to repeat question" });
            }
            break;
          }

          // ── REQUEST HINT ──────────────────────────────────────────
          case "REQUEST_HINT": {
            console.log(`💡 Manual hint request for interview ${interviewId}`);
            try {
              const hintRes = await provideHint(interviewId, payload.code || "");
              send(ws, "AI_HINT", {
                hint: hintRes.hint,
                message: hintRes.message,
              });
            } catch (err) {
              send(ws, "error", { message: err.message || "Failed to provide hint" });
            }
            break;
          }

          // ── REQUEST CLARIFICATION ─────────────────────────────────
          case "REQUEST_CLARIFICATION": {
            console.log(`💬 Clarification request for interview ${interviewId}`);
            try {
              const clarifyRes = await clarifyQuestion(interviewId, payload.query || "");
              send(ws, "AI_CLARIFICATION", {
                clarification: clarifyRes.clarification,
                message: clarifyRes.message,
              });
            } catch (err) {
              send(ws, "error", { message: err.message || "Failed to clarify question" });
            }
            break;
          }


          // ── PROCTORING VIOLATION ──────────────────────────────────
          case "PROCTORING_VIOLATION": {
            const result = await recordViolation(
              interviewId,
              payload.violationType,
              payload.details
            );

            if (!result) break;

            send(ws, "VIOLATION_RECORDED", {
              violationCount: result.violationCount,
              remainingChances: result.remainingChances,
              maxViolations: result.maxViolations,
              warning: `⚠️ Warning ${result.violationCount}/${result.maxViolations}: ${getViolationMessage(payload.violationType)}`,
              violationType: payload.violationType,
            });

            if (result.autoSubmitted) {
              send(ws, "INTERVIEW_AUTO_SUBMITTED", {
                message: "Interview auto-submitted due to repeated proctoring violations.",
                violationCount: result.violationCount,
              });
              ws.close(1000, "Auto submitted");
            }
            break;
          }

          // ── FOCUS LOST — start the 10s return window ─────────────
          case "PROCTORING_FOCUS_LOST": {
            const violationType = ["tab_switch", "focus_lost"].includes(payload.violationType)
              ? payload.violationType
              : "focus_lost";

            const existing = focusPenalties.get(interviewId);
            if (existing) {
              // Do not record twice or extend the window for duplicate events
              send(ws, "FOCUS_GRACE_STARTED", {
                graceMs: Math.max(0, existing.deadline - Date.now()),
                deadline: existing.deadline,
                violationType: existing.violationType,
                violationCount: existing.violationCount,
                maxViolations: existing.maxViolations,
                alreadyActive: true,
                warning: `Return to the interview tab. Your test auto-submits when the timer ends.`,
              });
              break;
            }

            const result = await recordViolation(
              interviewId,
              violationType,
              payload.details || "Focus left during interview"
            );

            if (!result) {
              const iv = await Interview.findById(interviewId).select("status violationCount").lean();
              if (iv?.status === "auto_submitted") {
                send(ws, "INTERVIEW_AUTO_SUBMITTED", {
                  message: "This interview was already submitted automatically.",
                  reason: "focus_lost",
                  violationCount: iv.violationCount || 0,
                });
              } else {
                send(ws, "error", { message: "Interview is no longer active" });
              }
              break;
            }

            if (result.autoSubmitted) {
              send(ws, "VIOLATION_RECORDED", {
                violationCount: result.violationCount,
                remainingChances: result.remainingChances,
                maxViolations: result.maxViolations,
                warning: `⚠️ Warning ${result.violationCount}/${result.maxViolations}: ${getViolationMessage(violationType)}`,
                violationType,
              });
              send(ws, "INTERVIEW_AUTO_SUBMITTED", {
                message: "Interview auto-submitted due to repeated proctoring violations.",
                reason: "violation_limit",
                violationCount: result.violationCount,
              });
              ws.close(1000, "Auto submitted");
              break;
            }

            const penalty = scheduleFocusPenalty(interviewId, violationType, result, ws);
            send(ws, "FOCUS_GRACE_STARTED", {
              graceMs: Math.max(0, penalty.deadline - Date.now()),
              deadline: penalty.deadline,
              violationType,
              violationCount: result.violationCount,
              maxViolations: result.maxViolations,
              remainingChances: result.remainingChances,
              warning: `You left the interview. Return within ${FOCUS_GRACE_MS / 1000} seconds or your test will be submitted automatically.`,
            });
            break;
          }

          // ── FOCUS RESTORED — cancel the window if still in time ──
          case "PROCTORING_FOCUS_RESTORED": {
            const penalty = focusPenalties.get(interviewId);
            const awayMs = penalty ? Date.now() - penalty.startedAt : 0;

            if (penalty && awayMs >= FOCUS_GRACE_MS) {
              clearFocusPenalty(interviewId);
              const result = await autoSubmitInterview(
                interviewId,
                `Returned ${(awayMs / 1000).toFixed(1)}s after losing focus (limit ${FOCUS_GRACE_MS / 1000}s)`
              );
              if (result?.autoSubmitted) {
                send(ws, "INTERVIEW_AUTO_SUBMITTED", {
                  message: "You returned after the 10-second window — the interview was submitted.",
                  reason: "focus_lost",
                  violationCount: result.violationCount,
                  maxViolations: result.maxViolations,
                  graceMs: FOCUS_GRACE_MS,
                });
                setTimeout(() => {
                  try { ws.close(1000, "Auto submitted"); } catch { /* already closed */ }
                }, 1500);
              }
              break;
            }

            if (penalty) clearFocusPenalty(interviewId);

            const iv = await Interview.findById(interviewId).select("status violationCount").lean();
            if (iv?.status === "auto_submitted") {
              send(ws, "INTERVIEW_AUTO_SUBMITTED", {
                message: "This interview was already submitted automatically.",
                reason: "focus_lost",
                violationCount: iv.violationCount || 0,
              });
              break;
            }

            send(ws, "FOCUS_RESTORED", {
              returnedInMs: awayMs,
              graceMs: FOCUS_GRACE_MS,
              violationCount: penalty?.violationCount ?? iv?.violationCount ?? null,
              maxViolations: penalty?.maxViolations ?? null,
              message: penalty
                ? `Welcome back. You were away for ${(awayMs / 1000).toFixed(1)} seconds — this has been logged.`
                : "Focus restored.",
            });
            break;
          }

          // ── FOCUS WINDOW EXPIRED (client-side fallback) ──────────
          case "PROCTORING_FOCUS_TIMEOUT": {
            clearFocusPenalty(interviewId);
            const result = await autoSubmitInterview(
              interviewId,
              `Focus was not restored within ${FOCUS_GRACE_MS / 1000} seconds`
            );
            if (result?.autoSubmitted) {
              send(ws, "INTERVIEW_AUTO_SUBMITTED", {
                message: "Interview submitted automatically — the focus-return window expired.",
                reason: "focus_lost",
                violationCount: result.violationCount,
                maxViolations: result.maxViolations,
                graceMs: FOCUS_GRACE_MS,
              });
              setTimeout(() => {
                try { ws.close(1000, "Auto submitted"); } catch { /* already closed */ }
              }, 1200);
            } else {
              send(ws, "error", { message: "Interview is no longer active" });
            }
            break;
          }

          // ── TIMER HEARTBEAT ──────────────────────────────────────
          case "TIMER_UPDATE": {
            await updateQuestionTimer(
              interviewId,
              payload.questionTimeTaken,
              payload.totalTimeTaken
            );
            break;
          }

          // ── PING ──────────────────────────────────────────────────
          case "PING": {
            send(ws, "PONG", { timestamp: Date.now() });
            break;
          }

          // ── GET CURRENT STATE ─────────────────────────────────────
          case "GET_STATE": {
            const state = await getCurrentQuestion(interviewId);
            send(ws, "CURRENT_STATE", state);
            break;
          }

          default:
            send(ws, "error", { message: `Unknown event type: ${type}` });
        }
      } catch (error) {
        console.error(`WS error [${type}]:`, error.message);
        send(ws, "error", { message: error.message || "Internal server error" });
      }
    });

    // ── Disconnect ────────────────────────────────────────────────────
    ws.on("close", (code, reason) => {
      const wasActiveSocket = activeSessions.get(interviewId) === ws;
      if (wasActiveSocket) activeSessions.delete(interviewId);
      console.log(`❌ WS closed: interview=${interviewId} code=${code}`);

      if (!wasActiveSocket || !ws.isAuthenticated) return;

      // A room that drops mid-interview without a focus event (tab closed,
      // browser killed) starts the same strict return window.
      Interview.findById(interviewId)
        .select("status")
        .lean()
        .then((iv) => {
          if (iv?.status === "active") {
            scheduleFocusPenalty(interviewId, "focus_lost", {}, ws);
            console.log(
              `⏳ Interview ${interviewId} disconnected — auto-submit in ${FOCUS_GRACE_MS / 1000}s unless the candidate returns`
            );
          }
        })
        .catch(() => {});
    });

    ws.on("error", (err) => {
      console.error(`WS error on interview=${interviewId}:`, err.message);
    });
  });

  // Heartbeat — drop dead connections every 30s
  const interval = setInterval(() => {
    wss.clients.forEach((ws) => {
      if (ws.isAlive === false) {
        activeSessions.delete(ws.interviewId);
        return ws.terminate();
      }
      ws.isAlive = false;
      ws.ping();
    });
  }, 30000);

  wss.on("close", () => clearInterval(interval));

  console.log("📡 WebSocket server initialized at /ws/interview");
  return wss;
};

/**
 * Human-readable violation messages for frontend warnings
 */
const getViolationMessage = (type) => {
  const messages = {
    no_face: "No face detected in camera",
    multiple_faces: "Multiple faces detected",
    looking_away: "You appear to be looking away from the screen",
    too_far: "Move closer to the camera",
    camera_disabled: "Camera was turned off or disconnected",
    fullscreen_exit: "Fullscreen mode exited",
    tab_switch: "Tab switch detected",
    focus_lost: "Browser window lost focus",
  };
  return messages[type] || "Proctoring violation detected";
};

module.exports = { initializeSocket };
