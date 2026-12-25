#!/bin/bash
# The plugin job of .github/workflows/ci.yml, for running before a push: both test sets, both builds, the plugin
# check, the plugin's test cases and the fuel of the re-check. Needs Rust and Node; fetches wasm-tools and
# SolidCraft's cli into ./.ci-tools.
set -euo pipefail
cd "$(dirname "$0")/.."
T=$PWD/.ci-tools; V=$(cat .solidcraft-version); mkdir -p "$T"
W=wasm-tools-1.264.0-x86_64-linux; S=solidcraft-$V-linux-x86_64; R=https://github.com/tangency-labs/solidcraft/releases/download/v$V
[ -d "$T/$W" ] || curl -fsSL --retry 3 "https://github.com/bytecodealliance/wasm-tools/releases/download/v1.264.0/$W.tar.gz" | tar xz -C "$T"
if [ ! -d "$T/$S" ]; then
  (cd "$T" && curl -fsSL --retry 3 -O "$R/$S.tar.gz" -O "$R/SHA256SUMS.txt" && grep " $S.tar.gz\$" SHA256SUMS.txt | sha256sum -c - && tar xzf "$S.tar.gz" && rm "$S.tar.gz")
fi
# A machine without zip: the same through Python (only "zip -q -X -D -r <file> <paths>", as build-plugin.mjs calls it).
if ! command -v zip >/dev/null; then
  mkdir -p "$T/zip" && cat > "$T/zip/zip" <<'EOF'
#!/usr/bin/env python3
import os, sys, zipfile
out, *paths = [a for a in sys.argv[1:] if not a.startswith("-")]
with zipfile.ZipFile(out, "a" if os.path.exists(out) else "w", zipfile.ZIP_DEFLATED) as z:
    for p in paths:
        for f in [p] if os.path.isfile(p) else sorted(os.path.join(d, n) for d, _, ns in os.walk(p) for n in ns):
            z.write(f)
EOF
  chmod +x "$T/zip/zip"; PATH=$T/zip:$PATH
fi
export PATH=$T/$W:$PATH SOLIDCRAFT_CLI=$T/$S/bin/solidcraft-cli
rustup target add wasm32-unknown-unknown 2>/dev/null || true
cargo test --manifest-path plugin/learn-src/Cargo.toml --lib
cargo test --manifest-path plugin/learn-src/Cargo.toml --lib --features next
npm run plugin:build
npm run plugin:build:next
node tools/check-next.mjs
npm run plugin:test
cargo test --manifest-path plugin/fuel/Cargo.toml
npm run fuel:record
npm run fuel
npm run fuel:next
echo "plugin job: all passed"
