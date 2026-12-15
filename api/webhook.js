const { createHmac, timingSafeEqual } = require("node:crypto");
const { getCheckoutPlan, orderStore, sendJson } = require("./checkout.js");

function signed(raw, header, secret) {
  const parts = String(header).split(",").map(value => value.trim().split("="));
  const stamp = parts.find(([k]) => k === "t")?.[1];
  if (!/^\d+$/.test(stamp) || Math.abs(Date.now() / 1000 - Number(stamp)) > 300) return false;
  const expected = createHmac("sha256", secret).update(stamp + ".").update(raw).digest();
  return parts.some(([version, hash]) => version === "v1" && /^[a-f0-9]{64}$/i.test(hash) &&
    timingSafeEqual(expected, Buffer.from(hash, "hex")));
}

async function deliver(order, plan) {
  const { RESEND_API_KEY, RESEND_FROM, SITE_URL } = process.env;
  if (!RESEND_API_KEY || !RESEND_FROM || !SITE_URL) throw new Error("delivery_unavailable");
  const url = new URL(SITE_URL);
  if (url.protocol !== "https:") throw new Error("https_required");
  // Keep the recovery credential in a fragment, away from request logs.
  const recovery = url.origin + "/#checkout=success&session_id=" + order.session_id;
  const receipt = [
    "Payment received for " + plan.name,
    "MYR " + (order.amount / 100).toFixed(2) + " · " + order.created_at.slice(0, 10) + " UTC",
    "Payment reference " + order.payment_id,
    "",
    "Download your signing companion and receipt here.",
    recovery,
    "",
    "Keep this personal link private. It does not contain your will.",
    "For help, contact hello@willcrafty.com with the payment reference only.",
  ].join("\n");
  const result = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + RESEND_API_KEY,
      "Content-Type": "application/json",
      "Idempotency-Key": "willcrafty/" + order.payment_id,
    },
    body: JSON.stringify({ from: RESEND_FROM, to: [order.email], subject: "Your WillCrafty Plus receipt and download", text: receipt }),
    signal: AbortSignal.timeout(7000),
  });
  if (!result.ok) throw new Error("mail_failed");
}

async function webhook(req, res) {
  if (req.method !== "POST") return sendJson(res, 405, { error: "method_not_allowed" });
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) return sendJson(res, 503, { error: "webhook_unavailable" });
  let event;
  try {
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += Buffer.byteLength(chunk);
      if (size > 1048576) return sendJson(res, 413, { error: "too_large" });
      chunks.push(Buffer.from(chunk));
    }
    const raw = Buffer.concat(chunks);
    if (!signed(raw, req.headers["stripe-signature"], secret)) {
      return sendJson(res, 400, { error: "invalid_signature" });
    }
    event = JSON.parse(raw.toString("utf8"));
  } catch {
    return sendJson(res, 400, { error: "invalid_event" });
  }
  const session = event?.data?.object;
  const plan = getCheckoutPlan(session?.metadata?.planId);
  if (!["checkout.session.completed", "checkout.session.async_payment_succeeded"].includes(event?.type) ||
      plan?.id !== "plus" || session.metadata.planName !== plan.name ||
      session.metadata.product !== "willcrafty" || session.payment_status !== "paid" ||
      session.status !== "complete" || session.mode !== "payment" || session.currency !== "myr" ||
      session.amount_total !== plan.amount) {
    return sendJson(res, 200, { ignored: true });
  }
  const email = (session.customer_details?.email || session.customer_email || "").trim().toLowerCase();
  if (!email || !/^pi_[A-Za-z0-9]+$/.test(session.payment_intent) ||
      !/^cs_(test|live)_[A-Za-z0-9]+$/.test(session.id)) {
    return sendJson(res, 400, { error: "missing_order_details" });
  }
  try {
    const order = {
      session_id: session.id, payment_id: session.payment_intent, email,
      amount: plan.amount, plan_id: plan.id, live: session.livemode,
      created_at: new Date(event.created * 1000).toISOString(),
    };
    await orderStore("?on_conflict=payment_id", "POST", order);
    if (order.live) {
      const filter = "?payment_id=eq." + order.payment_id;
      const [stored] = await orderStore(filter);
      if (!stored.emailed_at) {
        await deliver(stored, plan);
        await orderStore(filter, "PATCH", { emailed_at: new Date().toISOString() });
      }
    }
    return sendJson(res, 200, { received: true });
  } catch {
    // Stripe retries transient failures. The database key and Resend key deduplicate.
    await require("../lib/monitor.js")("fulfilment");
    return sendJson(res, 503, { error: "fulfilment_pending" });
  }
}

module.exports = webhook;
module.exports.config = { api: { bodyParser: false } };
