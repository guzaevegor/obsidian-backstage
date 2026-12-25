import json
import re
import sys
import tempfile
import unittest
from pathlib import Path

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / "tools"))
from day import build
from compare import compare


class Checks(unittest.TestCase):
    def test_schedule(self):
        day = build(root / "demo", "2026-10-05")
        self.assertEqual(day["week"], 2)
        self.assertEqual([x["room"] for x in day["lessons"]], ["Зал", "Студия Б"])
        self.assertEqual(len(build(root / "demo", "2026-10-19")["lessons"]), 1)
        self.assertEqual(len(build(root / "demo", "2026-09-28")["lessons"]), 0)

    def test_tasks(self):
        day = build(root / "demo", "2026-10-05")
        self.assertEqual([x["text"] for x in day["today"]], ["Забрать рекордер"])
        self.assertEqual([x["text"] for x in day["overdue"]], ["Вернуть книгу"])
        self.assertEqual(len(day["records"]), 1)

    def test_diff(self):
        with tempfile.TemporaryDirectory() as tmp:
            a, b = Path(tmp) / "a", Path(tmp) / "b"
            for d in (a, b):
                d.mkdir()
                (d / "day.md").write_text("ok")
            self.assertEqual(compare(a, b)["equal"], 1)
            (b / "day.md").write_text("edit")
            (a / "photo.jpg").write_bytes(b"test")
            (b / ".hidden").write_text("skip")
            self.assertEqual(compare(a, b), {"changed":["day.md"], "left_only":["photo.jpg"], "right_only":[], "equal":0})
            with self.assertRaises(ValueError):
                compare(a, a)

    def test_links(self):
        notes = list((root / "demo").rglob("*.md"))
        for note in notes:
            for link in re.findall(r"\[\[([^|\]]+)", note.read_text(encoding="utf-8")):
                self.assertEqual(sum(f.stem == link for f in notes), 1, link)

    def test_settings(self):
        for f in root.rglob("*.json"):
            json.loads(f.read_text(encoding="utf-8"))
        self.assertFalse((root / "demo/.obsidian/plugins/obsidian-livesync").exists())


if __name__ == "__main__":
    unittest.main()
