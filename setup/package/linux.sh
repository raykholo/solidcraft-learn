#!/usr/bin/env bash
# Builds the Linux downloads: an AppImage that can update itself in place, its .zsync, and a .deb.
# The AppImage part started from our own Dutchman Print (Apache-2.0).
# usage: setup/package/linux.sh VERSION PROGRAM ARTWORK OUTPUT_FOLDER WORK_FOLDER
set -euo pipefail
fail() { echo "linux: $*" >&2; exit 1; }
[ $# = 5 ] || fail "usage: linux.sh VERSION PROGRAM ARTWORK OUTPUT_FOLDER WORK_FOLDER"
[[ $1 =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || fail "the version has to look like 0.1.16"
version=$1 program=$(realpath "$2") art=$(realpath "$3")
mkdir -p "$4" "$5"
out=$(realpath "$4") work=$(mktemp -d "$(realpath "$5")/linux.XXXXXX")
root=$(cd "$(dirname "$0")/../.." && pwd)
id=io.github.raykholo.solidcraft_learn
for tool in curl sha256sum file zsyncmake dpkg-deb; do command -v "$tool" >/dev/null || fail "install $tool first"; done
[ "$("$program" --version)" = "solidcraft-learn $version" ] || fail "the program is not version $version"

# What both packages hold.
tree() {
  install -Dm755 "$program" "$1/usr/bin/solidcraft-learn"
  install -Dm644 "$root/setup/package/$id.desktop" "$1/usr/share/applications/$id.desktop"
  install -Dm644 "$root/setup/package/$id.metainfo.xml" "$1/usr/share/metainfo/$id.metainfo.xml"
  sed -i "s/@VERSION@/$version/; s/@DATE@/$(date -u +%F)/" "$1/usr/share/metainfo/$id.metainfo.xml"
  install -Dm644 "$root/setup/art/icon.svg" "$1/usr/share/icons/hicolor/scalable/apps/$id.svg"
  for size in 16 24 32 48 64 128 256 512; do
    install -Dm644 "$art/icon-$size.png" "$1/usr/share/icons/hicolor/${size}x$size/apps/$id.png"
  done
  local doc="$1/usr/share/doc/solidcraft-learn"
  install -Dm644 "$root/LICENSE" "$doc/copyright"
  install -Dm644 "$root/content/LICENSE.md" "$doc/LICENSE-lessons.md"
  install -Dm644 "$root/setup/app/third-party.txt" "$doc/third-party.txt"
}

# The AppImage.
get() { # address, file, checksum
  curl -fsSL --retry 3 --connect-timeout 20 --max-time 300 -o "$work/$2" "$1"
  echo "$3  $work/$2" | sha256sum --check --strict --quiet - || fail "$2 is not the file we checked"
  chmod +x "$work/$2"
}
get https://github.com/AppImage/appimagetool/releases/download/1.9.1/appimagetool-x86_64.AppImage appimagetool ed4ce84f0d9caff66f50bcca6ff6f35aae54ce8135408b3fa33abfc3cb384eb0
get https://github.com/AppImage/type2-runtime/releases/download/20251108/runtime-x86_64 runtime 2fca8b443c92510f1483a883f60061ad09b46b978b2631c807cd873a47ec260d
dir="$work/SolidCraftLearn.AppDir"
tree "$dir"
install -m755 "$root/setup/package/AppRun" "$dir/AppRun"
install -m644 "$root/setup/package/$id.desktop" "$dir/$id.desktop"
install -m644 "$art/icon-256.png" "$dir/$id.png"
ln -s "$id.png" "$dir/.DirIcon"
name="SolidCraft-Learn-$version-linux-x86_64.AppImage"
(cd "$work" && ARCH=x86_64 APPIMAGE_EXTRACT_AND_RUN=1 ./appimagetool --no-appstream --runtime-file runtime \
  -u "gh-releases-zsync|raykholo|solidcraft-learn|latest|SolidCraft-Learn-*-linux-x86_64.AppImage.zsync" "$dir" "$name")
[ -s "$work/$name" ] && [ -s "$work/$name.zsync" ] || fail "appimagetool did not make the AppImage and its .zsync"
[ "$(APPIMAGE_EXTRACT_AND_RUN=1 "$work/$name" --version)" = "solidcraft-learn $version" ] || fail "the AppImage does not start"

# The .deb. SolidCraft is suggested, not required: it can come from an AppImage, too.
deb="$work/deb"
tree "$deb"
mkdir "$deb/DEBIAN"
cat > "$deb/DEBIAN/control" <<CONTROL
Package: solidcraft-learn
Version: $version
Architecture: amd64
Maintainer: SolidCraft Learn contributors <noreply@github.com>
Installed-Size: $(du -sk "$deb/usr" | cut -f1)
Depends: libc6 (>= 2.35), libgl1, libegl1, libxkbcommon0, libx11-6, libxcursor1, libxi6, libxkbcommon-x11-0
Recommends: xdg-desktop-portal
Suggests: solidcraft
Section: education
Priority: optional
Homepage: https://github.com/raykholo/solidcraft-learn
Description: free course for the CAD app SolidCraft
 Adds the SolidCraft Learn lessons to SolidCraft and opens them.
 You learn to design 3D parts step by step, inside the app itself.
CONTROL
debname="solidcraft-learn_${version}_amd64.deb"
dpkg-deb --root-owner-group -Zxz --build "$deb" "$work/$debname"
mv "$work/$name" "$work/$name.zsync" "$work/$debname" "$out/"
echo "$out/$name"; echo "$out/$debname"
