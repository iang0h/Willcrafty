import { initDocuments, syncDocuments, validateDraft as validateWill, previewDraft as buildWillDocument, printDraft } from "./documents.js";
import { initPlanner } from "./planner.js";
import {

  equalShares,
  numericShare,
  createNotificationDraft,
  generateFileName,
  toWordHtml,

} from "./willcrafty-core.mjs";
import {
  createPlanLeadDraft,
  formatPrice,
  getPlanById,
  getRecommendedPlan,
  pricingPlans,
} from "./monetization-core.mjs";
import {
  getAnsweredAgentAnswerState,
  getPendingAgentAnswerState,
  getSetupAgentAnswerState,
  renderAgentAnswer,
} from "./agent-ui-core.mjs";
import {
  renderNotificationList,
  renderPricingGrid,
  renderPlanRecommendation as renderPlanRecommendationPanel,
  renderRepeaterCards,
  renderValidationPanel,
} from "./willcrafty-ui-core.mjs";

import { initVault } from "./vault.js";
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const form = document.querySelector("#willForm");
const steps = [...document.querySelectorAll(".form-step")];
const stepButtons = [...document.querySelectorAll("[data-step-target]")];
const completionScore = document.querySelector("#completionScore");
const ringFill = document.querySelector(".ring-fill");
const preview = document.querySelector("#willPreview");
const validationPanel = document.querySelector("#validationPanel");
const notificationList = document.querySelector("#notificationList");

const notifyDialog = document.querySelector("#notifyDialog");
const notifyTo = document.querySelector("#notifyTo");
const notifySubject = document.querySelector("#notifySubject");
const notifyBody = document.querySelector("#notifyBody");
const mailtoLink = document.querySelector("#mailtoLink");
const planDialog = document.querySelector("#planDialog");
const planDialogTitle = document.querySelector("#planDialogTitle");
const planDialogSummary = document.querySelector("#planDialogSummary");
const planLeadName = document.querySelector("#planLeadName");
const planLeadEmail = document.querySelector("#planLeadEmail");
const planLeadNotes = document.querySelector("#planLeadNotes");
const planMailtoLink = document.querySelector("#planMailtoLink");
const planCheckoutButton = document.querySelector("#planCheckoutButton");
const planCheckoutStatus = document.querySelector("#planCheckoutStatus");
const agentForm = document.querySelector("#agentForm");
const agentQuestion = document.querySelector("#agentQuestion");
const agentSubmit = document.querySelector("#agentSubmit");
const agentStatus = document.querySelector("#agentStatus");
const agentAnswer = document.querySelector("#agentAnswer");
const acknowledged = new Set();
let currentStep = 0;
let vault;
const stepAlert = document.querySelector(".step-alert");
const divide = document.querySelector("#divide");
const rounding = document.querySelector("#rounding");
let selectedPlan = getPlanById("free");

const repeaterConfig = {
  beneficiaries: {
    label: "Beneficiary",
    rows: [
      ["fullName", "Full legal name", "Jon Tan", "text"],
      ["relationship", "Relationship", "Spouse", "text"],
      ["email", "Notification email (optional)", "jon@example.com", "email"],
      ["share", "Estate share (%)", "60", "number"],
    ],
    empty: { fullName: "", relationship: "", email: "", share: "" },
  },
  assets: {
    label: "Asset",
    rows: [
      ["name", "Asset or gift", "Primary residence", "text"],
      ["description", "Description", "Apartment and household contents", "text"],
      ["recipient", "Recipient", "Jon Tan", "text"],
      ["share", "Share (%)", "100", "number"],
    ],
    empty: { name: "", description: "", recipient: "", share: "100" },
  },
  guardians: {
    label: "Guardian",
    rows: [
      ["fullName", "Full legal name", "Sofia Lee", "text"],
      ["relationship", "Relationship", "Aunt", "text"],
      ["note", "Care note", "Preferred guardian for minor children.", "text"],
    ],
    empty: { fullName: "", relationship: "", note: "" },
  },
};

