import { sealDraft, unlockDraft } from "./willcrafty-draft-storage.mjs";

export async function initAccounts({readWill,restoreWill,getStep,beforeRestore,markSaved}) {
  const controls=document.querySelectorAll("[data-account]");
  controls.forEach(el=>el.hidden=true);
  try {
    const config=await fetch("/api/account",{cache:"no-store"});
    if (!config.ok || !(await config.json()).enabled) return;
  } catch {return;}
  const channel=typeof BroadcastChannel==="function" ? new BroadcastChannel("willcrafty-login") : null;
  const code=new URLSearchParams(location.search).get("code");
  if (code && channel) {
    history.replaceState(null,"",location.pathname);
    channel.postMessage(code);
    const note=document.createElement("p");
    note.textContent="Return to the tab where you started signing in. You may close this tab.";
    document.body.prepend(note);
    return;
  }
  const panel=document.createElement("dialog");
  panel.className="notify-dialog accounts";
  panel.setAttribute("aria-label","WillCrafty account");
  panel.innerHTML=`
    <button type="button" class="dialog-close" aria-label="Close">×</button>
    <h2>My account</h2>
    <p role="status"></p>
    <section id="login">
      <p>Sign in to store encrypted copies and find your purchases. An account is optional. Your email is used for sign-in and support.</p>
      <div class="providers"><button>Google</button><button>Apple</button></div>
      <label>Email address<input type="email" required autocomplete="email"></label>
      <button id="sendCode">Send a sign-in code</button>
      <label>Code from your email<input inputmode="numeric" autocomplete="one-time-code"></label>
      <button id="confirmCode">Sign in</button>
    </section>
    <section id="library" hidden>
      <strong id="address"></strong> <button id="logout">Sign out</button>
      <h3>Cloud copies</h3><div id="membership"></div>
      <p>Versions are saved manually. Keep your passphrase safe. Email sign-in cannot recover it.</p>
      <label>Cloud passphrase<input type="password" autocomplete="off" placeholder="At least 12 characters"></label>
      <label>Repeat to save<input type="password" autocomplete="off"></label>
      <label class="agree"><input type="checkbox">I agree to store this encrypted draft and its save date with WillCrafty via Supabase until I delete it.</label>
      <button id="saveCloud">Save new version</button>
      <div id="versions"></div>
      <button id="purge">Delete all cloud versions</button>
      <h3>Purchases</h3><div id="orderHistory"></div>
      <h3>Ask for support</h3>
      <label>Topic<select><option>Billing</option><option>Cloud saves</option><option>Professional review</option><option>Family planning</option></select></label>
      <button id="support">Share email and topic with support</button>
      <button id="dashboard" hidden>Admin dashboard</button>
      <div id="reports"></div>
      <details><summary>Delete account</summary><p>This deletes cloud versions, support requests and login. Billing records and local files remain.</p><button id="deleteUser">Permanently delete account</button></details>
    </section>`;
  document.body.append(panel);
  const find=s=>panel.querySelector(s);
  const status=find('[role="status"]');
  const [email,otp,pass,repeat,consent]=panel.querySelectorAll("input");
  let token="",verifier="",busy=false;
  function clear() {
    token=verifier=pass.value=repeat.value=otp.value=email.value="";
    consent.checked=false;
    for (const id of ["address","reports","versions","orderHistory"]) find("#"+id).replaceChildren();
    find("#login").hidden=false;
    find("#library").hidden=true;
    document.dispatchEvent(new CustomEvent("willcrafty:account",{detail:{token}}));
  }
  async function api(action,data={}) {
    const headers={"Content-Type":"application/json"};
    if (token) headers.Authorization="Bearer "+token;
    const response=await fetch("/api/account",{method:"POST",headers,body:JSON.stringify({action,...data})});
    if (response.status===401) clear();
    if (!response.ok) throw Error();
    return response.json();
  }
  async function run(task) {
    if (busy) return;
    busy=true;
    status.textContent="Working…";
    try {status.textContent=await task() || "";}
    catch {status.textContent="Couldn’t complete that action. Check your details and sign in again if needed.";}
    finally {busy=false;if(status.textContent && panel.open) status.scrollIntoView({block:"nearest"});}
  }
  const on=(selector,task)=>find(selector).onclick=()=>run(task);
  const add=(parent,tag,text,task)=>{
    const el=document.createElement(tag);
    el.textContent=text;
    if (task) el.onclick=()=>run(task);
    parent.append(el);
    return el;
  };
  const date=row=>new Date(row.created_at).toLocaleString();
  async function list() {
    const data=await api("list");
    find("#address").textContent=data.email;
    find("#login").hidden=true;
    find("#library").hidden=false;
    find("#dashboard").hidden=!data.admin;
    const membership=find("#membership");
    membership.replaceChildren();
    find("#saveCloud").disabled=data.billing && !data.active;
    if (data.billing) {
      add(membership,"p","Vault · RM49 per year, automatically renewed until cancelled. " +
        (data.ending ? "Cancellation scheduled." : data.active ? "Active." : "Existing copies can still be opened and deleted.") +
        " Cancel renewal before deleting your account. Stripe checkout displays Fourtype.com.");
      add(membership,"button",data.exists?"Manage billing":"Subscribe to Vault",async()=>{
        const {url}=await api(data.exists?"portal":"subscribe");
        if(!["https://checkout.stripe.com","https://billing.stripe.com"].includes(new URL(url).origin)) throw Error();
        const link=add(membership,"a","Continue to Stripe ↗");
        link.href=url;link.target="_blank";link.rel="noopener";
        return "Open Stripe, then return here and refresh membership.";
      });
      add(membership,"button","Refresh membership",list);
    }
    const versions=find("#versions");
    versions.textContent=data.rows.length ? "Latest versions" : "No cloud versions yet.";
    for (const row of data.rows) {
      const item=add(versions,"div",date(row));
      const id=row.id;
      add(item,"button","Open",async()=>{
        if (!confirm("Replace the current form and turn off local autosave? Save your current work first.")) return;
        const {ciphertext}=await api("load",{id});
        const draft=await unlockDraft(ciphertext,pass.value);
        if (!panel.open || !token) return;
        beforeRestore?.();
        restoreWill(draft.will,draft.step);
        panel.close();
      });
      add(item,"button","Delete",async()=>{
        if(confirm("Delete this cloud version permanently?")) {await api("remove",{id});await list();}
      });
    }
    document.dispatchEvent(new CustomEvent("willcrafty:account",{detail:{token}}));
  }
  async function login(method,body) {
    const session=await api(method,body);
    if (!session.token) throw Error();
    token=session.token;
    otp.value=verifier="";
    await list();
  }
  controls.forEach(el=>{
    el.hidden=false;
    el.onclick=()=>{panel.showModal();if(token)run(list);};
  });
  find(".dialog-close").onclick=()=>panel.close();
  panel.onclose=()=>{otp.value=pass.value=repeat.value="";consent.checked=false;status.textContent="";};
  on("#sendCode",async()=>{
    if(!email.reportValidity())return;
    await api("request",{email:email.value.trim()});
    return "Check your email for a sign-in code.";
  });
  on("#confirmCode",()=>login("email",{email:email.value.trim(),code:otp.value.trim()}));
  const encode=bytes=>btoa(String.fromCharCode(...bytes)).replaceAll("+","-").replaceAll("/","_").replaceAll("=","");
  if (!channel) find(".providers").hidden=true;
  else channel.onmessage=e=>{
    if (verifier && typeof e.data==="string") run(()=>login("exchange",{code:e.data,verifier}));
  };
  for (const button of panel.querySelectorAll(".providers button")) {
    button.onclick=()=>run(async()=>{
      const popup=window.open("about:blank","_blank");
      if (!popup) return "Allow pop-ups or sign in by email.";
      popup.opener=null;
      try {
        verifier=encode(crypto.getRandomValues(new Uint8Array(32)));
        const challenge=encode(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(verifier))));
        const data=await api("oauth",{id:button.textContent.toLowerCase(),challenge});
        popup.location.replace(data.url);
        return "Finish signing in in the new tab.";
      } catch(e) {popup.close();throw e;}
    });
  }
  on("#logout",async()=>{try{await api("logout");}finally{clear();}});
  on("#saveCloud",async()=>{
    if (!consent.checked || pass.value.trim().length<12 || pass.value!==repeat.value) return "Confirm your passphrase and cloud storage consent.";
    const snapshot=readWill();
    const ciphertext=await sealDraft({will:snapshot,step:getStep()},pass.value);
    await api("save",{consent:true,ciphertext});
    if(JSON.stringify(snapshot)===JSON.stringify(readWill())) markSaved?.();
    pass.value=repeat.value="";
    consent.checked=false;
    await list();
    return "Encrypted version saved.";
  });
  on("#purge",async()=>{
    if (confirm("Permanently delete all cloud versions?")) {await api("erase");await list();}
  });
  on("#deleteUser",async()=>{
    if (confirm("Permanently delete your account, cloud versions and requests?")) {
      await api("deleteAccount",{consent:true});clear();return "Account deleted.";
    }
  });
  on("#support",async()=>{await api("enquire",{topic:find("select").value});return "Request recorded.";});
  async function dashboard(){
    const data=await api("admin");
    const target=find("#reports");
    target.replaceChildren();
    add(target,"h3","Support queue");
    for (const row of data.requests) {
      const item=add(target,"p",row.email+" · "+row.topic+" · "+date(row));
      if (!row.closed) add(item,"button","Resolve",async()=>{await api("close",{id:row.id});await dashboard();});
      else add(item,"strong"," · Closed");
    }
    add(target,"h3","Orders");
    if (!data.orders) add(target,"p","Order records unavailable.");
    for (const row of data.orders||[]) add(target,"p",row.email+" · "+row.plan_id+" · RM"+(row.amount/100).toFixed(2)+" · "+date(row)+(row.live?"":" · Test"));
    add(target,"h3","Customers");
    for (const row of data.people) add(target,"p",row.email+" · "+date(row));
  }
  on("#dashboard",dashboard);
}
