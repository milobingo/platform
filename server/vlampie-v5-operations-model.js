export const V5_REHEARSAL_ITEMS=Object.freeze([
 ['rules','Voorbereiding','Spelregels','Controleer doelen, meldtijd, terugkijkmarge en straffen.','show'],
 ['books','Voorbereiding','Boekjes en deelnemers','Koppel een fictief kind en controleer drukproef en spelersvenster.','cards'],
 ['orders','Voorbereiding','Bestellingen','Controleer proefbestelling, uitgifte en restitutie zonder echte betaalactie.','orders'],
 ['rundown','Voorbereiding','Draaiboek','Controleer overgang, cameracue, muziek en terugval bij uitval.','rundown'],
 ['camera','Live regie','Camera en decor','Vergelijk preview, native toepassing en werkelijk programmabeeld bij TAKE.','studio'],
 ['media','Live regie','Beeld en geluid','Controleer beeld, muziek, stem en effecten in de bestaande mix.','media'],
 ['presenter','Live regie','Presentator','Beluister en keur een opname goed; test geplande start en onderbreken.','presenter'],
 ['audience','Live regie','Publiekscontact','Modereer een bericht en test fictief gesprek, uitval en terugkeer.','audience'],
 ['draw','Bingo en prijzen','Eén trekking','Vergelijk regie en spelersapp: één bal, één uitspraak, geen extra bal bij herstel.','regie'],
 ['invalid-claim','Bingo en prijzen','Onvolledige melding','Test een lege melding en valse bingo met bestaande fictieve kaarten.','regie'],
 ['tie','Bingo en prijzen','Dubbele bingo','Test officiële finalisten, beslisspel en herladen vóór vrijgave.','games'],
 ['prize','Bingo en prijzen','Prijsuitgifte','Controleer verkeerd bewijs, juiste prijs en herhaalde scan na overhandiging.','prizes'],
 ['screens','Schermen en herstel','Extra schermen','Test programma, autocue, mobiele overdracht en terugnemen.','screens'],
 ['signal','Schermen en herstel','Signaalverlies','Controleer echte tv/opname, verbinding kwijt en bewuste hervatting.','tech'],
 ['emergency','Schermen en herstel','Noodbeeld','Test noodstop, 2D-terugweg, bevestigde stand en behouden pauze.','regie'],
 ['report','Schermen en herstel','Afronding','Vergelijk rapport en uitslagen, exporteer logboek en controleer proefsaldo.','show'],
].map(([id,section,title,instruction,tab])=>Object.freeze({id,section,title,instruction,tab})));

export const v5OperationsProblem=(message,code='operations_invalid',status=409)=>Object.assign(Error(message),{code,status});
export function v5OperationsDocument(game){const value=game.v5Operations||{};return {...value,version:1,revision:Number.isSafeInteger(value.revision)&&value.revision>=0?value.revision:0,reviews:value.reviews||{},archive:value.archive||null,events:Array.isArray(value.events)?value.events:[]};}
export function updateV5Operations(game,body,{sourceKey,actor,release},now=Date.now()){
 const current=v5OperationsDocument(game);
 if(body.expectedRevision!==current.revision)throw v5OperationsProblem('De beoordeling of het archief is gewijzigd. Je invoer blijft staan; laad de actuele stand.','operations_conflict');
 const document=game.v5Operations=structuredClone(current);
 if(body.action==='review'){
  if(!V5_REHEARSAL_ITEMS.some(item=>item.id===body.itemId)||!['open','passed','failed'].includes(body.status)||typeof body.note!=='string'||body.note.length>2000||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(body.note))throw v5OperationsProblem('Kies een geldige beoordeling en een notitie van maximaal 2.000 tekens.','review_value',400);
  if(body.status!=='open'&&body.confirmReviewed!==true)throw v5OperationsProblem('Bevestig dat je dit onderdeel zelf hebt beoordeeld.','review_confirmation',400);
  if(body.sourceKey!==sourceKey)throw v5OperationsProblem('De showopzet of release is veranderd. Controleer de huidige versie vóór beoordelen.','review_source');
  document.reviews[body.itemId]={status:body.status,note:body.note.trim(),reviewedAt:body.status==='open'?null:now,reviewedBy:actor,sourceKey,release:release||null,manuallyReviewed:body.status!=='open'};
 }else if(body.action==='save-shot'||body.action==='remove-shot'){
  if(typeof body.shotId!=='string'||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(body.shotId))throw v5OperationsProblem('Kies een opgeslagen shot.','shot_id',400);
  document.shots??=[];
  if(body.action==='remove-shot')document.shots=document.shots.filter(shot=>shot.id!==body.shotId);
  else{
   if(typeof body.name!=='string'||!body.name.trim()||body.name.length>80||/[\u0000-\u001f]/.test(body.name)||typeof body.camera!=='string'||! /^[a-z0-9][a-z0-9_.-]{0,63}$/.test(body.camera))throw v5OperationsProblem('Geef het shot een naam en kies een studiocamera.','shot_value',400);
   const f=body.framing;
   if(!f||typeof f!=='object'||Array.isArray(f)||Object.keys(f).some(key=>!['offset','fov'].includes(key))||!f.offset||Object.keys(f.offset).length!==3||Object.keys(f.offset).some(key=>!['x','y','z'].includes(key))||!['x','y','z'].every(key=>Number.isFinite(f.offset[key])&&Math.abs(f.offset[key])<=150)||!Number.isFinite(f.fov)||f.fov<15||f.fov>100)throw v5OperationsProblem('Kies een kadrering binnen 150 cm en een beeldhoek van 15–100 graden.','shot_framing',400);
   const index=document.shots.findIndex(shot=>shot.id===body.shotId);if(index<0&&document.shots.length>=30)throw v5OperationsProblem('Bewaar maximaal 30 eigen shots per show.','shot_capacity');
   const shot={id:body.shotId,name:body.name.trim(),camera:body.camera,framing:{offset:{x:f.offset.x,y:f.offset.y,z:f.offset.z},fov:f.fov},updatedAt:now};if(index<0)document.shots.push(shot);else document.shots[index]=shot;
  }
 }else if(body.action==='archive'||body.action==='restore'){
  if(game.status==='running'||game.state.callId||game.state.drawHold||game.status!=='finished'&&(game.state.pending||game.state.window?.status==='open'||game.state.resultId))throw v5OperationsProblem('Rond de show en open spelhandelingen af voordat je archiveert of herstelt.','archive_active');
  if(body.confirm!==true||body.expectedTitle!==game.title)throw v5OperationsProblem('Bevestig het archiveren of herstellen van deze show.','archive_confirmation',400);
  if(body.action==='archive')document.archive??={at:now,by:actor};else document.archive=null;
 }else throw v5OperationsProblem('Deze beheerhandeling bestaat niet.','operations_action',400);
 document.revision++;document.events=[...document.events,{id:body.requestId,type:body.action,itemId:body.action==='review'?body.itemId:null,status:body.action==='review'?body.status:null,at:now,actor}].slice(-100);
 return {revision:document.revision,action:body.action};
}