const starterWill = {
  beneficiaries: [
    { fullName: "", relationship: "", email: "", share: "" },
  ],
  assets: [
    { name: "", description: "", recipient: "", share: "100" },
  ],
  guardians: [],
};

initDocuments(form);
const planner = initPlanner({readWill, onChange: () => vault?.changed()});
const pair = document.querySelector("#pair");
const slider = pair.querySelector("input");
function showPair() {
  const [a,b] = readWill().beneficiaries;
  document.querySelector("#pairValues").textContent =
    (a?.fullName || "First") + " " + slider.value + "% · " + (b?.fullName || "Second") + " " + (100 - slider.value) + "%";
}
slider.addEventListener("input", showPair);
pair.querySelector("button").onclick = () => {
  form.elements.namedItem("beneficiaries.0.share").value = slider.value;
  form.elements.namedItem("beneficiaries.1.share").value = 100 - slider.value;
  rounding.textContent = "";
  acknowledged.clear();
  updateComputedPanels(true);
};
renderRepeaters(starterWill);
renderPricing();
bindEvents();
showStep(0);
updateComputedPanels();
const split = document.querySelector("#split");
function updateSample() {
  const share = split.value + "%";
  split.setAttribute("aria-valuetext", share);
  document.querySelector(".sample").style.setProperty("--split", share);
  document.querySelector("#percent").textContent = share;
  document.querySelector("#alex").textContent = share;
  document.querySelector("#jamie").textContent = (100 - split.value) + "%";
}
split.addEventListener("input", updateSample);
updateSample();
function restoreWill(will, step) {
  planner.restore(will.planning?.tools || {});
  printClear();

  form.reset();
  acknowledged.clear();
  renderRepeaters(will);
  for (const key of ["testator","executor"]) {
    for (const [field,value] of Object.entries(will[key])) {
      const input = form.elements.namedItem(key + "." + field);
      if (input) input.value = value;
    }
  }
  form.elements.wishes.value = will.wishes;
  location.hash = "create";
  showStep(step);
}
function printClear() {
  document.querySelector("#printDocument").replaceChildren();
  notifyBody.value = "";
  notifyTo.textContent = notifySubject.textContent = "";
  mailtoLink.removeAttribute("href");
}
const getStep = () => currentStep;
vault = initVault({readWill, getStep, restoreWill});
document.querySelectorAll("[data-tools]").forEach(button => button.onclick = () => {
  location.hash = "create";
  planner.open();
});
document.querySelectorAll("[data-policy]").forEach(button => button.onclick = () => document.querySelector("#policy").showModal());
document.querySelector("#newDraft").onclick = () => {
  if (!confirm("Clear this form and planning notes? Unsaved edits will be lost. Saved drafts remain available under Resume draft.")) return;
  vault.reset();
  restoreWill({...starterWill, testator:{}, executor:{}, wishes:""}, 0);
};
import("./accounts.js").then(({initAccounts}) => initAccounts({
  readWill, getStep, restoreWill, markSaved: () => vault.markSaved(), beforeRestore: () => vault.reset()
})).catch(() => { document.querySelector("[data-account]").hidden = true; });
form.addEventListener("submit", event => event.preventDefault());

