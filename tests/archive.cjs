const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const source = fs.readFileSync(path.join(__dirname, "../demo/.obsidian/plugins/checkbox-archive/main.js"), "utf8");
const mod = {exports:{}};
Function("require","module",source)(function (name) {
  assert.equal(name,"obsidian");
  return {Plugin:class {}};
},mod);
const h = mod.exports.helpers;
const text = "# Список\n- [x] Дело\n  - Деталь\n- [ ] Ещё\n## Архив\n\n- [x] Старое\n";
const done = h.moveToArchive(text,"Дело","2026-10-05");
assert.equal(done,"# Список\n- [ ] Ещё\n## Архив\n\n- [x] Дело ✅ 2026-10-05\n  - Деталь\n- [x] Старое\n");
assert.equal(h.moveToArchive(done,"Дело","2026-10-05"),done);
assert.equal(h.uncheck(text,"Дело"),text.replace("[x]","[ ]"));
assert.equal(h.moveToArchive("- [x] Дело","Дело"),"- [x] Дело");
console.log("Перенос, повторный запуск, отмена и отсутствие архива проверены");
