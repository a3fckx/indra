#!/bin/sh
# Optional Apple Silicon encoder, run as the same Mac account as the Indra worker.
set -eu
umask 077
dest="$HOME/.local/share/indra/embeddings"
mkdir -p "$dest"
if [ ! -x "$dest/.venv/bin/python" ]; then
  uv venv --python 3.12 "$dest/.venv"
fi
uv pip install --python "$dest/.venv/bin/python" 'onnxruntime==1.23.2' 'tokenizers==0.22.1' 'numpy==2.3.5'
source_url=https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2/resolve/1110a243fdf4706b3f48f1d95db1a4f5529b4d41
stage=$(mktemp -d "$dest/setup.XXXXXX")
trap 'rm -f "$stage/model.onnx" "$stage/tokenizer.json"; rmdir "$stage"' EXIT
install_asset(){
  if [ -f "$dest/$2" ] && [ "$(shasum -a 256 "$dest/$2" | cut -d ' ' -f1)" = "$3" ]; then return; fi
  curl -fsSL --retry 3 "$source_url/$1" -o "$stage/$2"
  [ "$(shasum -a 256 "$stage/$2" | cut -d ' ' -f1)" = "$3" ]
  mv "$stage/$2" "$dest/$2"
}
install_asset tokenizer.json tokenizer.json be50c3628f2bf5bb5e3a7f17b1f74611b2561a3a27eeab05e5aa30f411572037
install_asset onnx/model_qint8_arm64.onnx model.onnx 4278337fd0ff3c68bfb6291042cad8ab363e1d9fbc43dcb499fe91c871902474
printf '["Indra"]' | "$dest/.venv/bin/python" -I "$(dirname "$0")/embed.py" > /dev/null
