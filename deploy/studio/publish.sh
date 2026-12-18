#!/usr/bin/env bash
# Run from a clean checkout. Deploy the editor only, never a private site or a gift.
set -euo pipefail
cd "$(dirname "$0")/../.."
host=${1:?Usage: bash deploy/studio/publish.sh SSH_ALIAS}
if [[ ! $host =~ ^[a-zA-Z0-9][a-zA-Z0-9_@.-]*$ ]]; then exit 2; fi
if [[ -n $(git status --porcelain) ]]; then
  echo 'Please use a clean checkout.' >&2
  exit 1
fi
npm run build:studio
version=$(git rev-parse --short=12 HEAD)
stage=$(mktemp -d)
trap 'rm -rf -- "$stage"' EXIT
mkdir -p "$stage/site/lite"
for name in licenses.txt README.txt; do cp "apps/studio/dist/$name" "$stage/site/"; done
cp apps/studio/dist/index.html "$stage/site/"
cp apps/studio/dist/index-lite.html "$stage/site/lite/index.html"
ssh_flags=(-o BatchMode=yes -o StrictHostKeyChecking=yes)
(
  cd "$stage/site"
  for file in index.html lite/index.html; do gzip -9nc "$file" > "$file.gz"; done
  node --input-type=module <<'JS' > ../SHA256SUMS
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
for (const name of ['index.html', 'lite/index.html', 'index.html.gz', 'lite/index.html.gz', 'licenses.txt', 'README.txt'])
  console.log(createHash('sha256').update(readFileSync(name)).digest('hex') + '  ' + name)
JS
  cd ..
  COPYFILE_DISABLE=1 tar -cf - site/index.html.gz site/lite/index.html.gz site/README.txt site/licenses.txt SHA256SUMS
) | ssh "${ssh_flags[@]}" "$host" 'set -eu
  work=$(mktemp -d /tmp/snow-studio.XXXXXXXX)
  cd "$work"
  tar --no-same-owner -xf -
  cd site
  for page in index.html lite/index.html; do gzip -dc "$page.gz" > "$page"; done
  sha256sum -c ../SHA256SUMS >&2
  echo "$work"' > "$stage/remote"
remote=$(cat "$stage/remote")
[[ $remote =~ ^/tmp/snow-studio\.[a-zA-Z0-9]+$ ]]
ssh "${ssh_flags[@]}" "$host" "bash -s -- $remote $version" < deploy/studio/activate.sh