function bindEvents() {
  const toggle = document.querySelector(".nav-toggle");
  function menu(open) {
    document.body.classList.toggle("nav-open", open);
    toggle.setAttribute("aria-expanded", String(open));
  }
  menu(false);
  toggle.addEventListener("click", () => menu(!document.body.classList.contains("nav-open")));
  document.querySelectorAll(".main-nav a, .main-nav button, .brand, .resume").forEach(link => {
    link.addEventListener("click", () => menu(false));
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && document.body.classList.contains("nav-open")) {
      menu(false);
      toggle.focus();
    }
  });
  matchMedia("(max-width: 920px)").addEventListener("change", () => menu(false));

  form.addEventListener("input", event => {
    if (event.target === slider || notificationList.contains(event.target)) return;
    if (event.target.name.startsWith("beneficiaries.")) {
      rounding.textContent = "";
      acknowledged.clear();
    }
    updateComputedPanels(true);
  });
  divide.addEventListener("click", () => {
    const fields = [...document.querySelectorAll('#beneficiaries input[name$=".share"]')];
    const values = equalShares(fields.length);
    if (!values.length) return;
    if (fields.some((field,i) => field.value && Number(field.value) !== Number(values[i])) &&
        !confirm("Replace your current percentages with an equal split?")) return;
    acknowledged.clear();
    fields.forEach((field,i) => field.value = values[i]);
    const extra = 10000 % fields.length;
    rounding.textContent = extra === 1
      ? "The first person gets an extra 0.01 percentage point to make 100%."
      : extra ? "The first " + extra + " people each get an extra 0.01 percentage point to make 100%." : "";
    updateComputedPanels(true);
  });
  form.addEventListener("change", event => { if (event.target !== slider && !notificationList.contains(event.target)) updateComputedPanels(); });

  document.querySelector("#prevStep").addEventListener("click", () => {
    showStep(Math.max(0, currentStep - 1));
  });

  document.querySelector("#nextStep").addEventListener("click", () => {
    if (currentStep === steps.length - 1) {
      document.querySelector("#downloadPdf").focus();
      return;
    }
    const invalid = steps[currentStep].querySelector(":invalid");
    if (invalid) { invalid.reportValidity(); return; }
    const issues = validateWill(readWill()).issues.filter(issue => issue.step === currentStep);
    if (issues.length) {
      stepAlert.hidden = false;
      stepAlert.textContent = issues.map(issue => issue.message).join(" ");
      stepAlert.focus();
      return;
    }
    showStep(currentStep + 1);
  });

  stepButtons.forEach((button) => {
    button.addEventListener("click", () => showStep(Number(button.dataset.stepTarget)));
  });

  document.querySelector("#addBeneficiary").addEventListener("click", () => addRepeaterRow("beneficiaries"));
  document.querySelector("#addAsset").addEventListener("click", () => addRepeaterRow("assets"));
  document.querySelector("#addGuardian").addEventListener("click", () => addRepeaterRow("guardians"));

  document.querySelector("#downloadText").addEventListener("click", () => downloadWill("txt"));
  document.querySelector("#downloadWord").addEventListener("click", () => downloadWill("doc"));
  document.querySelector("#downloadPdf").addEventListener("click", printWill);

  document.querySelector("#pricingGrid").addEventListener("click", (event) => {
    const button = event.target.closest("[data-plan-id]");
    if (!button) return;
    openPlanDialog(button.dataset.planId);
  });

  document.querySelector("#planRecommendation").addEventListener("click", (event) => {
    const button = event.target.closest("[data-plan-id]");
    if (!button) return;
    openPlanDialog(button.dataset.planId);
  });

  [planLeadName, planLeadEmail, planLeadNotes].forEach((field) => {
    field.addEventListener("input", updatePlanMailto);
  });

  planCheckoutButton.addEventListener("click", requestPlanCheckout);
  agentForm.addEventListener("submit", requestAgentAnswer);

  notificationList.addEventListener("click", (event) => {
    const button = event.target.closest("[data-notify-index]");
    if (!button) return;

    const index = Number(button.dataset.notifyIndex);
    const will = readWill();
    const beneficiary = will.beneficiaries.filter(b => b.fullName || b.email)[index];
    const draft = createNotificationDraft(will, beneficiary);
    openNotificationDraft(draft);
  });

  notificationList.addEventListener("change", (event) => {
    const checkbox = event.target.closest("[data-ack-index]");
    if (!checkbox) return;

    if (checkbox.checked) acknowledged.add(checkbox.dataset.ackIndex);
    else acknowledged.delete(checkbox.dataset.ackIndex);
  });
}

function renderPricing() {
  renderPricingGrid(document, document.querySelector("#pricingGrid"), pricingPlans, formatPrice);
}

