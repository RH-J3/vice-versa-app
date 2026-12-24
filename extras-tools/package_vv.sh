#!/bin/bash
# EXTRAS: builds Vice Versa's release files exactly as Save Garage builds its own, by running copies of Save Garage's
# scripts/package_release.sh and build_linux.sh (Windows x64 zip, macOS zip, Linux tar.gz, SHA256SUMS.txt) with the name
# Vice Versa in the launchers, READMEs and file names. Data folders (SaveGarage) stay as they are, as the engine uses
# them. Save Garage's own scripts are not changed, so updates from Save Garage keep applying cleanly.
# What the copies have besides: the build stamp that live updates go by (live_pack.py, engine/extras_live.py), the native
# part in the Linux build too, and a Windows launcher that starts the app again when it asks for it (after an update).
set -euo pipefail
cd "$(dirname "$0")/.."
GEN=scripts/package_vv_generated.sh LINUX=scripts/build_vv_linux_generated.sh
trap 'rm -f "$GEN" "$LINUX"' EXIT
if ! python3 extras-tools/live_pack.py stamp; then     # a copy without its history: packages that don't look for updates
  echo "no build stamp: these packages won't have live updates"
  rm -f engine/live-build.json
fi
python3 - "$GEN" "$LINUX" <<'PY'
import os, re, sys

def script(source, target, changes):
    s = open(source, encoding='utf-8').read()
    for old, new in changes:
        if not s.count(old):
            raise SystemExit('%s has changed: %s' % (source, old))
        s = s.replace(old, new)
    with open(target, 'w', encoding='utf-8', newline='\n') as f:
        f.write(s)
    os.chmod(target, 0o755)

gen, linux = sys.argv[1:]
script('scripts/package_release.sh', gen, [
    ('Save Garage', 'Vice Versa'),
    ('"$OUT/SaveGarage-', '"$OUT/ViceVersa-'),
    ('sha256sum SaveGarage-', 'sha256sum ViceVersa-'),
    ('$STAGE/win/SaveGarage', '$STAGE/win/ViceVersa'),
    ('$STAGE/mac/SaveGarage', '$STAGE/mac/ViceVersa'),
    ('zip_dir "$STAGE/win" SaveGarage', 'zip_dir "$STAGE/win" ViceVersa'),
    ('zip_dir "$STAGE/mac" SaveGarage', 'zip_dir "$STAGE/mac" ViceVersa'),
    ('./scripts/build_linux.sh', './' + linux),
    # exit code 87: the app wants to be started again, in this window and without another browser tab
    ("""  '"%~dp0app\\python\\python.exe" "%~dp0app\\engine\\main.py" --open %* || pause & exit /b' > """,
     """  'set VICE_VERSA_AGAIN=87' \\
  ':run' \\
  '"%~dp0app\\python\\python.exe" "%~dp0app\\engine\\main.py" --open %*' \\
  'if %errorlevel%==87 (set SAVEGARAGE_NO_BROWSER=1& goto run)' \\
  'if not %errorlevel%==0 pause' > """),
])
more = ''.join(' --add-data "$ROOT/%s:%s"' % x for x in (('engine/live-build.json', 'engine'), ('engine/native', 'native'))
               if os.path.exists(x[0]))
script('scripts/build_linux.sh', linux, [('--add-data "$ROOT/LICENSE:."', '--add-data "$ROOT/LICENSE:."' + more)])
PY
bash "$GEN"
