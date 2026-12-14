import {
  buildWillDocument,
  createNotificationDraft,
  generateFileName,
  toWordHtml,
  validateWill,
} from "./willcrafty-core.mjs";
import {
  getOnboardingScene,
  getOnboardingTimeline,
} from "./onboarding-core.mjs";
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
  renderSceneDots,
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
const printDocument = document.querySelector("#printDocument");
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
const onboarding = {
  index: 0,
  paused: reduced,
  timer: null,
  secondsPerScene: 4,
};

let currentStep = 0;
let selectedPlan = getPlanById("free");

const repeaterConfig = {
  beneficiaries: {
    label: "Beneficiary",
    rows: [
      ["fullName", "Full legal name", "Jon Tan", "text"],
      ["relationship", "Relationship", "Spouse", "text"],
      ["email", "Email for notification", "jon@example.com", "email"],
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

renderRepeaters(starterWill);
renderPricing();
bindEvents();
showStep(0);
updateComputedPanels();
initOnboarding();
initVault({readWill, getStep: () => currentStep, restoreWill(will, step) {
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
}});
form.addEventListener("submit", event => event.preventDefault());

function bindEvents() {
  document.querySelector(".nav-toggle").addEventListener("click", () => {
    document.body.classList.toggle("nav-open");
  });

  document.querySelectorAll(".main-nav a").forEach((link) => {
    link.addEventListener("click", () => document.body.classList.remove("nav-open"));
  });

  form.addEventListener("input", event => { if (!notificationList.contains(event.target)) updateComputedPanels(); });
  form.addEventListener("change", event => { if (!notificationList.contains(event.target)) updateComputedPanels(); });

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
    showStep(Math.min(steps.length - 1, currentStep + 1));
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

  document.querySelector("#onboardingReplay").addEventListener("click", () => {
    onboarding.paused = false;
    document.querySelector("#onboardingToggle").textContent = "Pause";
    showOnboardingScene(0);
    scheduleOnboarding();
  });

  document.querySelector("#onboardingToggle").addEventListener("click", () => {
    onboarding.paused = !onboarding.paused;
    document.querySelector("#onboardingToggle").textContent = onboarding.paused ? "Play" : "Pause";
    if (onboarding.paused) clearTimeout(onboarding.timer);
    else scheduleOnboarding();
  });

  document.querySelector("#sceneDots").addEventListener("click", (event) => {
    const dot = event.target.closest("[data-scene-index]");
    if (!dot) return;
    showOnboardingScene(Number(dot.dataset.sceneIndex));
    scheduleOnboarding();
  });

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

function initOnboarding() {
  if (reduced) document.querySelector("#onboardingToggle").textContent = "Play";
  const dots = document.querySelector("#sceneDots");
  const timeline = getOnboardingTimeline(onboarding.secondsPerScene);
  renderSceneDots(document, dots, timeline.scenes);

  showOnboardingScene(0);
  scheduleOnboarding();
}

function showOnboardingScene(index) {
  onboarding.index = index;
  const scene = getOnboardingScene(index);
  const stage = document.querySelector(".onboarding-stage");
  const visual = document.querySelector("#motionVisual");

  document.querySelector("#sceneKicker").textContent = scene.eyebrow;
  document.querySelector("#sceneTitle").textContent = scene.title;
  document.querySelector("#sceneCopy").textContent = scene.copy;
  document.querySelector("#sceneMetric").textContent = scene.metric;
  stage.dataset.scene = scene.id;
  visual.style.setProperty("--scene-accent", scene.accent);

  document.querySelectorAll("[data-scene-index]").forEach((dot, dotIndex) => {
    dot.classList.toggle("active", dotIndex === index % document.querySelectorAll("[data-scene-index]").length);
  });


}

function scheduleOnboarding() {
  clearTimeout(onboarding.timer);
  if (onboarding.paused) return;

  onboarding.timer = setTimeout(() => {
    showOnboardingScene(onboarding.index + 1);
    scheduleOnboarding();
  }, onboarding.secondsPerScene * 1000);
}

function showStep(nextStep) {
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
  will[type].push({ ...repeaterConfig[type].empty });
  renderRepeaters(will);
  updateComputedPanels();
}

function removeRepeaterRow(type, index) {
  const will = readWill();
  if (type === "beneficiaries") acknowledged.clear();
  will[type].splice(index, 1);
  renderRepeaters(will);
  updateComputedPanels();
}

function renderRepeaters(will) {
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

function updateComputedPanels() {
  const will = readWill();
  const result = validateWill(will);
  const documentText = buildWillDocument(will);

  const allocated = will.beneficiaries.reduce((total,b) => total + Math.round(Number(b.share)*100),0)/100;
  document.querySelector("#allocation").textContent = "Allocated " + allocated + "% of 100%";
  preview.textContent = documentText;
  renderValidation(result);
  renderPlanRecommendation(will);
  renderNotifications(will);
  updateCompletion(will, result);
}

function renderValidation(result) {
  renderValidationPanel(document, validationPanel, result);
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

  printDocument.textContent = buildWillDocument(will);
  window.print();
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