function showStep(nextStep) {
  stepAlert.hidden = true;
  currentStep = nextStep;

  steps.forEach((step, index) => {
    step.classList.toggle("active", index === currentStep);
  });

  stepButtons.forEach((button, index) => {
    button.classList.toggle("active", index === currentStep);
  });

  document.querySelector("#prevStep").disabled = currentStep === 0;
  document.querySelector("#nextStep").hidden = currentStep === steps.length - 1;

  if (!reduced) steps[currentStep].animate([{opacity:0, transform:"translateY(8px)"},{opacity:1,transform:"none"}], {duration:210});
  if (location.hash === "#create") document.querySelector("#create").scrollIntoView();
  stepButtons.forEach((button, i) => button.setAttribute("aria-current", i === currentStep ? "step" : "false"));
  updateComputedPanels();
}

function addRepeaterRow(type) {
  const will = readWill();
  if (will[type].length >= 500) return;
  will[type].push({ ...repeaterConfig[type].empty });
  renderRepeaters(will);
  updateComputedPanels(true);
}

function removeRepeaterRow(type, index) {
  const will = readWill();
  const row = will[type][index];
  if (Object.keys(row).some(key => row[key] && row[key] !== repeaterConfig[type].empty[key])
      && !confirm("Remove this entry and its details?")) return;
  if (type === "beneficiaries") acknowledged.clear();
  will[type].splice(index, 1);
  renderRepeaters(will);
  updateComputedPanels(true);
}

function renderRepeaters(will) {
  rounding.textContent = "";
  for (const type of Object.keys(repeaterConfig)) {
    const container = document.querySelector(`#${type}`);
    const rows = will[type] || [];
    const config = repeaterConfig[type];

    renderRepeaterCards(document, container, type, rows, config);

    container.querySelectorAll("[data-remove-row]").forEach((button) => {
      button.addEventListener("click", () => {
        removeRepeaterRow(type, Number(button.dataset.removeRow));
      });
    });
  }
}

function readWill() {
  const data = new FormData(form);
  const will = {
    testator: {},
    executor: {},
    beneficiaries: [],
    assets: [],
    guardians: [],
    planning: { tools: planner.read() },
    wishes: data.get("wishes") || "",
  };

  for (const [name, value] of data.entries()) {
    const parts = name.split(".");
    if (parts.length === 2) {
      will[parts[0]][parts[1]] = value;
    }

    if (parts.length === 3) {
      const [collection, index, key] = parts;
      will[collection][Number(index)] ||= {};
      will[collection][Number(index)][key] = value;
    }
  }

  return will;
}

function updateComputedPanels(edited = false) {
  syncDocuments(form);
  const will = readWill();
  const result = validateWill(will);
  const documentText = buildWillDocument(will);

  if (edited) vault?.changed();
  const shares = will.beneficiaries.map(b => Math.round(Number(b.share) * 100));
  const allocated = shares.reduce((a,b) => a + b, 0);
  const invalid = will.beneficiaries.some(b => b.share.trim() && !numericShare(b.share));
  const remainder = Math.abs(10000 - allocated) / 100;
  divide.disabled = shares.length === 0;
  pair.hidden = shares.length !== 2;
  if (!pair.hidden) {
    slider.value = shares[0] > 0 && shares[0] < 10000 ? Math.round(shares[0]/100) : 50;
    showPair();
  }
  document.querySelector("#allocation").textContent = invalid ? "Check your percentages"
    : allocated === 10000 ? "100% allocated" : (allocated / 100) + "% allocated · " + remainder + (allocated > 10000 ? "% over" : "% left");
  const bar = document.querySelector(".allocation-bar");
  bar.classList.toggle("excess", invalid || allocated > 10000);
  bar.replaceChildren(...(invalid ? [] : shares.map(value => {
    const piece = document.createElement("i");
    piece.style.width = (value / 100) + "%";
    return piece;
  })));
  if (!stepAlert.hidden) {
    stepAlert.textContent = result.issues.filter(i => i.step === currentStep).map(i => i.message).join(" ");
    stepAlert.hidden = !stepAlert.textContent;
  }
  if (currentStep === 5) renderOverview(will, result);
  preview.textContent = documentText;
  renderValidation(result);
  renderPlanRecommendation(will);
  renderNotifications(will);
  updateCompletion(will, result);
}

