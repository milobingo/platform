import {platformIdentity,digest} from './player-identity.js';
import {BingoStore} from './bingo-store.js';
import {vlampieV5Configuration} from './vlampie-v5-policy.js';
import {assertVlampieV5ProfileAccess} from './vlampie-v5-fixture.js';
import {readV5ControlBody} from './vlampie-v5-remote-model.js';
import {V5_REHEARSAL_ITEMS,v5OperationsDocument,updateV5Operations,v5OperationsProblem as fail} from './vlampie-v5-operations-model.js';
import {inactiveArchiveOutput} from './show-archive.js';
const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'}});
const uuid=value=>typeof value==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value);
const releaseOf=env=>typeof env.RELEASE_SHA==='string'&&/^[a-f0-9]{40}$/.test(env.RELEASE_SHA)?env.RELEASE_SHA:null;
export async function v5OperationsSource(game,release=null){
 return digest(JSON.stringify({version:1,gameId:game.id,brand:game.brandId,plan:game.plan,settings:game.settings,rules:game.rulesPublication||null,presentation:game.presentationSnapshot||null,release}));
}
async function view(game,env){
 const document=v5OperationsDocument(game),release=releaseOf(env),sourceKey=await v5OperationsSource(game,release),items=V5_REHEARSAL_ITEMS.map(item=>({...item,review:document.reviews[item.id]?{...document.reviews[item.id],stale:document.reviews[item.id].sourceKey!==sourceKey}:null}));
 return {version:1,gameId:game.id,title:game.title,status:game.status,revision:document.revision,sourceKey,release,archive:document.archive,shots:document.shots||[],items,reviewed:items.filter(item=>item.review?.manuallyReviewed&&!item.review.stale).length,productionApproved:false,broadcastApproved:false,events:document.events};
}
export async function handleVlampieV5Operations(request,env={}){
 try{
  const identity=platformIdentity(request,env),url=new URL(request.url),write=request.method==='POST',origin=request.headers.get('origin');
  if(!identity.user||!identity.admin)throw fail('Meld je aan als bevoegde regie.','owner_only',403);
  if(!['GET','POST'].includes(request.method))throw fail('Deze methode is niet beschikbaar.','method',405);
  if(request.headers.get('sec-fetch-site')==='cross-site'||origin&&origin!==url.origin||write&&(origin!==url.origin||request.headers.get('x-vlampie-v5')!=='1'))throw fail('Open deze handeling vanuit de regietafel.','origin',403);
  const config=vlampieV5Configuration(env,url.searchParams.get('game')),gameId=url.searchParams.get('game');if(!config||url.origin!==config.environment||gameId!==config.gameId)throw fail('Deze werkruimte bestaat niet.','not_found',404);
  if(!env.DB?.prepare)throw fail('De showadministratie is niet beschikbaar.','storage',503);
  const store=new BingoStore(env.DB),row=await store.game(gameId);if(!row||row.owner_id!==identity.user)throw fail('Deze werkruimte bestaat niet.','not_found',404);assertVlampieV5ProfileAccess(env,row.data,identity);
  if(!write)return json(await view(row.data,env));
  const body=await readV5ControlBody(request,12000);if(!uuid(body.requestId))throw fail('Bevestig deze handeling opnieuw.','request_id',400);
  const outputGuard=async game=>{if(game.status!=='running')return ['archive','restore'].includes(body.action)?inactiveArchiveOutput(env.DB,identity.user,game):null;const output=await env.DB.prepare('SELECT revision,document FROM studio_outputs WHERE owner_id = ?').bind(identity.user).first(),p=output&&JSON.parse(output.document).producer,now=Date.now();if(p?.gameId!==game.id||p.id!==body.clientId||p.instanceId!==body.instanceId||p.generation!==body.generation||p.until<=now||game.state.control?.id!==body.clientId||game.state.control.until<=now)throw fail('Alleen de actieve regietafel kan de lopende show beoordelen.','operations_producer');return {ownerId:identity.user,revision:output.revision};};
  const result=await store.mutate(gameId,{requestId:'v5-operations:'+body.requestId,binding:await digest(JSON.stringify(body)),authorize:g=>assertVlampieV5ProfileAccess(env,g,identity),outputGuard},async(g,_f,now)=>updateV5Operations(g,body,{sourceKey:await v5OperationsSource(g,releaseOf(env)),actor:identity.user,release:releaseOf(env)},now));
  return json({...await view(result.game,env),result:result.result,...(result.replayed?{replayed:true}:{})});
 }catch(error){return json({error:{code:error.code||'operations_unavailable',message:error.status?error.message:'De beoordeling of het archief kon niet worden opgeslagen. Je invoer blijft behouden.'}},error.status||503);}
}
