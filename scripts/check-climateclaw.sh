#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
rev=5029a357c0eccf4935a4259e9063abec236026d3
base="$PWD/prototype/.indra"
mkdir -p "$base/orx/proof"
repo="$base/climateclaw-$rev"
if [ ! -d "$repo/.git" ]; then
  git init -q "$repo"
fi
if ! git -C "$repo" cat-file -e "$rev^{commit}" 2>/dev/null; then
  git -C "$repo" fetch --depth 1 https://github.com/freva-org/climateclaw.git "$rev"
fi
git -C "$repo" checkout --detach "$rev"
test -z "$(git -C "$repo" status --porcelain --untracked-files=all)"
work=$(mktemp -d "$base/orx/proof/check.XXXXXXXX")
trap 'rm -rf "$work"' EXIT
PYTHONPATH="$repo/src" PYTHON_DOTENV_DISABLED=1 CLIMATECLAW_FILE_LOGGING=0 NO_PROXY=127.0.0.1 \
  uv run --python 3.13 research/climateclaw/check.py >"$work/results"
cat "$work/results"
node --input-type=module - "$work" "$rev" <<'JS'
import {readFileSync, writeFileSync, renameSync} from 'node:fs'
import {workspace} from './prototype/service/workspace.mjs'
const [work, revision] = process.argv.slice(2)
const db = workspace()
const lines = readFileSync(work+'/results','utf8').trim().split('\n')
const outputs = ['R1','R2'].map((id,i)=>{
  const r=db.run(id)
  const line=lines.find(s=>s.startsWith(r.parameters.metric+' '+r.passed+'/'+r.total+' '))
  if (!line?.endsWith(' '+r.receipt.outputs[0].sha256)) throw Error('Mismatched client receipt')
  return r.receipt.outputs[0].sha256
})
writeFileSync(work+'/proof',JSON.stringify({revision,outputs,at:new Date().toISOString()}))
renameSync(work+'/proof',work+'/../climateclaw.json')
JS
