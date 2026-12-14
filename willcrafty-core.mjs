const REQUIRED_TESTATOR_FIELDS = [
  ["fullName", "Enter your full legal name."],
  ["address", "Enter your current address."],
  ["dateOfBirth", "Enter your date of birth."],
  ["jurisdiction", "Choose a jurisdiction."],
];

const REQUIRED_EXECUTOR_FIELDS = [
  ["fullName", "Name an executor."],
  ["relationship", "Describe your executor's relationship to you."],
];

// Divide 10,000 hundredths of a percent, assigning any remainder in form order.
export function equalShares(count) {
  if (!Number.isInteger(count) || count < 1 || count > 500) return [];
  const base = Math.floor(10000 / count);
  const remainder = 10000 % count;
  return Array.from({ length: count }, (_, index) =>
    ((base + (index < remainder ? 1 : 0)) / 100).toFixed(2),
  );
}

export function validateWill(will) {
  const issues = [];
  const report = (step, message) => issues.push({ step, message });

  for (const [field, message] of REQUIRED_TESTATOR_FIELDS) {
    if (!clean(will?.testator?.[field])) report(0, message);
  }

  const dob = clean(will?.testator?.dateOfBirth);
  const birth = new Date(dob + "T00:00:00Z");
  const now = new Date();
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  if (dob && (!Number.isFinite(+birth) || birth.toISOString().slice(0, 10) !== dob || +birth >= today)) {
    report(0, "Enter a real date of birth before today.");
  }

  for (const [field, message] of REQUIRED_EXECUTOR_FIELDS) {
    if (!clean(will?.executor?.[field])) report(1, message);
  }

  const executorEmail = clean(will?.executor?.email);
  if (executorEmail && !validEmail(executorEmail)) report(1, "Check your executor’s email address.");

  const beneficiaries = compactPeople(will?.beneficiaries);
  if (beneficiaries.length === 0) {
    report(2, "Add at least one beneficiary.");
  }

  beneficiaries.forEach((person, index) => {
    if (!person.share) report(2, `Beneficiary ${index + 1} needs a share from 0.01% to 100% with up to two decimal places.`);
    if (person.email && !validEmail(person.email)) report(2, `Check the email for beneficiary ${index + 1}.`);
  });
  const beneficiaryShareTotal = roundPercentage(
    beneficiaries.reduce((total, beneficiary) => total + numericShare(beneficiary.share), 0),
  );
  if (beneficiaries.length > 0 && beneficiaryShareTotal !== 100) {
    report(2, `Beneficiary distributions must add up to 100%. Currently allocated ${beneficiaryShareTotal}%.`);
  }

  const unnamedBeneficiary = beneficiaries.find((beneficiary) => !clean(beneficiary.fullName));
  if (unnamedBeneficiary) {
    report(2, "Every beneficiary needs a full legal name.");
  }

  const assets = compactAssets(will?.assets);
  const unnamedAsset = assets.find((asset) => !clean(asset.name) || !clean(asset.recipient));
  if (unnamedAsset) {
    report(3, "Every asset needs a name and recipient.");
  }

  const totals = new Map();
  assets.forEach((asset, index) => {
    if (!asset.share) report(3, `Gift ${index + 1} needs a share from 0.01% to 100% with up to two decimal places.`);
    const key = [asset.name, asset.description].map(value => value.toLowerCase().replace(/\s+/g, " ")).join("\n");
    const total = (totals.get(key) || 0) + Math.round(asset.share * 100);
    if (total > 10000) report(3, `Gift ${index + 1} would allocate more than 100% of the same asset. Check its share or distinguish it with a description.`);
    totals.set(key, total);
  });
  if (compactPeople(will?.guardians).some(person => !person.fullName)) {
    report(4, "Add a full legal name for each guardian or remove the entry.");
  }

  return {
    issues,
    errors: issues.map(issue => issue.message),
    isValid: issues.length === 0,
  };
}

