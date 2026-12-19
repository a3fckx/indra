"""Install the Mac OpenCode worker without mounting the user's profile in Docker."""
import os
import plistlib
import secrets
import shutil
import subprocess
from pathlib import Path

os.umask(0o077)
source = Path(__file__).resolve().parents[1]
home = Path.home()
base = home / '.local/share/indra/flash'
target = base / 'prototype'
target.mkdir(parents=True, exist_ok=True)
key = base / 'bridge.key'
if not key.exists():
    with key.open('x') as out:
        out.write(secrets.token_hex(32))
for folder in ('agents', 'components', 'service', 'plugins'):
    shutil.copytree(source / folder, target / folder, dirs_exist_ok=True)
for folder in ('schema','research/icon'):
    shutil.copytree(source.parent / folder, base / folder, dirs_exist_ok=True)
for name in ('package.json','package-lock.json'):
    shutil.copyfile(source / name,target / name)
pinned = source / '.indra/opencode-2.5.1'
if not pinned.is_file():
    raise SystemExit('Pinned OpenCode 2.5.1 missing; run scripts/install-opencode-mac.sh first')
runtime = target / '.indra/opencode-2.5.1'
runtime.parent.mkdir(parents=True, exist_ok=True)
shutil.copy2(pinned, runtime)
runtime.chmod(0o755)
subprocess.run(['npm','ci','--omit=dev','--ignore-scripts','--no-audit','--no-fund'],cwd=target,check=True)
proof = source / '.indra/orx/proof/orx.json'
if proof.is_file():
    dest = target / '.indra/orx/proof'
    dest.mkdir(parents=True,exist_ok=True)
    shutil.copyfile(proof,dest / 'orx.json')
label = 'work.attri.indra.flash'
domain = 'gui/' + str(os.getuid())
plist = home / 'Library/LaunchAgents' / (label+'.plist')
plist.parent.mkdir(exist_ok=True)
with plist.open('wb') as f:
    plistlib.dump(dict(Label=label, RunAtLoad=True, KeepAlive=True,
        WorkingDirectory=str(target),
        ProgramArguments=[shutil.which('node'),str(target / 'service/flash-bridge.mjs')],
        StandardErrorPath=str(base / 'error.log')),f)
service = domain + '/' + label
loaded = subprocess.run(['launchctl', 'print', service],
                        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
if loaded.returncode == 0:
    subprocess.run(['launchctl', 'kickstart', '-k', service], check=True)
else:
    subprocess.run(['launchctl', 'bootstrap', domain, str(plist)], check=True)
