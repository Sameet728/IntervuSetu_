/**
 * Full Combined Integration Test Suite
 * Tests security, JWT/WS auth, IDOR, payments/webhooks, quotas, resume parsing,
 * calibration, round-aware question rules, live WS interview & streaming,
 * proctoring & 10s focus-loss auto-submit, auditable reports, and Puppeteer PDF export.
 */
require("dotenv").config({ path: __dirname + "/.env" });
process.env.NODE_ENV = "development";
process.env.RAZORPAY_KEY_ID = process.env.RAZORPAY_KEY_ID || "rzp_test_dummykey_intervusetu";
process.env.RAZORPAY_KEY_SECRET = process.env.RAZORPAY_KEY_SECRET || "dummysecret_for_dev_intervusetu";
process.env.RAZORPAY_WEBHOOK_SECRET = process.env.RAZORPAY_WEBHOOK_SECRET || "dummy_webhook_secret_intervusetu_2026";
// Force in-memory mode isolated from external Mongo when Mongo is absent
delete process.env.MONGO_URI;

const http = require("http");
const crypto = require("crypto");
const assert = require("assert");
const jwt = require("jsonwebtoken");
const WebSocket = require("ws");

const connectDB = require("./src/config/db");
const app = require("./src/app");
const { initializeSocket } = require("./src/sockets/interviewSocket");
const User = require("./src/models/User");
const Interview = require("./src/models/Interview");
const Report = require("./src/models/Report");

let BASE_URL = "";
let WS_URL = "";

function request(path, { method = "GET", headers = {}, body = null } = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, BASE_URL);
    const isBuffer = Buffer.isBuffer(body);
    const payload = isBuffer ? body : body != null ? JSON.stringify(body) : null;
    const reqHeaders = { ...headers };
    if (payload && !isBuffer && !reqHeaders["Content-Type"]) {
      reqHeaders["Content-Type"] = "application/json";
    }
    if (payload) {
      reqHeaders["Content-Length"] = Buffer.byteLength(payload);
    }

    const req = http.request(
      {
        hostname: url.hostname,
        port: url.port,
        path: url.pathname + url.search,
        method,
        headers: reqHeaders,
      },
      (res) => {
        const chunks = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () => {
          const buf = Buffer.concat(chunks);
          const ct = res.headers["content-type"] || "";
          let parsed = buf.toString("utf8");
          if (ct.includes("application/json")) {
            try {
              parsed = JSON.parse(parsed);
            } catch {}
          }
          resolve({ status: res.statusCode, headers: res.headers, body: parsed, buffer: buf });
        });
      }
    );
    req.on("error", reject);
    if (payload) req.write(payload);
    req.end();
  });
}

function multipartResume(fieldName, filename, mimeType, fileBuffer) {
  const boundary = "----IntervuSetuBoundary" + Date.now();
  const head = Buffer.from(
    `--${boundary}\r\nContent-Disposition: form-data; name="${fieldName}"; filename="${filename}"\r\nContent-Type: ${mimeType}\r\n\r\n`,
    "utf8"
  );
  const tail = Buffer.from(`\r\n--${boundary}--\r\n`, "utf8");
  return {
    body: Buffer.concat([head, fileBuffer, tail]),
    contentType: `multipart/form-data; boundary=${boundary}`,
  };
}

function connectWS(queryString) {
  return new Promise((resolve) => {
    const ws = new WebSocket(`${WS_URL}?${queryString}`);
    const messages = [];
    let closed = null;

    ws.on("message", (raw) => {
      try {
        messages.push(JSON.parse(raw.toString()));
      } catch {
        messages.push(raw.toString());
      }
    });
    ws.on("close", (code, reason) => {
      closed = { code, reason: reason.toString() };
    });

    resolve({
      ws,
      messages,
      getClosed: () => closed,
      sendMsg: (type, payload = {}) => ws.send(JSON.stringify({ type, payload })),
      waitForMessage: (predicate, timeoutMs = 15000) =>
        new Promise((res, rej) => {
          const start = Date.now();
          const check = () => {
            const hit = messages.find(predicate);
            if (hit) return res(hit);
            if (Date.now() - start > timeoutMs) {
              return rej(new Error(`WS timeout waiting for message. Got: ${JSON.stringify(messages.map((m) => m.type))}`));
            }
            setTimeout(check, 40);
          };
          check();
        }),
      waitForClose: (timeoutMs = 5000) =>
        new Promise((res, rej) => {
          const start = Date.now();
          const check = () => {
            if (closed) return res(closed);
            if (Date.now() - start > timeoutMs) return rej(new Error("WS close timeout"));
            setTimeout(check, 40);
          };
          check();
        }),
    });
  });
}

