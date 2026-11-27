/**
 * Phase 7.1: Pro Upgrade and Payment Flow Integration Test Suite
 * Tests Order Creation, Razorpay Entitlement Verification, Idempotency, and Auth Profile Sync.
 */
require("dotenv").config({ path: __dirname + "/.env" });
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const http = require("http");
const mongoose = require("mongoose");
const User = require("./src/models/User");

const BASE_URL = "http://localhost:5000";
const JWT_SECRET = process.env.JWT_SECRET || "super_secret_dev_key_intervusetu_2026";
const KEY_SECRET = process.env.RAZORPAY_KEY_SECRET || "dummysecret_for_dev_intervusetu";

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

async function runSuite() {
  console.log("================================================================================");
  console.log("Starting Phase 7.1: Pro Upgrade Backend & Payment Integration Tests");
  console.log("================================================================================\n");

  await mongoose.connect(process.env.MONGO_URI || "mongodb://localhost:27017/ai_interview_platform");
  console.log("Connected to MongoDB for Phase 7.1 test fixture setup.\n");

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

  let freeUser, proUser;

  try {
    await User.deleteMany({ email: { $regex: /^phase7_.*@test\.com$/ } });

    // 1. Create Free Test User
    freeUser = await User.create({
      name: "Phase7 Free Candidate",
      email: "phase7_free@test.com",
      password: "HashedPassword123!",
      isEmailVerified: true,
      plan: "free",
      userType: "professional",
    });

    // 2. Create Pro Test User
    proUser = await User.create({
      name: "Phase7 Pro Candidate",
      email: "phase7_pro@test.com",
      password: "HashedPassword123!",
      isEmailVerified: true,
      plan: "pro",
      userType: "professional",
      transactions: [{
        orderId: "order_existing_pro_123",
        paymentId: "pay_existing_pro_123",
        amount: 499,
        currency: "INR",
        status: "success",
        date: new Date(),
      }],
    });

    const freeToken = jwt.sign({ id: freeUser._id.toString(), email: freeUser.email, role: "user" }, JWT_SECRET, { expiresIn: "1h" });
    const proToken = jwt.sign({ id: proUser._id.toString(), email: proUser.email, role: "user" }, JWT_SECRET, { expiresIn: "1h" });

    // ── Test 1: GET /api/auth/me returns plan: "free" for free user ──
    {
      const res = await httpRequest({
        path: "/api/auth/me",
        method: "GET",
        headers: { Authorization: `Bearer ${freeToken}` },
      });
      const passed = res.status === 200 && res.body.user && res.body.user.plan === "free";
      record("Test 1: GET /api/auth/me returns plan='free' for free candidate", passed, `status=${res.status}, plan=${res.body?.user?.plan}`);
    }

    // ── Test 2: POST /api/payment/create-order creates order with 49900 paise and INR ──
    let createdOrder = null;
    {
      const res = await httpRequest({
        path: "/api/payment/create-order",
        method: "POST",
        headers: { Authorization: `Bearer ${freeToken}` },
      });
      const passed = res.status === 200 && res.body.success === true && res.body.data && res.body.data.amount === 49900 && res.body.data.currency === "INR" && Boolean(res.body.keyId);
      createdOrder = res.body?.data;
      record("Test 2: POST /api/payment/create-order generates order for 49900 paise in INR with keyId", passed, `status=${res.status}, amount=${createdOrder?.amount}, currency=${createdOrder?.currency}`);
    }

    // ── Test 3: POST /api/payment/verify rejects invalid signature ──
    {
      const res = await httpRequest({
        path: "/api/payment/verify",
        method: "POST",
        headers: {
          Authorization: `Bearer ${freeToken}`,
          "Content-Type": "application/json",
        },
        body: {
          razorpay_order_id: createdOrder ? createdOrder.id : "order_dummy",
          razorpay_payment_id: "pay_dummy_fake",
          razorpay_signature: "bad_signature_hash_xyz",
        },
      });
      const passed = res.status === 400 && res.body.message.includes("Invalid");
      record("Test 3: POST /api/payment/verify rejects invalid payment signature (400 Bad Request)", passed, `status=${res.status}, message=${res.body?.message}`);
    }

    // ── Test 4: Free user remains free after failed verification ──
    {
      const userDoc = await User.findById(freeUser._id);
      const passed = userDoc.plan === "free" && (!userDoc.transactions || userDoc.transactions.length === 0);
      record("Test 4: Candidate plan remains 'free' and no transaction added after invalid signature", passed, `plan=${userDoc.plan}`);
    }

    // ── Test 5: Successful verification upgrades user to Pro ──
    const testOrderId = createdOrder ? createdOrder.id : "order_test_" + Date.now();
    const testPaymentId = "pay_test_" + Date.now();
    const validSignature = crypto
      .createHmac("sha256", KEY_SECRET)
      .update(`${testOrderId}|${testPaymentId}`)
      .digest("hex");

    {
      const res = await httpRequest({
        path: "/api/payment/verify",
        method: "POST",
        headers: {
          Authorization: `Bearer ${freeToken}`,
          "Content-Type": "application/json",
        },
        body: {
          razorpay_order_id: testOrderId,
          razorpay_payment_id: testPaymentId,
          razorpay_signature: validSignature,
        },
      });

      const updatedUser = await User.findById(freeUser._id);
      const passed = res.status === 200 && res.body.success === true && updatedUser.plan === "pro" && updatedUser.transactions.some(t => t.paymentId === testPaymentId);
      record("Test 5: Valid signature verifies payment and updates user entitlement to Pro (200 OK)", passed, `status=${res.status}, plan=${updatedUser?.plan}`);
    }

    // ── Test 6: GET /api/auth/me returns updated plan: "pro" ──
    {
      const res = await httpRequest({
        path: "/api/auth/me",
        method: "GET",
        headers: { Authorization: `Bearer ${freeToken}` },
      });
      const passed = res.status === 200 && res.body.user && res.body.user.plan === "pro";
      record("Test 6: GET /api/auth/me immediately reflects updated plan='pro' for candidate", passed, `status=${res.status}, plan=${res.body?.user?.plan}`);
    }

    // ── Test 7: Duplicate verification call is idempotent ──
    {
      const res = await httpRequest({
        path: "/api/payment/verify",
        method: "POST",
        headers: {
          Authorization: `Bearer ${freeToken}`,
          "Content-Type": "application/json",
        },
        body: {
          razorpay_order_id: testOrderId,
          razorpay_payment_id: testPaymentId,
          razorpay_signature: validSignature,
        },
      });

      const userDoc = await User.findById(freeUser._id);
      const matchingTxs = userDoc.transactions.filter(t => t.paymentId === testPaymentId);
      const passed = res.status === 200 && res.body.success === true && matchingTxs.length === 1;
      record("Test 7: Duplicate verification call is idempotent (no repeated transactions or benefits)", passed, `matchingTxCount=${matchingTxs.length}`);
    }

    // ── Test 8: Pro user plan entitlement verified in database ──
    {
      const userDoc = await User.findById(proUser._id);
      const passed = userDoc.plan === "pro" && userDoc.transactions.length === 1;
      record("Test 8: Existing Pro user entitlement verified in database", passed, `plan=${userDoc.plan}`);
    }

  } finally {
    console.log("\nCleaning up Phase 7.1 test fixtures...");
    await User.deleteMany({ email: { $regex: /^phase7_.*@test\.com$/ } });
    await mongoose.disconnect();
  }

  console.log("\n================================================================================");
  console.log(`Phase 7.1 Backend Results: ${results.passed} PASSED, ${results.failed} FAILED (Total: ${results.tests.length})`);
  console.log("================================================================================");

  if (results.failed > 0) process.exit(1);
}

runSuite().catch((err) => {
  console.error("Test execution failed:", err);
  process.exit(1);
});
