// The dedicated December rehearsal has its own data and browser relay. Opening
// this link must never replace a previously saved studio or its show moments.
const view=new URL(location.href);
// The studio opens its output window with only a show ID. Keep the two
// windows on the same local relay, also when the output window reloads.
if(view.pathname==='/uitzending'&&!view.searchParams.has('oudejaar')&&window.opener){
 try{
  const owner=new URL(window.opener.location.href);
  if(owner.origin===view.origin&&owner.searchParams.get('oudejaar')==='1'){
   view.searchParams.set('oudejaar','1');
   history.replaceState(null,'',view);
  }
 }catch{/* An unrelated cross-origin opener has no rehearsal settings. */}
}
export const oudejaar=view.searchParams.get('oudejaar')==='1';
const dbName='vlampie-oudejaarsbingo-2026-v1'+(oudejaar?'-v31':'');
const dbStore='records';
const cache=new Map();
const channel=typeof BroadcastChannel==='function'?new BroadcastChannel(dbName):null;
const transportKey='mf-prototype-output';
const sessionKey=dbName+'-backup';
let db,temporary=false,warning=false;
function notify(){
 if(warning)return;
 warning=true;
 const message=document.createElement('p');
 message.role='status';
 message.textContent='Opslag is beperkt in deze browser. Wijzigingen blijven in dit venster tot je het sluit.';
 message.style.cssText='position:fixed;bottom:15px;right:15px;max-width:min(420px,90vw);border-radius:12px;padding:12px 20px;font:14px/1.5 system-ui;background:#312448;color:white;z-index:2000';
 message.onclick=()=>message.remove();
 document.body.append(message);
 setTimeout(()=>message.remove(),6200);
}
function available(){
 return new Promise((resolve,reject)=>{
  const req=indexedDB.open(dbName,1);
  req.onupgradeneeded=()=>req.result.createObjectStore(dbStore);
  req.onerror=()=>reject(req.error);req.onblocked=()=>reject(Error('blocked'));
  req.onsuccess=()=>{
   db=req.result;
   const tr=db.transaction(dbStore,'readonly'),table=tr.objectStore(dbStore),keys=table.getAllKeys(),values=table.getAll();
   tr.oncomplete=()=>{keys.result.forEach((key,i)=>cache.set(key,values.result[i]));resolve()};
   tr.onabort=()=>reject(tr.error);
  };
 });
}
function backup(){
 temporary=true;
 try{sessionStorage.setItem(sessionKey,JSON.stringify([...cache].filter(([key])=>key!==transportKey)))}catch{notify()}
}
try{await available()}catch{
 temporary=true;
 try{for(const [k,v] of JSON.parse(sessionStorage.getItem(sessionKey)||'[]'))cache.set(k,v)}catch{}
}
function persist(k,v){
 if(temporary){backup();return}
 try{
  const tr=db.transaction(dbStore,'readwrite'),os=tr.objectStore(dbStore);
  if(k===null)os.clear();else if(v===null)os.delete(k);else os.put(v,k);
  tr.onabort=()=>{backup();notify()};
  return new Promise(resolve=>{tr.addEventListener('complete',resolve);tr.addEventListener('abort',resolve)});
 }catch{backup();notify()}
}
function change(k,v,remote=false){
 const prev=cache.get(k)??null;
 if(k===null)cache.clear();else if(v===null)cache.delete(k);else cache.set(k,v);
 if(remote){
  if(k!==transportKey&&prev!==v)dispatchEvent(new StorageEvent('storage',{key:k,oldValue:prev,newValue:v,url:location.href}));
  return;
 }
 if(k!==null&&prev===v)return;
 channel?.postMessage({k,v});
 if(k!==transportKey||!channel)return persist(k,v);
}
if(channel){
 channel.onmessage=({data})=>{
  if(data.request){if(cache.has(transportKey))channel.postMessage({k:transportKey,v:cache.get(transportKey),initial:true});return}
  if(data.initial&&cache.has(transportKey))return;
  change(data.k,data.v,true);
 };
 channel.postMessage({request:true});
}
export const store={getItem:k=>cache.get(String(k))??null,setItem:(k,v)=>change(String(k),String(v)),removeItem:k=>change(String(k),null),clear:()=>change(null,null)};

// For shared demonstration controls the decision and the write belong to one
// IndexedDB transaction. A second tab reads the committed value before deciding.
export function updateRecord(k,fn){
 const announce=value=>{cache.set(k,value);channel?.postMessage({k,v:value});dispatchEvent(new CustomEvent('moment-change',{detail:k}));};
 if(temporary||!db){
   const value=fn(cache.get(k));announce(value);backup();return Promise.resolve();
 }
 return new Promise((resolve,reject)=>{
  const tx=db.transaction(dbStore,'readwrite'),os=tx.objectStore(dbStore),read=os.get(k);let value,reason;
  read.onsuccess=()=>{try{value=fn(read.result);os.put(value,k)}catch(e){reason=e;tx.abort()}};
  tx.oncomplete=()=>{announce(value);resolve()};
  tx.onabort=()=>reject(reason||Error('Opslaan is mislukt. Controleer de vrije ruimte.'));
 });
}