export function buildWillDocument(will) {
  const testator = normalizePerson(will?.testator);
  const executor = normalizePerson(will?.executor);
  const beneficiaries = compactPeople(will?.beneficiaries);
  const assets = compactAssets(will?.assets);
  const guardians = compactPeople(will?.guardians);
  const wishes = clean(will?.wishes) || "No additional personal wishes were provided.";
  const today = new Date().toLocaleDateString("en", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  return [
    `LAST WILL AND TESTAMENT OF ${testator.fullName.toUpperCase()}`,
    "",
    "1. Declaration",
    `I, ${testator.fullName}, residing at ${testator.address}, born on ${formatDate(testator.dateOfBirth)}, declare this to be my Last Will and Testament. I revoke all prior wills and codicils made by me.`,
    "",
    "2. Executor Appointment",
    `I appoint ${executor.fullName} (${executor.relationship}) to act as executor of this will. If this executor cannot serve, my witnesses and loved ones should follow the applicable local process to appoint a replacement.`,
    "",
    "3. Beneficiaries and Distributions",
    "My residuary estate is what remains after debts, taxes, expenses and specific gifts are paid.",
    ...beneficiaries.map((beneficiary, index) => {
      const relation = beneficiary.relationship ? ` (${beneficiary.relationship})` : "";
      return `${index + 1}. ${beneficiary.fullName}${relation} receives ${numericShare(beneficiary.share)}% of my residuary estate.`;
    }),
    "",
    "4. Assets and Specific Gifts",
    ...(assets.length
      ? assets.map((asset, index) => {
          const detail = asset.description ? ` - ${asset.description}` : "";
          return `${index + 1}. ${asset.name}${detail}. Recipient: ${asset.recipient}. Share: ${numericShare(asset.share)}%.`;
        })
      : ["No specific assets were listed."]),
    "",
    "5. Guardianship Wishes",
    ...(guardians.length
      ? guardians.map((guardian, index) => {
          const note = guardian.note ? ` ${guardian.note}` : "";
          return `${index + 1}. ${guardian.fullName}${guardian.relationship ? ` (${guardian.relationship})` : ""}.${note}`;
        })
      : ["No guardian designation was provided."]),
    "",
    "6. Personal Wishes",
    wishes,
    "",
    "7. Legal Disclaimer",
    jurisdictionDisclaimer(testator.jurisdiction),
    "",
    "8. Signing",
    "Signed by me in the presence of two competent adult witnesses, who are not beneficiaries, and who sign below in my presence and in the presence of each other.",
    "",
    `Date prepared: ${today}`,
    "",
    "Date and place of signing: ___________________________",
    "Testator signature: _______________________________",
    ...[1, 2].flatMap(number => [
      "",
      `Witness ${number} full name: ______________________________`,
      "Address: _________________________________________",
      "Signature and date: _______________________________",
    ]),
  ].join("\n");
}

export function createNotificationDraft(will, beneficiary) {
  const testatorName = clean(will?.testator?.fullName) || "the will maker";
  const recipientName = clean(beneficiary?.fullName) || "there";

  return {
    to: clean(beneficiary?.email),
    subject: `${testatorName} prepared a will draft with WillCrafty`,
    body: `Hi ${recipientName},

${testatorName} has prepared a will draft using WillCrafty and listed you as a beneficiary or trusted contact.

Please reply to acknowledge receipt of this notice. This message does not replace the signed will, legal advice, or the formal probate process.

Acknowledgement:
I acknowledge that I received this notification and understand that the signed will controls any distribution.

Sent from WillCrafty`,
  };
}

export function generateFileName(name, extension, date = new Date()) {
  const safeName = clean(name)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "") || "my-will";
  const dateStamp = date.toISOString().slice(0, 10);
  const safeExtension = clean(extension).replace(/^\./, "") || "txt";

  return `willcrafty-${safeName}-${dateStamp}.${safeExtension}`;
}

export function toWordHtml(documentText) {
  const escaped = escapeHtml(documentText).replace(/\n/g, "<br>");

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>WillCrafty Will</title>
  <style>
    body { font-family: Georgia, serif; line-height: 1.6; color: #172121; margin: 48px; }
    h1 { font-size: 24px; }
  </style>
</head>
<body>${escaped}</body>
</html>`;
}

export function clean(value) {
  return String(value ?? "").trim();
}

function normalizePerson(person) {
  return {
    fullName: clean(person?.fullName) || "Unnamed person",
    address: clean(person?.address) || "Address not provided",
    dateOfBirth: clean(person?.dateOfBirth) || "Date of birth not provided",
    jurisdiction: clean(person?.jurisdiction) || "your jurisdiction",
    relationship: clean(person?.relationship) || "Relationship not provided",
    email: clean(person?.email) || "Email not provided",
  };
}

function compactPeople(people = []) {
  return people
    .map((person) => ({
      fullName: clean(person.fullName),
      relationship: clean(person.relationship),
      email: clean(person.email),
      share: numericShare(person.share),
      note: clean(person.note),
    }))
    .filter((person) => person.fullName || person.relationship || person.email || person.share || person.note);
}

function compactAssets(assets = []) {
  return assets
    .map((asset) => ({
      name: clean(asset.name),
      description: clean(asset.description),
      recipient: clean(asset.recipient),
      share: numericShare(asset.share ?? 100),
    }))
    .filter((asset) => asset.name || asset.description || asset.recipient);
}

export function numericShare(value) {
  const text = clean(value);
  if (!/^(?:[0-9]+(?:[.][0-9]{1,2})?|[.][0-9]{1,2})$/.test(text)) return 0;
  const number = Number(text);
  return number > 0 && number <= 100 ? number : 0;
}

function validEmail(value) {
  return /^[^\s@,;<>?&]+@[^\s@,;<>?&]+\.[^\s@,;<>?&]+$/.test(value);
}

function roundPercentage(value) {
  return Math.round(value * 100) / 100;
}

function formatDate(value) {
  if (!value) return "Date of birth not provided";
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;

  return date.toLocaleDateString("en", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function jurisdictionDisclaimer(jurisdiction) {
  const place = clean(jurisdiction) || "your jurisdiction";
  return `${place} signing and witness requirements can vary. This WillCrafty draft is a self-help document, not legal advice. Review it against local law before signing, including whether the witness block below is appropriate. Confirm any special rules for age, capacity, religion, marriage, foreign property and revocation of earlier wills. Sign voluntarily and only after confirming local requirements.`;
}

function escapeHtml(value) {
  return clean(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
