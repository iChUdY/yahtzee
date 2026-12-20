#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ -n "$(git status --porcelain)" ]]; then echo "Nejdřív commitni změny." >&2; exit 1; fi
npm run build
stage="$(mktemp -d)"
trap 'rm -rf "$stage"' EXIT
cp -R dist server package.json package-lock.json hub.json "$stage/"
release="$(git rev-parse --short HEAD)"
printf '%s\n' "$release" > "$stage/RELEASE"
node "$HOME/Hosting/public_html/.hub/clients/hub.mjs" deploy "$stage" --name yahtzee "$@"
got="$(curl -fsS https://hosting.pilsfree.net/chudy/yahtzee/api/health | node -pe 'JSON.parse(require("fs").readFileSync(0)).release')"
if [[ "$got" != "$release" ]]; then echo "Očekávám release $release, běží $got" >&2; exit 1; fi
printf 'HUB: https://hosting.pilsfree.net/chudy/yahtzee/ (%s)\n' "$got"
