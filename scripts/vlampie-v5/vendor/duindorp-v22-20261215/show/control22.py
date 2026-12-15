"""One authoritative local show clock. No application side effects or external calls."""
import json, sqlite3, secrets, threading, time, copy, hashlib, math, sys, re, traceback
from pathlib import Path
from regie import GAMES, display_names, Problem, IDENT
from media22 import Media, pack, atomic
STEMS=['host','guest','music','sfx','crowd','beach']
SCENES={
 'speechtest':(10,'Spreekproef'),
 'ball':(6,'Trekking'),'bingo':(8,'Bingo!'),'false':(5,'Nog geen bingo'),
 'control':(12,'Kaartcontrole'),'opening':(30,'Vlampie’s Oudejaansbingo'),
 'beach':(28,'Op het strand van Duindorp'),'prize':(12,'De prijs'),
 'caller':(16,'Aan de lijn'),'gallery':(12,'Onze winnaars'),
 'intro':(45,'De grote finale'),'hold':(12,'Even geduld'),'finale':(15,'De hoofdprijs'),
 'wait':(12,'Zo terug')}
LOOPS={'hold','control','wait'}
def check(cond,msg):
    if not cond: raise ValueError(msg)
def name(x,n):
    check(isinstance(x,str) and len(x)<=n and x.isprintable(),'Controleer de lengte en tekens van het bijschrift.')
    return x.strip()
def token(): return secrets.token_hex(10)
def blank(output='web'):
    return dict(status='idle',show=token(),output=output,round=1,balls=[],gallery=[],program=None,preview=None,
                camera='auto',light='auto',mix={k:1.0 for k in STEMS},claim=False,outage=False,log=[],error='',
                time=0.,last=None,transport='idle',loading='',generation=token(),ready=False)
def cue(a,s):
    g=a.get('game')
    check(isinstance(g,str) and (g in GAMES or g in SCENES),'Onbekende scène.')
    check(not (s['claim'] and g in ('opening','intro','ball')),'Behandel eerst de openstaande bingo.')
    i=a.get('id',token())
    check(isinstance(i,str) and IDENT.fullmatch(i),'Ongeldige opdrachtcode.')
    raw=a.get('players') or []
    check(isinstance(raw,list),'Ongeldige deelnemers.')
    labels=display_names(raw) if raw else []
    if g=='caller' and not labels and s['gallery']:labels=[s['gallery'][-1]['name']]
    ids=a.get('cards',[])
    check(isinstance(ids,list) and (not ids or (len(ids)==len(labels) and all(isinstance(v,str) and IDENT.fullmatch(v) for v in ids) and len(set(ids))==len(ids))),'Elke deelnemer moet een eigen geldige kaartcode hebben.')
    seed=a.get('seed')
    if seed is None:seed=secrets.randbits(31)
    check(type(seed)==int and 0<=seed<=4294967295,'Kies een gehele startwaarde van 0 t/m 4294967295.')
    winner=0
    if g in GAMES:
        spec=GAMES[g]
        check(2<=len(labels)<=spec['cap'],f"{spec['title']} vraagt 2 tot {spec['cap']} deelnemers. Niemand is geschrapt.")
        d=a.get('duration',spec['duration'])
        check(type(d)==int and spec['min']<=d<=spec['max'],'Ongeldige spelduur.')
        winner=a.get('winner')
        if winner is None: winner=secrets.randbelow(len(labels))
        check(type(winner)==int and 0<=winner<len(labels),'Onbekende winnaar.')
        total,title=d+22,spec['title']
    else:
        d,title=SCENES[g];total=d
        if g in ('bingo','finale'):check(len(labels)==1,'Bevestig precies één winnaar of kies een beslissingsspel.')
    balls=s['balls'][:]
    number=0
    if g=='ball':
        number=a.get('number')
        check(type(number)==int and 1<=number<=75,'Kies een getal van 1 t/m 75.')
        check(number not in balls,'Dit nummer is al getrokken. Gebruik Herhaling.')
        balls.append(number)
    if g=='opening':check(not balls and not s['gallery'],'Start de opening met een lege show.')
    prize=a.get('prize') or {}
    check(isinstance(prize,dict),'Ongeldige prijs.')
    model=prize.get('model','gift')
    prize=dict(model=model if model in ['box','cup','ticket','gift'] else 'gift',
           title=name(prize.get('title',''),64) or ('Hoofdprijs' if a.get('final') or g in ('intro','finale') else 'Verrassingsprijs'),
           sponsor=name(prize.get('sponsor',''),42))
    final=g in GAMES and a.get('final') is True
    # Some games already signal the winner early. Gate those before play begins.
    gate=10+(.7*d if g in ('midnight','pusher') else 0) if final else -1
    return dict(id=i,play=token(),game=g,title=title,players=labels,cards=ids,gallery=s['gallery'][:],number=number,
                seed=seed,balls=balls,prize=prize,duration=d,total=total,winner=winner,final=final,repeat=False,
                gate=round(gate*30)/30,disconnect=a.get('disconnect') is True,released=False,
                loop=g in LOOPS,round=s['round'],show=s['show'],start=0)
