import {bookCanParticipate} from '../server/bingo-model.js';
import {callEntryAvailability} from '../server/call-cues.js';
import {personId} from '../momenten/model.js';

// Only the active show block controls this desk. Previewing a cue or opening a
// deep link never picks a winner, changes the server position or starts a call.
export function vlampieCallMoment(game){
  if(game?.brandId!=='vlampie'||game.status!=='running')return null;
  const block=game.plan?.blocks?.[game.state?.blockIndex];
  const match=block?.type==='call'&&/^v31-bel-(winnaar|loting)-([1-4])$/.exec(block.id);
  if(!match)return null;
  const kind=match[1],round=Number(match[2]),loting=kind==='loting';
  if(loting&&round===4)return null;
  return {
    id:block.id,kind,round,
    ...(typeof block.presenterNote==='string'&&block.presenterNote.trim()&&block.presenterNote.length<=300?{presenterNote:block.presenterNote.trim()}:{}),
    title:loting?'Beller voor loting '+round:round===4?'Winnaar van de finale':'Vollekaartwinnaar van ronde '+round,
    lotingHref:loting?'#/showmomenten/loting/'+round:null,
  };
}

function fullCardResult(game,round){
  const roundIndex=round-1;
  const block=game.plan.blocks.filter(b=>b.type==='round')[roundIndex];
  const goal=block?.goals?.at(-1);
  if(!goal?.id||!goal.prizeId||!goal.patternId)return null;
  const pattern=game.plan.patterns?.find(p=>p.id===goal.patternId);
  if(pattern?.variant!=='fixed'||!Array.isArray(pattern.cells))return null;
  const cells=new Set(pattern.cells);
  for(let i=0;i<25;i++)if(!(i===12&&pattern.freeCenter)&&!cells.has(i))return null;
  const results=(game.results||[]).filter(r=>r.type==='bingo'&&r.roundId===block.id&&r.goalId===goal.id);
  const [result]=results;
  if(results.length!==1||result.acknowledged!==true||result.roundIndex!==roundIndex||
    result.goalIndex!==block.goals.length-1||result.pattern?.id!==goal.patternId||result.prize?.id!==goal.prizeId)return null;
  const winner=result.winner;
  if(!result.id||!Number.isInteger(result.completeAt)||!winner?.bookId||!winner.accountId||!winner.profileId||!result.entrants?.some(e=>
    e.bookId===winner.bookId&&personId(e)===personId(winner)&&e.completeAt===result.completeAt))return null;
  return result;
}

function eligible(entry,game,families,simulation){
  if(!entry.id||!entry.accountId||!entry.profileId||!entry.name?.trim()||entry.blocked||entry.revokedAt||
    entry.callPermission===false||entry.callConsentEnabled===false||!entry.callConsentAt||
    (entry.child&&entry.parentConsent!==true)||entry.micChecked!==true||entry.headphones!==true||
    entry.connectionChecked!==true||!['accepted','checked','released','available'].includes(entry.callStatus))return false;
  if(game.blockedAccounts?.includes(entry.accountId))return false;
  if(simulation)return true;
  const family=families.get(entry.accountId);
  return !!family&&!family.blocked&&!family.blockedGames?.[game.id]&&
    family.profiles?.some(p=>p.id===entry.profileId&&!p.blocked&&!p.revokedAt);
}

