"""Loopback HTTP operator & programme ports for the standalone V22 rehearsal."""
import argparse,sys,time,traceback,os,json,threading,webbrowser,mimetypes,re,urllib.parse,logging
from pathlib import Path
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from control22 import Studio,Problem,pack
ROOT=Path(__file__).resolve().parent
class Handler(BaseHTTPRequestHandler):
    def log_message(self,*a):pass
    def send(self,b,mime='application/json',status=200):
        if not isinstance(b,bytes):b=pack(b)
        self.send_response(status)
        self.send_header('Content-Type',mime)
        self.send_header('Content-Length',str(len(b)))
        self.send_header('Cache-Control','no-store' if mime=='application/json' else 'no-cache')
        self.send_header('X-Frame-Options','SAMEORIGIN')
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('Content-Security-Policy',"default-src 'self'; frame-ancestors 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob: data:; connect-src 'self'")
        self.end_headers();self.wfile.write(b)
    def request22(self,post):
        host=self.headers.get('Host','')
        if host not in self.server.names or self.headers.get('Origin','http://'+host)!='http://'+host:
            return self.send({'error':'Alleen lokale regie.'},status=403)
        u=urllib.parse.urlsplit(self.path); path=u.path
        st=self.server.studio
        if post:
            if path!='/api/cue' or self.headers.get_content_type()!='application/json':return self.send({'error':'POST JSON vereist.'},status=415)
            n=int(self.headers.get('Content-Length',0))
            if not 0<n<=65536:raise ValueError('Verkeerde berichtlengte')
            data=json.loads(self.rfile.read(n))
            if not isinstance(data,dict):raise ValueError('Ongeldige opdracht.')
            return self.send(st.command(data))
        if path=='/api/state':
            if u.query=='screen=1':st.webtime=st.clock()
            return self.send(st.state())
        if path=='/strand.dlv':return self.send((ROOT.parent/'project/Content/V22/strand.dlv').read_bytes(),'application/octet-stream')
        if path=='/api/log':
            with st.lock:
                rows=list(st.db.execute('SELECT seq,stamp,round,kind,data FROM events WHERE show=? ORDER BY seq',(st.s['show'],)))
            return self.send([dict(seq=i,time=t,round=r,message=k,data=json.loads(d)) for i,t,r,k,d in rows])
        if path=='/api/catalog':return self.send(self.server.catalog)
        key={'/':'desk22.html','/tv':'tv22.html','/nood':'nood22.html'}.get(path,path[1:])
        if re.fullmatch(r'media/[a-f0-9]{20}(\.(host|music|sfx|crowd|beach|guest))?\.(wav|json)',key):
            f=st.path/key.split('/')[1]
        elif re.fullmatch(r'([a-z0-9_.-]+\.(js|css|html)|games\.json|fonts/[a-zA-Z0-9_-]+\.ttf)',key):
            f=ROOT/key
        else:return self.send({},status=404)
        if not f.is_file():return self.send({},status=404)
        mime={'.js':'text/javascript','.wav':'audio/wav','.ttf':'font/ttf','.css':'text/css','.html':'text/html; charset=utf-8'}.get(f.suffix,'application/json')
        return self.send(f.read_bytes(),mime)
    def run(self,post):
        try:self.request22(post)
        except (BrokenPipeError,ConnectionResetError):pass
        except (ValueError,TypeError,KeyError,Problem,OSError) as exc:self.send(dict(error=str(exc)),status=400)
        except Exception:
            traceback.print_exc()
            self.send(dict(error='Regiefout. Raadpleeg het lokale logboek.'),status=500)
    def do_GET(self):self.run(False)
    def do_POST(self):self.run(True)
def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--port',type=int,default=8722)
    parser.add_argument('--open',action='store_true')
    parser.add_argument('--unreal',action='store_true')
    parser.add_argument('--data',type=Path,default=ROOT.parent/'project/Saved/V22')
    args=parser.parse_args()
    server=ThreadingHTTPServer(('127.0.0.1',args.port),Handler)
    server.names={'127.0.0.1:'+str(args.port),'localhost:'+str(args.port)}
    server.catalog=json.loads((ROOT/'games.json').read_text(encoding='utf8'))
    st=server.studio=Studio(args.data,output='unreal' if args.unreal else None)
    def sync():
        while True:
            try:st.publish()
            except Exception:
                traceback.print_exc()
                time.sleep(.5)
            time.sleep(.04 if st.s['output']=='unreal' and st.s['program'] else .1)
    threading.Thread(target=sync,daemon=True).start()
    url='http://127.0.0.1:'+str(args.port)
    print(f'Vlampie V22    {url}/    •    {url}/tv    •    {url}/nood',flush=True)
    if args.open:webbrowser.open(url)
    try:server.serve_forever()
    except KeyboardInterrupt:pass
    finally:
        with st.lock:st.save()
        server.server_close()
if __name__=='__main__':main()
