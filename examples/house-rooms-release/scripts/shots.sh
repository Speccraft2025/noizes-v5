#!/bin/sh
# Captures silent stills in headless Chrome (needs npm run serve on :4311): scripts/shots.sh <outdir> [extra query] [WxH]
# Views: front steps, corridor floor 1, rooms 01-03 (only rooms whose audio is supplied can be captured).
OUT="$1"; Q="$2"; SIZE="${3:-390,844}"; mkdir -p "$OUT"
CH="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
for v in outside hall 1 2 3; do
  "$CH" --headless=new --use-angle=metal --hide-scrollbars --window-size="$SIZE" --virtual-time-budget=6000 --screenshot="$OUT/$v.png" "http://localhost:4311/experience.html?view=$v$Q" >/dev/null 2>&1
  sips -s format jpeg -s formatOptions 82 -Z 1200 "$OUT/$v.png" --out "$OUT/$v.jpg" >/dev/null 2>&1; rm -f "$OUT/$v.png"
done; ls "$OUT"
