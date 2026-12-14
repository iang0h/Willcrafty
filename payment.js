import { getPlanById, formatPrice } from "./monetization-core.mjs";

const params = new URLSearchParams(location.hash.slice(1));
if (params.has("checkout")) showReturn(params);

function showReturn(params) {
  const dialog = document.createElement("dialog");
  dialog.className = "notify-dialog";
  dialog.setAttribute("aria-labelledby", "orderTitle");
  dialog.innerHTML = `<form method="dialog">
    <h3 id="orderTitle">Checking payment…</h3>
    <p aria-live="polite"></p>
    <div class="dialog-actions"><button class="button secondary">Close</button></div>
  </form>`;
  document.body.append(dialog);
  const title = dialog.querySelector("h3");
  const message = dialog.querySelector("p");
  const actions = dialog.querySelector(".dialog-actions");
  let packUrl;
  dialog.addEventListener("close", () => {
    if (packUrl) URL.revokeObjectURL(packUrl);
    history.replaceState(null, "", location.pathname + location.search + "#pricing");
    dialog.remove();
    document.getElementById("pricing")?.scrollIntoView();
  });
  dialog.showModal();
  if (params.get("checkout") === "cancelled") {
    title.textContent = "Checkout cancelled";
    message.textContent = "You can return to the plans or continue drafting for free.";
    return;
  }
  const retry = document.createElement("button");
  retry.className = "button primary";
  retry.type = "button";
  retry.textContent = "Check again";
  retry.addEventListener("click", verify);
  actions.prepend(retry);
  verify();

  async function verify() {
    retry.disabled = true;
    message.textContent = "Waiting for confirmation from Stripe…";
    try {
      const response = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: params.get("session_id") }),
        signal: AbortSignal.timeout(12000),
      });
      const order = await response.json();
      if (!dialog.open) return;
      if (!response.ok || !order.paid) throw new Error();
      const plan = getPlanById(order.planId);
      title.textContent = order.test ? "Test payment · No charge" : "Payment confirmed";
      message.textContent = plan.name + " · " + formatPrice(plan) + " · Reference " + order.reference;
      message.style.overflowWrap = "anywhere";
      retry.remove();
      if (order.pack) {
        message.append(" — Save this printable companion before closing. Export your will separately in the builder.");
        const download = document.createElement("a");
        download.className = "button primary";
        download.download = "WillCrafty-Plus.html";
        packUrl = URL.createObjectURL(new Blob([order.pack], { type: "text/html;charset=utf-8" }));
        download.href = packUrl;
        download.textContent = "Download signing pack";
        actions.prepend(download);
      } else {
        message.append(" — Keep your reference. Contact hello@willcrafty.com to coordinate your intake. Do not email your will.");
      }
      if (!order.test) {
        const contact = document.createElement("a");
        contact.className = "button secondary";
        contact.href = "mailto:hello@willcrafty.com?subject=" + encodeURIComponent(plan.name + " · " + order.reference);
        contact.textContent = "Contact WillCrafty";
        actions.prepend(contact);
      }
    } catch {
      title.textContent = "Payment unconfirmed";
      message.textContent = "Please check again before paying again. If charged, keep your receipt and contact hello@willcrafty.com.";
      retry.disabled = false;
    }
  }
}
