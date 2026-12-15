import { createSealer, unlockDraft, maxBytes, updateLocal, listVersions, saveVersion } from "./willcrafty-draft-storage.mjs";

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
      <label id="vault-history" style="min-width:0">Local drafts and version history<select style="min-width:0;max-width:100%"></select></label>
      <label id="vault-label">Snapshot label (optional)
        <input type="text" maxlength="48" placeholder="Plan A" autocomplete="off">
        <small>Labels and dates are visible on this device. Avoid names and private details.</small>
      </label>
      <label id="vault-file">Encrypted backup<input type="file" accept=".json,application/json"></label>
      <label style="display:grid">Passphrase<input type="password" minlength="12" required placeholder="At least 12 characters"></label>
      <label id="vault-repeat">Confirm passphrase<input type="password" autocomplete="new-password"></label>
      <label id="vault-auto" style="align-items:center;gap:8px"><input type="checkbox" style="width:auto;min-height:0">Autosave encrypted edits in this tab after saving or opening a local draft</label>
      <button type="button" class="button small" value="stop">Turn off autosave</button>
      <p role="status"></p>
      <div class="dialog-actions">
        <button class="button primary" value="local"></button>
        <button class="button secondary" value="snapshot">Save separate snapshot</button>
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
  const history = find("#vault-history select");
  const label = find("#vault-label input");
  const copy = find("[value=snapshot]");
  let saving, busy, saved, versions = [];
  const selected = () => versions.find(item => item.id === history.value);

  const auto = find("#vault-auto input");
  const disable = find("[value=stop]");
  let sealer, revision = 0, timer, pending = false, dirty = false;
  const report = message => {
    document.querySelectorAll("[data-vault-status]").forEach(el => el.textContent = message);
  };
  const snapshot = () => ({ will: readWill(), step: getStep() });
  function stop(message = "Autosave off") {
    clearTimeout(timer);
    revision++;
    sealer = null;
    pending = false;
    auto.checked = false;
    disable.style.display = "none";
    report(message);
  }
  function enable(seal) {
    sealer = seal;
    auto.checked = true;
    disable.style.display = "";
    report("Autosave on · encrypted");
  }
  function write(text, expected, version, archive = false) {
    const commit = () => {
      if (archive && expected && version === revision && localStorage.getItem(storageKey) === expected) {
        const id = saveVersion(localStorage, expected);
        try {
          updateLocal(localStorage, storageKey, expected, text, () => version === revision);
        } catch (error) {
          localStorage.removeItem(id);
          throw error;
        }
        saved = text;
        return true;
      }
      if (updateLocal(localStorage, storageKey, expected, text, () => version === revision)) {
        saved = text;
        return true;
      }
      return false;
    };
    return navigator.locks ? navigator.locks.request(storageKey, commit) : commit();
  }
  async function flush(version) {
    clearTimeout(timer);
    if (!sealer || !pending || version !== revision) return;
    const expected = saved;
    try {
      const text = await sealer(snapshot());
      if (await write(text, expected, version) && version === revision) {
        dirty = pending = false;
        report("Autosaved · encrypted");
      }
    } catch {
      if (version === revision) stop("Autosave stopped · save a backup");
    }
  }
  function changed() {
    dirty = true;
    if (!sealer) {
      report("Unsaved edits");
      return;
    }
    pending = true;
    report("Saving…");
    clearTimeout(timer);
    timer = setTimeout(flush, 400, ++revision);
  }
  window.addEventListener("storage", event => {
    if (event.key !== storageKey && event.key !== null) return;
    if (sealer || dialog.open) {
      stop("Local draft changed · save a backup");
      status.textContent = "Local draft changed elsewhere. Close and reopen this window.";
    }
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && pending) flush(++revision);
  });
  window.addEventListener("beforeunload", event => {
    if (!dirty && !pending) return;
    event.preventDefault();
    event.returnValue = true;
  });
  disable.onclick = () => {
    stop();
    status.textContent = "Autosave off. Save again after editing.";
  };
  file.onchange = history.onchange = () => {
    const version = selected();
    auto.disabled = !!file.files.length || !!version;
    file.required = !saving && !saved && !version;
    remove.style.display = saving || file.files.length || (!saved && !version) ? "none" : "";
    remove.textContent = version ? "Delete this version" : "Delete local copy";
    local.textContent = saving ? "Save in browser" : file.files.length ? "Open backup" : version ? "Restore version" : "Open draft";
    if (auto.disabled) auto.checked = false;
  };

  async function open(mode) {
    if (busy) return;
    if (pending) await flush(++revision);
    saving = mode === "save";
    form.reset();
    const previous = saved;
    saved = null;
    let available = true;
    try { saved = localStorage.getItem(storageKey); } catch { available = false; }
    versions = [];
    if (available && !saving) versions = listVersions(localStorage);
    history.replaceChildren();
    if (saved) history.add(new Option("Current working draft", ""));
    for (const item of versions) {
      history.add(new Option((item.label || "Previous version") + " · " + new Date(item.time).toLocaleString(), item.id));
    }
    find("#vault-history").style.display = versions.length ? "grid" : "none";
    find("#vault-label").style.display = saving && available ? "grid" : "none";
    copy.style.display = saving && available ? "" : "none";
    if (sealer && previous !== saved) stop("Local draft changed · autosave off");
    find("#vault-auto").style.display = navigator.locks && available && (saving || saved) ? "flex" : "none";
    auto.disabled = false;
    auto.checked = !!sealer;
    disable.style.display = sealer ? "" : "none";
    find("h2").textContent = saving ? "Save your draft" : "Resume a draft";
    find("#vault-info").textContent = saving
      ? "Save your working draft, keep a separate snapshot or download a backup. Manual replacements keep the prior version. Autosaves update only the working draft. Clearing browser data erases all local copies. Lost passphrases can’t be recovered."
      : (versions.length ? "Use the passphrase from when you saved each version. Restored versions open with autosave off. Selecting a backup file overrides this list." : saved ? "Open the draft in this browser or select an encrypted backup." : "No local draft here. Choose a backup you downloaded earlier.");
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
    file.onchange();
    if (!crypto.subtle) {
      status.textContent = "Encryption requires a secure HTTPS connection.";
      local.disabled = backup.disabled = copy.disabled = true;
    }
    if (!dialog.open) dialog.showModal();
  }

  remove.onclick = async () => {
    const item = selected();
    if (item) {
      if (!confirm("Permanently delete the selected version? Other drafts will remain.")) return;
      try {
        updateLocal(localStorage, item.id, item.raw, null, () => true);
        await open("open");
        status.textContent = "Version deleted.";
      } catch { status.textContent = "Couldn’t delete this version. Reopen the list."; }
      return;
    }
    if (!confirm("Permanently delete the working draft? Saved versions remain until deleted individually.")) return;
    try {
      stop();
      if (!await write(null, saved, revision)) throw new Error("Cancelled");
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
    const toSnapshot = event.submitter === copy;
    const item = selected();
    if (saving && !toFile && !toSnapshot && saved && !confirm("Replace the saved draft in this browser with this version?")) return;
    const source = file.files[0];
    if (!saving && dirty && !confirm("Opening a draft replaces the current form, including unsaved changes. Continue?")) return;
    const version = revision;
    const expected = saved;
    const optIn = auto.checked && navigator.locks && !source && !item;
    busy = true;
    const controls = [...form.elements].filter(el => !el.disabled);
    controls.forEach(el => el.disabled = true);
    status.textContent = saving ? "Encrypting…" : "Opening…";
    try {
      if (saving) {
        const seal = await createSealer(pass.value);
        const text = await seal(snapshot());
        if (toFile) download(text);
        else if (toSnapshot) {
          saveVersion(localStorage, text, label.value.trim() || "Snapshot");
          dirty = false;
          report(sealer ? "Snapshot saved · autosave on" : "Snapshot saved");
        } else {
          if (!await write(text, expected, version, true)) throw new Error("Cancelled");
          dirty = false;
          stop("Saved · encrypted");
          if (optIn) enable(seal);
        }
        status.textContent = toSnapshot ? "Snapshot saved. Choose Resume to restore it." : toFile ? "Encrypted backup download started." : "Encrypted draft saved. Choose Resume to reopen it in this browser.";
        form.reset();
        auto.checked = !!sealer;
      } else {
        if (source && source.size > maxBytes) throw new Error("File too large");
        let seal;
        const { will, step } = await unlockDraft(source ? await source.text() : item?.encrypted ?? expected, pass.value, fn => seal = fn);
        if (!source && item && localStorage.getItem(item.id) !== item.raw) throw new Error("Version changed");
        if (!source && !item && (revision !== version || localStorage.getItem(storageKey) !== expected)) throw new Error("Draft changed");
        stop();
        restoreWill(will, step);
        dirty = false;
        report("Draft opened · manual save");
        if (optIn) enable(seal);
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
  return { open, changed, stop, markSaved() { if (!pending) { dirty=false; report("Cloud version saved"); } }, reset() { stop("Manual save"); dirty = false; } };
}
