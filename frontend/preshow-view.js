// Presentation of confirmed server state. This clock never starts the bingo.
export function preShowRemaining(preShow,now=Date.now()){
 const clock=preShow?.countdown;
 if(!clock)return 300000;
 const remaining=clock.status==='running'&&Number.isFinite(clock.endsAt)?clock.endsAt-now:clock.remainingMs;
 return Math.max(0,Math.min(300000,Number.isFinite(remaining)?remaining:300000));
}
export function preShowClock(preShow,now=Date.now()){
 const seconds=Math.ceil(preShowRemaining(preShow,now)/1000);
 return [Math.floor(seconds/60),seconds%60].map(value=>String(value).padStart(2,'0')).join(':');
}
export function preShowStartIndex(game,preShow){
 // A separate pre-show replaces only the leading countdown. Keep every
 // welcome, explanation and round in the original saved rundown.
 if(!preShow?.active)return 0;
 let index=0;
 while(game.plan?.blocks[index]?.type==='countdown')index++;
 return index;
}

export function preShowBlocksStart(preShow){
 return preShow?.mode==='intro'&&['requested','playing','paused'].includes(preShow.intro?.status);
}
