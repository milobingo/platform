export const DECK_BUILD='2026.12.30.1';
export const deckLabels={pause:'HOLD spel',resume:'Hervat spel',draw:'Volgende bal',start:'START BINGO',preshow:'Voorfase','cue.next':'Volgende cue','studio.command':'Studio-opdracht','source.take':'Bronwissel','camera.prepare':'Camera voorbereiden','camera.take':'TAKE camera','media.queue':'Intro klaarzetten','media.prepare':'Media inladen','media.take':'TAKE media','media.pause':'Media pauzeren','media.abort':'Media stoppen',moment:'Showmoment',emergency:'Noodterugval'};
export const deckStates={queued:'Wacht op regietafel',applying:'Uitvoering · wacht op bewijs',applied:'Bevestigd',failed:'Niet bevestigd',cancelled:'Ingetrokken'};
export const deckHolds={call:'Belmoment · trekking geblokkeerd','bingo-window':'BINGO · kaartcontrole',result:'Uitslag · trekking geblokkeerd',minigame:'Beslisspel',pause:'Spel gepauzeerd',cancelled:'Geannuleerd',ended:'Show afgelopen'};
export function acceptDeckView(previous,next,gameId){return next?.gameId===gameId&&next.version===1&&(!previous||next.revision>=previous.revision&&next.serverTime>=previous.serverTime);}
export function deckAccess(view,{gameId,deviceId,receivedAt,now=Date.now(),online=true,visible=true}={}){
 const serverNow=now+(view?.serverTime||now)-(receivedAt||now),grant=view?.grant;
 const fresh=online&&visible&&!!receivedAt&&now-receivedAt<5000&&view?.gameId===gameId;
 return {fresh,active:!!(fresh&&view.connected&&grant?.deck&&grant.deviceId===deviceId&&!grant.revokedAt&&grant.expiresAt>serverNow),serverNow,pending:!!view?.commands?.some(c=>['queued','applying'].includes(c.status))};
}
export async function deckRequest(gameId,body,{signal,fetcher=globalThis.fetch,role='mobile'}={}){
 const response=await fetcher('/api/regiedeck?'+new URLSearchParams({game:gameId,role}),{credentials:'same-origin',cache:'no-store',signal:signal||AbortSignal.timeout(6000),...(body?{method:'POST',headers:{'Content-Type':'application/json','X-Vlampie-V5':'1'},body:JSON.stringify(body)}:{})});
 let data;try{data=await response.json();}catch{throw Error('Geen bruikbaar antwoord. Controleer de laatste opdracht voordat je opnieuw bedient.');}
 if(!response.ok)throw Object.assign(Error(data.error?.message||'De opdracht is niet bevestigd.'),{status:response.status,code:data.error?.code});
 if(data.gameId!==gameId)throw Error('Het antwoord hoort bij een andere show. De bediening blijft vergrendeld.');return data;
}
export async function deckSystemRequest(path,body,header,signal){
 const response=await fetch(path,{method:body?'POST':'GET',credentials:'same-origin',cache:'no-store',signal:signal||AbortSignal.timeout(8000),...(body?{headers:{'Content-Type':'application/json',[header]:'1'},body:JSON.stringify(body)}:{})});
 const result=await response.json();if(!response.ok)throw Object.assign(Error(result.error?.message||result.error||'De bestaande showengine heeft deze opdracht geweigerd.'),{code:result.error?.code});return result;
}
