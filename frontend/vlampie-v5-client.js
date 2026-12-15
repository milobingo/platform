/** V5 is a view onto the official game. Never put a reservation in this model. */
export async function vlampieV5Request(gameId,{regieId,signal,fetcher=globalThis.fetch}={}){
 const query=new URLSearchParams({game:gameId,...(regieId?{regieId}:{})});
 const response=await fetcher('/api/vlampie-v5?'+query,{credentials:'same-origin',cache:'no-store',signal:signal||AbortSignal.timeout(12000)});
 let data;try{data=await response.json();}catch{throw Error('Geen bruikbare serverstand. Haal de stand opnieuw op.');}
 if(!response.ok)throw Object.assign(Error(data.error?.message||'Deze besloten regiewerkruimte is niet beschikbaar.'),{status:response.status,code:data.error?.code});
 if(data.available!==true||data.profile!=='duindorp-v22'||data.brandId!=='vlampie'||data.gameId!==gameId||data.scope!=='private-rehearsal')throw Error('De server heeft deze Vlampie-proefshow niet vrijgegeven.');
 return data;
}

export function vlampieV5Control(profile,engine,now=Date.now()){
 const control=profile?.control,producer=profile?.studio?.producer;
 return profile?.available===true&&profile.gameId===engine.game?.id&&profile.brandId==='vlampie'&&
  control?.id===engine.clientId&&control.until>now&&producer?.id===engine.clientId&&
  producer.instanceId===engine.bridge?.id&&producer.until>now;
}

export function acceptVlampieV5Profile(previous,next){
 if(!next||previous&&next.gameId!==previous.gameId)return false;
 if(previous&&(Number(next.gameRevision||0)<Number(previous.gameRevision||0)||Number(next.studio?.producer?.generation||0)<Number(previous.studio?.producer?.generation||0)))return false;
 return true;
}

export function vlampieV5Ball(value){return Number.isInteger(value)&&value>=1&&value<=75?'BINGO'[Math.floor((value-1)/15)]+value:'–';}

/** Includes only committed board values; pending.number and tokens stay private. */
export function vlampieV5Board(state={}){
 const drawn=[...new Set((state.drawn||[]).filter(value=>Number.isInteger(value)&&value>0&&value<=75))];
 const last=state.lastCommit?.number??state.lastNumber;
 return {drawn,lastNumber:drawn.includes(last)?last:null,reserving:!!state.pending};
}

export function vlampieV5Key(event,{canControl,busy,modal}={}){
 if(!canControl||busy||modal||event.repeat||event.ctrlKey||event.metaKey||event.altKey)return null;
 if(['INPUT','TEXTAREA','SELECT','BUTTON','A'].includes(event.target?.tagName)||event.target?.isContentEditable||event.target?.closest?.('[role="dialog"],dialog,[inert]'))return null;
 if(event.shiftKey)return event.key?.toLowerCase()==='n'?'emergency':null;
 if(/^[1-6]$/.test(event.key))return 'camera:'+event.key;
 if(event.code==='Space')return 'draw';
 if(event.key==='Enter')return 'take';
 return ({p:'pause',b:'bingo',r:'repeat'})[event.key?.toLowerCase()]||null;
}

export const VLAMPIE_V5_TABS=Object.freeze([
 ['regie','Regie'],['rundown','Draaiboek'],['studio','Studio'],['presenter','Presentatie'],
 ['cards','Kaarten'],['people','Spelers'],['orders','Bestellingen'],['prizes','Prijzen'],
 ['games','Spellen'],['audience','Publiek'],['media','Media'],['screens','Schermen'],['show','Show'],['tech','Techniek'],
]);
