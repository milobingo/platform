/** Read-only historical evidence, limited to two observed R2 register timers.
 * The original strict checker and its failed receipt remain unchanged. */
import {createHash} from 'node:crypto';
import {verifyV51R2Preservation} from './preservation.mjs';
import {PRIVATE_FIXTURE_ACCOUNTS,BROADCAST_READY_FULL_R2_GAME as gameId,PRIVATE_FIXTURE_OWNER as ownerId} from '../vlampie-v5/private-fixture-targets.mjs';
const fail=ok=>{if(!ok)throw Object.assign(Error('De twee historische registratietimers zijn niet exact onderbouwd.'),{safeCode:'v51_r2_registration_preservation_unconfirmed'});};
const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
export const V51_R2_REGISTRATION_TIMERS=Object.freeze([
 Object.freeze({accountId:PRIVATE_FIXTURE_ACCOUNTS[1].id,profileId:PRIVATE_FIXTURE_ACCOUNTS[1].profileId,index:1,bookId:'411795f1-06fd-4389-bcd2-9c0190ea6913',code:'GH450001',requestId:'86a15cb5-4730-4873-9d36-a6c6e409a813',requestAt:1797434586284,completedAt:1797434586665,oldUntil:1797423722750,newUntil:1797435186487}),
 Object.freeze({accountId:PRIVATE_FIXTURE_ACCOUNTS[2].id,profileId:PRIVATE_FIXTURE_ACCOUNTS[2].profileId,index:2,bookId:'3c7e8c6c-4b58-4463-beb2-cce70b574b81',code:'D2DD0003',requestId:'040d60d1-e1f4-4f96-9133-fecd49dd4d77',requestAt:1797434587023,completedAt:1797434587389,oldUntil:1797423723450,newUntil:1797435187226})
]);
export function verifyV51R2RegisteredFamilyPreservation(input,{journal,originalStrictFailureSha256}={}){
 fail(originalStrictFailureSha256==='cc8949de3e282122fa578ea62d58127eab76aa83157726d5911ceb92447e3efa');
 const binding=journal?.binding;fail(journal?.version===1&&binding?.gameId===gameId&&binding.ownerId===ownerId&&binding.marker==='b4fdfca3-8e7d-496a-b6cb-36ddcb0213d0'&&binding.generation===9&&binding.expiresAt===1797448310363&&journal.steps?.cards?.status==='geslaagd'&&journal.steps.cards.evidence?.count===4&&journal.steps.cards.evidence.pdf?.orders===0&&journal.steps.cards.evidence.pdf?.paymentActions===0);
 const current=input?.games?.find(g=>g.id===gameId),game=current&&JSON.parse(current.document),families=structuredClone(input.families),receipts=[];
 for(const pin of V51_R2_REGISTRATION_TIMERS){
  const request=journal.requests?.['register-'+pin.bookId],old=input.r2?.families?.find(f=>f.account_id===pin.accountId),row=families.find(f=>f.account_id===pin.accountId),before=old&&JSON.parse(old.document),after=row&&JSON.parse(row.document),book=game?.books?.find(b=>b.id===pin.bookId);
  fail(request?.requestId===pin.requestId&&request.path==='/api/bingo/games/'+gameId+'/register'&&request.index===pin.index&&request.header==='X-Vlampie-Bingo'&&request.at===pin.requestAt&&request.completedAt===pin.completedAt&&request.completedAt>request.at&&request.completedAt-request.at<1000&&request.body?.profileId===pin.profileId&&request.body?.code===pin.code&&Object.keys(request.body).sort().join(',')==='code,profileId');
  fail(book?.accountId===pin.accountId&&book.profileId===pin.profileId&&book.code===pin.code&&journal.steps.cards.evidence.pdf.books?.some(b=>b.bookId===pin.bookId));
  fail(before?.codeAttempts?.count===0&&after?.codeAttempts?.count===0&&before.codeAttempts.until===pin.oldUntil&&after.codeAttempts.until===pin.newUntil&&Object.keys(before.codeAttempts).sort().join(',')==='count,until'&&Object.keys(after.codeAttempts).sort().join(',')==='count,until');
  const derivedExecutionAt=pin.newUntil-600000;fail(pin.oldUntil<request.at&&derivedExecutionAt>=request.at&&derivedExecutionAt<=request.completedAt);
  after.codeAttempts.until=pin.oldUntil;row.document=JSON.stringify(after);
  receipts.push({accountId:pin.accountId,profileId:pin.profileId,bookId:pin.bookId,requestId:pin.requestId,requestAt:request.at,completedAt:request.completedAt,oldUntil:pin.oldUntil,newUntil:pin.newUntil,derivedExecutionAt,executionTimeIndependentlyObserved:false,derivation:'observed codeAttempts.until minus server register 600000ms; inside immutable completed request interval',countBefore:0,countAfter:0});
 }
 const strict=verifyV51R2Preservation({...input,families});
 return {...strict,profile:'vlampie-v51-r2-preservation-with-exact-register-timers',originalStrictFailureSha256,originalStrictCheckerUnchanged:true,exactHistoricalRegistrationTimers:receipts,rawFamiliesSha256:hash(input.families),journalSha256:hash(journal),normalizationInMemoryOnly:true,databaseWrites:0,ordersInOldDocumentsUnchanged:true,limitations:['The server execution timestamp is derived from the observed timer and lies within the saved successful request interval; it was not independently timestamped.']};
}
