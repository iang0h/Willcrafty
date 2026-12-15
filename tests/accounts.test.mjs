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