function renderOverview(will, result) {
  const summaries = [
    [will.testator.fullName, will.testator.jurisdiction].filter(Boolean).join(" · "),
    will.executor.fullName,
    will.beneficiaries.filter(b => b.fullName).map(b => b.fullName + "  " + b.share + "%").join(" · "),
    will.assets.filter(a => a.name).map(a => a.name + " → " + a.recipient).join(" · "),
    [...will.guardians.map(g => g.fullName), will.wishes ? "Personal wishes included" : ""].filter(Boolean).join(" · ")
  ];
  document.querySelector("#overview").replaceChildren(...summaries.map((summary, index) => {
    const row = document.createElement("button");
    row.type = "button";
    const title = document.createElement("strong");
    title.textContent = stepButtons[index].textContent;
    const detail = document.createElement("span");
    const issue = result.issues.find(i => i.step === index);
    detail.textContent = issue ? result.issues.filter(i => i.step === index).map(i => i.message).join(" ") : summary || "None added";
    const action = document.createElement("b");
    action.textContent = issue ? "Fix →" : "Edit";
    row.classList.toggle("incomplete", !!issue);
    row.append(title, detail, action);
    row.onclick = () => {
      showStep(index);
      if (issue) {
        stepAlert.textContent = issue.message;
        stepAlert.hidden = false;
      }
      steps[index].querySelector("input, textarea, button")?.focus({preventScroll:true});
    };
    return row;
  }));
  document.querySelectorAll(".review-actions button").forEach(button => button.disabled = !result.isValid);
}

function renderValidation(result) {
  if (result.isValid) {
    renderValidationPanel(document, validationPanel, result);
    return;
  }
  const notice = document.createElement("p");
  notice.className = "step-alert";
  const count = new Set(result.issues.map(issue => issue.step)).size;
  notice.textContent = count === 1 ? "One section needs attention before download." :
    count + " sections need attention before download. Select Fix to review each one.";
  validationPanel.replaceChildren(notice);
}

function renderPlanRecommendation(will) {
  const recommendation = getRecommendedPlan({
    hasSpouseWill: will.beneficiaries.some((beneficiary) => /spouse|wife|husband|partner/i.test(beneficiary.relationship || "")),
    beneficiaries: will.beneficiaries.filter((beneficiary) => beneficiary.fullName).length,
    hasMinorChildren:
      will.guardians.some((guardian) => guardian.fullName) ||
      /minor|child|children|guardian/i.test(will.wishes || ""),
    hasSpecificAssets: will.assets.some((asset) => asset.name),
  });

  renderPlanRecommendationPanel(document, document.querySelector("#planRecommendation"), {
    ...recommendation,
    priceLabel: formatPrice(recommendation),
  });
}

function renderNotifications(will) {
  const beneficiaries = will.beneficiaries.filter((beneficiary) => beneficiary.fullName || beneficiary.email);

  renderNotificationList(document, notificationList, beneficiaries, acknowledged);
}

function updateCompletion(will, validationResult) {
  const checks = [
    will.testator.fullName,
    will.testator.address,
    will.testator.dateOfBirth,
    will.testator.jurisdiction,
    will.executor.fullName,
    will.executor.relationship,
    will.beneficiaries.some(b => b.fullName),
    will.beneficiaries.some(b => Number(b.share) > 0),
    validationResult.isValid,
  ];

  const percent = validationResult.isValid ? 100 : Math.round((checks.filter(Boolean).length / checks.length) * 100);
  completionScore.textContent = `${percent}%`;
  ringFill.style.strokeDashoffset = String(302 - 302 * (percent / 100));
}

function downloadWill(format) {
  const will = readWill();
  const result = validateWill(will);
  if (!result.isValid) {
    showStep(5);
    return;
  }

  const documentText = buildWillDocument(will);
  const name = will.testator.fullName || "my-will";
  const blob =
    format === "doc"
      ? new Blob([toWordHtml(documentText)], { type: "application/msword" })
      : new Blob([documentText], { type: "text/plain;charset=utf-8" });
  const extension = format === "doc" ? "doc" : "txt";

  saveBlob(blob, generateFileName(name, extension));
}

function printWill() {
  const will = readWill();
  const result = validateWill(will);
  showStep(5);

  if (!result.isValid) return;

  printDraft(will);
}

