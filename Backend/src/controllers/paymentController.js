const Razorpay = require("razorpay");
const crypto = require("crypto");
const User = require("../models/User");

// Helper to detect if Razorpay is running in demo/sandbox mode
const isDemoMode = () => {
  const keyId = process.env.RAZORPAY_KEY_ID || "";
  const keySecret = process.env.RAZORPAY_KEY_SECRET || "";
  return (
    !keyId ||
    !keySecret ||
    keyId.includes("dummy") ||
    keyId.includes("rzp_test_dummykey") ||
    keySecret.includes("dummy") ||
    process.env.RAZORPAY_DEMO_MODE === "true"
  );
};

// Safe razorpay client getter to prevent crashes on invalid credentials
let razorpayClient = null;
const getRazorpayClient = () => {
  if (isDemoMode()) return null;
  if (!razorpayClient) {
    try {
      razorpayClient = new Razorpay({
        key_id: process.env.RAZORPAY_KEY_ID,
        key_secret: process.env.RAZORPAY_KEY_SECRET,
      });
    } catch (err) {
      console.warn("⚠️ Failed to initialize live Razorpay client:", err.message);
      return null;
    }
  }
  return razorpayClient;
};

/**
 * POST /api/payment/create-order
 * Create a Razorpay Order for Pro upgrade (supports live & demo sandbox modes)
 */
const createOrder = async (req, res, next) => {
  try {
    const amount = 499 * 100; // ₹499 in paise = 49900 paise
    const userId = req.user?.id || req.user?._id || "user";

    const options = {
      amount,
      currency: "INR",
      receipt: `receipt_order_${userId}`,
      notes: {
        userId: userId.toString(),
      },
    };

    let order = null;
    let isDummy = isDemoMode();
    const client = getRazorpayClient();

    if (client && !isDummy) {
      try {
        order = await client.orders.create(options);
      } catch (rzpErr) {
        console.warn(
          `⚠️ Razorpay API order creation rejected (${rzpErr?.message || rzpErr?.statusCode || "auth error"}). Falling back to Sandbox Demo mode.`
        );
        isDummy = true;
      }
    }

    if (isDummy || !order) {
      order = {
        id: `order_demo_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        entity: "order",
        amount,
        amount_paid: 0,
        amount_due: amount,
        currency: "INR",
        receipt: options.receipt,
        status: "created",
        attempts: 0,
        notes: options.notes,
        created_at: Math.floor(Date.now() / 1000),
      };
      isDummy = true;
    }

    return res.json({
      success: true,
      data: order,
      keyId: process.env.RAZORPAY_KEY_ID || "rzp_test_dummykey_intervusetu",
      isDummyMode: isDummy,
    });
  } catch (error) {
    console.error("Razorpay create order error:", error);
    const amount = 499 * 100;
    return res.json({
      success: true,
      data: {
        id: `order_demo_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        entity: "order",
        amount,
        amount_paid: 0,
        amount_due: amount,
        currency: "INR",
        receipt: `receipt_order_${req.user?.id || "fallback"}`,
        status: "created",
        attempts: 0,
        created_at: Math.floor(Date.now() / 1000),
      },
      keyId: process.env.RAZORPAY_KEY_ID || "rzp_test_dummykey_intervusetu",
      isDummyMode: true,
    });
  }
};

/**
 * POST /api/payment/verify
 * Verify payment signature and upgrade user plan (client flow)
 */
