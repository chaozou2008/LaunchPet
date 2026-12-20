#!/usr/bin/env bash
# 把发布包推到 GitHub Pages（gh-pages 分支，强制覆盖）：https://chaozou2008.github.io/LaunchPet/
# 先构建发布包：bash tools/build.sh web-mobile false
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SRC="$ROOT/build/web-mobile"
[ -f "$SRC/index.html" ] || { echo "no build at $SRC"; exit 1; }
TMP="$(mktemp -d)"
cp -r "$SRC/." "$TMP/"
touch "$TMP/.nojekyll"
cd "$TMP"
git init -q -b gh-pages
git config core.autocrlf false
git config user.name "$(git -C "$ROOT" log -1 --format=%an)"
git config user.email "$(git -C "$ROOT" log -1 --format=%ae)"
git add -A
git commit -q -m "Web build $(date +%F) from $(git -C "$ROOT" rev-parse --short HEAD)"
git push -f "$(git -C "$ROOT" remote get-url origin)" gh-pages
rm -rf "$TMP"
echo "deployed: https://chaozou2008.github.io/LaunchPet/ (GitHub 约 1 分钟后生效)"