function saveBlob(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function openNotificationDraft(draft) {
  notifyTo.textContent = `To: ${draft.to || "Add an email address first"}`;
  notifySubject.textContent = draft.subject;
  notifyBody.value = draft.body;
  mailtoLink.href = createMailto(draft);
  notifyDialog.showModal();
}

function openPlanDialog(planId) {
  if (planId === "free") { location.hash = "create"; return; }
  selectedPlan = getPlanById(planId);
  planDialogTitle.textContent = selectedPlan.name;
  planDialogSummary.textContent = `${formatPrice(selectedPlan)} ${selectedPlan.cadence} · ${selectedPlan.tagline}`;
  planLeadName.value = "";
  planLeadEmail.value = "";
  planLeadNotes.value = "";
  planCheckoutStatus.textContent = selectedPlan.id === "plus" ? "Stripe opens in a new tab and displays Fourtype.com as the merchant. Keep this tab open for your draft." : "Enquiry only. Confirm availability and fees by email before proceeding.";
  planCheckoutButton.hidden = selectedPlan.id !== "plus";
  planCheckoutButton.disabled = selectedPlan.id !== "plus";
  updatePlanMailto();
  planDialog.showModal();
}

function updatePlanMailto() {
  const draft = createPlanLeadDraft(selectedPlan, {
    fullName: planLeadName.value,
    email: planLeadEmail.value,
    notes: planLeadNotes.value,
  });
  planMailtoLink.href = draft.mailto;
}

async function requestPlanCheckout() {
  if (selectedPlan.id !== "plus" || !planLeadEmail.reportValidity()) return;
  const checkoutTab = window.open("about:blank", "_blank");
  if (checkoutTab) checkoutTab.opener = null;

  planCheckoutButton.disabled = true;
  planCheckoutStatus.textContent = "Creating secure Stripe checkout...";

  try {
    const response = await fetch("/api/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        planId: selectedPlan.id,
        email: planLeadEmail.value,
      }),
    });

    const payload = await response.json().catch(() => ({}));
    if (!response.ok || !payload.checkoutUrl) {
      throw new Error(payload.error || "checkout_failed");
    }

    if (new URL(payload.checkoutUrl).origin !== "https://checkout.stripe.com") throw new Error();
    const link = document.createElement("a");
    link.href = payload.checkoutUrl;
    link.target = "_blank";
    link.rel = "noopener";
    link.textContent = "Continue to Stripe in a new tab";
    planCheckoutStatus.replaceChildren(link);
    if (checkoutTab && !checkoutTab.closed) checkoutTab.location.replace(payload.checkoutUrl);
  } catch {
    checkoutTab?.close();
    planCheckoutStatus.textContent = "Checkout is not available here. Use the request email fallback and we will follow up.";
    planCheckoutButton.disabled = false;
  }
}

async function requestAgentAnswer(event) {
  event.preventDefault();

  const question = agentQuestion.value.trim();
  if (!question) {
    agentStatus.textContent = "Type a question first.";
    agentQuestion.focus();
    return;
  }

  agentSubmit.disabled = true;
  agentStatus.textContent = "Asking AI...";
  renderAgentAnswer(document, agentAnswer, getPendingAgentAnswerState());

  try {
    const response = await fetch("/api/agent", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question }),
    });

    const payload = await response.json().catch(() => ({}));
    if (!response.ok || !payload.answer) {
      throw new Error(payload.error || "agent_failed");
    }

    agentStatus.textContent = "Answered.";
    renderAgentAnswer(
      document,
      agentAnswer,
      getAnsweredAgentAnswerState({
        answer: payload.answer,
        routedVia: payload.routedVia,
      }),
    );
  } catch {
    agentStatus.textContent = "AI is not configured here yet.";
    renderAgentAnswer(document, agentAnswer, getSetupAgentAnswerState());
  } finally {
    agentSubmit.disabled = false;
  }
}

function createMailto(draft) {
  const query = new URLSearchParams({
    subject: draft.subject,
    body: draft.body,
  });
  return `mailto:${encodeURIComponent(draft.to || "")}?${query.toString()}`;
}
