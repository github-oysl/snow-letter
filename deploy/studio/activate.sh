#!/usr/bin/env bash
# Invoked over SSH after upload. Versioned, root-owned, immutable web roots.
set -euo pipefail
work=$1
version=$2
[[ $work =~ ^/tmp/snow-studio\.[a-zA-Z0-9]+$ && $version =~ ^[a-f0-9]{7,40}$ ]]
cd "$work/site"
sha256sum -c --quiet ../SHA256SUMS
root=/var/www/snow-letter
release=$root/releases/$version
sudo -n install -d -m 755 "$root" "$root/releases" "$root/acme"
if [[ ! -d $release ]]; then
  tmp=$(sudo -n mktemp -d "$root/releases/.install.XXXXXXXX")
  sudo -n install -d -m 755 "$tmp/lite" "$tmp/static"
  sudo -n install -m 644 static/* "$tmp/static/"
  sudo -n install -m 644 index.html index.html.gz licenses.txt README.txt "$tmp/"
  sudo -n install -m 644 lite/index.html lite/index.html.gz "$tmp/lite/"
  sudo -n chmod 755 "$tmp"
  (cd "$tmp"; sha256sum -c --quiet "$work/SHA256SUMS")
  sudo -n mv -T "$tmp" "$release"
fi
(cd "$release"; sha256sum -c --quiet "$work/SHA256SUMS")
if [[ -L $root/current ]]; then printf 'Previous release: %s\n' "$(readlink "$root/current")"; fi
link="$root/.next-${work##*.}"
sudo -n ln -s "$release" "$link"
sudo -n mv -Tf "$link" "$root/current"
printf 'Active release: %s\n' "$(readlink "$root/current")"
cd /
rm -f -- "$work"/site/static/* "$work"/site/{index.html,index.html.gz,licenses.txt,README.txt,lite/index.html,lite/index.html.gz} "$work/SHA256SUMS"
rmdir "$work/site/static" "$work/site/lite" "$work/site" "$work"
