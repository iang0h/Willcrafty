const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const topics = ["Billing","Cloud saves","Professional review","Family planning"];
function envelope(text) {
  if (typeof text !== "string" || text.length > 2000000) return false;
  try {
    const value = JSON.parse(text);
    return value.v === 1 && Object.keys(value).length === 4 &&
      ["iv","salt","data"].every(k => typeof value[k] === "string" &&
        /^[A-Za-z0-9+/]+={0,2}$/.test(value[k])) &&
      value.iv.length === 16 && value.salt.length === 24 && value.data.length >= 24;
  } catch { return false; }
}
module.exports = async function account(req,res) {
  res.setHeader("Cache-Control","private, no-store");
  const send = (code, obj={}) => res.status(code).json(obj);
  const {SUPABASE_URL:url,SUPABASE_ANON_KEY:anon,SUPABASE_SERVICE_ROLE_KEY:service,
    WILLCRAFTY_ORIGIN:origin,ADMIN_USER_IDS=""} = process.env;
  const enabled = !!(url && anon && service && origin);
  if (req.method === "GET") return send(200,{enabled});
  if (!enabled || req.method !== "POST" || req.headers.origin !== origin ||
    !req.headers["content-type"]?.startsWith("application/json")) return send(403);
  const {action,id,email,code,challenge,verifier,ciphertext,consent,topic} = req.body || {};
  async function call(path,method="GET",body,key=service,token=key) {
    const r = await fetch(url + path,{method, headers:{apikey:key,Authorization:"Bearer "+token,
      "Content-Type":"application/json"},body:JSON.stringify(body),signal:AbortSignal.timeout(9000)});
    if (!r.ok) throw new Error(r.status === 401 ? "expired" : "unavailable");
    const data = await r.text();
    return data ? JSON.parse(data) : {};
  }
  const auth = (path,data) => call("/auth/v1/"+path,"POST",data,anon);
  try {
    if (action === "oauth") {
      if (!["google","apple"].includes(id) || !/^[\w-]{43}$/.test(challenge)) return send(400);
      const query = new URLSearchParams({provider:id,redirect_to:origin+"/",
        code_challenge:challenge,code_challenge_method:"s256"});
      return send(200,{url:url+"/auth/v1/authorize?"+query});
    }
    if (action === "request" || action === "email") {
      if (typeof email !== "string" || !/^[^@\s]+@[^@\s]+$/.test(email) || email.length>254) return send(400);
      if (action === "request") {
        await auth("otp",{email,create_user:true});
        return send(200);
      }
      if (!/^\d{6,10}$/.test(code)) return send(400);
      const session = await auth("verify",{email,token:code,type:"email"});
      return send(200,{token:session.access_token});
    }
    if (action === "exchange") {
      if (!/^[\w-]{43}$/.test(verifier) || typeof code !== "string") return send(400);
      const session = await auth("token?grant_type=pkce",{auth_code:code,code_verifier:verifier});
      return send(200,{token:session.access_token});
    }
    const bearer = req.headers.authorization?.match(/^Bearer (\S+)$/)?.[1];
    if (!bearer) return send(401);
    const user = await call("/auth/v1/user","GET",undefined,anon,bearer);
    if (!uuid.test(user.id) || !user.email || !user.email_confirmed_at) return send(401);
    const owner = user.id;
    const admin = ADMIN_USER_IDS.split(",").map(s=>s.trim()).includes(owner);
    const versions = "/rest/v1/wc_versions";
    const tickets = "/rest/v1/wc_enquiries";
    const owned = "?owner=eq."+owner;
    const time = "&order=created_at.desc&limit=50";
    const billing = process.env.VAULT_BILLING === "enabled";
    async function stripe(path,params,idempotency) {
      const headers = {Authorization:"Bearer "+process.env.STRIPE_SECRET_KEY};
      if (idempotency) headers["Idempotency-Key"] = idempotency;
      const response = await fetch("https://api.stripe.com/v1/"+path,{
        method:params?"POST":"GET",headers,body:params?new URLSearchParams(params):undefined,
        signal:AbortSignal.timeout(8000)
      });
      if (!response.ok) throw Error("Stripe unavailable");
      return response.json();
    }
    async function membership() {
      const [record] = await call("/rest/v1/wc_customers"+owned+"&select=customer");
      if (!record) return {};
      const customer = record.customer;
      const {data} = await stripe("subscriptions?customer="+encodeURIComponent(customer)+"&status=all&limit=100");
      const sub = data.find(s => s.metadata?.wc_owner===owner &&
        !["canceled","incomplete_expired"].includes(s.status));
      return {customer,active:sub?.status==="active",exists:!!sub,ending:!!sub?.cancel_at_period_end};
    }
    if (billing && action==="subscribe") {
      const state=await membership();
      if (state.exists) return send(409);
      let customer=state.customer;
      if (!customer) {
        customer=(await stripe("customers",{email:user.email,"metadata[wc_owner]":owner},"wc-customer-"+owner)).id;
        await call("/rest/v1/wc_customers","POST",{owner,customer});
      }
      const session=await stripe("checkout/sessions",{
        mode:"subscription",customer,success_url:origin+"/#create",cancel_url:origin+"/#pricing",
        "subscription_data[metadata][wc_owner]":owner,
        "line_items[0][quantity]":"1","line_items[0][price_data][currency]":"myr",
        "line_items[0][price_data][unit_amount]":"4900",
        "line_items[0][price_data][recurring][interval]":"year",
        "line_items[0][price_data][product_data][name]":"WillCrafty Vault"
      },"wc-vault-"+owner+"-"+Math.floor(Date.now()/1800000));
      return send(200,{url:session.url});
    }
    if (billing && action==="portal") {
      const {customer}=await membership();
      if (!customer) return send(404);
      const portal=await stripe("billing_portal/sessions",{customer,return_url:origin+"/#create"});
      return send(200,{url:portal.url});
    }
    if (action === "logout") {
      await call("/auth/v1/logout?scope=local","POST",{},anon,bearer);
      return send(200);
    }
    if (action === "list") {
      const rows = await call(versions+owned+"&select=id,created_at"+time);
      const state=billing ? await membership() : {};
      return send(200,{email:user.email,admin,rows,billing,active:!!state.active,exists:!!state.exists,ending:!!state.ending});
    }
    if (action === "save" && consent === true && envelope(ciphertext)) {
      if (billing && !(await membership()).active) return send(402);
      await call(versions,"POST",{owner,ciphertext});
      return send(201);
    }
    if (action === "erase") {
      await call(versions+owned,"DELETE");
      return send(200);
    }
    if (action === "deleteAccount" && consent === true) {
      if (billing) { const state=await membership(); if(state.exists && !state.ending) return send(409); }
      await call("/auth/v1/admin/users/"+owner,"DELETE");
      return send(200);
    }
    if (action === "enquire" && topics.includes(topic)) {
      await call(tickets,"POST",{owner,email:user.email,topic});
      return send(201);
    }
    if (action === "admin" && admin) {
      const requests = await call(tickets+"?select=id,email,topic,closed,created_at&order=closed.asc,created_at.desc&limit=50");
      const customers = await call("/auth/v1/admin/users?page=1&per_page=50");
      const orders = await call("/rest/v1/willcrafty_orders?select=plan_id,email,amount,created_at,live"+time).catch(()=>null);
      return send(200,{requests,orders,people:customers.users.map(u=>({email:u.email,created_at:u.created_at}))});
    }
    if (!uuid.test(id)) return send(400);
    if (action === "close" && admin) {
      await call(tickets+"?id=eq."+id,"PATCH",{closed:true});
      return send(200);
    }
    const one = versions+owned+"&id=eq."+id;
    if (action === "remove") {
      await call(one,"DELETE");
      return send(200);
    }
    if (action === "load") {
      const [row] = await call(one+"&select=ciphertext");
      return row ? send(200,row) : send(404);
    }
    return send(403);
  } catch(e) {
    if(e.message==="expired") return send(401);
    await require("../lib/monitor.js")("accounts");
    return send(502);
  }
};
