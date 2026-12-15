const CHECKOUT_PLANS = {
  plus: {
    id: "plus",
    name: "WillCrafty Plus",
    amount: 14900,
    description: "Execution pack with witness checklist, executor letter, and asset inventory worksheet.",
  },
  review: {
    id: "review",
    name: "Expert Review",
    amount: 49900,
    description: "Human review intake path with one revision cycle and signing risk checklist.",
  },
  family: {
    id: "family",
    name: "Family Pack",
    amount: 24900,
    description: "Two coordinated will drafts with family signing and asset planning support.",
  },
};

function getCheckoutPlan(planId) {
  const key = clean(planId);
  return Object.hasOwn(CHECKOUT_PLANS, key) ? CHECKOUT_PLANS[key] : null;
}

function buildCheckoutParams({ origin, plan, contact = {} }) {
  const params = new URLSearchParams();
  const safeOrigin = normalizeOrigin(origin);
  const customerEmail = clean(contact.email);

  params.set("mode", "payment");
  params.set("success_url", `${safeOrigin}/#checkout=success&session_id={CHECKOUT_SESSION_ID}`);
  params.set("cancel_url", `${safeOrigin}/#checkout=cancelled`);
  params.set("line_items[0][quantity]", "1");
  params.set("line_items[0][price_data][currency]", "myr");
  params.set("line_items[0][price_data][unit_amount]", String(plan.amount));
  params.set("line_items[0][price_data][product_data][name]", plan.name);
  params.set("line_items[0][price_data][product_data][description]", plan.description);
  params.set("metadata[product]", "willcrafty");
  params.set("metadata[planId]", plan.id);
  params.set("metadata[planName]", plan.name);

  if (isLikelyEmail(customerEmail)) params.set("customer_email", customerEmail);

  return params;
}

function isAllowedOrigin({ origin, host }) {
  if (!origin || !host) return true;

  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

async function checkoutHandler(req, res) {
  if (req.method !== "POST") {
    return sendJson(res, 405, { error: "method_not_allowed" });
  }

  if (!isAllowedOrigin({ origin: req.headers.origin, host: req.headers.host })) {
    return sendJson(res, 403, { error: "origin_not_allowed" });
  }

  const stripeSecretKey = process.env.STRIPE_SECRET_KEY;
  if (!stripeSecretKey) {
    return sendJson(res, 503, { error: "checkout_not_configured" });
  }

  let body;
  try {
    body = await readJsonBody(req);
  } catch {
    return sendJson(res, 400, { error: "invalid_json" });
  }

  if (body?.history === true) {
    return orderHistory(req, res);
  }

  if (body?.sessionId !== undefined) {
    return verifyCheckout(body.sessionId, stripeSecretKey, res);
  }

  const plan = getCheckoutPlan(body?.planId);
  if (!plan || plan.id !== "plus") {
    return sendJson(res, 400, { error: "invalid_plan" });
  }

  const origin = getRequestOrigin(req);
  const params = buildCheckoutParams({
    origin,
    plan,
    contact: {
      email: body.email,
    },
  });

  let stripeResponse;
  try {
    // Verify the merchant before sending any buyer details to Checkout.
    const account = await fetch("https://api.stripe.com/v1/account", {
      headers: { Authorization: `Bearer ${stripeSecretKey}` },
      signal: AbortSignal.timeout(5000),
    });
    const merchant = account.ok ? await account.json() : null;
    if (merchant?.id !== "acct_1UY5BFPvSdj9X9t0" || !merchant.charges_enabled ||
        (process.env.VERCEL_ENV === "production" && !/^(sk|rk)_live_/.test(stripeSecretKey))) {
      return sendJson(res, 503, { error: "checkout_not_configured" });
    }
    stripeResponse = await fetch("https://api.stripe.com/v1/checkout/sessions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${stripeSecretKey}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: params,
    });
  } catch {
    await require("../lib/monitor.js")("checkout");
    return sendJson(res, 502, { error: "stripe_unreachable" });
  }

  const stripePayload = await stripeResponse.json().catch(() => ({}));
  if (!stripeResponse.ok || !stripePayload.url) {
    await require("../lib/monitor.js")("checkout");
    return sendJson(res, 502, { error: "checkout_session_failed" });
  }

  return sendJson(res, 200, {
    mode: "stripe",
    planId: plan.id,
    checkoutSessionId: stripePayload.id,
    checkoutUrl: stripePayload.url,
  });
}

