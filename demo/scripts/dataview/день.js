const day = dv.luxon.DateTime.fromISO(dv.current().file.name);
if (!day.isValid) return;
const data = JSON.parse(await app.vault.adapter.read("Учёба/data/расписание.json"));
const group = Number(dv.page("Учёба/Учёба").подгруппа);
const days = day.diff(dv.luxon.DateTime.fromISO(data.week1_monday), "days").days;
const week = days < 0 ? 0 : Math.floor(days / 7) % data.cycle + 1;
const iso = day.toISODate();
const rows = [];
for (const lesson of data.lessons) {
  if (lesson.week !== week || lesson.day !== day.weekday) continue;
  if (lesson.sub && lesson.sub !== group) continue;
  if (lesson.only?.length && !lesson.only.includes(iso)) continue;
  const slot = data.pairs.find(function (p) { return p.n === lesson.pair; });
  rows.push([slot.start + "-" + slot.end, dv.fileLink("Учёба/Предметы/" + lesson.subj), lesson.kind, lesson.room]);
}
rows.sort(function (a,b) { return a[0].localeCompare(b[0]); });
if (rows.length) dv.table(["Время", "Предмет", "Вид", "Где"], rows);
else dv.paragraph("Пар нет");
const tasks = dv.page("Календарь/Напоминания").file.tasks;
for (const label of ["На сегодня", "С прошлых дней"]) {
  const selected = tasks.where(function (t) {
    if (t.completed || !t.дата) return false;
    const date = String(t.дата).slice(0,10);
    return label === "На сегодня" ? date === iso : date < iso;
  });
  if (selected.length) {
    dv.header(3,label);
    dv.taskList(selected,false);
  }
}
const notes = [];
for (const file of app.vault.getFiles()) {
  if (!file.basename.startsWith(iso) || !["md","handnote"].includes(file.extension)) continue;
  if (/^(Диктофон|Учёба\/Лекции)\//.test(file.path)) notes.push(dv.fileLink(file.path));
}
if (notes.length) {
  dv.header(3,"Записано сегодня");
  dv.list(notes);
}
