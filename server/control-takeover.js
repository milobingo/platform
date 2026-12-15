import {BingoError,assertShowNotCancelled,cleanText} from './bingo-model.js';
import {productionEvent} from './production-model.js';

// Explicit compare-and-swap of the operator the viewer actually saw. Never
// release a claim, reserved ball, result or call hold while transferring control.
export function takeOverShowControl(game,body,now,{profile=null}={}){
 assertShowNotCancelled(game);
 if((game.brandId!=='milo'&&!(game.brandId==='vlampie'&&profile==='duindorp-v22'))||!['draft','running'].includes(game.status))throw new BingoError('Regieovername is alleen beschikbaar voor een actieve, toegelaten show.',409,'control_unavailable');
 const next=cleanText(body.regieId,100,'regievenster'),current=game.state.control;
 if(!next||body.confirm!==true)throw new BingoError('Bevestig dat je de regie bewust overneemt.',400,'control_confirmation');
 if(body.expectedEpoch!==game.state.epoch||body.expectedControlId!==(current?.id||null)||body.expectedControlUntil!==(current?.until||0))throw new BingoError('De regie is intussen gewijzigd. Vernieuw de status en controleer wie de show bedient.',409,'control_stale');
 if(current?.id===next)return {takenOver:false};
 game.state.control={id:next,until:now+15000};
 if(game.status==='running')game.state.paused=true;
 productionEvent(game,'control-taken-over',{previousRegieId:current?.id||null,regieId:next,paused:game.state.paused},now);
 return {takenOver:true};
}
