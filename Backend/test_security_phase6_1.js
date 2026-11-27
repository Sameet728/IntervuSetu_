/**
 * Phase 6.1: Critical Security Verification & Payment Integrity Test Suite
 * Tests WebSocket Fail-Closed Authorization, Razorpay Webhook Security, Quota Enforcement, and Entitlement Integrity.
 */
require("dotenv").config({ path: __dirname + "/.env" });
const WebSocket = require("ws");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const http = require("http");
const mongoose = require("mongoose");
const User = require("./src/models/User");
const Interview = require("./src/models/Interview");

const BASE_URL = "http://localhost:5000";
const WS_BASE_URL = "ws://localhost:5000/ws/interview";
const JWT_SECRET = process.env.JWT_SECRET || "super_secret_dev_key_intervusetu_2026";
const WEBHOOK_SECRET = process.env.RAZORPAY_WEBHOOK_SECRET || "dummy_webhook_secret_intervusetu_2026";
const KEY_SECRET = process.env.RAZORPAY_KEY_SECRET || "dummysecret_for_dev_intervusetu";

// Helper for HTTP requests
function httpRequest({ path, method = "GET", headers = {}, body = null }) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, BASE_URL);
    const postData = typeof body === "string" ? body : body ? JSON.stringify(body) : null;

    const options = {
      hostname: url.hostname,
      port: url.port,
      path: url.pathname + url.search,
      method,
      headers: { ...headers },
    };

    if (postData) {
      if (!options.headers["Content-Type"] && !options.headers["content-type"]) {
        options.headers["Content-Type"] = "application/json";
      }
      options.headers["Content-Length"] = Buffer.byteLength(postData);
    }

    const req = http.request(options, (res) => {
      let data = "";
      res.on("data", (chunk) => (data += chunk));
      res.on("end", () => {
        let parsed = data;
        try {
          parsed = JSON.parse(data);
        } catch (_) {}
        resolve({ status: res.statusCode, headers: res.headers, body: parsed });
      });
    });

    req.on("error", reject);
    if (postData) req.write(postData);
    req.end();
  });
}

// Helper for testing WebSocket connections
function testWSConnection(wsUrl, timeoutMs = 3000) {
  return new Promise((resolve) => {
    let closed = false;
    let messageReceived = null;
    let closeInfo = null;

    const ws = new WebSocket(wsUrl);

    ws.on("open", () => {
      // connected
    });

    ws.on("message", (data) => {
      try {
        messageReceived = JSON.parse(data.toString());
      } catch {
        messageReceived = data.toString();
      }
    });

    ws.on("close", (code, reason) => {
      closed = true;
      closeInfo = { code, reason: reason.toString() };
      resolve({ success: false, closeInfo, messageReceived });
    });

    ws.on("error", () => {
      // error handled by close
    });

    setTimeout(() => {
      if (!closed) {
        ws.close();
        resolve({ success: true, messageReceived, closeInfo: null });
      }
    }, timeoutMs);
  });
}

