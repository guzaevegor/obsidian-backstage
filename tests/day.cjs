const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const {execFileSync} = require("node:child_process");
const root = path.join(__dirname, "..");
const demo = path.join(root, "demo");
function read(name) {
  return fs.readFileSync(path.join(demo, name), "utf8");
}
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
const view = new AsyncFunction("dv","app", read("scripts/dataview/день.js"));
function fromISO(iso) {
  const d = new Date(iso + "T00:00:00Z");
  return {
    isValid: Number.isFinite(d.getTime()),
    weekday: d.getUTCDay() || 7,
    value: d,
    toISODate() { return iso; },
    diff(other) { return {days: (d - other.value) / (24 * 60 * 60 * 1000)}; }
  };
}
async function check(date) {
  const expected = JSON.parse(execFileSync("python3",[path.join(root,"tools/day.py"),date],{encoding:"utf8"}));
  const result = {rows:[],tasks:[],records:[]};
  const items = [];
  for (const line of read("Календарь/Напоминания.md").split("\n")) {
    const m = line.match(/^- \[(.)\] (.*?) \[дата:: (.*?)\]/);
    if (m) items.push({completed:m[1] === "x",text:m[2],дата:m[3]});
  }
  const dv = {
    luxon:{DateTime:{fromISO}},
    current() {return {file:{name:date}};},
    page(name) {
      if (name === "Учёба/Учёба") return {подгруппа: Number(read(name+".md").match(/подгруппа: (\d+)/)[1])};
      assert.equal(name,"Календарь/Напоминания");
      return {file:{tasks:{where(fn) {return items.filter(fn);}}}};
    },
    header() {},
    paragraph(text) {assert.equal(text,"Пар нет");},
    fileLink(file) {return file;},
    table(labels,rows) {result.rows = rows;},
    taskList(tasks) {for (const t of tasks) result.tasks.push(t.text);},
    list(notes) {result.records = notes;}
  };
  const vault = {
    adapter:{read},
    getFiles() {
      return fs.readdirSync(path.join(demo,"Учёба/Лекции")).map(function (name) {
        return {basename:path.parse(name).name,extension:"md",path:"Учёба/Лекции/"+name};
      });
    }
  };
  await view(dv,{vault});
  assert.deepEqual(result.rows,expected.lessons.map(function (l) {
    return [l.start+"-"+l.end,"Учёба/Предметы/"+l.subject,l.kind,l.room];
  }));
  assert.deepEqual(result.tasks,expected.today.concat(expected.overdue).map(function (x) {return x.text;}));
  assert.deepEqual(result.records,expected.records);
}
async function main() {
  for (const date of ["2026-09-28","2026-10-05","2026-10-19"]) await check(date);
  console.log("Представление дня и Python совпали для трёх дат");
}
main().catch(function (error) {console.error(error);process.exitCode=1;});
