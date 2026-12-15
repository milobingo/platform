"""Portable, private media store. One manifest per immutable set of assets."""
import hashlib, json, os, shutil, struct, subprocess, sys, tempfile, wave
from pathlib import Path
ROOT=Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT.parent/'audio'))
from mix22 import render22

def pack(x):
    return json.dumps(x,ensure_ascii=False,separators=(',',':'),sort_keys=True,allow_nan=False).encode()
def atomic(p,b):
    if p.exists() and p.stat().st_size==len(b) and p.read_bytes()==b:return
    with tempfile.NamedTemporaryFile(dir=p.parent,delete=False) as t:
        t.write(b)
    try:os.replace(t.name,p)
    finally:Path(t.name).unlink(missing_ok=True)
def digest(path):
    h=hashlib.sha256()
    with path.open('rb') as f:
        for part in iter(lambda:f.read(1024*1024),b''): h.update(part)
    return h.hexdigest()
class Media:
    def __init__(self,path):
        self.path=Path(path)
        self.path.mkdir(exist_ok=True,parents=True)
        self.build=hashlib.sha256(b''.join((ROOT/i).read_bytes() for i in
            ['machines.js','duels.js','podium.js','export.cjs','games.json','../audio/mix22.py','../audio/bank22/stem/markers.json'])).hexdigest()[:16]
    def check(self,c):
        p=self.path/c['file']
        manifest=json.loads(p.with_suffix('.manifest').read_bytes())
        if not isinstance(manifest,dict) or not {'.bin','.json','.wav'}<=manifest.keys():
            raise ValueError('Onvolledig mediaregister')
        allowed={'.json','.bin','.wav'}|{'.'+bus+'.wav' for bus in ('host','guest','sfx','crowd','music','beach')}
        if not manifest.keys()<=allowed:raise ValueError('Onbekend bestand in het mediaregister')
        for ext,sha in manifest.items():
            f=p.with_suffix(ext)
            if not f.is_file() or digest(f)!=sha: raise ValueError(f'Ontbrekend of gewijzigd bestand {f.name}')
        meta=json.loads(p.with_suffix('.json').read_bytes())
        tracks=meta.get('stems') if isinstance(meta,dict) else None
        if not isinstance(tracks,list) or not tracks or not all(isinstance(s,str) and '.'+s+'.wav' in manifest for s in tracks):
            raise ValueError('Ontbrekend geluidsspoor in het mediaregister')
        if 'stems' in c and c['stems']!=tracks:
            raise ValueError('Gewijzigde audioroute in eerder voorbereide scène')
        return meta
    def make(self,c):
        contents={k:c[k] for k in ('game','duration','total','players','winner','seed','number','prize','final','disconnect') if k in c}
        if c['game'] not in ('plingo','race','case','pusher','stack','wheel','midnight','bingo','finale'):
            contents.pop('seed',None)
        k=hashlib.sha256(pack([contents,self.build])).hexdigest()[:20]
        c['file']=k
        p=self.path/k
        try: meta=self.check(c)
        except (OSError,ValueError,KeyError):
            with tempfile.TemporaryDirectory(dir=self.path) as tmp:
                base=Path(tmp)/k
                subprocess.run([os.environ.get('NODE','node'),str(ROOT/'export.cjs'),str(base)],input=pack(c),timeout=150,check=True)
                meta=json.loads(base.with_suffix('.json').read_bytes())
                with base.with_suffix('.bin').open('rb') as f:
                    assert struct.unpack('<4i',f.read(16))==(13009,30,c['total']*30+1,meta['objects'])
                if meta['objects']>4096:raise ValueError('Objectlimiet overschreden')
                meta.update(render22(c,base,meta.get('hits',[])))
                meta.update(title=c['title'])
                base.with_suffix('.json').write_bytes(pack(meta))
                manifest={}
                for item in Path(tmp).iterdir():
                    if not item.name.startswith(k+'.'):continue
                    ext=item.name[len(k):]
                    if item.suffix=='.wav':
                        with wave.open(str(item)) as f:
                            if (f.getnchannels(),f.getsampwidth(),f.getframerate())!=(2,2,48000):raise ValueError('Audioformaat')
                    manifest[ext]=digest(item)
                    os.replace(item,self.path/item.name)
                required={'.wav','.bin','.json'}|{'.'+s+'.wav' for s in meta['stems']}
                if not required<=manifest.keys():raise ValueError('Ontbrekende bestanden '+str(required-manifest.keys()))
                atomic(p.with_suffix('.manifest'),pack(manifest))
        c['stems']=meta['stems']
        return c
