import {assertV51ResultEnd} from '../../server/vlampie-v51-result.js';
/** Read-only admission using the exact server end validator. A native final
 * and independently received frame may precede the compositor's own ACK. */
export function v51NativeResultEndReady({game,state,evidence,presentationId,resultId},now=Date.now()){
 const p=state?.resultPresentation;
 if(!game||state?.gameId!==game.id||p?.id!==presentationId||p.resultId!==resultId)return false;
 try{
  assertV51ResultEnd(structuredClone(game),structuredClone({resultPresentations:{[resultId]:p},compositor:state.compositor}),{resultId,nativeEndEvidence:evidence},now);
  return true;
 }catch(error){
  if(['v51_result_end_unconfirmed','v51_result_receiver_incomplete'].includes(error.code))return false;
  throw error;
 }
}
