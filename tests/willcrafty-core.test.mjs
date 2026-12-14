import test from "node:test";
import assert from "node:assert/strict";

import {
  buildWillDocument,
  equalShares,
  createNotificationDraft,
  generateFileName,
  validateWill,
} from "../willcrafty-core.mjs";

const completeWill = {
  testator: {
    fullName: "Maya Tan",
    address: "21 Marina View, Singapore",
    dateOfBirth: "1988-04-12",
    jurisdiction: "Singapore",
  },
  executor: {
    fullName: "Avery Lim",
    email: "avery@example.com",
    relationship: "Sibling",
  },
  beneficiaries: [
    {
      fullName: "Jon Tan",
      relationship: "Spouse",
      email: "jon@example.com",
      share: 60,
    },
    {
      fullName: "Lina Tan",
      relationship: "Child",
      email: "lina@example.com",
      share: 40,
    },
  ],
  assets: [
    {
      name: "Primary residence",
      description: "Apartment and household contents",
      recipient: "Jon Tan",
      share: 100,
    },
  ],
  guardians: [
    {
      fullName: "Sofia Lee",
      relationship: "Aunt",
      note: "Preferred guardian for minor children.",
    },
  ],
  wishes: "I ask that my family keeps the memorial simple and private.",
};

test("validateWill accepts a complete will with distributions totaling 100%", () => {
  const result = validateWill(completeWill);

  assert.deepEqual(result.errors, []);
  assert.equal(result.isValid, true);
});

test("validateWill flags missing identity and uneven beneficiary shares", () => {
  const result = validateWill({
    ...completeWill,
    testator: { ...completeWill.testator, fullName: "" },
    beneficiaries: [
      { ...completeWill.beneficiaries[0], share: 30 },
      { ...completeWill.beneficiaries[1], share: 40 },
    ],
  });

  assert.equal(result.isValid, false);
  assert.match(result.errors.join("\n"), /full legal name/i);
  assert.match(result.errors.join("\n"), /add up to 100%/i);
});

test("buildWillDocument includes core sections and jurisdiction-aware disclaimer", () => {
  const document = buildWillDocument(completeWill);

  assert.match(document, /LAST WILL AND TESTAMENT OF MAYA TAN/);
  assert.match(document, /Executor Appointment/);
  assert.match(document, /Beneficiaries and Distributions/);
  assert.match(document, /Singapore signing and witness requirements/);
  assert.match(document, /two competent adult witnesses/i);
});

test("createNotificationDraft creates beneficiary acknowledgement copy", () => {
  const draft = createNotificationDraft(completeWill, completeWill.beneficiaries[0]);

  assert.equal(draft.to, "jon@example.com");
  assert.match(draft.subject, /Maya Tan/);
  assert.match(draft.body, /acknowledge receipt/i);
  assert.match(draft.body, /WillCrafty/);
});

test("generateFileName produces a safe dated filename", () => {
  assert.equal(
    generateFileName("Maya Tan", "pdf", new Date("2026-05-12T10:00:00Z")),
    "willcrafty-maya-tan-2026-05-12.pdf",
  );
});

test("share checks reject offsetting, empty or overprecise allocations", () => {
  for (const shares of [[-10, 110], [100, ""], [99.999, 0.001], [100, "abc"], [0, 100]]) {
    const beneficiaries = completeWill.beneficiaries.map((person, i) => ({ ...person, share: shares[i] }));
    assert.equal(validateWill({ ...completeWill, beneficiaries }).isValid, false);
  }
  const beneficiaries = ["33.33", "33.33", "33.34"].map((share, i) => ({ fullName: "Person " + i, share }));
  assert.equal(validateWill({ ...completeWill, beneficiaries }).isValid, true);
});

test("specific gifts never silently replace blank or zero shares with 100 percent", () => {
  for (const share of ["", 0, "101", "1e2"]) {
    const assets = [{ ...completeWill.assets[0], share }];
    assert.equal(validateWill({ ...completeWill, assets }).isValid, false);
  }
  const assets = [...completeWill.assets, { ...completeWill.assets[0], recipient: "Someone else" }];
  assert.equal(validateWill({ ...completeWill, assets }).isValid, false);
  assert.equal(validateWill({ ...completeWill, assets: [{ share: "100" }] }).isValid, true);
});

test("invalid dates, mistyped emails and incomplete guardians are flagged", () => {
  for (const dateOfBirth of ["2021-02-29", "2999-01-01"]) {
    assert.equal(validateWill({ ...completeWill, testator: { ...completeWill.testator, dateOfBirth } }).isValid, false);
  }
  assert.equal(validateWill({ ...completeWill, executor: { ...completeWill.executor, email: "oops" } }).isValid, false);
  assert.equal(validateWill({ ...completeWill, executor: { ...completeWill.executor, email: "" } }).isValid, true);
  assert.equal(validateWill({ ...completeWill, guardians: [{ note: "Care note" }] }).isValid, false);
});

test("drafts omit notification emails and separate preparation from signing", () => {
  const document = buildWillDocument(completeWill);
  assert.doesNotMatch(document, /@example.com/);
  assert.match(document, /Date and place of signing/);
  assert.match(createNotificationDraft(completeWill, completeWill.beneficiaries[0]).subject, /draft/);
});

test("equal shares distribute every hundredth in form order", () => {
  assert.deepEqual(equalShares(3), ["33.34", "33.33", "33.33"]);
  for (const count of [0, -1, 501, 3.5, NaN]) assert.deepEqual(equalShares(count), []);
  for (let count = 1; count <= 500; count++) {
    const shares = equalShares(count);
    assert.equal(shares.length, count);
    const units = shares.map(value => Number(value.replace(".", "")));
    assert.equal(units.reduce((a, b) => a + b), 10000);
    assert.ok(Math.max(...units) - Math.min(...units) <= 1);
  }
});

test("validation issues identify the builder step for each error", () => {
  const result = validateWill({
    testator: { ...completeWill.testator, dateOfBirth: "3020-01-01" },
    executor: { ...completeWill.executor, fullName: "" },
    beneficiaries: [],
    assets: [{ name: "Car", share: "100" }],
    guardians: [{ note: "care" }],
  });
  assert.deepEqual(result.issues.map(issue => issue.step), [0, 1, 2, 3, 4]);
  assert.deepEqual(result.issues.map(issue => issue.message), result.errors);
  assert.deepEqual(validateWill(completeWill).issues, []);
});
