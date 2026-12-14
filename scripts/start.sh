#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
cache=prototype/.indra/docker
umask 077
mkdir -p "$cache/keys" prototype/.indra/orx/proof
for id in delta cedar model; do
  if ! test -s "$cache/keys/$id"; then openssl rand -hex 32 > "$cache/keys/$id"; fi
done
if ! test -f prototype/.indra/models/qwen.gguf; then
  (cd prototype && uv run --python 3.12 service/model.py)
fi
echo '6a1a2eb6d15622bf3c96857206351ba97e1af16c30d7a74ee38970e434e9407e  prototype/.indra/models/qwen.gguf' | shasum -a 256 -c -
case "$(docker info -f '{{.Architecture}}')" in
  aarch64|arm64) arch=arm64; digest=d9728b00903624972871c9c19d5c66a1851f8499d532c93666acf5a465454a5e ;;
  *) echo 'This OpenCode binary is pinned for Linux arm64.' >&2; exit 1;;
esac
if ! test -f "$cache/opencode.tgz"; then
  curl -fsSL --retry 3 -o "$cache/new.tgz" "https://github.com/anomalyco/opencode/releases/download/v2.4.5/opencode-linux-$arch.tar.gz"
  mv "$cache/new.tgz" "$cache/opencode.tgz"
fi
echo "$digest  $cache/opencode.tgz" | shasum -a 256 -c -
tar -xOf "$cache/opencode.tgz" opencode > "$cache/oc.new"
chmod 755 "$cache/oc.new"
if ! cmp -s "$cache/oc.new" "$cache/opencode"; then mv "$cache/oc.new" "$cache/opencode"; else rm "$cache/oc.new"; fi
docker compose up -d --build --wait "$@"

