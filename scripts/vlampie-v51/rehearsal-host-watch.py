#!/usr/bin/env python3
"""Emit one bounded read-only staging sampler for an existing authorized SSH pipe.

No remote installation, service/firewall/clock change or generic command API.
The original host-observe.py remains the actual one-shot measurement source.
"""
import hashlib
import json
from pathlib import Path
import subprocess
import sys


def build(game_id='25adab81-caf4-4f25-b6c0-2cc3a30ba93a'):
    # The Node helpers and this emitter share one immutable scope registry.
    # A recognized R2 identity without an actually issued scope stays closed.
    module = Path(__file__).with_name('rehearsal-targets.mjs').resolve().as_uri()
    query = "import {v51FullRehearsalTarget,V51_FULL_REHEARSAL_SCOPES} from " + json.dumps(module) + ";const id=process.argv[1],t=v51FullRehearsalTarget(id),s=V51_FULL_REHEARSAL_SCOPES[id];if(!t||!s)process.exit(2);process.stdout.write(JSON.stringify({...s,gameId:id,marker:t.marker,ownerId:t.ownerId,root:t.root}));"
    result = subprocess.run(['node', '--input-type=module', '-e', query, game_id], capture_output=True, text=True, timeout=5, check=True)
    scope = json.loads(result.stdout)
    assert scope['gameId'] == game_id and isinstance(scope['generation'], int) and isinstance(scope['expiresAt'], int)
    source = (Path(__file__).resolve().parents[1] / 'load/host-observe.py').read_text()
    digest = hashlib.sha256(source.encode()).hexdigest()
    return '''import contextlib,io,json,os,socket,time
assert socket.gethostname() == 'dg-nxttrack-01' and os.getuid() == 0
scope=SCOPE
expiry=scope['expiresAt']
assert 0 < expiry-int(time.time()*1000) <= 14400000
scope={**scope,'version':1,'sourceSha256':DIGEST,'servicesChanged':False,'firewallChanged':False,'systemClockChanged':False}
source=SOURCE
compiled=compile(source,'existing-read-only-host-observe.py','exec')
for sequence in range(2880):
 if time.time()*1000 >= expiry: break
 output=io.StringIO()
 try:
  with contextlib.redirect_stdout(output): exec(compiled,{})
  observation=json.loads(output.getvalue())
  row={**scope,'sequence':sequence,'observation':observation}
 except Exception as error:
  row={**scope,'sequence':sequence,'at':int(time.time()*1000),'error':type(error).__name__}
 try: print(json.dumps(row,separators=(',',':')),flush=True)
 except BrokenPipeError: break
 time.sleep(max(0,min(5,(expiry-time.time()*1000)/1000)))
'''.replace('SCOPE', repr(scope)).replace('DIGEST', repr(digest)).replace('SOURCE', repr(source))


if __name__ == '__main__':
    args = sys.argv[1:]
    if args != ['--emit'] and not (len(args) == 3 and args[:2] == ['--emit', '--game']):
        raise SystemExit('Use --emit; run only through the existing staging SSH authorization.')
    print(build(args[2]) if len(args) == 3 else build(), end='')
