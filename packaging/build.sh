#!/bin/bash
# Builds the Windows installer and the Arch package on Linux.
#   packaging/build.sh          both
#   packaging/build.sh win      Windows only
#   packaging/build.sh arch     Arch only
# Needs: node 20+, npm, curl, unzip, gcc, nsis, makepkg (Ubuntu: nsis makepkg libarchive-tools zstd fakeroot)
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/.." && pwd); WHAT=${1:-all}; ELECTRON=45.8.2; SHERPA=1.13.8
V=$(node -p "require('$ROOT/app/package.json').version"); C=$ROOT/.cache; B=$ROOT/build; mkdir -p "$C" "$B" "$ROOT/dist"

electron() { # platform
  local f=electron-v$ELECTRON-$1.zip u=https://github.com/electron/electron/releases/download/v$ELECTRON
  [ -f "$C/SHASUMS256.txt" ] || curl -fsSL -o "$C/SHASUMS256.txt" $u/SHASUMS256.txt
  [ -f "$C/$f" ] || curl -fL --retry 3 -o "$C/$f" $u/$f
  (cd "$C" && grep " \*\?$f\$" SHASUMS256.txt | sed 's/ \*/  /' | sha256sum -c -)
}
native() { [ -f "$C/$1-$SHERPA.tgz" ] || (cd "$C" && npm pack "$1@$SHERPA" >/dev/null); }   # speech engine, one build per system
[ -d "$ROOT/app/node_modules/@muse-code/sdk" ] && [ -d "$ROOT/app/node_modules/onnxruntime-web" ] && [ -d "$ROOT/app/node_modules/@mediapipe/tasks-vision" ] && [ -d "$ROOT/app/node_modules/qrcode-generator" ] && [ -d "$ROOT/app/node_modules/ws" ] || (cd "$ROOT/app" && npm ci --ignore-scripts --no-audit --no-fund)
[ -d "$ROOT/packaging/node_modules/resedit" ] || (cd "$ROOT/packaging" && npm ci --ignore-scripts --no-audit --no-fund)