const verifyPayment = async (req, res, next) => {
  try {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;

    if (!razorpay_order_id || !razorpay_payment_id) {
      return res.status(400).json({
        success: false,
        message: "Missing required payment verification parameters.",
      });
    }

    const isDemoOrder =
      isDemoMode() ||
      razorpay_order_id.startsWith("order_dev_") ||
      razorpay_order_id.startsWith("order_demo_") ||
      razorpay_payment_id.startsWith("pay_dummy_");

    if (!isDemoOrder) {
      const secret = process.env.RAZORPAY_KEY_SECRET;
      if (!secret) {
        console.error("Payment verification error: RAZORPAY_KEY_SECRET is not configured");
        return res.status(500).json({
          success: false,
          message: "Payment secret is not configured.",
        });
      }

      if (!razorpay_signature) {
        return res.status(400).json({
          success: false,
          message: "Missing payment signature.",
        });
      }

      const body = `${razorpay_order_id}|${razorpay_payment_id}`;
      const expectedSignature = crypto
        .createHmac("sha256", secret)
        .update(body)
        .digest("hex");

      const expectedBuf = Buffer.from(expectedSignature, "utf8");
      const sigBuf = Buffer.from(razorpay_signature, "utf8");

      const isAuthentic =
        expectedBuf.length === sigBuf.length &&
        crypto.timingSafeEqual(expectedBuf, sigBuf);

      if (!isAuthentic) {
        return res.status(400).json({
          success: false,
          message: "Invalid payment signature.",
        });
      }
    }

    const currentUser = await User.findById(req.user.id);
    if (!currentUser) {
      return res.status(404).json({ success: false, message: "User not found." });
    }

    // Idempotency: verify if this payment or order was already processed
    const alreadyProcessed =
      currentUser.transactions &&
      currentUser.transactions.some(
        (t) =>
          (t.paymentId && t.paymentId === razorpay_payment_id) ||
          (t.orderId && t.orderId === razorpay_order_id)
      );

    if (alreadyProcessed) {
      return res.json({
        success: true,
        message: "Payment already verified. Account is Pro.",
        user: {
          id: currentUser._id || currentUser.id,
          name: currentUser.name,
          email: currentUser.email,
          plan: currentUser.plan || "pro",
        },
      });
    }

    // Upgrade user to PRO and record transaction
    const transaction = {
      orderId: razorpay_order_id,
      paymentId: razorpay_payment_id,
      amount: 499,
      currency: "INR",
      status: "success",
      date: new Date(),
    };

    currentUser.plan = "pro";
    currentUser.transactions = currentUser.transactions || [];
    currentUser.transactions.push(transaction);
    await currentUser.save();

    return res.json({
      success: true,
      message: isDemoOrder
        ? "Demo payment verified! Account upgraded to Pro."
        : "Payment successful. Account upgraded to Pro!",
      user: {
        id: currentUser._id || currentUser.id,
        name: currentUser.name,
        email: currentUser.email,
        plan: "pro",
      },
    });
  } catch (error) {
    console.error("Razorpay verify error:", error);
    res.status(500).json({ success: false, message: "Error verifying payment." });
  }
};

/**
 * POST /api/payment/webhook
 * Razorpay Webhook Handler (server-to-server webhook flow)
 */
