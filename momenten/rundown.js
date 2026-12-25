// The year-end script keeps the winner, guest and reveal in distinct manual
// stops. Other Vlampie plans retain their normal independent lottery controls.
export function rundownStop(block){
 const match=block?.type==='call'&&/^v31-(bel-winnaar|bel-loting|loting)-([1-4])$/.exec(block.id);
 if(!match||match[2]==='4'&&match[1]!=='bel-winnaar')return null;
 return {kind:match[1],round:Number(match[2])};
}

export function plannedLottery(game,round){
 return game?.brandId==='vlampie'&&game.plan?.blocks?.some(b=>{
  const stop=rundownStop(b);
  return stop?.kind==='loting'&&stop.round===round;
 });
}

export function plannedPrizeId(game,cue){
 if(cue.prizeId)return cue.prizeId;
 if(!plannedLottery(game,cue.round))return '';
 const id='v31-prijs-loting-'+cue.round;
 return game.plan.prizes.some(p=>p.id===id)?id:'';
}

export function lotteryActionError(game,m,{type,round,data}){
 if(!plannedLottery(game,round))return '';
 const state=game.state,stop=rundownStop(game.plan.blocks[state.blockIndex]);
 if(type==='configure'&&game.status==='running'&&data?.enabled===false&&m.cues[round-1]?.enabled)
  return 'Sla deze loting bewust over bij de geplande onthulling.';
 const link=['invite','arm','press'].includes(type);
 if(!link&&!['manual','reveal','hold','resume','skip'].includes(type))return '';
 if(game.status!=='running'||state.roundIndex!==round-1||stop?.round!==round||stop.kind!==(link?'bel-loting':'loting'))
  return link?'Koppel de beller bij het belmoment voor loting '+round+'.':'Ga eerst in de regiestudio naar de onthulling van loting '+round+'.';
 if(!link&&(state.drawHold||state.callId))return 'Sluit het gesprek af, bevestig de terugkeer en hervat de trekking in de belregie.';
 if(type==='reveal'&&m.call?.status!=='waiting')return 'Wacht op de bevestigde druk op de rode knop.';
 return '';
}

// A saved button press travels from the caller stop to its own reveal only.
// The server checks the journal again when the operator actually draws.
export function rundownAdvanceError(game,m,target,{rehearsal=false,server=false}={}){
 if(game?.brandId!=='vlampie'||game.status!=='running')return '';
 const s=game.state,blocks=game.plan.blocks,stop=rundownStop(blocks[s.blockIndex]);
 const skipped=blocks.slice(s.blockIndex+1,target).find(block=>rundownStop(block)?.kind==='loting');
 if(skipped)return 'Ga eerst naar '+skipped.title+' en bevestig de uitslag of sla de loting bewust over.';
 if(!stop)return '';
 if(s.drawHold||s.callId)return 'Rond eerst de belverbinding, de terugkeer en het hervatten van de trekking af.';
 if(stop.kind==='bel-winnaar')return '';
 const {round}=stop;
 if(!m||!rehearsal&&!server&&(!m.ready||m.showId!==game.id)||m.cues?.[round-1]?.round!==round)
  return 'Wacht op de actuele loting in de regiestudio.';
 if(s.roundIndex!==round-1)return 'Controleer de actuele ronde bij de loting.';
 if(m.pending&&m.pending!==round)return 'Rond eerst de openstaande loting af.';
 const call=m.call,next=rundownStop(blocks[target]);
 if(stop.kind==='bel-loting'){
  if(next?.kind!=='loting'||next.round!==round)return 'Ga eerst met Volgende cue naar de onthulling van loting '+round+'.';
  if(!call)return '';
  if(call.round!==round||call.status!=='waiting')return 'Wacht op de druk op de rode knop of koppel de loting los.';
  if(!rehearsal&&(!call.liveCallId||call.liveCallId!==s.lastCallRelease?.callId))
   return 'Bevestig de terugkeer van de gekoppelde beller in de belregie.';
  return '';
 }
 const cue=m.cues[round-1],r=m.results?.[round];
 const roundId=blocks.filter(block=>block.type==='round')[round-1]?.id;
 if(call||m.pending||m.display?.type==='draw')return 'Rond loting '+round+' af bij Showmomenten en kies Verder met de show.';
 if(!r&&cue.enabled===false)return '';
 if(!r?.confirmedAt||r.cueId!==cue.id||r.round!==round||!roundId||r.after!==roundId)
  return 'Bevestig eerst de uitslag van loting '+round+' bij Showmomenten of sla de loting daar bewust over.';
 return '';
}
