#!/bin/sh
# Keep the workspace runtime independent of other OpenCode installations.
set -eu
cd "$(dirname "$0")/../prototype"
test "$(uname -sm)" = 'Darwin arm64' || { echo 'Use INDRA_OPENCODE for this platform.' >&2; exit 1; }
mkdir -p .indra
tmp=$(mktemp -d .indra/runtime.XXXXXX)
trap 'rm -rf "$tmp"' EXIT
curl -fsSL --retry 3 https://github.com/anomalyco/opencode/releases/download/v2.5.1/opencode-darwin-arm64.zip -o "$tmp/oc.zip"
echo "f24bb17c7176a9064827b5098d953583aed4df89b01432ae99abfe3e6068e5ca  $tmp/oc.zip" | shasum -a 256 -c -
unzip -q "$tmp/oc.zip" opencode -d "$tmp"
"$tmp/opencode" --version
mv "$tmp/opencode" .indra/opencode-2.5.1
