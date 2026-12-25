import argparse
import hashlib
import json
import sys
import unicodedata
from pathlib import Path


def index(root):
    root = root.resolve(strict=True)
    if not root.is_dir():
        raise ValueError("Ожидалась папка")
    result = {}
    for p in sorted(root.rglob("*")):
        relative = p.relative_to(root)
        if any(s.startswith(".") for s in relative.parts) or p.is_symlink() or not p.is_file():
            continue
        key = unicodedata.normalize("NFC", relative.as_posix())
        if key in result:
            raise ValueError("Совпали два имени после нормализации")
        digest = hashlib.sha256()
        with p.open("rb") as f:
            for block in iter(lambda: f.read(1048576), b""):
                digest.update(block)
        result[key] = digest.digest()
    if not result:
        raise ValueError("Нет обычных файлов")
    return result


def compare(left, right):
    if left.samefile(right):
        raise ValueError("Нужны две разные папки")
    a, b = index(left), index(right)
    return {"equal": sum(a[k] == b[k] for k in a.keys() & b.keys()),
            "left_only": sorted(a.keys() - b.keys()), "right_only": sorted(b.keys() - a.keys()),
            "changed": sorted(k for k in a.keys() & b.keys() if a[k] != b[k])}


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("left", type=Path)
    parser.add_argument("right", type=Path)
    args = parser.parse_args()
    try:
        report = compare(args.left, args.right)
    except (OSError, ValueError) as error:
        print(json.dumps({"error": str(error)}, ensure_ascii=False), file=sys.stderr)
        sys.exit(2)
    print(json.dumps(report, ensure_ascii=False, indent=2))
    sys.exit(int(any(report[k] for k in ("changed", "left_only", "right_only"))))