class Studio:
    def __init__(self,path,media=None,clock=time.monotonic,output=None,inline=False):
        self.lock=threading.RLock()
        self.clock=clock; self.inline=inline
        self.media=media or Media(path)
        self.path=Path(path);self.path.mkdir(parents=True,exist_ok=True)
        self.db=sqlite3.connect(str(self.path/'regie22.sqlite3'),check_same_thread=False)
        self.db.executescript('''PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;
           CREATE TABLE IF NOT EXISTS state(k INTEGER PRIMARY KEY,doc BLOB);
           CREATE TABLE IF NOT EXISTS events(seq INTEGER PRIMARY KEY,stamp TEXT DEFAULT CURRENT_TIMESTAMP,show TEXT,round INTEGER,kind TEXT,data BLOB);
           CREATE TABLE IF NOT EXISTS receipts(show TEXT,round INTEGER,id TEXT,sha TEXT,command BLOB,PRIMARY KEY(show,round,id));
        ''')
        r=self.db.execute('SELECT doc FROM state WHERE k=1').fetchone()
        self.s=json.loads(r[0]) if r else blank(output or 'web')
        s=self.s
        self.session=token()
        self.at=clock()-s['time']; self.lastsave=clock()
        self.ack='';self.heartbeat=None;self.acktime=-1e9;self.webtime=-1e9
        self.readyfile='';self.serial=0
        s['loading']=''
        if s['program'] or s['preview']:
            s.update(transport='emergency',ready=False,error='Vorige sessie hervat. Controleer de stand vóór terugkeer.')
        elif output: s['output']=output
        self.record('Regie geopend')
        self.save()
    def record(self,msg,extra=None):
        s=self.s
        s['log']=([msg]+s['log'])[:25]
        self.db.execute('INSERT INTO events(show,round,kind,data) VALUES(?,?,?,?)',(s['show'],s['round'],msg,pack(extra or {})))
    def save(self):
        self.db.execute('INSERT OR REPLACE INTO state VALUES(1,?)',(pack(self.s),))
        self.db.commit()
        self.lastsave=self.clock()
    def online(self):
        return self.clock()-(self.acktime if self.s['output']=='unreal' else self.webtime)<3
    def status(self):
        s=self.s
        if s['transport'] in ('emergency','held','paused','arming'):return s['transport'] if s['transport']!='arming' else 'loading'
        if s['loading']:return 'loading'
        if s['preview']:return 'ready' if s['ready'] else 'loading'
        if s['error']:return 'error'
        return s['transport']
    def state(self):
        with self.lock:
            self.advance()
            s=self.s
            out={k:v for k,v in s.items() if k not in ('last','loading','pendingId','pendingSHA')}
            out.update(status=self.status(),connected=self.online(),canReplay=bool(s['last']),session=self.session)
            return copy.deepcopy(out)
    def remember(self,p):
        s=self.s
        g=p['game']
        if p.get('counted') or p.get('repeat'):return
        if g=='ball' and s['time']>=3.5:
            check(p['number'] not in s['balls'],'Dubbel nummer geblokkeerd')
            s['balls'].append(p['number']);p['counted']=True;s['last']=p.copy()
            self.record('Getrokken · '+str(p['number']),p);self.save()
        elif ((g in GAMES and not p['final'] and s['time']>=p['duration']+10)
                or (g=='bingo' and s['time']>=1) or (g=='finale' and s['time']>=3)):
            award={'name':p['players'][p['winner']],'title':p['prize']['title'],'id':p['id']}
            if not any(z['id']==award['id'] and z['round']==s['round'] for z in s['gallery']):
                s['gallery'].append(dict(award,round=s['round']))
            s['claim']=False;p['counted']=True
            self.record('Winnaar · '+award['name'],p);self.save()
    def advance(self):
        s=self.s; p=s['program'];now=self.clock()
        if s['transport']=='arming' and self.ack==p['play'] and self.online():
            s['transport']='playing';self.at=now-s['time'];self.save()
        if s['transport'] not in ('playing','arming'):return
        if s['output']=='unreal' and not self.online():
            self.emergency('Geen signaal uit Unreal. Controleer de speler.');return
        if s['transport']=='arming':return
        t=max(0.,now-self.at)
        if p['loop']:t%=p['total']
        if p['final'] and not p['released'] and t>=p['gate']:
            s.update(time=p['gate'],transport='held')
            self.record('Beslissend moment vastgehouden');self.save();return
        s['time']=min(t,p['total'])
        self.remember(p)
        if t>=p['total']:
            self.record('Afgerond · '+p['title'])
            if p['game']=='false':s['claim']=False
            if p['final']:
                self.play(p['finish']);return
            s.update(program=None,time=0.,transport='idle')
            self.save()
        elif now-self.lastsave>=.2:self.save()
    def emergency(self,reason):
        self.s.update(transport='emergency',error=reason,ready=False)
        self.record('Noodbeeld · '+reason);self.save()
    def play(self,p):
        s=self.s
        self.at=self.clock()
        s.update(program=p,preview=None,ready=False,time=0.,error='',transport='arming' if s['output']=='unreal' else 'playing')
        if p['game']=='control':s['claim']=True
        self.record(('Herhaling · ' if p['repeat'] else 'Start · ')+p['title'],p);self.save()
    def prepare(self,a):
        s=self.s
        if 'id' not in a:a=dict(a,id=token())
        check(isinstance(a['id'],str) and IDENT.fullmatch(a['id']),'Ongeldige opdrachtcode.')
        key=(s['show'],s['round'],a['id'])
        sha=hashlib.sha256(pack(a)).hexdigest()
        r=self.db.execute('SELECT sha FROM receipts WHERE show=? AND round=? AND id=?',key).fetchone()
        if r:
            check(r[0]==sha,'Deze opdrachtcode heeft al een andere inhoud.')
            return
        if s['loading'] and s.get('pendingId')==a['id']:
            check(s['pendingSHA']==sha,'Deze opdracht wordt al met andere inhoud voorbereid.')
            return
        check(not s['preview'] and not s['loading'],'Annuleer eerst de vorige voorbereiding.')
        check(s['transport']=='idle' or (s['program'] and s['program']['loop'] and s['transport']=='playing'),'Rond eerst de lopende scène af.')
        p=cue(a,s)
        if p['final']:
            p['finish']=cue(dict(game='finale',id=p['id'],players=[p['players'][p['winner']]],cards=[p['cards'][p['winner']]] if p['cards'] else [],prize=p['prize']),s)
        s.update(error='',loading=p['play'],ready=False,pendingId=p['id'],pendingSHA=sha)
        self.save()
        def render():
            try:
                self.media.make(p)
                if p['final']:self.media.make(p['finish'])
                with self.lock:
                    if self.s['loading']!=p['play']:return
                    self.s.update(preview=p,loading='',ready=self.s['output']=='web')
                    self.db.execute('INSERT INTO receipts VALUES(?,?,?,?,?)',(*key,sha,pack(a)))
                    self.record('Voorbereid · '+p['title'],p);self.save()
            except Exception as e:
                traceback.print_exc()
                with self.lock:
                    if self.s['loading']==p['play']:
                        self.s.update(error='Voorbereiden mislukt. '+str(e)[:160],loading='')
                        self.record('Fout bij laden');self.save()
        if self.inline:render()
        else: threading.Thread(target=render,daemon=True).start()
    def command(self,a):
        with self.lock:
            self.advance()
            s=self.s;p=s['program'];op=a.get('action');tr=s['transport']
            check(not a.get('show') or a['show']==s['show'],'Andere show actief.')
            check(a.get('round',s['round'])==s['round'],'Andere ronde actief.')
            if op=='emergency':self.emergency('Handmatig noodbeeld')
            elif op=='recover':
                check(tr=='emergency','Geen storing actief.')
                for k in ('program','preview'):
                    if s[k]:
                        self.media.check(s[k])
                        if s[k].get('finish'):self.media.check(s[k]['finish'])
                if p:p['play']=token()
                s.update(transport=('held' if p and p['final'] and not p['released'] and s['time']>=p['gate'] else 'paused') if p else 'idle',
                    error='',ready=bool(s['preview']) and s['output']=='web')
                self.record('Herstel geladen · controleer vóór hervatten')
            elif op=='settings':
                new={}
                for k,options in [('camera','auto wide host game board crowd prize ball'),('light','auto steady chase blink quiet off'),('output','web unreal')]:
                    if k in a:
                        check(a[k] in options.split(),'Onbekende instelling '+k)
                        if k=='output' and a[k]!=s[k]:check(tr=='idle' and not s['preview'] and not s['loading'],'Wissel uitvoer alleen vanuit rust.')
                        new[k]=a[k]
                if 'mix' in a:
                    m=a['mix']
                    check(isinstance(m,dict) and all(k in STEMS and type(v) in (float,int) and 0<=v<=1 for k,v in m.items()),'Ongeldige fader.')
                    new['mix']={**s['mix'],**m}
                if 'outage' in a:new['outage']=bool(a['outage'])
                s.update(new)
            elif op=='reset':
                self.record('Vorige show gesloten');self.s=blank(s['output'])
                self.record('Nieuwe proefshow')
            elif op=='cancel':
                if s['preview']:self.db.execute('DELETE FROM receipts WHERE show=? AND round=? AND id=?',(s['show'],s['round'],s['preview']['id']))
                s.update(loading='',preview=None,ready=False,error='')
            elif tr=='emergency':raise ValueError('Herstel eerst het noodbeeld.')
            elif op=='prepare':self.prepare(a)
            elif op=='start':
                q=s['preview']
                check(q and s['ready'],'Nog geen geladen en bevestigde scène.')
                check(not a.get('play') or a['play']==q['play'],'De voorbereiding is gewijzigd.')
                if s['output']=='unreal':check(self.online() and self.readyfile==q['file'],'Unreal heeft nog niet bevestigd.')
                self.media.check(q)
                if q['final']:self.media.check(q['finish'])
                self.play(q)
            elif op=='pause':
                check(tr=='playing','Er speelt geen scène.')
                s['transport']='paused';self.record('Pauze')
            elif op in ('resume','release'):
                check(tr==('held' if op=='release' else 'paused'),'Deze actie is nu niet beschikbaar.')
                if s['output']=='unreal':check(self.ack==p['play'] and self.online(),'Wacht op de speler.')
                if op=='release':
                    check(p['final'] and not p['released'],'Uitslag al vrijgegeven.')
                    self.media.check(p['finish']);p['released']=True
                s['transport']='playing';self.at=self.clock()-s['time'];self.record('Vrijgave' if op=='release' else 'Hervat')
            elif op=='clear':
                check(not p or (p['game'] not in GAMES and p['game'] not in ('bingo','finale')) or p.get('counted'),'Laat het beslissingsspel aflopen of kies het noodbeeld.')
                s.update(time=0.,program=None,transport='idle',error='',claim=False)
                self.record('Terug naar studio')
            elif op in ('round','replay'):
                check(tr=='idle' and not s['preview'] and not s['loading'] and not s['claim'],'Rond eerst de lopende actie af.')
                if op=='round':
                    s.update(round=s['round']+1,balls=[],last=None);self.record('Ronde '+str(s['round']))
                else:
                    check(s['last'],'Er is nog geen bal getrokken.')
                    q=dict(s['last'],play=token(),repeat=True)
                    self.media.check(q)
                    if s['output']=='unreal':check(self.online(),'Wacht op Unreal.')
                    self.play(q)
            else:raise ValueError('Onbekende opdracht.')
            self.save()
            return self.state()
    def publish(self):
        with self.lock:
            self.advance()
            s=self.s
            ack=self.path/'response22.json'
            try:
                ans=json.loads(ack.read_bytes())
                if ans['session']==self.session and ans['serial']!=self.heartbeat:
                    self.heartbeat=ans['serial'];self.acktime=self.clock()
                    self.ack=ans['play'];self.readyfile=ans['file']
                    if s['output']=='unreal':
                        if s['preview'] and s['transport']!='emergency':
                            s['ready']=self.readyfile==s['preview']['file']
                        if ans.get('failure') and ans['failure']==(s['program'] or {}).get('play'):
                            if s['transport']!='emergency':self.emergency('Afspeelfout op de Unreal-speler.')
            except (OSError,ValueError,KeyError):pass
            self.serial+=1
            doc={k:s[k] for k in ('output','transport','time','camera','light','outage','mix','balls')}
            q=s['preview'] if s['output']=='unreal' else None
            p=s['program'] if s['output']=='unreal' and s['transport']!='emergency' else None
            if p:atomic(self.path/(p['play']+'.cue'),pack(p))
            doc.update(play=p['play'] if p else '',file=q['file'] if q else '',session=self.session,serial=self.serial)
            atomic(self.path/'v22.json',pack(doc))
