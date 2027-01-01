#!/usr/bin/env python3
"""Writes the licenses of everything that is built into the app, from the sources cargo has already fetched.
usage: licenses.py [OUTPUT] (default setup/app/third-party.txt); with --check it only says whether the file is current."""
import json
from pathlib import Path
import re
import subprocess
import sys

APP = Path(__file__).resolve().parents[1] / "app"
TARGETS = ("x86_64-unknown-linux-gnu", "x86_64-pc-windows-msvc", "aarch64-apple-darwin", "x86_64-apple-darwin")
ALLOWED = {"MIT", "MIT-0", "Apache-2.0", "BSD-2-Clause", "BSD-3-Clause", "0BSD", "ISC", "Zlib", "BSL-1.0", "CC0-1.0", "Unlicense",
           "Unicode-3.0", "Ubuntu-font-1.0", "OFL-1.1", "UFL-1.0", "MPL-2.0", "Apache-2.0 WITH LLVM-exception", "LicenseRef-UFL-1.0"}


def built_in():
    """The packages that end up in the program, on any of the systems. Build tools are left out."""
    found = {}
    for target in TARGETS:
        data = json.loads(subprocess.run(["cargo", "metadata", "--locked", "--format-version=1", "--filter-platform", target, "--manifest-path", str(APP / "Cargo.toml")],
                                         check=True, capture_output=True, text=True).stdout)
        packages, nodes = ({p["id"]: p for p in data["packages"]}, {n["id"]: n for n in data["resolve"]["nodes"]})
        todo = [data["resolve"]["root"]]
        seen = set(todo)
        while todo:
            for dep in nodes[todo.pop()]["deps"]:
                macro = any("proc-macro" in t["kind"] for t in packages[dep["pkg"]]["targets"])
                if dep["pkg"] not in seen and not macro and any(k["kind"] is None for k in dep["dep_kinds"]):
                    seen.add(dep["pkg"])
                    todo.append(dep["pkg"])
        found |= {(packages[i]["name"], packages[i]["version"]): packages[i] for i in seen - {data["resolve"]["root"]}}
    return [found[k] for k in sorted(found)]


def allowed(text):
    """True if one side of every OR can be used, all of it allowed."""
    text = (text or "").replace("/", " OR ")
    parts = re.sub(r"[()]", " ", text)
    return any(all(p.strip() in ALLOWED for p in re.split(r"\bAND\b", side)) for side in re.split(r"\bOR\b", parts))


def main(output, check):
    texts, lines = {}, ["SolidCraft Learn is built with these parts. Each keeps its own license.", ""]
    for p in built_in():
        if not allowed(p["license"]):
            raise SystemExit(f"licenses: {p['name']} {p['version']} has the license {p['license']}, which we don't use")
        lines.append(f"{p['name']} {p['version']}  ({p['license']})")
        folder = Path(p["manifest_path"]).parent
        for file in sorted(folder.rglob("*")):
            if file.is_file() and re.match(r"(licen[cs]e|copying|notice|ofl|ufl)", file.name, re.I) and file.suffix.lower() in ("", ".txt", ".md") or file.name in ("LICENSE-MIT", "LICENSE-APACHE", "LICENSE-ZLIB"):
                text = "\n".join(l.rstrip() for l in file.read_text(encoding="utf-8", errors="replace").splitlines()).strip()
                texts.setdefault(text, []).append(f"{p['name']} {p['version']}")
    for text, names in texts.items():
        lines += ["", "=" * 78, "For " + ", ".join(dict.fromkeys(names)) + ":", "", *text.splitlines()]
    made = "\n".join(lines) + "\n"
    if check:
        if output.read_text(encoding="utf-8") != made:
            raise SystemExit("licenses: third-party.txt is old. Run setup/package/licenses.py")
    else:
        output.write_text(made, encoding="utf-8", newline="\n")
    print(f"{output.name}: {len(made) // 1024} KB")


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if a != "--check"]
    main(Path(args[0]) if args else APP / "third-party.txt", "--check" in sys.argv)