fill() { # target folder, system
  local N=$ROOT/app/node_modules; mkdir -p "$1/node_modules/@muse-code/sdk/dist"
  cp -r "$ROOT"/app/{main,mind,voice,hands,brains,ui,lang,assets,package.json} "$1/"; cp "$ROOT/THIRD_PARTY.md" "$ROOT/LICENSE" "$1/"
  cp "$N"/@muse-code/sdk/{package.json,LICENSE} "$1/node_modules/@muse-code/sdk/"; cp -r "$N/@muse-code/sdk/dist/src" "$1/node_modules/@muse-code/sdk/dist/"; find "$1/node_modules/@muse-code" -name '*.d.ts' -delete
  # The engine his own brain runs on: one file for every system, and only the parts that are used.
  mkdir -p "$1"/node_modules/{onnxruntime-web/dist,onnxruntime-common/dist}; cp "$N"/onnxruntime-web/dist/{ort.node.min.js,ort-wasm-simd-threaded.mjs,ort-wasm-simd-threaded.wasm} "$1/node_modules/onnxruntime-web/dist/"; cp "$N/onnxruntime-web/package.json" "$1/node_modules/onnxruntime-web/"
  cp -r "$N/onnxruntime-common/dist/cjs" "$1/node_modules/onnxruntime-common/dist/"; cp "$N/onnxruntime-common/package.json" "$1/node_modules/onnxruntime-common/"; find "$1/node_modules/onnxruntime-common" -name '*.map' -delete
  mkdir -p "$1/node_modules/ical.js/dist"; cp "$N"/ical.js/{package.json,LICENSE} "$1/node_modules/ical.js/"; cp "$N/ical.js/dist/ical.es5.cjs" "$1/node_modules/ical.js/dist/"
  mkdir -p "$1/node_modules/qrcode-generator/dist"; cp "$N/qrcode-generator/package.json" "$1/node_modules/qrcode-generator/"; cp "$N"/qrcode-generator/dist/qrcode.{js,mjs} "$1/node_modules/qrcode-generator/dist/"
  mkdir -p "$1/node_modules/ws"; cp -r "$N"/ws/{package.json,LICENSE,index.js,lib} "$1/node_modules/ws/"
  # The engine behind his eyes: one of its four builds, the one that runs in a worker.
  mkdir -p "$1/node_modules/@mediapipe/tasks-vision/wasm"; cp "$N"/@mediapipe/tasks-vision/{package.json,LICENSE,NOTICE,vision_bundle.mjs} "$1/node_modules/@mediapipe/tasks-vision/"; cp "$N"/@mediapipe/tasks-vision/wasm/vision_wasm_module_internal.{js,wasm} "$1/node_modules/@mediapipe/tasks-vision/wasm/"; chmod -R u=rwX,go=rX "$1/node_modules/@mediapipe"
  cp -r "$N/sherpa-onnx-node" "$1/node_modules/"; mkdir -p "$1/node_modules/sherpa-onnx-$2-x64"
  native sherpa-onnx-$2-x64; tar xzf "$C/sherpa-onnx-$2-x64-$SHERPA.tgz" -C "$1/node_modules/sherpa-onnx-$2-x64" --strip-components=1
  if [ "$2" = win ]; then
    rm -rf "$1"/hands/{linux.js,uinput.c,bin,atspi_reader.py,above.py}; mkdir -p "$1/node_modules/7zip-bin/win/x64"
    cp "$N/7zip-bin/win/x64/7za.exe" "$1/node_modules/7zip-bin/win/x64/"; cp "$N"/7zip-bin/{package.json,index.js} "$1/node_modules/7zip-bin/"
  else
    rm -rf "$1"/hands/{windows.js,host.ps1,watch.cs,bin} "$1/assets/icon.ico"; mkdir -p "$1/hands/bin"; gcc -O2 -static -s -Wall -o "$1/hands/bin/jarvis-input" "$1/hands/uinput.c"
  fi
}
slim() { rm -f resources/default_app.asar version; find locales -type f ! -name 'en-US.pak' ! -name 'en-GB.pak' ! -name 'it.pak' ! -name 'ar.pak' -delete; }
fresh() { find "$B" -mindepth 1 -maxdepth 1 -name "$1" -exec rm -r {} +; mkdir -p "$B/$1"; }

if [ "$WHAT" != arch ]; then
  electron win32-x64; fresh win; cd "$B/win"; unzip -qo "$C/electron-v$ELECTRON-win32-x64.zip"; slim; mv electron.exe Jarvis.exe
  fill "$B/win/resources/app" win; node "$ROOT/packaging/brand.mjs" "$B/win/Jarvis.exe" "$V"
  makensis -V2 -DVERSION="$V" -DROOT="$ROOT" "$ROOT/packaging/setup.nsi"
fi
if [ "$WHAT" != win ]; then
  electron linux-x64; fresh arch; mkdir -p "$B/arch/src/jarvis"; cd "$B/arch/src/jarvis"; unzip -qo "$C/electron-v$ELECTRON-linux-x64.zip"; slim; mv electron jarvis
  fill "$B/arch/src/jarvis/resources/app" linux; cp "$ROOT"/packaging/arch/* "$B/arch/"; cd "$B/arch"
  MK="env PACMAN=true JARVIS_VERSION=$V PKGDEST=$B/arch makepkg -f -d --noextract --skipinteg --nocheck"
  if [ "$(id -u)" = 0 ]; then id builder >/dev/null 2>&1 || useradd -m builder; chown -R builder "$B/arch"; su builder -c "cd '$B/arch' && $MK"; else $MK; fi
  cp "$B"/arch/jarvis-"$V"-*.pkg.tar.zst "$ROOT/dist/"
fi
cd "$ROOT/dist" && sha256sum ./*"$V"* | tee SHA256SUMS.txt
