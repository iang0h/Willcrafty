const encoder = new TextEncoder();
export const maxBytes = 2_000_000;

function encode(bytes) {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 8192) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  }
  return btoa(binary);
}

function decode(str) {
  if (typeof str !== "string") throw new Error("Invalid data");
  return Uint8Array.from(atob(str), c => c.charCodeAt(0));
}

async function keyFor(passphrase, salt) {
  if (passphrase.trim().length < 12) throw new Error("Short passphrase");
  const material = await crypto.subtle.importKey("raw", encoder.encode(passphrase), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations: 600000, hash: "SHA-256" },
    material, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"],
  );
}

function isJSON(value, depth = 0) {
  if (depth > 48) return false;
  if (value === null || typeof value === "string" || typeof value === "boolean" || Number.isFinite(value)) return true;
  if (Array.isArray(value)) return value.every(item => isJSON(item, depth + 1));
  return typeof value === "object" && [Object.prototype, null].includes(Object.getPrototypeOf(value))
    && Object.values(value).every(item => isJSON(item, depth + 1));
}

function validate({ will, step }) {
  const plan = will.planning;
  if (plan !== undefined && (!plan || typeof plan !== "object" || Array.isArray(plan)
    || !isJSON(plan) || encoder.encode(JSON.stringify(plan)).length > 512000)) {
    throw new Error("Invalid planning details");
  }
  const record = item => item && typeof item === "object" && !Array.isArray(item)
    && Object.entries(item).every(([k, v]) => /^[a-z][a-zA-Z]*$/.test(k) && typeof v === "string");
  if (!Number.isInteger(step) || step < 0 || step > 5 ||
      !record(will.testator) || !record(will.executor) || typeof will.wishes !== "string" ||
      ![will.beneficiaries, will.assets, will.guardians].every(rows =>
        Array.isArray(rows) && rows.length <= 500 && rows.every(record))) {
    throw new Error("Invalid draft");
  }
  return { will, step };
}

export async function sealDraft(draft, passphrase) {
  const seal = await createSealer(passphrase);
  return seal(draft);
}

export async function createSealer(passphrase) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await keyFor(passphrase, salt);
  return sealWithKey.bind(null, key, salt);
}

async function sealWithKey(key, salt, draft) {
  const data = encoder.encode(JSON.stringify(validate(draft)));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, data);
  const output = JSON.stringify({ v: 1, salt: encode(salt), iv: encode(iv), data: encode(new Uint8Array(encrypted)) });
  if (output.length > maxBytes) throw new Error("Draft too large");
  return output;
}

export async function unlockDraft(text, passphrase, onUnlocked) {
  if (text.length > maxBytes) throw new Error("Invalid size");
  const payload = JSON.parse(text);
  const salt = decode(payload.salt);
  const iv = decode(payload.iv);
  if (payload.v !== 1 || salt.length !== 16 || iv.length !== 12) throw new Error("Invalid file");
  const key = await keyFor(passphrase, salt);
  const data = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, decode(payload.data));
  const draft = validate(JSON.parse(new TextDecoder().decode(data)));
  onUnlocked?.(sealWithKey.bind(null, key, salt));
  return draft;
}

// All writers in this origin participate in the same Web Lock. Older browsers
// without Web Locks still support portable backups and manual, checked saves.
export function updateLocal(storage, name, expected, next, current) {
  if (!current()) return false;
  if (storage.getItem(name) !== expected) throw new Error("Draft changed");
  if (next === null) storage.removeItem(name);
  else storage.setItem(name, next);
  return true;
}

const historyPrefix = "willcrafty.history.v1.";

export function saveVersion(storage, encrypted, label = "") {
  const time = Date.now();
  const id = historyPrefix + crypto.randomUUID();
  const entry = { time, label: label.trim().slice(0, 48), encrypted };
  storage.setItem(id, JSON.stringify(entry));
  return id;
}

export function listVersions(storage) {
  const versions = [];
  for (let i = 0; i < storage.length; i++) {
    const id = storage.key(i);
    if (!id?.startsWith(historyPrefix)) continue;
    const raw = storage.getItem(id);
    try {
      const { time, label, encrypted } = JSON.parse(raw);
      if (typeof label === "string" && Number.isFinite(time) && typeof encrypted === "string") {
        versions.push({ id, time, label, encrypted, raw });
      }
    } catch {
      // A damaged snapshot must not block access to the others.
    }
  }
  return versions.sort((a, b) => b.time - a.time);
}