async function verifyCheckout(sessionId, key, res) {
  if (typeof sessionId !== "string" || !/^cs_(test|live)_[a-zA-Z0-9]{10,180}$/.test(sessionId)) {
    return sendJson(res, 400, { error: "invalid_session" });
  }
  try {
    const response = await fetch("https://api.stripe.com/v1/checkout/sessions/" + sessionId, {
      headers: { Authorization: "Bearer " + key },
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return sendJson(res, 502, { error: "verification_failed" });
    const session = await response.json();
    const plan = getCheckoutPlan(session.metadata?.planId);
    if (!plan || session.id !== sessionId || session.currency !== "myr" ||
        session.amount_total !== plan.amount || session.mode !== "payment" ||
        session.metadata.planName !== plan.name) {
      return sendJson(res, 400, { error: "order_mismatch" });
    }
    if (session.status !== "complete" || session.payment_status !== "paid") {
      return sendJson(res, 202, { paid: false });
    }
    return sendJson(res, 200, {
      paid: true,
      test: !session.livemode,
      planId: plan.id,
      reference: session.payment_intent,
      created: session.created,
      pack: plan.id === "plus" ? executionPack() : undefined,
    });
  } catch {
    return sendJson(res, 502, { error: "verification_failed" });
  }
}

function executionPack() {
  return `<!doctype html><html lang="en"><meta charset="utf-8">
<title>WillCrafty Plus | Signing companion</title>
<style>body{max-width:680px;margin:auto;padding:4vw;font:17px/1.7 system-ui;color:#163537}
h1,h2{font-family:Georgia;color:#08776d}h2{margin-top:2em}p{white-space:pre-line}
td,th{padding:10px;border:1px solid #8fbfb8;text-align:left}table{border-collapse:collapse;width:100%}
@media print{section{break-before:page}}</style>
<h1>WillCrafty Plus</h1>
<p>Signing companion · Keep these worksheets separate from your will.
Print your final will separately from the builder. Confirm local requirements with a qualified professional before signing.</p>
<h2>Witness checklist</h2>
<p>□ Check local rules on witness eligibility, number, presence and signatures.
□ Confirm names, shares, substitute beneficiaries and executor appointments.
□ Resolve edits before signing. Use a complete, numbered paper copy.
□ Arrange for independent witnesses with no interest in the estate.
□ Follow local signing rules and record the date and witness details.
□ Store the signed original securely and tell your executor where it is.</p>
<h2>Letter to my executor</h2>
<p>Dear ____________________,
I have named you as my executor. Please let me know if you are willing to act. My original will is held at ____________________________. My professional adviser is ______________________. Please seek advice on your duties before distributing any assets. This letter does not change my will.
With thanks, ____________________     Date ___________</p>
<section><h2>Asset inventory</h2>
<p>Record ownership and document locations. Avoid account passwords and access codes. Store privately and update after major changes.</p>
<table><tr><th>Asset or debt</th><th>Owner</th><th>Record location</th><th>Approx. value</th></tr>
${"<tr><td>&nbsp;</td><td></td><td></td><td></td></tr>".repeat(8)}</table>
<h2>Beneficiary messages</h2>
<p>Planning update · Dear __________, I have prepared an estate plan. If needed, please contact __________ for guidance. The signed will governs any gifts.
Executor update · Dear __________, I am writing about the estate of __________. Please contact me at __________ so we can arrange a private conversation about next steps.</p></section></html>`;
}

function getRequestOrigin(req) {
  if (req.headers.origin) return normalizeOrigin(req.headers.origin);

  const host = req.headers.host || "willcrafty.vercel.app";
  const proto = req.headers["x-forwarded-proto"] || "https";
  return normalizeOrigin(`${proto}://${host}`);
}

async function readJsonBody(req) {
  if (req.body && typeof req.body === "object") return req.body;
  if (typeof req.body === "string") return JSON.parse(req.body || "{}");

  const chunks = [];
  for await (const chunk of req) chunks.push(Buffer.from(chunk));
  const raw = Buffer.concat(chunks).toString("utf8");
  return raw ? JSON.parse(raw) : {};
}

function sendJson(res, statusCode, payload) {
  res.statusCode = statusCode;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(payload));
}

function normalizeOrigin(origin) {
  try {
    const url = new URL(origin);
    return url.origin;
  } catch {
    return "https://willcrafty.vercel.app";
  }
}

function clean(value) {
  return String(value ?? "").trim();
}


function isLikelyEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

checkoutHandler.CHECKOUT_PLANS = CHECKOUT_PLANS;
checkoutHandler.getCheckoutPlan = getCheckoutPlan;
checkoutHandler.buildCheckoutParams = buildCheckoutParams;
checkoutHandler.isAllowedOrigin = isAllowedOrigin;

module.exports = checkoutHandler;

async function orderStore(query, method = "GET", body) {
  const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY: key } = process.env;
  if (!SUPABASE_URL || !key) throw new Error("store_unavailable");
  const response = await fetch(new URL("/rest/v1/willcrafty_orders" + query, SUPABASE_URL), {
    method,
    headers: {
      apikey: key, Authorization: "Bearer " + key, "Content-Type": "application/json",
      Prefer: method === "POST" ? "resolution=ignore-duplicates,return=minimal" : "return=minimal",
    },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(6000),
  });
  if (!response.ok) throw new Error("store_error");
  if (method === "GET") return response.json();
}

async function orderHistory(req, res) {
  const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY: key } = process.env;
  if (!SUPABASE_URL || !key) return sendJson(res, 503, { error: "history_unavailable" });
  const authorization = req.headers.authorization || "";
  if (!/^Bearer [^\s]+$/.test(authorization)) return sendJson(res, 401, { error: "login_required" });
  try {
    const auth = await fetch(new URL("/auth/v1/user", SUPABASE_URL), {
      headers: { apikey: key, authorization }, signal: AbortSignal.timeout(5000),
    });
    const user = auth.ok && await auth.json();
    if (!user.email_confirmed_at || !user.email) return sendJson(res, 401, { error: "verify_email" });
    const filter = new URLSearchParams({
      email: "eq." + user.email.trim().toLowerCase(),
      select: "session_id,plan_id,amount,created_at,live",
      order: "created_at.desc", limit: "100",
    });
    const orders = await orderStore("?" + filter);
    return sendJson(res, 200, { orders });
  } catch {
    return sendJson(res, 503, { error: "history_unavailable" });
  }
}

module.exports.orderStore = orderStore;
module.exports.sendJson = sendJson;