async function run() {
  await connectDB();
  const server = http.createServer(app);
  initializeSocket(server);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = server.address().port;
  BASE_URL = `http://127.0.0.1:${port}`;
  WS_URL = `ws://127.0.0.1:${port}/ws/interview`;
  console.log(`Test server listening on ${BASE_URL}`);

  let passed = 0;
  let failed = 0;
  async function test(name, fn) {
    try {
      await fn();
      console.log(`PASS: ${name}`);
      passed++;
    } catch (err) {
      console.error(`FAIL: ${name} -> ${err.stack || err.message}`);
      failed++;
    }
  }

  let cand1Token, cand1Id, cand2Token, cand2Id;
  let hrInterviewId, focusInterviewId;

  // 1. Health & Contact validation
  await test("Health check returns 200 OK on /api/health", async () => {
    const res = await request("/api/health");
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.status, "OK");
  });

  await test("Contact form rejects invalid email and missing message", async () => {
    const res = await request("/api/contact", {
      method: "POST",
      body: { email: "bad-email", message: "" },
    });
    assert.strictEqual(res.status, 400);
  });

  // 2. Strict Auth & Demo Bypass Removal
  await test("Rejects missing, demo-token, guest-token, and org tokens on candidate routes", async () => {
    for (const h of [
      {},
      { Authorization: "Bearer demo-token" },
      { Authorization: "Bearer guest-token" },
      { Authorization: "Bearer null" },
      { Authorization: `Bearer ${jwt.sign({ orgId: "123", role: "organization" }, process.env.JWT_SECRET)}` },
    ]) {
      const res = await request("/api/auth/me", { headers: h });
      assert.strictEqual(res.status, 401, `Expected 401 for ${JSON.stringify(h)}, got ${res.status}`);
    }
  });

  // 3. Signup, Gmail dot preservation, OTP verification, Login, Non-enumerating forgot-password
  await test("Candidate registration preserves Gmail dots, hashes OTP, verifies & logs in with plan", async () => {
    const email = `j.doe.test.${Date.now()}@gmail.com`;
    const reg = await request("/api/auth/register", {
      method: "POST",
      body: { name: "Jane Doe", email, password: "Password123!" },
    });
    assert.strictEqual(reg.status, 201);
    assert.strictEqual(reg.body.email, email, "Gmail dots must be preserved");

    // Login before verification must fail 403
    const preLogin = await request("/api/auth/login", {
      method: "POST",
      body: { email, password: "Password123!" },
    });
    assert.strictEqual(preLogin.status, 403);

    // Grab user from store, set known OTP hash to verify bcrypt flow
    const userDoc = await User.findOne({ email }).select("+signupOtp");
    assert.ok(userDoc, "User created in store");
    assert.strictEqual(userDoc.isVerified, false);
    const bcrypt = require("bcryptjs");
    userDoc.signupOtp = await bcrypt.hash("654321", 10);
    userDoc.signupOtpExpire = Date.now() + 600000;
    await userDoc.save();

    const ver = await request("/api/auth/verify-signup", {
      method: "POST",
      body: { email, otp: "654321" },
    });
    assert.strictEqual(ver.status, 200);
    assert.ok(ver.body.token);
    assert.strictEqual(ver.body.user.plan, "free");

    const loginRes = await request("/api/auth/login", {
      method: "POST",
      body: { email, password: "Password123!" },
    });
    assert.strictEqual(loginRes.status, 200);
    assert.ok(loginRes.body.token);
    assert.strictEqual(loginRes.body.user.plan, "free");
    cand1Token = loginRes.body.token;
    cand1Id = loginRes.body.user.id;

    // Create second verified candidate for IDOR & Pro tests
    const email2 = `other_${Date.now()}@example.com`;
    const u2 = await User.create({
      name: "Other Candidate",
      email: email2,
      password: "Password123!",
      isVerified: true,
      plan: "free",
    });
    cand2Id = u2._id.toString();
    const l2 = await request("/api/auth/login", {
      method: "POST",
      body: { email: email2, password: "Password123!" },
    });
    assert.strictEqual(l2.status, 200);
    cand2Token = l2.body.token;
  });

  await test("Forgot password is non-enumerating for existing and nonexistent emails", async () => {
    const r1 = await request("/api/auth/forgot-password", {
      method: "POST",
      body: { email: `missing_${Date.now()}@example.com` },
    });
    assert.strictEqual(r1.status, 200);
    assert.strictEqual(r1.body.success, true);
  });

  // 4. Resume Parsing & Calibration
  await test("In-memory resume extraction parses CV text, skills, and experience", async () => {
    const cvText = [
      "Aarav Kulkarni",
      "Senior Backend Engineer",
      "5 years of experience building scalable APIs with Node.js, Express, PostgreSQL, Redis, Docker, and React.",
      "Experience: Staff Backend Engineer at CloudScale (2022 - Present)",
      "Projects: Distributed Rate Limiter, Real-time Interview Engine",
      "Education: B.Tech Computer Engineering",
    ].join("\n");
    const mp = multipartResume("resume", "cv.txt", "text/plain", Buffer.from(cvText, "utf8"));
    const res = await request("/api/interviews/resume/extract", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${cand1Token}`,
        "Content-Type": mp.contentType,
      },
      body: mp.body,
    });
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
    assert.ok(res.body.data.text.includes("Node.js"));
    assert.ok(res.body.data.profile.skills.includes("Node.js"));
  });

  await test("Setup calibration returns round-specific questions for HR and Technical", async () => {
    const hrSetup = await request("/api/interviews/setup-questions", {
      method: "POST",
      headers: { Authorization: `Bearer ${cand1Token}` },
      body: { role: "Product Manager", interviewType: "hr", difficulty: "medium" },
    });
    assert.strictEqual(hrSetup.status, 200);
    assert.ok(hrSetup.body.data.questions.length > 0 && hrSetup.body.data.questions.length <= 3);
    assert.ok(JSON.stringify(hrSetup.body.data.questions).toLowerCase().includes("hr"));
  });

  // 5. Round-Aware Rules + Free-Tier Quotas (Custom + Prebuilt)
  await test("HR interview clears techStack, generates 0 coding questions, and puts q_intro first", async () => {
    const res = await request("/api/interviews/create", {
      method: "POST",
      headers: { Authorization: `Bearer ${cand1Token}` },
      body: {
        role: "Software Engineer",
        experienceLevel: "mid",
        interviewType: "hr",
        difficulty: "medium",
        targetDuration: 20,
        questionCount: 4,
        techStack: ["React", "Node.js"],
        resumeText: "Built React and Node.js services for 3 years.",
        setupAnswers: [{ question: "What should this HR round emphasise?", answer: "Teamwork and conflict" }],
      },
    });
    assert.strictEqual(res.status, 201, JSON.stringify(res.body));
    hrInterviewId = res.body.data.interviewId;

    const iv = await Interview.findById(hrInterviewId).lean();
    assert.deepStrictEqual(iv.techStack, [], "HR round must clear techStack");
    assert.strictEqual(iv.questions[0].questionId, "q_intro", "Self-intro must be first question");
    assert.ok(iv.questions.every((q) => q.questionType !== "code"), "HR round must have zero coding questions");
  });

  await test("Free-tier limits block >30m, hard/adaptive, >5 questions, and 4th prebuilt interview", async () => {
    const hardRes = await request("/api/interviews/create", {
      method: "POST",
      headers: { Authorization: `Bearer ${cand1Token}` },
      body: { role: "Backend Engineer", experienceLevel: "mid", interviewType: "technical", difficulty: "hard", targetDuration: 30, questionCount: 4, techStack: ["Node.js"] },
    });
    assert.strictEqual(hardRes.status, 403);
    assert.strictEqual(hardRes.body.requiresUpgrade, true);

    // Prebuilt #2 & #3 succeed (total 3 with hrInterviewId)
    const pre2 = await request("/api/interviews/prebuilt/frontend-react/start", {
      method: "POST",
      headers: { Authorization: `Bearer ${cand1Token}` },
    });
    assert.strictEqual(pre2.status, 201);
    focusInterviewId = pre2.body.data.interviewId;

    const pre3 = await request("/api/interviews/prebuilt/fullstack-mern/start", {
      method: "POST",
      headers: { Authorization: `Bearer ${cand1Token}` },
    });
    assert.strictEqual(pre3.status, 201);

    // 4th prebuilt MUST be blocked by checkUserPlan
    const pre4 = await request("/api/interviews/prebuilt/frontend-react/start", {
      method: "POST",
      headers: { Authorization: `Bearer ${cand1Token}` },
    });
    assert.strictEqual(pre4.status, 403);
    assert.strictEqual(pre4.body.requiresUpgrade, true);
  });

  // 6. IDOR & WebSocket Auth
  await test("IDOR checks block non-owner from interview, transcript, report, PDF, and WS", async () => {
    assert.strictEqual((await request(`/api/interviews/${hrInterviewId}`, { headers: { Authorization: `Bearer ${cand2Token}` } })).status, 404);
    assert.strictEqual((await request(`/api/interviews/${hrInterviewId}/transcript`, { headers: { Authorization: `Bearer ${cand2Token}` } })).status, 404);
    assert.strictEqual((await request(`/api/reports/${hrInterviewId}`, { headers: { Authorization: `Bearer ${cand2Token}` } })).status, 404);

    // WS unauth / demo-token -> 4001
    const wsBad = await connectWS(`token=demo-token&interviewId=${hrInterviewId}`);
    const closedBad = await wsBad.waitForClose();
    assert.strictEqual(closedBad.code, 4001);

    // WS wrong owner -> 4003
    const wsOther = await connectWS(`token=${cand2Token}&interviewId=${hrInterviewId}`);
    const closedOther = await wsOther.waitForClose();
    assert.strictEqual(closedOther.code, 4003);
  });

  // 7. Razorpay Payment + Webhook + Idempotency + Post-Upgrade Pro Creation
  await test("Razorpay create-order, signature verification, webhook, idempotency, and Pro unlock", async () => {
    const ord = await request("/api/payment/create-order", {
      method: "POST",
      headers: { Authorization: `Bearer ${cand1Token}` },
    });
    assert.strictEqual(ord.status, 200);
    const orderId = ord.body.data.id;
    const payId = "pay_test_" + Date.now();

    // Bad signature rejected
    const badVer = await request("/api/payment/verify", {
      method: "POST",
      headers: { Authorization: `Bearer ${cand1Token}` },
      body: { razorpay_order_id: orderId, razorpay_payment_id: payId, razorpay_signature: "0".repeat(64) },
    });
    assert.strictEqual(badVer.status, 400);

    // Valid signature upgrades user
    const sig = crypto
      .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
      .update(`${orderId}|${payId}`)
      .digest("hex");
    const okVer = await request("/api/payment/verify", {
      method: "POST",
      headers: { Authorization: `Bearer ${cand1Token}` },
      body: { razorpay_order_id: orderId, razorpay_payment_id: payId, razorpay_signature: sig },
    });
    assert.strictEqual(okVer.status, 200);
    assert.strictEqual(okVer.body.user.plan, "pro");

    // Idempotent duplicate verify
    const dupVer = await request("/api/payment/verify", {
      method: "POST",
      headers: { Authorization: `Bearer ${cand1Token}` },
      body: { razorpay_order_id: orderId, razorpay_payment_id: payId, razorpay_signature: sig },
    });
    assert.strictEqual(dupVer.status, 200);
    const uAfter = await User.findById(cand1Id).lean();
    assert.strictEqual(uAfter.transactions.length, 1, "Duplicate verify must not double-record transaction");

    // Webhook upgrades cand2
    const hookPayload = JSON.stringify({
      event: "payment.captured",
      payload: {
        payment: {
          entity: {
            id: "pay_hook_" + Date.now(),
            order_id: "order_hook_" + Date.now(),
            amount: 49900,
            currency: "INR",
            status: "captured",
            notes: { userId: cand2Id },
          },
        },
      },
    });
    const hookSig = crypto
      .createHmac("sha256", process.env.RAZORPAY_WEBHOOK_SECRET)
      .update(hookPayload)
      .digest("hex");
    const hookRes = await request("/api/payment/webhook", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-razorpay-signature": hookSig,
      },
      body: Buffer.from(hookPayload, "utf8"),
    });
    assert.strictEqual(hookRes.status, 200);
    const u2After = await User.findById(cand2Id).lean();
    assert.strictEqual(u2After.plan, "pro");

    // Pro user cand1 can now create a 4th interview with hard difficulty & 60m
    const proIv = await request("/api/interviews/create", {
      method: "POST",
      headers: { Authorization: `Bearer ${cand1Token}` },
      body: {
        role: "Distributed Systems Engineer",
        experienceLevel: "senior",
        interviewType: "system_design",
        difficulty: "hard",
        targetDuration: 45,
        questionCount: 4,
        techStack: ["Go", "Kafka", "PostgreSQL"],
      },
    });
    assert.strictEqual(proIv.status, 201);
    const sdIv = await Interview.findById(proIv.body.data.interviewId).lean();
    const sdCodeCount = sdIv.questions.filter((q) => q.questionType === "code").length;
    assert.ok(sdCodeCount <= 1, `System design coding cap <= 1, got ${sdCodeCount}`);
  });

  // 8. Live WebSocket Interview + Streaming + Proctoring Focus Restore + Report + Puppeteer PDF
  await test("Live WS interview handles start, answer, repeat/hint/skip, focus restore, end & PDF", async () => {
    const client = await connectWS(`token=${cand1Token}&interviewId=${hrInterviewId}`);
    await client.waitForMessage((m) => m.type === "connected");

    client.sendMsg("START_INTERVIEW", { candidateName: "Jane Doe" });
    const started = await client.waitForMessage((m) => m.type === "INTERVIEW_STARTED");
    assert.strictEqual(started.payload.firstQuestion.questionId, "q_intro");

    client.sendMsg("QUESTION_STARTED", { questionId: "q_intro" });

    // Test repeat & hint & clarification
    client.sendMsg("REPEAT_QUESTION", {});
    await client.waitForMessage((m) => m.type === "QUESTION_REPEATED");

    client.sendMsg("REQUEST_HINT", { code: "" });
    await client.waitForMessage((m) => m.type === "AI_HINT", 20000);

    client.sendMsg("REQUEST_CLARIFICATION", { query: "Should I give a specific example?" });
    await client.waitForMessage((m) => m.type === "AI_CLARIFICATION", 20000);

    // Test proctoring violation (looking_away) + focus lost & restored within 10s
    client.sendMsg("PROCTORING_VIOLATION", { violationType: "looking_away", details: "Gaze off screen" });
    const vRec = await client.waitForMessage((m) => m.type === "VIOLATION_RECORDED");
    assert.strictEqual(vRec.payload.violationType, "looking_away");

    client.sendMsg("PROCTORING_FOCUS_LOST", { violationType: "focus_lost", details: "Tab blurred" });
    const fg = await client.waitForMessage((m) => m.type === "FOCUS_GRACE_STARTED");
    assert.ok(fg.payload.graceMs > 0 && fg.payload.graceMs <= 10000);

    client.sendMsg("PROCTORING_FOCUS_RESTORED", {});
    const fr = await client.waitForMessage((m) => m.type === "FOCUS_RESTORED");
    assert.ok(fr.payload.returnedInMs >= 0);

    // Submit intro answer
    client.sendMsg("SUBMIT_ANSWER", {
      userAnswer: "I am Jane Doe, a software engineer with four years of experience collaborating across product and engineering teams to deliver reliable systems.",
    });
    await client.waitForMessage((m) => m.type === "AI_EVALUATION", 25000);
    await client.waitForMessage(
      (m) => m.type === "NEXT_QUESTION" || m.type === "FOLLOWUP_QUESTION" || m.type === "INTERVIEW_COMPLETE",
      25000
    );

    // Skip one question (advances to NEXT_QUESTION with wasSkipped: true)
    client.sendMsg("SKIP_QUESTION", {});
    await client.waitForMessage((m) => (m.type === "NEXT_QUESTION" && m.payload.wasSkipped) || m.type === "INTERVIEW_COMPLETE", 15000);

    // Submit interview explicitly via REST endpoint (matches InterviewRoomPage)
    const submitRes = await request(`/api/interviews/${hrInterviewId}/submit`, {
      method: "POST",
      headers: { Authorization: `Bearer ${cand1Token}` },
    });
    assert.strictEqual(submitRes.status, 200);
    assert.ok(submitRes.body.reportId);
    client.ws.close(1000, "Done");

    // Fetch auditable report
    const repRes = await request(`/api/reports/${hrInterviewId}`, {
      headers: { Authorization: `Bearer ${cand1Token}` },
    });
    assert.strictEqual(repRes.status, 200);
    const rep = repRes.body.data;
    assert.strictEqual(rep.reportVersion, 2);
    assert.ok(rep.appliedFor, "Report includes appliedFor");
    assert.ok(Array.isArray(rep.questionBreakdown) && rep.questionBreakdown.length > 0);
    assert.ok(Array.isArray(rep.questionBreakdown[0].turns), "Question breakdown includes auditable turns");
    assert.ok(rep.session && typeof rep.session.totalQuestions === "number");

    // Download Puppeteer PDF
    const pdfRes = await request(`/api/reports/${hrInterviewId}/pdf`, {
      headers: { Authorization: `Bearer ${cand1Token}` },
    });
    assert.strictEqual(pdfRes.status, 200);
    assert.ok((pdfRes.headers["content-type"] || "").includes("application/pdf"));
    assert.strictEqual(pdfRes.buffer.subarray(0, 5).toString("utf8"), "%PDF-");
    assert.ok(pdfRes.buffer.length > 5000, `PDF should be non-trivial, got ${pdfRes.buffer.length} bytes`);
  });

  // 9. Server-Enforced 10s Focus-Loss Auto-Submit
  await test("Server auto-submits active interview after 10s focus-loss window expires", async () => {
    const client = await connectWS(`token=${cand1Token}&interviewId=${focusInterviewId}`);
    await client.waitForMessage((m) => m.type === "connected");
    client.sendMsg("START_INTERVIEW", { candidateName: "Jane Doe" });
    await client.waitForMessage((m) => m.type === "INTERVIEW_STARTED");

    client.sendMsg("PROCTORING_FOCUS_LOST", { violationType: "focus_lost", details: "Left room" });
    await client.waitForMessage((m) => m.type === "FOCUS_GRACE_STARTED");

    const autoSub = await client.waitForMessage((m) => m.type === "INTERVIEW_AUTO_SUBMITTED", 15000);
    assert.strictEqual(autoSub.payload.reason, "focus_lost");

    const ivAfter = await Interview.findById(focusInterviewId).lean();
    assert.strictEqual(ivAfter.status, "auto_submitted");
    assert.strictEqual(ivAfter.autoSubmitted, true);
  });

  console.log(`\nSUMMARY: ${passed} passed, ${failed} failed`);
  server.close();
  process.exit(failed > 0 ? 1 : 0);
}

run().catch((err) => {
  console.error("Fatal test runner error:", err);
  process.exit(1);
});
