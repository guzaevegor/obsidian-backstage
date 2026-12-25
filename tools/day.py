import argparse
import datetime
import json
import re
from pathlib import Path


def build(root, iso):
    day = datetime.date.fromisoformat(iso)
    study = root / "Учёба"
    data = json.loads((study / "data/расписание.json").read_text(encoding="utf-8"))
    group = int(re.search(r"^подгруппа: (\d+)$", (study / "Учёба.md").read_text(encoding="utf-8"), re.M)[1])
    offset = (day - datetime.date.fromisoformat(data["week1_monday"])).days
    week = offset // 7 % data["cycle"] + 1 if offset >= 0 else 0
    slots = {p["n"]: p for p in data["pairs"]}
    lessons = []
    for row in data["lessons"]:
        if row["week"] != week or row["day"] != day.isoweekday():
            continue
        if row.get("sub") and row["sub"] != group:
            continue
        if row.get("only") and iso not in row["only"]:
            continue
        lessons.append({**slots[row["pair"]], "subject": row["subj"], "room": row["room"], "kind": row["kind"]})
    tasks = {"today": [], "overdue": []}
    source = "Календарь/Напоминания.md"
    for n, line in enumerate((root / source).read_text(encoding="utf-8").splitlines(), 1):
        if line.strip() == "## Архив":
            break
        if not line.startswith("- [ ] "):
            continue
        fields = dict(re.findall(r"\[([^:\]]+)::\s*([^\]]+)\]", line))
        when = fields.get("дата")
        if when and datetime.date.fromisoformat(when) <= day:
            tasks["today" if iso == when else "overdue"].append({
                "text": line[6:].split(" [", 1)[0], "source": f"{source}:{n}", **fields
            })
    records = sorted(str(f.relative_to(root)) for folder in ("Учёба/Лекции", "Диктофон")
                     for f in (root / folder).rglob(iso + "*") if f.suffix in (".md", ".handnote") and f.is_file())
    return {"date": iso, "week": week, "lessons": sorted(lessons, key=lambda x: x["n"]), **tasks, "records": records}


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("date", nargs="?", default="2026-10-05")
    args = parser.parse_args()
    print(json.dumps(build(Path(__file__).resolve().parents[1] / "demo", args.date), ensure_ascii=False, indent=2))
