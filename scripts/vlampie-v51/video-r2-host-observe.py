#!/usr/bin/env python3
"""One read-only SSH observer for exact R2 and its immutable four-hour expiry.

Reuses the earlier host sampler's /proc CPU/memory/netdev calculations, without
its extra Prometheus/nft/pressure/disk reads. No remote file/service changes.
"""
import hashlib
import json
import os
import pathlib
import select
import signal
import subprocess
import time

GAME = 'ab6f0711-f4a4-4ae5-aebc-a33ffb81d7e6'
GENERATION = 9
EXPIRY = 1797448310363
ROOT = pathlib.Path('/home/codex/repos/milobingo/.local/v51-broadcast-private-20261216/full-runtime-r2')
METADATA_SHA = '0bfb9827fec322562d8fba4920c691a06f5b8025631ab94d56aa20d1075347df'
SSH = ['/usr/bin/ssh', '-F', '/home/codex/.ssh/dg-nxttrack-admin.conf', '-o', 'BatchMode=yes', '-o', 'ConnectTimeout=8', '-o', 'ServerAliveInterval=10', '-o', 'ServerAliveCountMax=2', 'dg-nxttrack-01-admin']
# Only this stdin programme executes remotely. Its one subprocess is the exact
# already-authorised read-only docker stats call for the three staging services.
REMOTE = r'''import hashlib,json,os,pathlib,subprocess,sys,time
GAME='ab6f0711-f4a4-4ae5-aebc-a33ffb81d7e6';GEN=9;END=1797448310363
NAMES=['milo-media-staging-livekit-1','milo-media-staging-ingress-1','milo-media-staging-egress-1']
assert os.uname().nodename=='dg-nxttrack-01'
source=sys.argv[1];assert len(source)==64
process=pathlib.Path('/proc/self');raw=(process/'cmdline').read_bytes();ticks=(process/'stat').read_text().split(') ',1)[1].split()[19]
identity={'pid':os.getpid(),'uid':os.getuid(),'startTicks':ticks,'cmdSha256':hashlib.sha256(raw).hexdigest()}
previous=None;sequence=0;next_at=time.monotonic()
while int(time.time()*1000)<END-1000:
 began=time.monotonic();at=int(time.time()*1000)
 cpu=[int(x)for x in pathlib.Path('/proc/stat').read_text().splitlines()[0].split()[1:]]
 mem={line.split(':')[0]:int(line.split()[1])*1024 for line in pathlib.Path('/proc/meminfo').read_text().splitlines()}
 interfaces={}
 for line in pathlib.Path('/proc/net/dev').read_text().splitlines()[2:]:
  name,values=line.split(':');name=name.strip()
  if name=='lo'or name.startswith(('veth','docker','br-','tailscale')):continue
  fields=[int(x)for x in values.split()];interfaces[name]={'rxBytes':fields[0],'rxPackets':fields[1],'rxErrors':fields[2],'rxDropped':fields[3],'txBytes':fields[8],'txPackets':fields[9],'txErrors':fields[10],'txDropped':fields[11]}
 total=sum(cpu[:8]);idle=cpu[3]+cpu[4];rx=sum(v['rxBytes']for v in interfaces.values());tx=sum(v['txBytes']for v in interfaces.values());docker={'measured':False,'names':NAMES,'scope':'three-staging-containers-only'}
 remaining=(END-int(time.time()*1000))/1000
 if remaining<=1:break
 try:
  result=subprocess.run(['sudo','-n','docker','stats','--no-stream','--format','{{json .}}',*NAMES],capture_output=True,text=True,check=True,timeout=min(4,remaining))
  assert len(result.stdout)<=65536
  rows=[json.loads(line)for line in result.stdout.splitlines()if line.strip()]
  assert len(rows)==3 and {row.get('Name')for row in rows}==set(NAMES)
  docker={'measured':True,'scope':'three-staging-containers-only','containers':{row['Name']:{k:row.get(k)for k in ['CPUPerc','MemUsage','MemPerc','NetIO','BlockIO','PIDs']}for row in rows},'networkLimitation':'host-network container NetIO can remain0; use host netdev totals only as shared-host data'}
 except Exception as error:docker['error']=type(error).__name__
 now=int(time.time()*1000)
 if now>=END:break
 interval=began-previous[0]if previous else None;delta=total-previous[1]if previous else 0
 observation={'version':1,'format':'vlampie-v51-r2-read-only-host','gameId':GAME,'generation':GEN,'expiresAt':END,'sequence':sequence,'observedAtMs':at,'completedAtMs':now,'host':os.uname().nodename,'observerIdentity':identity,'sourceSha256':source,'periodSeconds':10,'cpuCount':os.cpu_count(),'cpuTotal':total,'cpuIdle':idle,'cpuUtilizationPercent':100*(delta-(idle-previous[2]))/delta if previous and delta>0 else None,'memTotalBytes':mem['MemTotal'],'memAvailableBytes':mem['MemAvailable'],'interfaces':interfaces,'rxBytes':rx,'txBytes':tx,'rxMbps':(rx-previous[3])*8/interval/1000000 if previous and interval>0 else None,'txMbps':(tx-previous[4])*8/interval/1000000 if previous and interval>0 else None,'docker':docker,'servicesChanged':False,'firewallChanged':False,'systemClockChanged':False,'scopeLimitation':'CPU/RAM/netdev are whole shared VPS, including other projects; not per-show or exclusive staging attribution'}
 print(json.dumps(observation,separators=(',',':')),flush=True);sequence+=1;previous=(began,total,idle,rx,tx)
 next_at=max(next_at+10,time.monotonic());time.sleep(max(0,min(next_at-time.monotonic(),(END-int(time.time()*1000))/1000)))
'''


