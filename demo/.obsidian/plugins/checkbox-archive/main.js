const { Plugin, Notice, TFile, MarkdownView } = require("obsidian");

const DELAY = 5000;
const LOCAL_WINDOW = 10000;
const HEADING = /^##\s+Архив\s*$/;
const TASK = /^([-*+]) \[([ xX])\] (.*)$/;
const DONE_MARK = / ✅ \d{4}-\d{2}-\d{2}$/;

function archiveIndex(lines) {
  for (let i = 0; i < lines.length; i++) if (HEADING.test(lines[i])) return i;
  return -1;
}

function taskCounts(text) {
  const lines = text.split("\n");
  const end = archiveIndex(lines);
  const limit = end < 0 ? lines.length : end;
  const checked = new Map();
  const open = new Map();
  for (let i = 0; i < limit; i++) {
    const m = TASK.exec(lines[i]);
    if (!m) continue;
    const map = m[2] === " " ? open : checked;
    map.set(m[3], (map.get(m[3]) || 0) + 1);
  }
  return { checked, open, hasArchive: end >= 0 };
}

function today() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function moveToArchive(data, text, date) {
  const trailing = data.endsWith("\n");
  const lines = data.split("\n");
  const end = archiveIndex(lines);
  if (end < 0) return data;
  let at = -1;
  for (let i = 0; i < end; i++) {
    const m = TASK.exec(lines[i]);
    if (m && m[2] !== " " && m[3] === text) {
      at = i;
      break;
    }
  }
  if (at < 0) return data;
  let stop = at + 1;
  while (stop < end && /^[\t ]+\S/.test(lines[stop])) stop++;
  const block = lines.slice(at, stop);
  if (!DONE_MARK.test(block[0])) block[0] += ` ✅ ${date || today()}`;
  lines.splice(at, stop - at);
  const head = end - (stop - at);
  let insert = head + 1;
  if (lines[insert] === "") insert++;
  lines.splice(insert, 0, ...block);
  let out = lines.join("\n");
  if (trailing && !out.endsWith("\n")) out += "\n";
  return out;
}

function uncheck(data, text) {
  const lines = data.split("\n");
  const end = archiveIndex(lines);
  const limit = end < 0 ? lines.length : end;
  for (let i = 0; i < limit; i++) {
    const m = TASK.exec(lines[i]);
    if (m && m[2] !== " " && m[3] === text) {
      lines[i] = `${m[1]} [ ] ${m[3]}`;
      break;
    }
  }
  return lines.join("\n");
}

function short(text) {
  const s = text.replace(/\[[^\]]*::[^\]]*\]/g, "").replace(/\s+/g, " ").trim();
  return s.length > 50 ? s.slice(0, 49) + "…" : s;
}

class CheckboxArchive extends Plugin {
  async onload() {
    this.snapshots = new Map();
    this.pending = new Map();
    this.lastInput = 0;
    const touch = () => {
      this.lastInput = Date.now();
    };
    this.registerDomEvent(document, "pointerdown", touch, true);
    this.registerDomEvent(document, "keydown", touch, true);
    this.app.workspace.onLayoutReady(() => this.prime());
    this.registerEvent(this.app.vault.on("modify", (f) => this.onModify(f)));
    this.registerEvent(this.app.workspace.on("file-open", (f) => void this.seed(f)));
    this.registerEvent(
      this.app.metadataCache.on("changed", (f, data) => {
        if (this.snapshots.has(f.path) || typeof data !== "string") return;
        if (taskCounts(data).hasArchive) this.snapshots.set(f.path, data);
      })
    );
    this.registerEvent(
      this.app.vault.on("rename", (f, old) => {
        const snap = this.snapshots.get(old);
        if (snap !== undefined) {
          this.snapshots.delete(old);
          this.snapshots.set(f.path, snap);
        }
        for (const [key, p] of this.pending) if (p.path === old) this.cancel(key);
      })
    );
  }

  onunload() {
    for (const key of [...this.pending.keys()]) this.cancel(key);
  }

  async prime() {
    for (const f of this.app.vault.getMarkdownFiles()) {
      const heads = this.app.metadataCache.getFileCache(f)?.headings || [];
      if (heads.some((h) => h.level === 2 && h.heading.trim() === "Архив")) {
        this.snapshots.set(f.path, await this.app.vault.read(f));
      }
    }
  }

  async seed(file) {
    if (!(file instanceof TFile) || file.extension !== "md" || this.snapshots.has(file.path)) return;
    const text = await this.app.vault.read(file);
    if (taskCounts(text).hasArchive && !this.snapshots.has(file.path)) this.snapshots.set(file.path, text);
  }

  isLocal(file) {
    if (Date.now() - this.lastInput > LOCAL_WINDOW) return false;
    return this.app.workspace.getActiveFile()?.path === file.path;
  }

  async onModify(file) {
    if (!(file instanceof TFile) || file.extension !== "md") return;
    const after = await this.app.vault.read(file);
    const now = taskCounts(after);
    if (!now.hasArchive) {
      this.snapshots.delete(file.path);
      return;
    }
    const before = this.snapshots.get(file.path);
    this.snapshots.set(file.path, after);
    for (const [key, p] of this.pending) {
      if (p.path === file.path && !now.checked.has(p.text)) this.cancel(key);
    }
    if (before === undefined || !this.isLocal(file)) return;
    const was = taskCounts(before);
    for (const [text, n] of now.checked) {
      if (n > (was.checked.get(text) || 0) && (was.open.get(text) || 0) > 0) this.schedule(file, text);
    }
  }

  schedule(file, text) {
    const key = `${file.path}\n${text}`;
    if (this.pending.has(key)) return;
    const frag = createFragment((f) => {
      f.createDiv({ text: `В архив через ${DELAY / 1000} с: ${short(text)}` });
      const b = f.createEl("button", { text: "Отменить" });
      b.style.marginTop = "6px";
      b.addEventListener("click", (e) => {
        e.stopPropagation();
        void this.undo(key);
      });
    });
    const notice = new Notice(frag, DELAY + 500);
    const timer = window.setTimeout(() => void this.commit(key), DELAY);
    this.pending.set(key, { path: file.path, text, timer, notice });
  }

  cancel(key) {
    const p = this.pending.get(key);
    if (!p) return;
    window.clearTimeout(p.timer);
    p.notice.hide();
    this.pending.delete(key);
  }

  async flush(path) {
    for (const leaf of this.app.workspace.getLeavesOfType("markdown")) {
      const v = leaf.view;
      if (v instanceof MarkdownView && v.file?.path === path) await v.save();
    }
  }

  async undo(key) {
    const p = this.pending.get(key);
    if (!p) return;
    this.cancel(key);
    const file = this.app.vault.getAbstractFileByPath(p.path);
    if (!(file instanceof TFile)) return;
    await this.flush(p.path);
    await this.app.vault.process(file, (data) => uncheck(data, p.text));
  }

  async commit(key) {
    const p = this.pending.get(key);
    if (!p) return;
    this.pending.delete(key);
    p.notice.hide();
    const file = this.app.vault.getAbstractFileByPath(p.path);
    if (!(file instanceof TFile)) return;
    await this.flush(p.path);
    await this.app.vault.process(file, (data) => moveToArchive(data, p.text));
  }
}

module.exports = CheckboxArchive;
module.exports.helpers = { taskCounts, moveToArchive, uncheck, short };
