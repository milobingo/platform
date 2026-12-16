#!/usr/bin/env python3
"""Emit one bounded read-only staging sampler for an existing authorized SSH pipe.

No remote installation, service/firewall/clock change or generic command API.
The original host-observe.py remains the actual one-shot measurement source.
"""
import hashlib
from pathlib import Path
import sys


def build():
    source = (Path(__file__).resolve().parents[1] / 'load/host-observe.py').read_text()
    digest = hashlib.sha256(source.encode()).hexdigest()
    return '''import contextlib,io,json,os,socket,time
assert socket.gethostname() == 'dg-nxttrack-01' and os.getuid() == 0
expiry=1797433053321
assert 0 < expiry-int(time.time()*1000) <= 14400000
scope={'version':1,'gameId':'25adab81-caf4-4f25-b6c0-2cc3a30ba93a','generation':6,'expiresAt':expiry,'sourceSha256':DIGEST,'servicesChanged':False,'firewallChanged':False,'systemClockChanged':False}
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
'''.replace('DIGEST', repr(digest)).replace('SOURCE', repr(source))


if __name__ == '__main__':
    if sys.argv[1:] != ['--emit']:
        raise SystemExit('Use --emit; run only through the existing staging SSH authorization.')
    print(build(), end='')
