import {createHash,createHmac,randomBytes,timingSafeEqual} from 'node:crypto';
import {BingoStore} from './bingo-store.js';
import {platformIdentity} from './player-identity.js';
import {vlampieV5Configuration,assertVlampieV5Show} from './vlampie-v5-policy.js';
import {isVlampieV5Fixture,assertVlampieV5FixtureAccess} from './vlampie-v5-fixture.js';
import {vlampieV22Profile} from './vlampie-v5-minigames.js';
import {canonicalPrizeAward,setPrizeDelivery} from './prize-delivery.js';

const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/,TOKEN=/^VP1\.([A-Za-z0-9_-]{22})\.([A-Za-z0-9_-]{43})$/;
const headers={'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'};
const fail=(message,status=409,code='prize_receipt')=>{throw Object.assign(Error(message),{status,code});};
const fingerprint=item=>createHash('sha256').update(JSON.stringify([item.resultId,item.awardId,item.kind,item.winner.bookId,item.winner.accountId,item.winner.profileId,item.winner.ticket,item.prize.title])).digest('hex');
function authorize(env,game,identity){assertVlampieV5Show(env,game,game.ownerId);assertVlampieV5FixtureAccess(env,game,identity);if(!isVlampieV5Fixture(game)||!vlampieV22Profile(game))fail('Deze prijsadministratie bestaat niet.',404,'not_found');}
const mayRead=(item,identity,game)=>identity.admin===true&&identity.user===game.ownerId||identity.admin!==true&&item.winner.accountId===identity.user;
function selected(game,body,identity){const item=canonicalPrizeAward(game,body.resultId,body.awardId??null);if(!mayRead(item,identity,game))fail('Deze prijs bestaat niet.',404,'prize_missing');return item;}
function tokenFor(env,game,item){
 if(!/^[a-f0-9]{64}$/i.test(env.VLAMPIE_SETTINGS_KEY||''))fail('De beveiligde prijsbewijzen zijn nog niet ingericht.',503,'prize_receipt_key');
 const receipt=item.award.pickup;if(!receipt||receipt.version!==1||receipt.fingerprint!==fingerprint(item))fail('Vraag het actuele prijsbewijs opnieuw op.',409,'prize_receipt_changed');
 const mac=createHmac('sha256',Buffer.from(env.VLAMPIE_SETTINGS_KEY,'hex')).update(JSON.stringify(['vlampie-v5-prize-v1',vlampieV5Configuration(env,game.id).environment,game.id,game.ownerId,item.resultId,item.awardId,receipt.id,receipt.fingerprint])).digest('base64url');
 return 'VP1.'+receipt.id+'.'+mac;
}
function receiptAward(env,game,token){
 const match=typeof token==='string'&&TOKEN.exec(token);if(!match)fail('Dit prijsbewijs is ongeldig of hoort niet bij deze show.',404,'prize_receipt_invalid');
 for(const result of game.results||[]){if(result.acknowledged!==true)continue;for(const awardId of [null,...(result.consolations||[]).map(award=>award.id)]){
  const item=canonicalPrizeAward(game,result.id,awardId);if(item.award.pickup?.id!==match[1])continue;
  const expected=tokenFor(env,game,item),given=Buffer.from(token),valid=Buffer.from(expected);if(given.length===valid.length&&timingSafeEqual(given,valid))return item;
 }}
 fail('Dit prijsbewijs is ongeldig of hoort niet bij deze show.',404,'prize_receipt_invalid');
}
function view(item){return {resultId:item.resultId,awardId:item.awardId,kind:item.kind,name:item.winner.name,ticket:item.winner.ticket,prize:{title:item.prize.title,description:item.prize.description||''},delivered:!!item.award.delivered,deliveredAt:item.award.deliveredAt??null,deliveryRevision:item.award.deliveryRevision||0,receiptIssued:!!item.award.pickup};}
function awards(game,identity){return (game.results||[]).filter(result=>result.acknowledged===true).flatMap(result=>[null,...(result.consolations||[]).map(award=>award.id)].map(awardId=>canonicalPrizeAward(game,result.id,awardId))).filter(item=>mayRead(item,identity,game)).map(view);}
async function bodyOf(request){
 const reader=request.body?.getReader();if(!reader)fail('De prijsaanvraag is leeg.',400,'body_invalid');const chunks=[];let size=0,timer;
 const timeout=new Promise((_,reject)=>{timer=setTimeout(()=>{void reader.cancel().catch(()=>{});reject(Object.assign(Error('De prijsaanvraag duurde te lang.'),{status:408,code:'body_timeout'}));},10000);});
 try{for(;;){const part=await Promise.race([reader.read(),timeout]);if(part.done)break;size+=part.value.length;if(size>4000){void reader.cancel().catch(()=>{});fail('Dit prijsbewijs is te groot.',413,'body_size');}chunks.push(part.value);}}finally{clearTimeout(timer);reader.releaseLock();}
 let body;try{body=JSON.parse(Buffer.concat(chunks,size).toString());}catch{fail('De prijsaanvraag is ongeldig.',400,'body_invalid');}if(!body||typeof body!=='object'||Array.isArray(body))fail('De prijsaanvraag is ongeldig.',400,'body_invalid');return body;
}
export async function handleVlampieV5Prizes(request,env={}){
 try{
  const url=new URL(request.url),identity=platformIdentity(request,env),config=vlampieV5Configuration(env,url.searchParams.get('game')),gameId=url.searchParams.get('game'),write=request.method==='POST',origin=request.headers.get('origin');
  if(!identity.user)fail('Log in om je prijs te bekijken.',401,'sign_in');
  if(!config||gameId!==config.gameId||url.origin!==config.environment||!['GET','POST'].includes(request.method))fail('Deze prijsadministratie bestaat niet.',404,'not_found');
  if(request.headers.get('sec-fetch-site')==='cross-site'||origin&&origin!==url.origin||write&&(origin!==url.origin||request.headers.get('x-vlampie-v5')!=='1'))fail('Open de prijsadministratie vanuit deze show.',403,'origin');
  const store=new BingoStore(env.DB),row=await store.game(gameId);if(!row)fail('Deze show bestaat niet.',404,'not_found');authorize(env,row.data,identity);
  if(!write)return Response.json({version:1,gameId,awards:awards(row.data,identity)},{headers});
  if(!/^application\/json(?:;|$)/i.test(request.headers.get('content-type')||''))fail('Gebruik een JSON-aanvraag.',415,'content_type');
  const body=await bodyOf(request);
  if(!body||!UUID.test(body.requestId||'')||!['issue','scan','confirm'].includes(body.action))fail('Kies een geldige prijsactie.',400,'prize_action');
  if(!/^[a-f0-9]{64}$/i.test(env.VLAMPIE_SETTINGS_KEY||''))fail('De beveiligde prijsbewijzen zijn nog niet ingericht.',503,'prize_receipt_key');
  if(body.action==='scan'||body.action==='confirm'){
   if(!identity.admin||identity.user!==row.data.ownerId)fail('Alleen de eigen regie kan prijzen scannen of overhandigen.',403,'owner_only');
   const item=receiptAward(env,row.data,body.token);
   if(body.action==='scan')return Response.json({version:1,gameId,award:view(item),confirmationRequired:!item.award.delivered},{headers});
   if(body.confirm!==true||!Number.isSafeInteger(body.deliveryRevision)||body.deliveryRevision<0)fail('Controleer de prijs en bevestig daarna de overhandiging.',400,'prize_confirmation');
  }
  const result=await store.mutate(gameId,{requestId:'prize:'+identity.user+':'+body.requestId,binding:JSON.stringify({action:body.action,resultId:body.resultId,awardId:body.awardId??null,token:body.token?createHash('sha256').update(body.token).digest('hex'):null,confirm:body.confirm,deliveryRevision:body.deliveryRevision}),authorize:game=>{authorize(env,game,identity);if(body.action==='issue')selected(game,body,identity);else receiptAward(env,game,body.token);}},(game,_family,now)=>{
   if(body.action==='issue'){const item=selected(game,body,identity),fp=fingerprint(item);if(item.award.pickup?.fingerprint!==fp)item.award.pickup={version:1,id:randomBytes(16).toString('base64url'),fingerprint:fp,issuedAt:now};return {resultId:item.resultId,awardId:item.awardId};}
   const item=receiptAward(env,game,body.token);if((item.award.deliveryRevision||0)!==body.deliveryRevision&&!item.award.delivered)fail('De prijsafhandeling is gewijzigd. Scan opnieuw voordat je overhandigt.',409,'prize_delivery_changed');return {...setPrizeDelivery(game,{resultId:item.resultId,awardId:item.awardId,delivered:true,actor:identity.user,source:'receipt-scan'},now),resultId:item.resultId,awardId:item.awardId};
  });
  const item=canonicalPrizeAward(result.game,result.result.resultId,result.result.awardId);return Response.json({version:1,gameId,award:view(item),...(body.action==='issue'?{token:tokenFor(env,result.game,item)}:{applied:!result.replayed&&result.result.applied===true})},{headers});
 }catch(error){return Response.json({error:{code:error.code||'prize_unavailable',message:error.status?error.message:'Het prijsbewijs is niet bevestigd. Scan opnieuw; er is geen overhandiging bevestigd.'}},{status:Number(error.status)||503,headers});}
}
