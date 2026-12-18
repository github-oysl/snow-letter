#!/usr/bin/env bash
# Deploy only the shared Pages assets and public Studio files.
set -euo pipefail
cd "$(dirname "$0")/../.."
host=${1:?Usage: bash deploy/studio/publish.sh SSH_ALIAS [--keep-lite]}
if [[ ! $host =~ ^[a-zA-Z0-9][a-zA-Z0-9_@.-]*$ || $# -gt 2 ]]; then exit 2; fi
if [[ $# -eq 2 && ${2:-} != --keep-lite ]]; then exit 2; fi
if [[ -n $(git status --porcelain) ]]; then
  echo 'Please use a clean checkout.' >&2
  exit 1
fi
npm run build:pages
version=$(git rev-parse --short=12 HEAD)
stage=$(mktemp -d)
trap 'rm -rf -- "$stage"' EXIT
mkdir -p "$stage/site/static" "$stage/site/lite"
cp apps/studio/dist/README.txt "$stage/site/"
node --input-type=module - "$stage/site" <<'JS'
import { unzipSync } from 'fflate'
import { readFileSync, writeFileSync } from 'node:fs'
const files = unzipSync(readFileSync('releases/snow-letter-pages.zip'))
for (const [name, bytes] of Object.entries(files)) {
  if (['index.html', 'licenses.txt'].includes(name) || /^static\/[a-f0-9]{20}-[\w.-]+$/.test(name))
    writeFileSync(process.argv[2] + '/' + name, bytes)
}
JS
if [[ ${2:-} != --keep-lite ]]; then
  cp apps/studio/dist/index-lite.html "$stage/site/lite/index.html"
fi
ssh_flags=(-o BatchMode=yes -o StrictHostKeyChecking=yes)
(
  cd "$stage/site"
  for file in index.html lite/index.html static/*-heif.js; do
    if [[ -f $file ]]; then gzip -9nc "$file" > "$file.gz"; fi
  done
  node --input-type=module <<'JS' > ../SHA256SUMS
import { readFileSync, readdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
for (const entry of readdirSync('.', { recursive: true, withFileTypes: true })) {
  if (!entry.isFile()) continue
  const name = entry.parentPath + '/' + entry.name
  console.log(createHash('sha256').update(readFileSync(name)).digest('hex') + '  ' + name)
}
JS
  cd ..
  COPYFILE_DISABLE=1 tar --exclude='index.html' -cf - site SHA256SUMS
) | ssh "${ssh_flags[@]}" "$host" 'set -eu
  work=$(mktemp -d /tmp/snow-studio.XXXXXXXX)
  cd "$work"
  tar --no-same-owner -xf -
  cd site
  if [ ! -e lite/index.html.gz ]; then
    cp /var/www/snow-letter/current/lite/index.html.gz lite/
    (cd /var/www/snow-letter/current && sha256sum lite/index.html lite/index.html.gz) >> ../SHA256SUMS
  fi
  for page in index.html lite/index.html; do gzip -dc "$page.gz" > "$page"; done
  sha256sum -c --quiet ../SHA256SUMS >&2
  echo "$work"' > "$stage/remote"
remote=$(cat "$stage/remote")
[[ $remote =~ ^/tmp/snow-studio\.[a-zA-Z0-9]+$ ]]
ssh "${ssh_flags[@]}" "$host" "bash -s -- $remote $version" < deploy/studio/activate.sh
