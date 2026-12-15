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

import { createSealer, updateLocal } from "../willcrafty-draft-storage.mjs";

test("session encryption rotates IV and resume can save under the original key", async () => {
  const seal = await createSealer(pass);
  const original = await seal(draft);
  const second = await seal(draft);
  assert.notEqual(JSON.parse(original).iv, JSON.parse(second).iv);
  let resumed;
  await unlockDraft(second, pass, fn => resumed = fn);
  const updated = await resumed({ ...draft, step: 5 });
  assert.equal((await unlockDraft(updated, pass)).step, 5);
});

test("stale writes cannot replace a newer edit or recreate a deleted draft", () => {
  let value = "original";
  const storage = { getItem: () => value, setItem: (_, v) => value = v, removeItem: () => value = null };
  const write = (expected, next, live = true) => updateLocal(storage, "draft", expected, next, () => live);
  assert.equal(write("original", "stale", false), false);
  assert.ok(write("original", "newer"));
  assert.throws(() => write("original", "stale"));
  assert.equal(value, "newer");
  assert.ok(write("newer", null));
  assert.throws(() => write("newer", "stale"));
  assert.equal(value, null);
});

import { saveVersion, listVersions } from "../willcrafty-draft-storage.mjs";

test("separate snapshots retain encrypted planning details and can be removed independently", async () => {
  const map = new Map();
  const store = {
    get length() { return map.size; },
    key: i => [...map.keys()][i],
    getItem: key => map.get(key),
    setItem: (key, value) => map.set(key, value),
    removeItem: key => map.delete(key),
  };
  const planning = { instructions: ["my confidential plan", { shares: [true, null, 27] }] };
  const planned = { ...draft, will: { ...draft.will, planning } };
  const seal = await createSealer(pass);
  const text = await seal(planned);
  saveVersion(store, text, "First");
  saveVersion(store, await seal(draft));
  const versions = listVersions(store);
  assert.equal(versions.length, 2);
  const first = versions.find(item => item.label === "First");
  assert.ok(!first.raw.includes("my confidential plan"));
  assert.deepEqual(await unlockDraft(first.encrypted, pass), planned);
  updateLocal(store, first.id, first.raw, null, () => true);
  assert.equal(listVersions(store).length, 1);
  for (const planning of [new Date(), { other: Infinity }, { extra: "x".repeat(512001) }]) {
    await assert.rejects(seal({ ...draft, will: { ...draft.will, planning } }));
  }
});
