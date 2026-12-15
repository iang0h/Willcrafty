import test from "node:test";
import assert from "node:assert/strict";
import account from "../api/account.js";
import { sealDraft } from "../willcrafty-draft-storage.mjs";
test("cloud routes scope versions to verified owner and require consent",async t=>{
 const owner="10000000-0000-0000-0000-000000000001";
 const origin="https://example.org";
 const env={...process.env};
 const calls=[];
 t.after(()=>{process.env=env});
 Object.assign(process.env,{SUPABASE_URL:origin,WILLCRAFTY_ORIGIN:origin,SUPABASE_ANON_KEY:"mock",SUPABASE_SERVICE_ROLE_KEY:"server"});
 t.mock.method(globalThis,"fetch",async (url,opts)=>{
  calls.push({url,opts});
  return Response.json(url.endsWith("/user")?{id:owner,email:"test@example.org",email_confirmed_at:"2026-01-01"}:[]);
 });
 const invoke=body=>account({method:"POST",body,headers:{origin,authorization:"Bearer example","content-type":"application/json"}},{setHeader(){},status(n){return {json:()=>n}}});
 const ciphertext=await sealDraft({step:0,will:{testator:{},executor:{},beneficiaries:[],assets:[],guardians:[],wishes:"private"}},"sample testing pass");
 assert.equal(await invoke({action:"save",ciphertext}),400);
 assert.equal(await invoke({action:"save",consent:true,ciphertext:"plaintext"}),400);
 assert.equal(await invoke({action:"save",ciphertext,consent:true,owner:"other"}),201);
 assert.deepEqual(JSON.parse(calls.at(-1).opts.body),{owner,ciphertext});
 assert.equal(await invoke({action:"remove",id:owner}),200);
 assert.ok(calls.at(-1).url.includes("owner=eq."+owner));
 assert.notEqual(await invoke({action:"admin"}),200);
});

test("Vault subscription checks verified ownership, recurring price and consent",async t=>{
  const owner="10000000-0000-0000-0000-000000000001";
  const origin="https://example.org";
  const env={...process.env};
  t.after(()=>{process.env=env});
  Object.assign(process.env,{VAULT_BILLING:"enabled",SUPABASE_URL:origin,WILLCRAFTY_ORIGIN:origin,SUPABASE_ANON_KEY:"mock",SUPABASE_SERVICE_ROLE_KEY:"server",STRIPE_SECRET_KEY:"test"});
  let status="canceled",checkout;
  t.mock.method(globalThis,"fetch",async(url,options)=>{
    if(url.endsWith("/user")) return Response.json({id:owner,email:"test@example.org",email_confirmed_at:"2026-01-01"});
    if(url.includes("wc_customers")) return Response.json([{customer:"cus_sample"}]);
    if(url.includes("subscriptions?")) return Response.json({data:[{metadata:{wc_owner:owner},status}]});
    if(url.includes("checkout/sessions")) checkout=options.body;
    return Response.json({});
  });
  const invoke=body=>account({method:"POST",body,headers:{origin,authorization:"Bearer example","content-type":"application/json"}},{setHeader(){},status(n){return {json:()=>n}}});
  const ciphertext=await sealDraft({step:0,will:{testator:{},executor:{},beneficiaries:[],assets:[],guardians:[],wishes:"private"}},"example testing pass");
  assert.equal(await invoke({action:"save",ciphertext,consent:true}),402);
  assert.equal(await invoke({action:"subscribe"}),200);
  assert.equal(checkout.get("line_items[0][price_data][unit_amount]"),"4900");
  assert.equal(checkout.get("line_items[0][price_data][recurring][interval]"),"year");
  assert.equal(checkout.get("subscription_data[metadata][wc_owner]"),owner);
  status="active";
  assert.equal(await invoke({action:"subscribe"}),409);
  assert.equal(await invoke({action:"save",ciphertext,consent:true}),201);
  assert.equal(await invoke({action:"deleteAccount",consent:true}),409);
});