async function runSecuritySuite() {
  console.log("================================================================================");
  console.log("Starting Phase 6.1: Critical Security Verification & Payment Integrity Suite");
  console.log("================================================================================\n");

  await mongoose.connect(process.env.MONGO_URI || "mongodb://localhost:27017/ai_interview_platform");
  console.log("Connected to MongoDB for security test fixture setup.\n");

  const results = { passed: 0, failed: 0, tests: [] };

  function record(name, pass, details = "") {
    if (pass) {
      console.log(`[PASS] ${name}`);
      results.passed++;
    } else {
      console.error(`[FAIL] ${name} -> ${details}`);
      results.failed++;
    }
    results.tests.push({ name, pass, details });
  }

  let user1, user2, user3, interviewUser1, interviewNoOwner;

  try {
    // Clean up any previous test fixtures
    await User.deleteMany({ email: { $regex: /^sectest.*@test\.com$/ } });
    await Interview.deleteMany({ role: "Security Test Role" });

    // ── Create Test Users ──
    user1 = await User.create({
      name: "Security User One",
      email: "sectest1@test.com",
      password: "HashedPassword123!",
      isEmailVerified: true,
      plan: "free",
      userType: "professional",
    });

    user2 = await User.create({
      name: "Security User Two",
      email: "sectest2@test.com",
      password: "HashedPassword123!",
      isEmailVerified: true,
      plan: "free",
      userType: "professional",
    });

    user3 = await User.create({
      name: "Security User Three",
      email: "sectest3@test.com",
      password: "HashedPassword123!",
      isEmailVerified: true,
      plan: "free",
      userType: "professional",
    });

    // ── Create Test Interviews ──
    interviewUser1 = await Interview.create({
      userId: user1._id,
      role: "Security Test Role",
      experienceLevel: "mid",
      techStack: ["Node.js"],
      totalQuestions: 3,
      status: "created",
      questions: [],
    });

    const rawResult = await Interview.collection.insertOne({
      userId: null,
      role: "Security Test Role",
      experienceLevel: "mid",
      techStack: ["Node.js"],
      totalQuestions: 3,
      status: "created",
      questions: [],
    });
    interviewNoOwner = { _id: rawResult.insertedId };

    // ── Generate Tokens ──
    const user1Token = jwt.sign({ id: user1._id.toString(), email: user1.email, role: "user" }, JWT_SECRET, { expiresIn: "1h" });
    const user2Token = jwt.sign({ id: user2._id.toString(), email: user2.email, role: "user" }, JWT_SECRET, { expiresIn: "1h" });
    const user3Token = jwt.sign({ id: user3._id.toString(), email: user3.email, role: "user" }, JWT_SECRET, { expiresIn: "1h" });
    const orgToken = jwt.sign({ id: "660000000000000000000099", orgId: "660000000000000000000099", role: "organization" }, JWT_SECRET, { expiresIn: "1h" });
    const expiredToken = jwt.sign({ id: user1._id.toString(), email: user1.email, role: "user" }, JWT_SECRET, { expiresIn: "1ms" });
    await new Promise((r) => setTimeout(r, 10)); // wait for expiry

    console.log("--------------------------------------------------------------------------------");
    console.log("PART 1: WebSocket Ownership – Fail-Closed Authorization");
    console.log("--------------------------------------------------------------------------------");

    // WS 1: Valid owner connection
    {
      const wsUrl = `${WS_BASE_URL}?interviewId=${interviewUser1._id}&token=${user1Token}`;
      const res = await testWSConnection(wsUrl, 1500);
      const isOk = res.success || (res.messageReceived && res.messageReceived.type === "connected");
      record("WS 1: Valid owner connection connects successfully", isOk, JSON.stringify(res));
    }

    // WS 2: Cross-user candidate access (User 2 connects to User 1's interview)
    {
      const wsUrl = `${WS_BASE_URL}?interviewId=${interviewUser1._id}&token=${user2Token}`;
      const res = await testWSConnection(wsUrl, 1500);
      const rejected = res.closeInfo && res.closeInfo.code === 4003;
      record("WS 2: Cross-user access rejected (Code 4003 Forbidden)", rejected, JSON.stringify(res));
    }

    // WS 3: Missing interview ID
    {
      const wsUrl = `${WS_BASE_URL}?token=${user1Token}`;
      const res = await testWSConnection(wsUrl, 1500);
      const rejected = res.closeInfo && res.closeInfo.code === 4002;
      record("WS 3: Missing interview ID rejected (Code 4002 Missing interviewId)", rejected, JSON.stringify(res));
    }

    // WS 4: Nonexistent interview ID
    {
      const nonexistentId = new mongoose.Types.ObjectId().toString();
      const wsUrl = `${WS_BASE_URL}?interviewId=${nonexistentId}&token=${user1Token}`;
      const res = await testWSConnection(wsUrl, 1500);
      const rejected = res.closeInfo && res.closeInfo.code === 4003;
      record("WS 4: Nonexistent interview ID rejected (Code 4003 Not found)", rejected, JSON.stringify(res));
    }

    // WS 5: Interview record without userId (Fail-closed on missing ownership)
    {
      const wsUrl = `${WS_BASE_URL}?interviewId=${interviewNoOwner._id}&token=${user1Token}`;
      const res = await testWSConnection(wsUrl, 1500);
      const rejected = res.closeInfo && res.closeInfo.code === 4003;
      record("WS 5: Interview without userId rejected (Code 4003 Forbidden fail-closed)", rejected, JSON.stringify(res));
    }

    // WS 6: Invalid JWT
    {
      const wsUrl = `${WS_BASE_URL}?interviewId=${interviewUser1._id}&token=invalid_garbage_jwt`;
      const res = await testWSConnection(wsUrl, 1500);
      const rejected = res.closeInfo && res.closeInfo.code === 4001;
      record("WS 6: Invalid JWT rejected (Code 4001 Unauthorized)", rejected, JSON.stringify(res));
    }

    // WS 7: Expired JWT
    {
      const wsUrl = `${WS_BASE_URL}?interviewId=${interviewUser1._id}&token=${expiredToken}`;
      const res = await testWSConnection(wsUrl, 1500);
      const rejected = res.closeInfo && res.closeInfo.code === 4001;
      record("WS 7: Expired JWT rejected (Code 4001 Unauthorized)", rejected, JSON.stringify(res));
    }

    // WS 8: Organization token attempting candidate interview access
    {
      const wsUrl = `${WS_BASE_URL}?interviewId=${interviewUser1._id}&token=${orgToken}`;
      const res = await testWSConnection(wsUrl, 1500);
      const rejected = res.closeInfo && res.closeInfo.code === 4001;
      record("WS 8: Organization token access rejected (Code 4001 Unauthorized)", rejected, JSON.stringify(res));
    }

    console.log("\n--------------------------------------------------------------------------------");
    console.log("PART 2: Razorpay Webhook Security & Idempotency");
    console.log("--------------------------------------------------------------------------------");

    // Webhook 1: Missing signature header
    {
      const res = await httpRequest({
        path: "/api/payment/webhook",
        method: "POST",
        body: { event: "payment.captured" },
      });
      const passed = res.status === 400 && res.body.message.includes("Missing");
      record("Webhook 1: Missing signature rejected (400 Bad Request)", passed, `status=${res.status}`);
    }

    // Webhook 2: Invalid signature header
    {
      const bodyStr = JSON.stringify({ event: "payment.captured" });
      const res = await httpRequest({
        path: "/api/payment/webhook",
        method: "POST",
        headers: {
          "x-razorpay-signature": "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
          "Content-Type": "application/json",
        },
        body: bodyStr,
      });
      const passed = res.status === 400 && res.body.message.includes("Invalid");
      record("Webhook 2: Invalid signature rejected (400 Bad Request)", passed, `status=${res.status}`);
    }

    // Webhook 3: Correct signature with valid captured payment
    const validPaymentId = "pay_valid_" + Date.now();
    const validOrderId = "order_valid_" + Date.now();
    {
      const payload = {
        event: "payment.captured",
        payload: {
          payment: {
            entity: {
              id: validPaymentId,
              order_id: validOrderId,
              amount: 49900,
              currency: "INR",
              status: "captured",
              notes: {
                userId: user1._id.toString(),
              },
            },
          },
        },
      };
      const rawBody = JSON.stringify(payload);
      const sig = crypto.createHmac("sha256", WEBHOOK_SECRET).update(rawBody).digest("hex");

      const res = await httpRequest({
        path: "/api/payment/webhook",
        method: "POST",
        headers: {
          "x-razorpay-signature": sig,
          "Content-Type": "application/json",
        },
        body: rawBody,
      });

      const updatedUser = await User.findById(user1._id);
      const passed = res.status === 200 && res.body.status === "ok" && updatedUser.plan === "pro";
      record("Webhook 3: Valid payment accepted & upgraded to Pro (200 OK)", passed, `status=${res.status}, plan=${updatedUser?.plan}`);
    }

    // Webhook 4: Incorrect payload (missing payment entity)
    {
      const payload = { event: "payment.captured", payload: {} };
      const rawBody = JSON.stringify(payload);
      const sig = crypto.createHmac("sha256", WEBHOOK_SECRET).update(rawBody).digest("hex");

      const res = await httpRequest({
        path: "/api/payment/webhook",
        method: "POST",
        headers: {
          "x-razorpay-signature": sig,
          "Content-Type": "application/json",
        },
        body: rawBody,
      });
      const passed = res.status === 400 && res.body.message.includes("Missing payment entity");
      record("Webhook 4: Malformed payload rejected (400 Bad Request)", passed, `status=${res.status}`);
    }

    // Webhook 5: Duplicate payment event (Idempotency test)
    {
      const payload = {
        event: "payment.captured",
        payload: {
          payment: {
            entity: {
              id: validPaymentId, // same payment ID
              order_id: validOrderId,
              amount: 49900,
              currency: "INR",
              status: "captured",
              notes: {
                userId: user1._id.toString(),
              },
            },
          },
        },
      };
      const rawBody = JSON.stringify(payload);
      const sig = crypto.createHmac("sha256", WEBHOOK_SECRET).update(rawBody).digest("hex");

      const res = await httpRequest({
        path: "/api/payment/webhook",
        method: "POST",
        headers: {
          "x-razorpay-signature": sig,
          "Content-Type": "application/json",
        },
        body: rawBody,
      });

      const userAfter = await User.findById(user1._id);
      const matchingTransactions = userAfter.transactions.filter((t) => t.paymentId === validPaymentId);
      const passed = res.status === 200 && res.body.status === "ok" && matchingTransactions.length === 1;
      record("Webhook 5: Duplicate event handled idempotently (No double charge / duplicate transaction)", passed, `txCount=${matchingTransactions.length}`);
    }

    // Webhook 6: Unsupported event (e.g. refund.created)
    {
      const payload = { event: "refund.created", payload: { refund: { id: "rfnd_123" } } };
      const rawBody = JSON.stringify(payload);
      const sig = crypto.createHmac("sha256", WEBHOOK_SECRET).update(rawBody).digest("hex");

      const res = await httpRequest({
        path: "/api/payment/webhook",
        method: "POST",
        headers: {
          "x-razorpay-signature": sig,
          "Content-Type": "application/json",
        },
        body: rawBody,
      });
      const passed = res.status === 200 && res.body.status === "ignored";
      record("Webhook 6: Unsupported event safely ignored (200 Ignored)", passed, `status=${res.status}`);
    }

    // Webhook 7: Failed payment event (status is 'failed')
    {
      const payload = {
        event: "payment.failed",
        payload: {
          payment: {
            entity: {
              id: "pay_failed_123",
              order_id: "order_failed_123",
              amount: 49900,
              currency: "INR",
              status: "failed",
              notes: {
                userId: user2._id.toString(),
              },
            },
          },
        },
      };
      const rawBody = JSON.stringify(payload);
      const sig = crypto.createHmac("sha256", WEBHOOK_SECRET).update(rawBody).digest("hex");

      const res = await httpRequest({
        path: "/api/payment/webhook",
        method: "POST",
        headers: {
          "x-razorpay-signature": sig,
          "Content-Type": "application/json",
        },
        body: rawBody,
      });

      const user2Doc = await User.findById(user2._id);
      const passed = res.status === 200 && res.body.status === "ignored" && user2Doc.plan === "free";
      record("Webhook 7: Failed payment does NOT upgrade plan (user2 remains Free)", passed, `user2Plan=${user2Doc.plan}`);
    }

    // Webhook 8: Payment for unrelated order / missing user
    {
      const payload = {
        event: "payment.captured",
        payload: {
          payment: {
            entity: {
              id: "pay_missing_user_" + Date.now(),
              order_id: "order_missing_user_" + Date.now(),
              amount: 49900,
              currency: "INR",
              status: "captured",
              notes: {
                userId: new mongoose.Types.ObjectId().toString(), // Non-existent user
              },
            },
          },
        },
      };
      const rawBody = JSON.stringify(payload);
      const sig = crypto.createHmac("sha256", WEBHOOK_SECRET).update(rawBody).digest("hex");

      const res = await httpRequest({
        path: "/api/payment/webhook",
        method: "POST",
        headers: {
          "x-razorpay-signature": sig,
          "Content-Type": "application/json",
        },
        body: rawBody,
      });
      const passed = res.status === 404;
      record("Webhook 8: Unrelated/missing user rejected (404 Not Found)", passed, `status=${res.status}`);
    }

    console.log("\n--------------------------------------------------------------------------------");
    console.log("PART 3: Free Interview Quota Enforcement (Authoritative MongoDB Count)");
    console.log("--------------------------------------------------------------------------------");

    // Create 3 interviews in MongoDB for user3
    await Interview.create([
      { userId: user3._id, role: "Security Test Role", experienceLevel: "mid", totalQuestions: 3, status: "completed", questions: [] },
      { userId: user3._id, role: "Security Test Role", experienceLevel: "mid", totalQuestions: 3, status: "completed", questions: [] },
      { userId: user3._id, role: "Security Test Role", experienceLevel: "mid", totalQuestions: 3, status: "completed", questions: [] },
    ]);

    // Test Quota: 4th interview creation attempt via /create
    {
      const res = await httpRequest({
        path: "/api/interviews/create",
        method: "POST",
        headers: {
          Authorization: `Bearer ${user3Token}`,
          "Content-Type": "application/json",
        },
        body: {
          role: "Software Engineer",
          experienceLevel: "fresher",
          techStack: "JavaScript",
          targetDuration: 20,
          difficulty: "easy",
          questionCount: 4,
        },
      });

      const passed = res.status === 403 && res.body.requiresUpgrade === true;
      record("Quota 1: 4th interview creation blocked on Free plan (403 requiresUpgrade)", passed, `status=${res.status}, body=${JSON.stringify(res.body)}`);
    }

    // Test Quota: Prebuilt interview attempt blocked when quota is exhausted
    {
      const res = await httpRequest({
        path: "/api/interviews/prebuilt/frontend-react/start",
        method: "POST",
        headers: {
          Authorization: `Bearer ${user3Token}`,
        },
      });

      const passed = res.status === 403 && res.body.requiresUpgrade === true;
      record("Quota 2: Prebuilt interview start blocked when quota exhausted (403 requiresUpgrade)", passed, `status=${res.status}`);
    }

    console.log("\n--------------------------------------------------------------------------------");
    console.log("PART 4: Razorpay Entitlement Integrity (verifyPayment Endpoint)");
    console.log("--------------------------------------------------------------------------------");

    // Client verification: Invalid signature
    {
      const res = await httpRequest({
        path: "/api/payment/verify",
        method: "POST",
        headers: {
          Authorization: `Bearer ${user3Token}`,
          "Content-Type": "application/json",
        },
        body: {
          razorpay_order_id: "order_client_test_123",
          razorpay_payment_id: "pay_client_test_123",
          razorpay_signature: "invalid_sig_abc",
        },
      });
      const passed = res.status === 400 && res.body.message.includes("Invalid");
      record("Verify 1: Invalid payment signature rejected (400 Bad Request)", passed, `status=${res.status}`);
    }

    // Client verification: Valid signature
    const clientOrderId = "order_client_" + Date.now();
    const clientPaymentId = "pay_client_" + Date.now();
    const clientSig = crypto
      .createHmac("sha256", KEY_SECRET)
      .update(`${clientOrderId}|${clientPaymentId}`)
      .digest("hex");

    {
      const res = await httpRequest({
        path: "/api/payment/verify",
        method: "POST",
        headers: {
          Authorization: `Bearer ${user3Token}`,
          "Content-Type": "application/json",
        },
        body: {
          razorpay_order_id: clientOrderId,
          razorpay_payment_id: clientPaymentId,
          razorpay_signature: clientSig,
        },
      });

      const user3Updated = await User.findById(user3._id);
      const passed = res.status === 200 && res.body.success === true && user3Updated.plan === "pro";
      record("Verify 2: Valid payment signature upgrades user to Pro (200 OK)", passed, `status=${res.status}, plan=${user3Updated?.plan}`);
    }

    // Client verification: Duplicate verification is idempotent
    {
      const res = await httpRequest({
        path: "/api/payment/verify",
        method: "POST",
        headers: {
          Authorization: `Bearer ${user3Token}`,
          "Content-Type": "application/json",
        },
        body: {
          razorpay_order_id: clientOrderId,
          razorpay_payment_id: clientPaymentId,
          razorpay_signature: clientSig,
        },
      });

      const user3Updated = await User.findById(user3._id);
      const matchingTx = user3Updated.transactions.filter((t) => t.paymentId === clientPaymentId);
      const passed = res.status === 200 && matchingTx.length === 1;
      record("Verify 3: Duplicate verification is idempotent (No duplicate transaction recorded)", passed, `txCount=${matchingTx.length}`);
    }

    // Quota 3: Upgraded Pro user can now bypass the 3-interview quota
    {
      const res = await httpRequest({
        path: "/api/interviews/prebuilt/frontend-react/start",
        method: "POST",
        headers: {
          Authorization: `Bearer ${user3Token}`,
        },
      });
      const passed = res.status === 201 && res.body.success === true;
      record("Quota 3: Upgraded Pro user successfully creates interview beyond free quota (201 Created)", passed, `status=${res.status}`);
    }

  } finally {
    // Clean up test documents
    console.log("\nCleaning up test documents from database...");
    await User.deleteMany({ email: { $regex: /^sectest.*@test\.com$/ } });
    await Interview.deleteMany({ role: "Security Test Role" });
    await mongoose.disconnect();
  }

  console.log("\n================================================================================");
  console.log(`Phase 6.1 Results: ${results.passed} PASSED, ${results.failed} FAILED (Total: ${results.tests.length})`);
  console.log("================================================================================");

  if (results.failed > 0) {
    process.exit(1);
  }
}

runSecuritySuite().catch((err) => {
  console.error("Test execution failed with unhandled exception:", err);
  process.exit(1);
});
