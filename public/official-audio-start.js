/** Only an explicit, rolled-back storage conflict is safe to repeat. A lost
 * response may already have reserved playback and is deliberately not retried. */
export async function requestOfficialAudioStart(request,{isCurrent,now=Date.now,sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms))}){
 const deadline=now()+6500;
 for(let attempt=0;attempt<3;attempt++){
  if(!isCurrent())return null;
  const remaining=deadline-now();
  if(remaining<=0)throw Error('De officiële uitspraak kon niet tijdig worden bevestigd. Hervat bewust in de regie.');
  try{return await request(remaining);}
  catch(error){
   if(error.status!==409||error.code!=='output_busy'||attempt===2||now()>=deadline)throw error;
   await sleep(Math.min(50*(attempt+1),Math.max(0,deadline-now())));
  }
 }
}
