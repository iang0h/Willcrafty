import test from "node:test";
import assert from "node:assert/strict";
import { sealDraft, unlockDraft, maxBytes } from "../willcrafty-draft-storage.mjs";

const draft = { step: 3, will: { testator: {fullName: "Zoë 李"}, executor: {}, beneficiaries: [{ share: "15" }], guardians: [], assets: [], wishes: "keep private" } };
const pass = "rivers of silver";

test("encrypted draft round trips without exposing details or reusing randomness", async () => {
  const text = await sealDraft(draft, pass);
  assert.ok(!text.includes("keep private"));
  assert.notEqual(text, await sealDraft(draft, pass));
  assert.deepEqual(await unlockDraft(text, pass), draft);
  await assert.rejects(unlockDraft(text, pass + "x"));
  const altered = JSON.parse(text);
  altered.data = (altered.data.startsWith("A") ? "B" : "A") + altered.data.slice(1);
  await assert.rejects(unlockDraft(JSON.stringify(altered), pass));
});

test("rejects unsupported content, oversized input and short passphrases", async () => {
  await assert.rejects(sealDraft({ ...draft, step: 7 }, pass));
  await assert.rejects(sealDraft(draft, "short"));
  await assert.rejects(unlockDraft("x".repeat(maxBytes + 1), pass));
});
