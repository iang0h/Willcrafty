import { sealDraft, unlockDraft, maxBytes } from "./willcrafty-draft-storage.mjs";

const storageKey = "willcrafty.encrypted.v1";

function download(text) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  link.download = "WillCrafty-" + new Date().toISOString().slice(0, 10) + ".json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}

export function initVault({ readWill, restoreWill, getStep }) {
  const dialog = document.createElement("dialog");
  dialog.className = "notify-dialog";
  dialog.setAttribute("aria-labelledby", "vault-title");
  dialog.innerHTML = `
    <form>
      <button type="button" class="dialog-close" aria-label="Close">×</button>
      <h2 id="vault-title"></h2>
      <p id="vault-info"></p>
      <label id="vault-file">Encrypted backup<input type="file" accept=".json,application/json"></label>
      <label style="display:grid">Passphrase<input type="password" minlength="12" required placeholder="At least 12 characters"></label>
      <label id="vault-repeat">Confirm passphrase<input type="password" autocomplete="new-password"></label>
      <p role="status"></p>
      <div class="dialog-actions">
        <button class="button primary" value="local"></button>
        <button class="button secondary" value="file"></button>
        <button type="button" class="button small" value="delete">Delete local copy</button>
      </div>
    </form>`;
  document.body.append(dialog);
  const find = selector => dialog.querySelector(selector);
  const form = find("form");
  const file = find("input[type=file]");
  const [pass, repeat] = dialog.querySelectorAll("input[type=password]");
  const status = find("[role=status]");
  const local = find("[value=local]");
  const backup = find("[value=file]");
  const remove = find("[value=delete]");
  let saving, busy, saved;

  function open(mode) {
    saving = mode === "save";
    form.reset();
    saved = null;
    let available = true;
    try { saved = localStorage.getItem(storageKey); } catch { available = false; }
    find("h2").textContent = saving ? "Save your draft" : "Resume a draft";
    find("#vault-info").textContent = saving
      ? "Save one encrypted draft in this browser or download a backup. Clearing browser data removes the local copy. Save again after edits. We can’t recover a lost passphrase."
      : (saved ? "Open the draft in this browser or select an encrypted backup." : "No local draft here. Choose a backup you downloaded earlier.");
    find("#vault-file").style.display = saving ? "none" : "grid";
    find("#vault-repeat").style.display = saving ? "grid" : "none";
    pass.autocomplete = saving ? "new-password" : "current-password";
    repeat.required = saving;
    file.required = !saving && !saved;
    remove.style.display = saving || !saved ? "none" : "";
    local.textContent = saving ? "Save in browser" : "Open draft";
    local.disabled = saving && !available;
    backup.style.display = saving ? "" : "none";
    backup.textContent = "Download backup";
    status.textContent = available ? "" : "Browser storage unavailable. Use a backup file.";
    if (!crypto.subtle) {
      status.textContent = "Encryption requires a secure HTTPS connection.";
      local.disabled = backup.disabled = true;
    }
    if (!dialog.open) dialog.showModal();
  }

  remove.onclick = () => {
    if (!confirm("Delete the encrypted draft in this browser? This cannot be undone.")) return;
    try {
      localStorage.removeItem(storageKey);
      open("open");
      status.textContent = "Local copy deleted.";
    } catch { status.textContent = "Couldn’t delete the local copy."; }
  };
  find(".dialog-close").onclick = () => dialog.close();
  dialog.oncancel = event => { if (busy) event.preventDefault(); };
  dialog.onclose = () => form.reset();
  form.onsubmit = async event => {
    event.preventDefault();
    if (busy) return;
    if (pass.value.trim().length < 12) {
      status.textContent = "Use at least 12 characters excluding leading and trailing spaces.";
      return;
    }
    if (saving && repeat.value !== pass.value) {
      status.textContent = "The passphrases don’t match. Enter them again.";
      return;
    }
    const toFile = event.submitter === backup;
    if (saving && !toFile && saved && !confirm("Replace the saved draft in this browser with this version?")) return;
    const source = file.files[0];
    if (!saving && !confirm("Opening a draft replaces the current form, including unsaved changes. Continue?")) return;
    busy = true;
    const controls = [...form.elements].filter(el => !el.disabled);
    controls.forEach(el => el.disabled = true);
    status.textContent = saving ? "Encrypting…" : "Opening…";
    try {
      if (saving) {
        const text = await sealDraft({ will: readWill(), step: getStep() }, pass.value);
        if (toFile) download(text);
        else {
          localStorage.setItem(storageKey, text);
          saved = text;
        }
        status.textContent = toFile ? "Encrypted backup download started." : "Encrypted draft saved. Choose Resume to reopen it in this browser.";
        form.reset();
      } else {
        if (source && source.size > maxBytes) throw new Error("File too large");
        const { will, step } = await unlockDraft(source ? await source.text() : saved, pass.value);
        restoreWill(will, step);
        dialog.close();
      }
    } catch {
      status.textContent = saving ? "Couldn’t save. Try a backup file or shorten a large draft."
        : "Couldn’t open this draft. Check the passphrase and backup file.";
    } finally {
      controls.forEach(el => el.disabled = false);
      busy = false;
    }
  };
  document.querySelectorAll("[data-vault]").forEach(button => {
    button.addEventListener("click", () => open(button.dataset.vault));
  });
  return { open };
}
