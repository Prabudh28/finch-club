#!/usr/bin/env bash
# Builds both apps into one static site: site/guest and site/admin (the layout GitHub Pages serves).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
pnpm -C "$ROOT" -r --filter @club/guest --filter @club/admin build
rm -rf "$ROOT/site" && mkdir -p "$ROOT/site"
cp -r "$ROOT/apps/guest/dist" "$ROOT/site/guest"
cp -r "$ROOT/apps/admin/dist" "$ROOT/site/admin"
cat > "$ROOT/site/index.html" <<'HTML'
<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Finch Club demo</title><meta http-equiv="refresh" content="0; url=guest/?t=gf-t12"></head>
<body><p><a href="guest/?t=gf-t12">Guest menu</a> · <a href="admin/">Staff and manager console</a></p></body></html>
HTML
touch "$ROOT/site/.nojekyll"
echo "Site built in $ROOT/site"
