import {productionEvent} from './production-model.js';

const fail=(message,code='prize_delivery',status=409)=>{throw Object.assign(Error(message),{status,code});};
export function canonicalPrizeAward(game,resultId,awardId=null){
 const result=game.results?.find(item=>item.id===resultId);if(!result)fail('Deze prijs is niet gevonden.','prize_missing',400);
 if(result.acknowledged!==true)fail('Kondig de officiële uitslag eerst aan voordat je een prijs uitgeeft.','prize_unannounced');
 const consolation=awardId!==null&&awardId!==undefined,award=consolation?result.consolations?.find(item=>item.id===awardId):result;
 if(!award)fail('Deze troostprijs hoort niet bij deze uitslag.','prize_missing',400);
 return {result,award,winner:consolation?award:result.winner,prize:award.prize,kind:consolation?'consolation':'main',resultId:result.id,awardId:consolation?award.id:null};
}
// Administration and receipt scanning share this transition. A second click
// never changes the original handover time or adds another delivery event.
export function setPrizeDelivery(game,{resultId,awardId=null,delivered,actor=null,source='administration'},now=Date.now()){
 if(typeof delivered!=='boolean')fail('Bevestig of deze prijs is overhandigd.','prize_delivery_value',400);
 const item=canonicalPrizeAward(game,resultId,awardId),award=item.award;
 if(!!award.delivered===delivered)return {applied:false,delivered,deliveredAt:award.deliveredAt??null,deliveryRevision:award.deliveryRevision||0};
 award.delivered=delivered;award.deliveredAt=delivered?now:null;award.deliveryRevision=(award.deliveryRevision||0)+1;
 productionEvent(game,'prize-delivery',{resultId:item.resultId,...(item.awardId?{awardId:item.awardId,kind:'consolation'}:{}),name:item.winner.name,prize:item.prize.title,delivered,deliveryRevision:award.deliveryRevision,...(actor?{actor}:{}),source},now);
 return {applied:true,delivered,deliveredAt:award.deliveredAt,deliveryRevision:award.deliveryRevision};
}
