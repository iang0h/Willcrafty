import { buildWillDocument, validateWill } from "./willcrafty-core.mjs";

const checklist = [
  "Check every name, gift and percentage. Confirm how earlier wills, jointly held assets and nominations affect your plans.",
  "Ask a local lawyer to confirm the document, your eligibility and the signing rules where you live and own property.",
  "Choose independent witnesses who meet local requirements. Avoid beneficiaries and their spouses. Arrange any required notarisation.",
  "Print the complete reviewed document. Sign and date it together with your witnesses as local law requires. Keep this checklist separate.",
  "Store the signed original safely. Tell your executor where to find it and review your plans after major life changes.",
];

export function screening(person = {}) {
  if (person.jurisdiction !== "Malaysia") return "";
  if (person.route === "muslim") {
    return "This template does not cover Muslim estate planning. Consult a qualified Syariah lawyer in your state about wasiat and faraid before drafting.";
  }
  if (person.region && person.region !== "peninsula") {
    return "For Malaysia, this template is limited to Peninsular civil wills. Consult an estate lawyer familiar with your region and any applicable customary law.";
  }
  if (person.route && person.route !== "civil") {
    return "Ask a Malaysian estate lawyer which inheritance rules apply before drafting.";
  }
  return person.region && person.route ? "" : "Choose your Malaysian region and inheritance rules before continuing.";
}

export function validateDraft(will) {
  const result = validateWill(will);
  const message = screening(will?.testator);
  if (!message) return result;
  return {
    isValid: false,
    errors: [message, ...result.errors],
    issues: [{ step: 0, message }, ...result.issues],
  };
}

export function previewDraft(will) {
  return screening(will?.testator) || buildWillDocument(will);
}

function element(tag, text) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  return node;
}

function question(name, label, options) {
  const container = element("label", label);
  const select = element("select");
  select.name = "testator." + name;
  select.required = true;
  for (const [value, text] of options) select.add(new Option(text, value));
  container.append(select);
  return container;
}

export function initDocuments(form) {
  const panel = element("fieldset");
  panel.id = "localRules";
  const status = element("p");
  status.setAttribute("role", "status");
  panel.append(
    element("legend", "Planning in Malaysia"),
    question("region", "Where do you live?", [
      ["", "Choose a region"], ["peninsula", "Peninsular Malaysia"], ["sabah", "Sabah"],
      ["sarawak", "Sarawak"], ["labuan", "Labuan"], ["other", "Elsewhere or unsure"],
    ]),
    question("route", "Which rules apply to your estate?", [
      ["", "Choose an option"], ["civil", "Non-Muslim civil law"], ["muslim", "Muslim inheritance law"],
      ["unsure", "Customary law, other or unsure"],
    ]),
    status,
  );
  form.querySelector('[data-step="0"]').append(panel);
  const guide = element("details");
  guide.className = "sign-guide";
  const list = element("ol");
  for (const item of checklist) list.append(element("li", item));
  guide.append(element("summary", "Before you sign · 5 checks"), list,
    element("p", "For a PDF, choose Save as PDF in the print dialog. Turn off browser headers and footers."));
  form.querySelector(".review-actions").after(guide);
  syncDocuments(form);
}

export function syncDocuments(form) {
  const panel = form.querySelector("#localRules");
  const jurisdiction = form.elements.namedItem("testator.jurisdiction").value;
  panel.hidden = panel.disabled = jurisdiction !== "Malaysia";
  const [region, route] = panel.querySelectorAll("select");
  if (panel.hidden) region.value = route.value = "";
  const message = screening({ jurisdiction, region: region.value, route: route.value });
  panel.querySelector("p").textContent = message || "Check local requirements before signing. If you own property elsewhere, seek cross-border advice.";
  form.querySelector(".sign-guide").hidden = Boolean(message);
}

export function printableSections(will) {
  if (!validateDraft(will).isValid) return null;
  const text = buildWillDocument(will);
  const split = text.lastIndexOf("\n8. Signing\n");
  if (split < 0) throw new Error("Missing signing section");
  const [title, ...body] = text.slice(0, split).split("\n");
  const [, declaration, prepared] = text.slice(split + 1).split("\n").filter(Boolean);
  return { title, body, declaration, prepared, checklist };
}

export function printDraft(will) {
  const sections = printableSections(will);
  if (!sections) return;
  const paper = document.querySelector("#printDocument");
  paper.replaceChildren(element("small", "WILLCRAFTY   /   PRIVATE DRAFT"), element("h1", sections.title));
  for (const line of sections.body) {
    if (line) paper.append(element(/^[1-7]\. (Declaration|Executor Appointment|Beneficiaries and Distributions|Assets and Specific Gifts|Guardianship Wishes|Personal Wishes|Legal Disclaimer)$/.test(line) ? "h2" : "p", line));
  }
  const signing = element("section");
  signing.append(element("small", sections.prepared), element("h2", "8. Signing"),
    element("p", sections.declaration));
  for (const name of ["Will maker", "Witness 1", "Witness 2"]) {
    const block = element("article");
    block.append(element("h3", name), element("div", "Full name"),
      element("div", name === "Will maker" ? "Place of signing" : "Address"),
      element("div", "Signature and date"));
    signing.append(block);
  }
  const guide = element("section");
  guide.append(element("small", "SEPARATE GUIDE   /   NOT PART OF THE WILL"),
    element("h2", "Signing checklist"));
  for (const item of sections.checklist) guide.append(element("p", "☐  " + item));
  paper.append(signing, guide);
  window.addEventListener("afterprint", () => paper.replaceChildren(), { once: true });
  window.print();
}
