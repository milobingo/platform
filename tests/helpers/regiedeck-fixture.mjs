import assert from 'node:assert/strict';
import {createSqliteDatabase} from '../../server/node-storage.js';
import {BingoStore} from '../../server/bingo-store.js';
import {makeGame,activateBlock} from '../../server/bingo-model.js';
import {handleBingo} from '../../server/bingo.js';
import {handleOutput} from '../../server/output.js';
import {handleVlampieV5Remote} from '../../server/vlampie-v5-remote.js';

const origin='https://milo-staging.dgwebservices.nl';
export async function deckFixture(t,{draft=false}={}){
 const DB=createSqliteDatabase(':memory:');t?.after(()=>DB.close());const store=new BingoStore(DB),owner=crypto.randomUUID(),clientId=crypto.randomUUID(),instanceId=crypto.randomUUID(),deviceId=crypto.randomUUID();
 const game=makeGame({title:'FICTIEVE staging-regiedeckproef',brandId:'vlampie',date:'2027-12-15T17:00:00Z'},owner,origin);if(!draft){game.status='running';activateBlock(game,game.plan.blocks.findIndex(b=>b.type==='round'));}game.state.control={id:clientId,until:Date.now()+120000};await store.create(game);
 const env={DB,APP_URL:origin,MAIL_ENVIRONMENT:'staging',AUTH_IDENTITY:{user:owner,admin:true}},binding={clientId,instanceId,generation:1};
 const req=(path,body,header='X-Vlampie-V5')=>new Request(origin+path,{method:body?'POST':'GET',headers:{Origin:origin,'Content-Type':'application/json',[header]:'1'},...(body?{body:JSON.stringify(body)}:{})});
 const parse=async(promise,status=200)=>{const response=await promise,data=await response.json();assert.equal(response.status,status,JSON.stringify(data));return data;};
 await parse(handleOutput(req('/api/output',{action:'producer-claim',clientId,instanceId,gameId:game.id,expectedGeneration:0},'X-Vlampie-Output'),env));
 const view=()=>parse(handleVlampieV5Remote(req('/api/regiedeck?game='+game.id),env));
 const remote=(body,status=200,overrides={})=>parse(handleVlampieV5Remote(req('/api/regiedeck?game='+game.id,{...binding,requestId:crypto.randomUUID(),...body}),{...env,...overrides}),status);
 let token;const pair=async()=>{const v=await view(),g=await remote({action:'grant',expectedRevision:v.revision,expectedStateVersion:v.stateVersion});token=g.token;await remote({action:'redeem',token,deviceId});return token;};
 const command=async(name,payload={},confirmed=true,fields={})=>{const v=await view();return remote({action:'command',command:name,payload,confirmed,token,deviceId,expectedRevision:v.revision,expectedStateVersion:v.stateVersion,...fields});};
 const bingo=(action,body,status=200)=>parse(handleBingo(req('/api/bingo/games/'+game.id+'/'+action,{regieId:clientId,requestId:crypto.randomUUID(),...body},'X-Vlampie-Bingo'),env),status);
 return {DB,store,owner,game,env,binding,clientId,instanceId,deviceId,req,parse,view,remote,pair,command,bingo,read:async()=>(await store.game(game.id)).data};
}
