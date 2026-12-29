// A narrow use of the existing programme-media transport for ordinary Vlampie
// pre-shows. This does not grant any native/rehearsal or broadcast capability.
const uuid=value=>typeof value==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value);
const fail=(message,code='preshow_media_scope',status=409)=>{throw Object.assign(Error(message),{status,code});};

export function ordinaryPreShowMedia(game,owner=game?.ownerId){
 return !!game&&game.brandId==='vlampie'&&uuid(game.id)&&game.ownerId===owner&&
  !game.technicalFixture&&!game.vlampieV5&&game.showMoments?.preShow?.version===1;
}
export function preShowIntroCueId(game){
 const id=game?.showMoments?.preShow?.intro?.intentId;
 return uuid(id)?'preshow-intro:'+id:null;
}
export function preShowMediaActive(game){
 return game?.brandId==='vlampie'&&game.showMoments?.preShow?.version===1&&game.status==='draft'&&!game.startedAt&&!game.cancelledAt&&!game.cancellation&&
  !game.v5Operations?.archive?.at&&game.showMoments.preShow.mode==='intro'&&!!preShowIntroCueId(game);
}
export function preShowIntroCue(game,cue){
 return preShowMediaActive(game)&&cue?.cueId===preShowIntroCueId(game)&&cue.target==='program'&&cue.kind==='video';
}
export function assertPreShowMediaAction(game,body){
 if(!ordinaryPreShowMedia(game))return;
 if(!preShowMediaActive(game))fail('De intro is alleen beschikbaar vóór de officiële bingostart. Kies eerst Introfilm in de voorfase.');
 if(body.action==='upload')return;
 if(!['queue','prepare','take','pause','skip','abort'].includes(body.action)||body.cueId!==preShowIntroCueId(game))fail('Gebruik alleen de actuele introfilm in de bestaande uitzendmix.');
 if(body.action==='queue'){
  const asset=game.vlampieV5Media?.assets?.find(a=>a.id===body.assetId);
  if(body.target!=='program'||asset?.kind!=='video')fail('Kies een opgeslagen introvideo voor Program.','preshow_media_video',400);
 }else if(!preShowIntroCue(game,game.vlampieV5Media?.queue?.find(c=>c.cueId===body.cueId)))fail('Deze introfilm hoort niet bij de actuele voorfase.');
}
export function assertPreShowStartReady(game){
 if(game?.brandId!=='vlampie'||game.showMoments?.preShow?.version!==1)return;
 const p=game.showMoments.preShow;
 if(p.mode==='intro'&&['requested','playing','paused'].includes(p.intro?.status)||
  (game.vlampieV5Media?.queue||[]).some(c=>c.target==='program'&&(c.status==='playing'||c.requestedStatus==='playing')))
  fail('Rond de introfilm af of kies bewust Wachtbeeld voordat je START BINGO gebruikt.','preshow_intro_active');
}
export function projectPreShowMediaOutput(state,game){
 if(!state?.snapshot)return state;
 const {preShowMedia:ignored,...snapshot}=state.snapshot;
 if(ordinaryPreShowMedia(game)&&preShowMediaActive(game)&&state.producer?.gameId===game.id&&snapshot.gameId===game.id)
  snapshot.preShowMedia={version:1,gameId:game.id,intentId:game.showMoments.preShow.intro.intentId};
 return {...state,snapshot};
}
