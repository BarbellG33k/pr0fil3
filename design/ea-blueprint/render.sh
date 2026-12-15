#!/usr/bin/env bash
# Rebuild the EA blueprint diagram in all styles and export 3200x1800 PNGs to assets/.
set -euo pipefail
cd "$(dirname "$0")"
CHROME="${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
python3 -I build.py out >/dev/null
for s in editorial dashboard schematic; do
  "$CHROME" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=2 \
    --window-size=1600,900 --virtual-time-budget=4000 \
    --screenshot="$PWD/../../assets/ea-blueprint-$s.png" "file://$PWD/out/$s.html" 2>/dev/null
  echo "assets/ea-blueprint-$s.png"
done
