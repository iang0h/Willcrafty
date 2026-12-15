import test from "node:test";
import assert from "node:assert/strict";

const checkoutModule = await import("../api/checkout.js");
const checkout = checkoutModule.default;

test("getCheckoutPlan exposes paid monetization plans only", () => {
  assert.equal(checkout.getCheckoutPlan("free"), null);
  assert.equal(checkout.getCheckoutPlan("plus").amount, 14900);
  assert.equal(checkout.getCheckoutPlan("review").amount, 49900);
  assert.equal(checkout.getCheckoutPlan("family").amount, 24900);
});

test("buildCheckoutParams creates a MYR one-time Stripe Checkout payload", () => {
  const params = checkout.buildCheckoutParams({
    origin: "https://willcrafty.vercel.app",
    plan: checkout.getCheckoutPlan("review"),
    contact: {
      fullName: "Maya Tan",
      email: "maya@example.com",
      notes: "Need Sabah review.",
    },
  });

  assert.equal(params.get("mode"), "payment");
  assert.equal(params.get("currency"), null);
  assert.equal(params.get("line_items[0][price_data][currency]"), "myr");
  assert.equal(params.get("line_items[0][price_data][unit_amount]"), "49900");
  assert.equal(params.get("line_items[0][quantity]"), "1");
  assert.equal(params.get("customer_email"), "maya@example.com");
  assert.equal(params.get("metadata[planId]"), "review");
  assert.equal(params.get("success_url"), "https://willcrafty.vercel.app/#checkout=success&session_id={CHECKOUT_SESSION_ID}");
  assert.equal(params.get("cancel_url"), "https://willcrafty.vercel.app/#checkout=cancelled");
});

test("isAllowedOrigin rejects cross-origin checkout attempts", () => {
  assert.equal(
    checkout.isAllowedOrigin({
      origin: "https://willcrafty.vercel.app",
      host: "willcrafty.vercel.app",
    }),
    true,
  );
  assert.equal(
    checkout.isAllowedOrigin({
      origin: "https://evil.example",
      host: "willcrafty.vercel.app",
    }),
    false,
  );
});

test("checkout responses are marked no-store when Stripe is not configured", async () => {
  const req = {
    method: "POST",
    headers: {
      origin: "https://willcrafty.vercel.app",
      host: "willcrafty.vercel.app",
    },
    body: { planId: "plus" },
  };

  const response = createMockResponse();
  await checkout(req, response);

  assert.equal(response.statusCode, 503);
  assert.equal(response.headers["Content-Type"], "application/json; charset=utf-8");
  assert.equal(response.headers["Cache-Control"], "no-store");
  assert.deepEqual(response.json, { error: "checkout_not_configured" });
});

function createMockResponse() {
  return {
    headers: {},
    statusCode: 200,
    setHeader(name, value) {
      this.headers[name] = value;
    },
    end(body) {
      this.body = body;
      this.json = JSON.parse(body);
    },
  };
}

test("only a paid, matching Stripe session releases the signing companion", async (t) => {
  const old = process.env.STRIPE_SECRET_KEY;
  process.env.STRIPE_SECRET_KEY = "mock";
  t.after(() => {
    if (old === undefined) delete process.env.STRIPE_SECRET_KEY;
    else process.env.STRIPE_SECRET_KEY = old;
  });
  const session = {
    id: "cs_test_123456789012", mode: "payment", metadata: { planId: "plus", planName: "WillCrafty Plus" },
    payment_intent: "pi_123", currency: "myr", amount_total: 14900, status: "complete",
    payment_status: "unpaid", customer_email: "private@example.org",
  };
  t.mock.method(globalThis, "fetch", async () => Response.json(session));
  async function check() {
    const res = createMockResponse();
    await checkout({ method: "POST", headers: {}, body: { sessionId: session.id } }, res);
    return res;
  }
  assert.equal((await check()).statusCode, 202);
  session.payment_status = "paid";
  session.amount_total = 10;
  assert.equal((await check()).statusCode, 400);
  session.amount_total = 14900;
  const res = await check();
  assert.equal(res.json.paid, true);
  assert.match(res.json.pack, /Witness checklist/);
  assert.doesNotMatch(res.body, /private@example/);
});

import webhook from "../api/webhook.js";
import { Readable } from "node:stream";
import { createHmac } from "node:crypto";

