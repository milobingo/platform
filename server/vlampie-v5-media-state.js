export function vlampieV5MediaHold(game){const s=game.state||{};return game.cancelledAt?'cancelled':game.status==='finished'?'ended':s.drawHold||s.callId?'call':s.window?.status==='open'?'bingo-window':s.resultId||s.phase==='result'?'result':s.phase==='minigame'?'minigame':s.paused?'pause':null;}
export function holdVlampieV5Media(game,reason='pause',now=Date.now()){
 const media=game.vlampieV5Media;if(media?.version!==1)return;
 for(const c of media.queue||[])if(c.status==='playing'||c.requestedStatus==='playing')Object.assign(c,{status:'paused',requestedStatus:'paused',confirmed:false,holdReason:String(reason).slice(0,40),updatedAt:now});
}