export function vlampieCallPlan(game,{queue,families,moments,simulation=false,hasControl,v5Prepared=false,now=Date.now()}){
  const cue=vlampieCallMoment(game);
  if(!cue)return null;
  const plan={...cue,result:null,entries:[]};
  const stop=reason=>({...plan,entries:[],reason});
  const state=game.state;
  if(game.cancelledAt||game.cancellation||game.archivedAt||state.roundIndex!==cue.round-1)
    return stop('Controleer de actuele ronde in de regiestudio.');
  if(!simulation&&!hasControl)return stop('Hervat eerst de regie in het bevoegde venster.');
  if(state.pending||state.window?.status==='open'||state.resultId||state.phase==='result'||game.results?.some(r=>!r.acknowledged))
    return stop('Rond eerst de trekking, de bingocontrole en de officiële uitslag af.');
  const result=cue.kind==='winnaar'?fullCardResult(game,cue.round):null;
  plan.result=result;
  if(cue.kind==='winnaar'&&!result)return stop('Er is nog geen bevestigde vollekaartwinnaar voor deze ronde. Er wordt niemand voorgeselecteerd.');
  if(cue.kind==='loting'){
    if(!simulation&&(!moments?.ready||moments.showId!==game.id))return stop('Wacht op de actuele loting en belhistorie.');
    if(moments?.results?.[cue.round])return stop('Het lot is al getrokken. Controleer de uitslag bij de loting.');
    if(!moments?.cues?.[cue.round-1]?.enabled)return stop('Deze loting staat uit. Controleer de instellingen bij de loting.');
    if(moments.call?.round===cue.round&&moments.call.status==='waiting'){
      plan.pressed=true;
      return stop('De druk op de rode knop is bewaard. Ga na het gesprek terug naar de regiestudio en kies ‘Volgende cue’ voor de onthulling.');
    }
    if(moments.call||moments.pending&&moments.pending!==cue.round)return stop('Rond eerst de gekoppelde loting af.');
  }
  if(state.drawHold||state.callId)return stop('Rond eerst de lopende belverbinding en terugkeer af.');
  if(!simulation&&!game.production?.calls?.enabled)return stop('Bellen staat uit voor deze show.');
  if(!simulation&&!families)return stop('De actuele gezinsgegevens zijn nog niet bevestigd.');
  const used=new Set((moments?.history||[]).map(h=>h.id));
  for(const h of game.callHistory||[])if(h.invitedAt)used.add(personId(h));
  const winner=result?.winner;
  const books=new Set((game.books||[]).filter(b=>!b.blocked&&!b.blockedForShow&&bookCanParticipate(game,b)&&
    (!winner||b.id===winner.bookId&&personId(b)===personId(winner))).map(personId));
  const entries=simulation?queue:game.participation||[];
  const byId=new Map(queue.map(entry=>[entry.id,personId(entry)]));
  for(const entry of entries){
    const who=personId(entry);
    if(byId.get(entry.id)!==who||!books.has(who)||!eligible(entry,game,families,simulation))continue;
    if(v5Prepared&&!simulation){
      if(!callEntryAvailability(game,entry,now).available)continue;
      if(game.technicalFixture?.broadcastTag==='vlampie-v5-private-broadcast-v1'&&!game.rehearsalAccounts?.includes(entry.accountId))continue;
    }
    if(winner?who!==personId(winner):entry.callId||used.has(who))continue;
    plan.entries.push(entry);
  }
  if(winner&&plan.entries.length!==1)return stop('Voor deze winnaar is geen eenduidige belaanmelding met toestemming en apparatuurcheck gevonden. Feliciteer de winnaar in de uitzending en ga handmatig verder.');
  if(!plan.entries.length)return stop('Geen nieuwe beller met toestemming en geslaagde apparatuurcheck. Je kunt in de loting handmatig trekken.');
  return plan;
}

export function vlampieCallContext(plan,name){
  const final=plan.round===4;
  return {
    callName:name,pronunciation:'',
    reason:plan.kind==='loting'?'Samen de rode knop gebruiken voor loting '+plan.round:
      final?'De winnaar van de finale feliciteren':'De vollekaartwinnaar van ronde '+plan.round+' feliciteren',
    note:plan.presenterNote|| (plan.kind==='loting'
      ?[
        'Vraag of je het tromgeroffel thuis mag horen.',
        'Vraag de gast om het geluid van een geluksmachine na te doen.',
        'Vraag welke nieuwjaarswens bij het gouden lichtje hoort.',
      ][plan.round-1]+' Leg de rode knop uit. Tel samen af zodra de regie de knop vrijgeeft. De spelserver trekt daarna het lot.'
      :'Feliciteer de winnaar met de bevestigde prijs. '+[
        'Vraag welk nummer nog ontbrak en wie thuis het hardst juichte.',
        'Vraag wie de volle kaart als eerste ontdekte.',
        'Vraag welk moment uit deze ronde de winnaar nog eens zou willen beleven.',
        'Vraag wat de winnaar de andere kinderen voor het nieuwe jaar wenst. Bedank het gezin.',
      ][plan.round-1]),
  };
}
