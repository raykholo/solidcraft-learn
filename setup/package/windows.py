#!/usr/bin/env python3
"""Builds the Windows installer with one checked version of Inno Setup. Runs on Windows only.

Started from our own installer of Dutchman Print (Apache-2.0).
usage: windows.py VERSION PROGRAM.exe ARTWORK OUTPUT_FOLDER WORK_FOLDER"""
import hashlib
from pathlib import Path
import subprocess
import sys
import urllib.request

ROOT = Path(__file__).resolve().parents[2]
INNO = "https://github.com/jrsoftware/issrc/releases/download/is-7_1_1/innosetup-7.1.1-x64.exe"
INNO_SHA256 = "8a5a6711c3766a6e5fb74f280ba0e3551e719ce94538d901fdbd1f8f9920b3f0"


def main(version, program, art, output, work):
    work.mkdir(parents=True, exist_ok=True)
    output.mkdir(parents=True, exist_ok=True)
    setup, compiler = work / "innosetup.exe", work / "inno/ISCC.exe"
    if not setup.exists():
        with urllib.request.urlopen(INNO, timeout=120) as source:
            setup.write_bytes(source.read())
    if hashlib.sha256(setup.read_bytes()).hexdigest() != INNO_SHA256:
        raise SystemExit("windows: the downloaded Inno Setup is not the one we checked")
    subprocess.run([setup, "/VERYSILENT", "/SUPPRESSMSGBOXES", "/NORESTART", "/SP-", "/CURRENTUSER", "/NOICONS", "/TASKS=",
                    f"/DIR={compiler.parent}"], check=True, timeout=300)
    subprocess.run([compiler, f"/DVersion={version}", f"/DProgram={program}", f"/DArt={art}", f"/DRoot={ROOT}", f"/O{output}",
                    f"/FSolidCraft-Learn-{version}-windows-setup", ROOT / "setup/package/windows.iss"], check=True, timeout=300)
    made = output / f"SolidCraft-Learn-{version}-windows-setup.exe"
    if not made.is_file():
        raise SystemExit(f"windows: {made.name} was not made")
    print(made)


if __name__ == "__main__":
    if len(sys.argv) != 6:
        raise SystemExit(__doc__)
    main(sys.argv[1], *(Path(a).resolve() for a in sys.argv[2:]))