test("Stripe webhook rejects invalid events, records purchases once and retries failed email", async (t) => {
  const original = process.env;
  process.env = { ...original, STRIPE_WEBHOOK_SECRET: "fixture", SUPABASE_URL: "https://example.test",
    SUPABASE_SERVICE_ROLE_KEY: "mock", SITE_URL: "https://shop.example", RESEND_API_KEY: "mock",
    RESEND_FROM: "shop@example.org", STRIPE_SECRET_KEY: "mock" };
  t.after(() => { process.env = original; });
  const now = Math.floor(Date.now() / 1000);
  const session = {
    id: "cs_live_123456789012", payment_intent: "pi_123", payment_status: "paid", status: "complete",
    customer_details: { email: "Maya@Example.com" }, amount_total: 14900, currency: "myr",
    mode: "payment", livemode: true, metadata: { planId: "plus", planName: "WillCrafty Plus", product: "willcrafty" },
  };
  let stored, sends = 0, verified = false, historyFilter;
  t.mock.method(globalThis, "fetch", async (url, opts) => {
    if (String(url).includes("resend.com")) {
      sends++;
      assert.match(JSON.parse(opts.body).text, /https:\/\/shop.example\/#checkout=success/);
      assert.equal(opts.headers["Idempotency-Key"], "willcrafty/pi_123");
      return Response.json({}, { status: sends === 1 ? 503 : 200 });
    }
    if (url.pathname.includes("/auth/")) return Response.json({ email: "Maya@example.com", email_confirmed_at: verified });
    if (opts.method === "POST") stored ??= JSON.parse(opts.body);
    if (opts.method === "PATCH") Object.assign(stored, JSON.parse(opts.body));
    if (url.searchParams.has("email")) historyFilter = url.searchParams.get("email");
    return Response.json([stored]);
  });
  async function post(time = now, key = "fixture") {
    const body = JSON.stringify({ type: "checkout.session.completed", created: now, data: { object: session } });
    const req = Readable.from([Buffer.from(body)]);
    req.method = "POST";
    const sig = createHmac("sha256", key).update(time + "." + body).digest("hex");
    req.headers = { "stripe-signature": "t=" + time + ",v1=" + sig };
    const response = createMockResponse();
    await webhook(req, response);
    return response.statusCode;
  }
  assert.equal(await post(now, "wrong"), 400);
  assert.equal(await post(now - 1000), 400);
  assert.equal(stored, undefined);
  assert.equal(await post(), 503);
  assert.equal(stored.email, "maya@example.com");
  assert.equal(await post(), 200);
  assert.ok(stored.emailed_at);
  assert.equal(await post(), 200);
  assert.equal(sends, 2);
  const req = { method: "POST", headers: { authorization: "Bearer fixture" }, body: { history: true, email: "wrong@example.com" } };
  const result = createMockResponse();
  await checkout(req, result);
  assert.equal(result.statusCode, 401);
  verified = true;
  await checkout(req, result);
  assert.equal(result.statusCode, 200);
  assert.equal(historyFilter, 'eq.maya@example.com');
});

test("Plus sends buyer details only to OnlineLah checkout", async t => {
  const previous = process.env.STRIPE_SECRET_KEY;
  process.env.STRIPE_SECRET_KEY = "mock";
  t.after(() => {
    if (previous === undefined) delete process.env.STRIPE_SECRET_KEY;
    else process.env.STRIPE_SECRET_KEY = previous;
  });
  let id = "other", sessions = 0;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (url === "https://api.stripe.com/v1/account") {
      assert.equal(options.body, undefined);
      return Response.json({ id, charges_enabled: true });
    }
    sessions++;
    assert.equal(options.body.toString().includes("unit_amount%5D=14900"), true);
    return Response.json({id:"cs_test_mock",url:"https://checkout.stripe.com/mock"});
  });
  const req = {method:"POST",headers:{host:"willcrafty.vercel.app"},body:{planId:"plus",email:"test@example.org"}};
  const res = createMockResponse();
  await checkout(req,res);
  assert.equal(res.statusCode,503);
  assert.equal(sessions,0);
  id = "acct_1UY5BFPvSdj9X9t0";
  await checkout(req,res);
  assert.equal(res.statusCode,200);
  assert.equal(sessions,1);
});