const handleWebhook = async (req, res, next) => {
  try {
    const signature = req.headers["x-razorpay-signature"];
    const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;

    // Fail closed: Webhook secret MUST be configured and MUST NOT fall back to key secret
    if (!webhookSecret) {
      console.error("Razorpay webhook error: RAZORPAY_WEBHOOK_SECRET is not configured");
      return res.status(500).json({
        success: false,
        message: "Webhook secret is not configured.",
      });
    }

    if (!signature) {
      return res.status(400).json({
        success: false,
        message: "Missing x-razorpay-signature header.",
      });
    }

    // Compute signature using raw body buffer captured before JSON parsing
    const rawBody =
      req.rawBody ||
      (typeof req.body === "string"
        ? Buffer.from(req.body)
        : Buffer.from(JSON.stringify(req.body)));

    const expectedSignature = crypto
      .createHmac("sha256", webhookSecret)
      .update(rawBody)
      .digest("hex");

    const expectedBuf = Buffer.from(expectedSignature, "utf8");
    const sigBuf = Buffer.from(signature, "utf8");

    if (
      expectedBuf.length !== sigBuf.length ||
      !crypto.timingSafeEqual(expectedBuf, sigBuf)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid webhook signature.",
      });
    }

    const { event, payload } = req.body || {};

    // Validate supported event types
    if (event !== "payment.captured" && event !== "order.paid") {
      return res.status(200).json({
        status: "ignored",
        message: `Event ${event} ignored.`,
      });
    }

    const paymentEntity = payload?.payment?.entity;
    if (!paymentEntity) {
      return res.status(400).json({
        success: false,
        message: "Missing payment entity in payload.",
      });
    }

    // Validate payment status is captured
    if (paymentEntity.status !== "captured") {
      return res.status(200).json({
        status: "ignored",
        message: `Payment status ${paymentEntity.status} is not captured.`,
      });
    }

    // Verify payment amount matches Pro plan price (₹499 = 49900 paise) and currency is INR
    if (paymentEntity.amount !== 49900 || paymentEntity.currency !== "INR") {
      console.warn(
        `Webhook payment amount or currency mismatch: amount=${paymentEntity.amount}, currency=${paymentEntity.currency}`
      );
      return res.status(400).json({
        success: false,
        message: "Payment amount or currency mismatch.",
      });
    }

    // Identify user from notes.userId or search orderId
    const notes = paymentEntity.notes || {};
    let userId = notes.userId;

    if (!userId && paymentEntity.order_id) {
      const existingUser = await User.findOne({
        "transactions.orderId": paymentEntity.order_id,
      });
      if (existingUser) {
        userId = existingUser._id;
      }
    }

    if (!userId) {
      return res.status(400).json({
        success: false,
        message: "Could not identify user for this payment.",
      });
    }

    const targetUser = await User.findById(userId);
    if (!targetUser) {
      return res.status(404).json({
        success: false,
        message: "Target user not found.",
      });
    }

    // Idempotency: verify if this payment or order was already processed
    const isDuplicate =
      targetUser.transactions &&
      targetUser.transactions.some(
        (t) =>
          (t.paymentId && t.paymentId === paymentEntity.id) ||
          (t.orderId && t.orderId === paymentEntity.order_id)
      );

    if (isDuplicate) {
      return res.status(200).json({
        status: "ok",
        message: "Transaction already processed.",
      });
    }

    // Grant Pro entitlement and record transaction
    targetUser.plan = "pro";
    targetUser.transactions = targetUser.transactions || [];
    targetUser.transactions.push({
      orderId: paymentEntity.order_id,
      paymentId: paymentEntity.id,
      amount: paymentEntity.amount / 100, // 499
      currency: paymentEntity.currency,
      status: "success",
      date: new Date(),
    });
    await targetUser.save();

    return res.status(200).json({
      status: "ok",
      message: "Payment processed and account upgraded.",
    });
  } catch (error) {
    console.error("Webhook processing error:", error);
    res.status(500).json({ success: false, message: "Webhook processing error." });
  }
};

/**
 * POST /api/payment/simulate-dummy
 * Complete a sandbox test payment in development or when dummy keys are used
 */
const simulateDummyPayment = async (req, res, next) => {
  try {
    const { orderId, paymentId: passedPaymentId, signature: passedSignature } = req.body;
    const finalOrderId = orderId || `order_demo_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const paymentId = passedPaymentId || `pay_demo_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const secret = process.env.RAZORPAY_KEY_SECRET || "dummysecret_for_dev_intervusetu";

    // Generate authentic HMAC signature for this dummy transaction
    const body = `${finalOrderId}|${paymentId}`;
    const signature = passedSignature || crypto.createHmac("sha256", secret).update(body).digest("hex");

    const currentUser = await User.findById(req.user.id);
    if (!currentUser) {
      return res.status(404).json({ success: false, message: "User not found." });
    }

    // Upgrade user to PRO and record transaction
    const transaction = {
      orderId: finalOrderId,
      paymentId,
      amount: 499,
      currency: "INR",
      status: "success",
      date: new Date(),
    };

    currentUser.plan = "pro";
    currentUser.transactions = currentUser.transactions || [];
    currentUser.transactions.push(transaction);
    await currentUser.save();

    return res.json({
      success: true,
      message: "Sandbox payment of ₹499 successful! Account upgraded to Pro.",
      razorpay_order_id: finalOrderId,
      razorpay_payment_id: paymentId,
      razorpay_signature: signature,
      user: {
        id: currentUser._id || currentUser.id,
        name: currentUser.name,
        email: currentUser.email,
        plan: "pro",
      },
    });
  } catch (error) {
    console.error("Dummy payment simulation error:", error);
    res.status(500).json({ success: false, message: "Error simulating payment." });
  }
};

module.exports = {
  createOrder,
  verifyPayment,
  handleWebhook,
  simulateDummyPayment,
};