def require(value, message):
    if not value:
        raise ValueError(message)


def identity(pid):
    root = pathlib.Path('/proc') / str(pid)
    raw = (root / 'cmdline').read_bytes()
    return {'pid': pid, 'uid': root.stat().st_uid, 'startTicks': (root / 'stat').read_text().split(') ', 1)[1].split()[19], 'cmdSha256': hashlib.sha256(raw).hexdigest()}


def validate_sample(value, source, now):
    require(value.get('version') == 1 and value.get('gameId') == GAME and value.get('generation') == GENERATION and value.get('expiresAt') == EXPIRY and value.get('host') == 'dg-nxttrack-01' and value.get('sourceSha256') == source, 'Remote observation binding differs')
    require(type(value.get('observedAtMs')) is int and now - 15000 <= value['observedAtMs'] <= now + 1000 and value.get('completedAtMs', EXPIRY) < EXPIRY and value.get('periodSeconds') == 10 and value.get('servicesChanged') is False and value.get('firewallChanged') is False and value.get('systemClockChanged') is False, 'Remote observation is stale or not read-only')
    if value.get('docker', {}).get('measured') is True:
        require(set(value['docker'].get('containers', {})) == {'milo-media-staging-livekit-1', 'milo-media-staging-ingress-1', 'milo-media-staging-egress-1'}, 'Unexpected container scope')
    return value


def main():
    require(ROOT.resolve() == ROOT and ROOT.is_dir() and not ROOT.is_symlink() and ROOT.stat().st_uid == os.getuid() and not ROOT.stat().st_mode & 0o077, 'Existing own private R2 directory required')
    metadata_path = ROOT / 'adopted/session-metadata.json'
    metadata = metadata_path.read_bytes()
    require(hashlib.sha256(metadata).hexdigest() == METADATA_SHA and json.loads(metadata)['expiresAt'] == EXPIRY and int(time.time() * 1000) < EXPIRY - 15000, 'Actual immutable adopted R2 metadata required')
    source = hashlib.sha256(REMOTE.encode()).hexdigest()
    command = [*SSH, 'python3 -u - ' + source]
    output_path = ROOT / 'host-samples.jsonl'
    stopped = False
    def stop(_signal, _frame):
        nonlocal stopped
        stopped = True
    for name in [signal.SIGTERM, signal.SIGINT]:
        signal.signal(name, stop)
    os.umask(0o077)
    with output_path.open('xb') as output, (ROOT / 'host-samples-stderr.log').open('xb') as errors:
        process = subprocess.Popen(command, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=errors, start_new_session=True)
        receipt = {'version': 1, 'gameId': GAME, 'generation': GENERATION, 'expiresAt': EXPIRY, 'startedAt': int(time.time() * 1000), 'readOnly': True, 'periodSeconds': 10, 'localObserver': identity(os.getpid()), 'ssh': identity(process.pid), 'remoteSourceSha256': source, 'helperSha256': hashlib.sha256(pathlib.Path(__file__).read_bytes()).hexdigest(), 'output': str(output_path)}
        with (ROOT / 'host-samples-process.json').open('x') as out:
            json.dump(receipt, out, separators=(',', ':'))
        process.stdin.write(REMOTE.encode())
        process.stdin.close()
        rows = 0
        pending = b''
        try:
            while not stopped and int(time.time() * 1000) < EXPIRY and process.poll() is None:
                ready, _, _ = select.select([process.stdout], [], [], 1)
                if not ready:
                    continue
                chunk = os.read(process.stdout.fileno(), 65536)
                if not chunk:
                    break
                pending += chunk
                require(len(pending) <= 131072, 'Remote observation exceeds its bounded output')
                while b'\n' in pending:
                    line, pending = pending.split(b'\n', 1)
                    validate_sample(json.loads(line), source, int(time.time() * 1000))
                    output.write(line + b'\n')
                    output.flush()
                    rows += 1
                    if rows == 1 or rows % 3 == 0:
                        os.fsync(output.fileno())
        finally:
            output.flush()
            os.fsync(output.fileno())
            if process.poll() is None:
                process.terminate()  # This is our unreaped direct SSH child only.
                try:
                    process.wait(timeout=5)
                except subprocess.TimeoutExpired:
                    pass  # No forced escalation or process-name based cleanup.
            receipt.update({'finishedAt': int(time.time() * 1000), 'rows': rows, 'stopped': stopped, 'sshReturnCode': process.poll()})
            with (ROOT / 'host-samples-finished.json').open('x') as out:
                json.dump(receipt, out, separators=(',', ':'))


if __name__ == '__main__':
    main()
