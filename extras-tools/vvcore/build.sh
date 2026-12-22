#!/bin/bash
# EXTRAS: builds vvcore (the native jsonedit scanner, engine/extras_native.py) into engine/native/.
# Needs only rustc (no crates). Windows from Linux: rustup target add x86_64-pc-windows-gnu + mingw-w64.
#   bash extras-tools/vvcore/build.sh            this computer's library
#   bash extras-tools/vvcore/build.sh windows    also vvcore.dll for Windows x64
set -euo pipefail
cd "$(dirname "$0")/../.."
mkdir -p engine/native
SRC=extras-tools/vvcore/vvcore.rs
FLAGS=(--edition 2021 -O --crate-type cdylib -C panic=abort -C codegen-units=1 -C strip=symbols)
case "$(uname -s)" in
  Darwin) rustc "${FLAGS[@]}" "$SRC" -o engine/native/libvvcore.dylib ;;
  Linux) rustc "${FLAGS[@]}" "$SRC" -o engine/native/libvvcore.so ;;
  MINGW*|MSYS*|CYGWIN*) rustc "${FLAGS[@]}" "$SRC" -o engine/native/vvcore.dll ;;
esac
if [ "${1:-}" = windows ]; then
  rustc "${FLAGS[@]}" --target x86_64-pc-windows-gnu "$SRC" -o engine/native/vvcore.dll
fi
rm -f engine/native/*.dll.a
ls -la engine/native
