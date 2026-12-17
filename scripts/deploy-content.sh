#!/usr/bin/env bash
# Uploads the built content (dist-content-draft) to Cloudflare Pages.
# The first run opens the browser so you can log in to Cloudflare (wrangler login).
#
#   npm run content:deploy
#
# Afterwards put the printed https://….pages.dev/ address into app.json -> expo.extra.contentBaseUrl.
set -euo pipefail
cd "$(dirname "$0")/.."

DIR="${CONTENT_DIR:-dist-content-draft}"
PROJECT="${PAGES_PROJECT:-quran-content-kumail}"

[ -f "$DIR/manifest.json" ] || { echo "No $DIR/manifest.json. Build the content first."; exit 1; }
BIG=$(find "$DIR" -type f -size +25M | head -1)
[ -z "$BIG" ] || { echo "$BIG is over 25 MB, which Cloudflare Pages does not accept."; exit 1; }

npx --yes wrangler@latest whoami >/dev/null 2>&1 || npx --yes wrangler@latest login

# Create the project only if this account does not have it yet; show any error.
if ! npx --yes wrangler@latest pages project list 2>/dev/null | grep -q " $PROJECT "; then
  npx --yes wrangler@latest pages project create "$PROJECT" --production-branch main
fi

npx --yes wrangler@latest pages deploy "$DIR" --project-name "$PROJECT" --branch main --commit-dirty=true

echo
echo "Done. Your content address is shown above (https://$PROJECT.pages.dev/ or similar)."
echo "Check it: open https://$PROJECT.pages.dev/manifest.json in a browser."
