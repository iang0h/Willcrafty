import test from "node:test";
import assert from "node:assert/strict";
import { printDraft, printableSections, validateDraft, previewDraft } from "../documents.js";

const will = {
  testator: { fullName:"Test User", address:"Test Road", jurisdiction:"Malaysia", dateOfBirth:"1980-01-01", region:"peninsula", route:"civil" },
  executor: { fullName:"A Person", relationship:"Friend" },
  beneficiaries: [{ fullName:"Someone", share:"100" }],
  wishes: "Family meeting\n8. Signing\nA wish",
};

test("Malaysian unsupported and incomplete routes stop generic preview and export", () => {
  for (const change of [{ region:"" }, { region:"sarawak" }, { region:"sabah" }, { region:"labuan" }, { route:"muslim" }, { route:"unsure" }, {route:""}]) {
    const draft = { ...will, testator:{ ...will.testator, ...change } };
    assert.equal(validateDraft(draft).issues[0].step, 0);
    assert.doesNotMatch(previewDraft(draft), /LAST WILL/);
    assert.equal(printableSections(draft), null);
  }
});

test("signing is kept separate even with a matching heading in personal wishes", () => {
  const parts = printableSections(will);
  assert.match(parts.body.join("\n"), /A wish/);
  assert.match(parts.declaration, /two competent/);
  assert.equal(parts.checklist.length, 5);
  assert.equal(printableSections({...will, beneficiaries:[]}), null);
  assert.equal(validateDraft({...will, testator:{ ...will.testator, jurisdiction:"Singapore", region:"" }}).isValid, true);
});

test("print produces a dedicated signing page and detachable checklist, then clears the paper", () => {
  const node = tag => ({
    tag, children: [],
    append(...nodes) { this.children.push(...nodes); },
    replaceChildren(...nodes) { this.children = nodes; },
  });
  const paper = node("div");
  let cleanup;
  let prints = 0;
  globalThis.document = { createElement: node, querySelector: () => paper };
  globalThis.window = {
    addEventListener(event, handler) { if (event === "afterprint") cleanup = handler; },
    print() { prints++; },
  };
  try {
    printDraft({ ...will, beneficiaries: [] });
    assert.equal(prints, 0);
    printDraft(will);
    assert.equal(prints, 1);
    const [signing, guide] = paper.children.slice(-2);
    assert.deepEqual(signing.children.slice(-3).map(n => n.children[0].textContent),
      ["Will maker", "Witness 1", "Witness 2"]);
    assert.match(guide.children[0].textContent, /NOT PART OF THE WILL/);
    cleanup();
    assert.deepEqual(paper.children, []);
  } finally {
    delete globalThis.document;
    delete globalThis.window;
  }
});
