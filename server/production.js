import {declineCallAvailability} from './call-availability.js';
import {recordCallConsentChoice} from './family-call-consent.js';
import {bookDigitallyEligible,assignedBookProfile} from './book-eligibility.js';
import {assertFamilyBooksOpen} from './family-books.js';
import {isVlampieV5Show} from './vlampie-v5-policy.js';
import {withdrawLiveCallConsent} from './live-calls.js';
import {brandId,showBrand} from './show-brands.js';
import {assertRulesCurrent,prepareAutomaticRules} from './game-rules.js';
import {automaticRules} from './standard-show.js';
import {assertOrderBookAssignment} from './bingo-order-model.js';
import {birthAge} from './player-identity.js';
import {BingoError,cleanText,checkAccount,assertBookAccountLimit,assertBookAssignmentCallSafe,bookCanParticipate} from './bingo-model.js';
import {productionSettings,normalizeProduction,productionEvent,makeReport,reportCsv,playerProduction} from './production-model.js';
import {normalizePlan,planIssues} from './plan-model.js';
export async function productionAction({action,request,body,url,row,store,id,user,email,admin,env,options,ownOptions,control,hostGame,playerGame,json}){
 if(!['production','participation','call-status','book-state','recovery','report','memory'].includes(action))return null;
 const usesPreparedCalls=g=>brandId(g)==='milo'||isVlampieV5Show(env,g,g.ownerId);
 const requireHost=()=>{if(!admin)throw new BingoError('Alleen de host kan deze functie gebruiken.',403);};
 if(action==='report'&&request.method==='GET'){requireHost();const report=makeReport(row.data),csv=url.searchParams.get('format')==='csv';return new Response(csv?reportCsv(report):JSON.stringify(report,null,2),{headers:{'Content-Type':csv?'text/csv; charset=utf-8':'application/json; charset=utf-8','Content-Disposition':`attachment; filename="${showBrand(row.data).short}-showverslag.${csv?'csv':'json'}"`,'Cache-Control':'private, no-store'}});}
 if(action==='memory'&&request.method==='GET'){const g=row.data,p=productionSettings(g.production,g),book=g.books.find(b=>b.profileId===url.searchParams.get('profile')&&b.accountId===user&&!b.revokedAt);if(g.status!=='finished'||!p.memory.enabled||!book)throw new BingoError('Deze herinneringskaart is nog niet beschikbaar.',403);return json({brandId:brandId(g),title:g.title,date:g.date,name:book.name,message:p.memory.message,prizes:g.results.filter(r=>r.acknowledged).flatMap(r=>[...(r.winner.profileId===book.profileId&&r.winner.accountId===user?[r.prize.title]:[]),...(r.consolations||[]).filter(a=>a.profileId===book.profileId&&a.accountId===user).map(a=>'Troostprijs: '+a.prize.title)])});}
 if(request.method!=='POST')throw new BingoError('Deze aanvraag wordt niet ondersteund.',405);
 if(action==='participation'){
  const saved=await store.mutate(id,ownOptions,(g,f,now=Date.now())=>{const p=productionSettings(g.production),profile=f.profiles.find(p=>p.id===body.profileId);if(!profile||!(body.kind==='call'&&body.enabled===false)&&!g.books.some(b=>b.profileId===profile.id&&bookDigitallyEligible(g,b,f,user)))throw new BingoError('Koppel eerst een geldig boekje aan deze persoon.');if(g.status==='finished'&&!(body.kind==='call'&&body.enabled===false))throw new BingoError('De show is afgelopen.');
   const withdrawing=body.enabled===false||body.accept===false;if(!withdrawing)checkAccount(f,g,now);
   const age=profile.dateOfBirth?birthAge(profile.dateOfBirth):profile.age;
   const child=!Number.isInteger(age)||age<18||age>120;
   const entries=g.participation??=[],existing=entries.find(x=>x.accountId===user&&x.profileId===profile.id),entry=existing||{id:crypto.randomUUID(),accountId:user,profileId:profile.id,name:profile.name,child,callStatus:'none',greeting:false};
   // Fresh permission after a withdrawal must use the current profile, even
   // when an older attendance record exists for this show.
   if(body.enabled&&['greeting','call'].includes(body.kind))Object.assign(entry,{child,name:profile.name});
   if(body.kind==='call'&&body.enabled){const revision=g.callConsentRevisions?.[user]||0;if((revision>0||body.expectedConsentRevision!==undefined||entry.callStatus==='withdrawn')&&body.expectedConsentRevision!==revision)throw new BingoError('De beltoestemming is op een ander apparaat gewijzigd. Bekijk de actuele keuze en bevestig opnieuw.',409,'call_consent_conflict');}
   const limits=(g.participationLimits??={})[user]||{at:0,count:0};if(body.kind!=='presence'&&!withdrawing&&limits.at>now-2000)throw new BingoError('Je vorige keuze is net verwerkt. Wacht twee seconden.',429);if(body.kind!=='presence'&&!withdrawing&&limits.count>=60)throw new BingoError('Er zijn veel wijzigingen gedaan. Vraag de host om hulp.',429);
   if(body.kind==='presence'&&usesPreparedCalls(g)){entry.callPresenceAt=body.visible===true?now:null;entry.callPresenceContext=typeof body.technicalContext==='string'&&/^[a-f0-9-]{36}$/.test(body.technicalContext)?body.technicalContext:null;}
   else if(body.kind==='greeting'){if(body.enabled&&body.consent!==true)throw new BingoError('Bevestig dat deze voornaam in de uitzending mag.');if(entry.greeting===!!body.enabled)return;entry.greeting=!!body.enabled;entry.greetingApproved=false;entry.greetingConsentAt=body.enabled?now:null;}
   else if(body.kind==='call'){
    if(!p.calls.enabled&&body.enabled)throw new BingoError('Aanmelden voor belmomenten staat uit.');if(body.enabled){if(body.consent!==true||entry.child&&body.parentConsent!==true)throw new BingoError('Bevestig toestemming. Voor kinderen geeft een ouder of verzorger toestemming.');recordCallConsentChoice(g,entry,true,now);if(usesPreparedCalls(g)){entry.callConsentEnabled=true;}else if(!['none','withdrawn','declined','done'].includes(entry.callStatus)&&!(body.micChecked===true&&body.headphones===true&&body.connectionChecked===true))return;entry.callStatus='requested';entry.callConsentAt=now;entry.parentConsent=!!body.parentConsent;entry.micChecked=body.micChecked===true;entry.headphones=body.headphones===true;entry.connectionChecked=body.connectionChecked===true;if(entry.micChecked&&entry.headphones&&entry.connectionChecked){entry.callStatus='accepted';entry.acceptedAt=now;if(usesPreparedCalls(g)){if(typeof body.technicalContext!=='string'||!/^[a-f0-9-]{36}$/.test(body.technicalContext))throw new BingoError('Open de app opnieuw en controleer de verbinding op dit apparaat.');entry.technicalReadyAt=now;entry.technicalContext=body.technicalContext;entry.technicalGameId=g.id;}}}else{recordCallConsentChoice(g,entry,false,now);if(usesPreparedCalls(g)){entry.callConsentEnabled=false;entry.callPresenceAt=null;}entry.callStatus='withdrawn';entry.callConsentAt=null;entry.parentConsent=false;entry.micChecked=false;}}
   else if(body.kind==='accept'){if(!['invited','accepted'].includes(entry.callStatus))throw new BingoError('Wacht op een uitnodiging van de host.');if(body.accept===false){
     if(g.brandId==='vlampie'&&!usesPreparedCalls(g))declineCallAvailability(g,entry,now);
     else entry.callStatus='declined';
    }else{if(body.micChecked!==true||body.headphones!==true)throw new BingoError('Test de microfoon en bevestig je koptelefoon.');entry.callStatus='accepted';entry.micChecked=true;entry.headphones=true;entry.acceptedAt=now;}}
   else throw new BingoError('Onbekende deelnamekeuze.');if(!existing)entries.push(entry);g.participation=entries;entry.updatedAt=now;if(body.kind!=='presence')g.participationLimits[user]={at:now,count:limits.count+1};
  });if(usesPreparedCalls(saved.game)&&body.kind==='call'&&body.enabled===false)await withdrawLiveCallConsent(env||{DB:store.db},id,user,body.profileId);return json({game:playerGame(saved.game,user,saved.family)});
 }
 requireHost();
 if(action==='production'){
  const saved=await store.mutate(id,options,(g,_family,now=Date.now())=>{const current=productionSettings(g.production);if(body.revision!==current.revision)throw new BingoError('De productie-instellingen zijn intussen gewijzigd. Herlaad het spel en probeer opnieuw.',409,'conflict');const p=normalizeProduction(body.production);if(g.status!=='draft'&&(p.emptyLimit!==current.emptyLimit||p.emptyCooldownSeconds!==current.emptyCooldownSeconds))throw new BingoError('De meldingsregels staan vast tijdens de show.');p.revision=current.revision+1;p.updatedAt=now;g.production=p;if(g.status==='draft'&&automaticRules(g))prepareAutomaticRules(g,now);else if(g.rulesPublication)assertRulesCurrent(g);productionEvent(g,'production-saved',{revision:p.revision},now);});return json({game:hostGame(saved.game)});
 }
 if(action==='call-status'){
  const saved=await store.mutate(id,options,async(g,_family,now=Date.now())=>{const p=productionSettings(g.production),entry=(g.participation||[]).find(x=>x.id===body.entryId);if(!entry)throw new BingoError('Aanmelding niet gevonden.');const family=(await store.family(entry.accountId)).data;if(!g.books.some(book=>book.profileId===entry.profileId&&bookDigitallyEligible(g,book,family,entry.accountId)))throw new BingoError('Deze speler heeft geen actueel geldig toegewezen boekje.',409,'book_forbidden');if(body.status==='greeting-approved'){if(!entry.greeting)throw new BingoError('Deze begroeting is ingetrokken.');entry.greetingApproved=body.approved===true;}
   else{const transitions={requested:['invited','declined'],invited:['declined'],accepted:['checked','declined'],checked:['released','declined'],released:['done','declined']};if(!p.calls.enabled||g.status==='finished'||!transitions[entry.callStatus]?.includes(body.status))throw new BingoError('Deze stap kan nu niet.');if(body.status==='released'&&(!entry.micChecked||!Object.values(p.calls.requirements).every(Boolean)))throw new BingoError('Rond eerst de apparatuur- en verbindingscontrole af.');if(body.status==='declined'&&g.brandId==='vlampie'&&!usesPreparedCalls(g))declineCallAvailability(g,entry,now);
    else{entry.callStatus=body.status;entry.updatedAt=now;}}
   productionEvent(g,'call-status',{name:entry.name,status:body.status},now);});return json({game:hostGame(saved.game)});
 }
 if(action==='book-state'){
  const accountId=body.operation==='assign'?cleanText(body.accountId,150,'account'):null;
  const saved=await store.mutate(id,{...options,...(accountId?{accountId}:{})},(g,f,now=Date.now())=>{const b=g.books.find(b=>b.id===body.bookId);if(!b)throw new BingoError('Boekje niet gevonden.');if(body.operation==='issue'){if(b.orderId)throw new BingoError('De uitgiftestatus van een bestelblad wordt uitsluitend via de bestelling beheerd.',409,'order_issue_managed');if(!['generated','issued','sold'].includes(body.issueStatus))throw new BingoError('Kies een uitgiftestatus.');b.issueStatus=body.issueStatus;b.issueUpdatedAt=now;}
   else if(body.operation==='revoke'){if(g.status!=='draft')throw new BingoError('Trek verloren boekjes vóór de show in.');b.revokedAt=now;b.revokedReason=cleanText(body.reason,180,'reden');b.admitted=false;}
   else if(body.operation==='assign'){if(automaticRules(g))prepareAutomaticRules(g,now);assertOrderBookAssignment(g,b,accountId);assertFamilyBooksOpen(g);if(g.status!=='draft'||b.revokedAt)throw new BingoError('Je kunt alleen geldige boekjes vóór de show opnieuw koppelen.');const p=assignedBookProfile({accountId,profileId:body.profileId},f);if(!p)throw new BingoError('Deze persoon hoort niet bij het gekozen account.');assertBookAccountLimit(g,accountId,b.id);assertBookAssignmentCallSafe(g,b,accountId,p.id);Object.assign(b,{accountId,profileId:p.id,name:p.name,age:p.dateOfBirth?birthAge(p.dateOfBirth):p.age});}
   else throw new BingoError('Onbekende boekjesactie.');productionEvent(g,'book-updated',{code:b.code,name:b.name,operation:body.operation,issueStatus:b.issueStatus,reason:b.revokedReason||''},now);});return json({game:hostGame(saved.game)});
 }
 if(action==='recovery'){if(row.data.state.drawHold)throw new BingoError('Rond eerst het belmoment en de terugkeer naar de uitzending af.',409,'draw_hold');
  const saved=await store.mutate(id,options,(g,_family,now=Date.now())=>{if(g.state.drawHold)throw new BingoError('Rond eerst het belmoment en de terugkeer naar de uitzending af.',409,'draw_hold');if(g.status!=='running')throw new BingoError('Dit spel is niet bezig.');control(g,now);if(body.expectedEpoch!==g.state.epoch||body.expectedDrawn!==g.state.drawn.length)throw new BingoError('De spelstand is gewijzigd. Bekijk het hersteloverzicht opnieuw.',409,'recovery_changed');g.state.paused=true;productionEvent(g,'recovery-reviewed',{roundIndex:g.state.roundIndex,goalIndex:g.state.goalIndex,drawn:g.state.drawn.length,windowId:g.state.window?.id||null},now);});return json({game:hostGame(saved.game)});
 }
 throw new BingoError('Deze functie bestaat niet.',404);
}
