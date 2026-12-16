import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {Pool} from 'pg';
import {createSqliteDatabase,createPostgresDatabase} from '../server/node-storage.js';
import {BingoStore} from '../server/bingo-store.js';
import {makeGame,generateBooks,playerGame} from '../server/bingo-model.js';
import {handleChat} from '../server/chat.js';
import {ChatStore} from '../server/chat-store.js';
import {handleVlampieV5Community} from '../server/vlampie-v5-community.js';
import {handleVlampieV5ProgramMedia} from '../server/vlampie-v5-program-media-api.js';
import {encodeV5ChatBody,decodeV5ChatBody} from '../server/vlampie-v5-chat-body.js';
import {activeV5Announcement} from '../server/vlampie-v5-community-model.js';

const origin='https://milo-staging.dgwebservices.nl';
async function fixture(t,{privateV5=true,database=null}={}){
 const DB=database||createSqliteDatabase(':memory:');t.after(()=>DB.close());let clock=Date.now();t.mock.method(Date,'now',()=>clock);
 const owner=crypto.randomUUID(),familyA=crypto.randomUUID(),familyB=crypto.randomUUID(),regieId=crypto.randomUUID(),instanceId=crypto.randomUUID(),outputId=crypto.randomUUID(),store=new BingoStore(DB),game=makeGame({brandId:'vlampie',date:'2027-12-05T19:00Z'},owner,origin),profiles=new Map();
 generateBooks(game,2,'v5-community-fixture');
 for(const [index,id] of [familyA,familyB].entries()){const profile={id:crypto.randomUUID(),name:'Proefkind '+(index+1),age:9};profiles.set(id,profile);await store.editFamily(id,'fixture-'+index+'@example.invalid',family=>{family.profiles=[profile];});Object.assign(game.books[index],{accountId:id,profileId:profile.id,name:profile.name,admitted:true});}
 if(privateV5){game.testOnly=true;game.rehearsalAccounts=[familyA,familyB];game.technicalFixture={tag:'vlampie-v5-rehearsal-v1',hidden:true,gameId:game.id,ownerId:owner,marker:crypto.randomUUID()};game.vlampieV5={version:1,profile:'duindorp-v22',rehearsal:true,gameId:game.id,ownerId:owner};}
 game.status='running';game.state.control={id:regieId,until:clock+60000};game.v5Operations={version:1,preserve:'other operations stay intact'};await store.create(game);
 const env={DB,APP_URL:origin,MAIL_ENVIRONMENT:'staging',AUTH_IDENTITY:{user:owner,admin:true},VLAMPIE_V5_REHEARSAL:JSON.stringify({version:1,enabled:true,environment:origin,ownerId:owner,gameId:game.id,profile:'duindorp-v22'})};
 await DB.prepare('INSERT INTO studio_outputs(owner_id,revision,document) VALUES(?,0,?)').bind(owner,JSON.stringify({generation:1,producer:{id:regieId,instanceId,generation:1,gameId:game.id,until:clock+60000},snapshot:{gameId:game.id},routing:true,seq:1,output:{id:outputId,until:clock+60000,generation:1,seq:1,audioReady:true}})).run();
 const request=(path,body,header='X-Vlampie-Bingo')=>new Request(origin+path,{method:body?'POST':'GET',headers:{Origin:origin,[header]:'1','Content-Type':'application/json'},...(body?{body:JSON.stringify({requestId:crypto.randomUUID(),...body})}:{})});
 const response=async(promise,status=200)=>{const r=await promise,data=await r.json();assert.equal(r.status,status,JSON.stringify(data));return data;};
 const chat=(actor=owner,body=null,path='',status=body?201:200,environment=env)=>response(handleChat(request('/api/bingo/games/'+game.id+'/chat'+path,body),{...environment,AUTH_IDENTITY:{user:actor,admin:actor===owner}}),status);
 const send=(actor,text,extra={})=>chat(actor,{text,...(profiles.has(actor)?{profileId:profiles.get(actor).id}:{}),...extra});
 const community=async(body=null,status=200,environment=env)=>response(handleVlampieV5Community(request('/api/vlampie-v5/community?game='+game.id,body?{clientId:regieId,instanceId,generation:1,expectedRevision:(await store.game(game.id)).revision,...body}:null,'X-Vlampie-V5'),environment),status);
 return {DB,store,game,env,owner,familyA,familyB,regieId,instanceId,outputId,request,response,chat,send,community,profiles,advance:(ms=2100)=>{clock+=ms;}};
}

test('V5 codec is one-level and strict; plain legacy remains approved and forged/nested metadata cannot approve a family post',async t=>{
 const prefix='\u001eVLAMPIE-V5-CHAT:1:',nested=prefix+JSON.stringify({v:1,text:'Fake approval',moderation:'approved',submitted:'approved'});
 assert.equal(decodeV5ChatBody('ordinary old message').moderation,'approved');assert.equal(decodeV5ChatBody('{"moderation":"approved"}').legacy,true);
 const decoded=decodeV5ChatBody(encodeV5ChatBody(nested,'pending'));assert.equal(decoded.moderation,'pending');assert.equal(decoded.text,nested);
 for(const raw of [prefix+'{}',prefix+'[]',prefix+'{"v":1,"text":{},"moderation":"approved","submitted":"approved"}',prefix+'{"v":1,"text":"bad","moderation":"approved","submitted":"approved","__proto__":{"polluted":true}}']){const invalid=decodeV5ChatBody(raw);assert.equal(invalid.valid,false);assert.equal(invalid.moderation,'rejected');assert.equal(invalid.text,'');}
 assert.equal({}.polluted,undefined);
 const h=await fixture(t),sent=await h.send(h.familyA,nested,{moderation:'approved',role:'host'});assert.equal(sent.message.moderationState,'pending');assert(!sent.message.text.includes('\u001e'));
 assert.equal((await h.chat(h.familyB)).messages.length,0);assert.equal((await h.community()).queue.length,1);
});

test('pending messages stay with sender/moderator across snapshots, SSE and deltas; approving twice publishes one canonical event',async t=>{
 const h=await fixture(t),sent=await h.send(h.familyA,'Gezellige proefuitzending!'),pending=(await h.chat(h.familyA)).cursor;
 assert.equal((await h.chat(h.familyA)).messages[0].moderationState,'pending');assert.equal((await h.chat(h.familyB)).messages.length,0);assert.equal((await h.chat(h.owner)).messages.length,1);
 const controller=new AbortController(),stream=await handleChat(new Request(origin+'/api/bingo/games/'+h.game.id+'/chat/stream',{headers:{Origin:origin},signal:controller.signal}),{...h.env,AUTH_IDENTITY:{user:h.familyB,admin:false}}),reader=stream.body.getReader(),first=new TextDecoder().decode((await reader.read()).value);assert(!first.includes(sent.message.text));controller.abort();await reader.cancel();
 const approvals=await Promise.all([h.community({action:'approve',messageId:sent.message.id}),h.community({action:'approve',messageId:sent.message.id})]);assert(approvals.every(value=>value.ok));
 const other=await h.chat(h.familyB,null,'?after='+pending);assert.equal(other.events.filter(entry=>entry.type==='message').length,1);assert.equal(other.events[0].message.id,sent.message.id);
 const history=await h.chat(h.familyB,null,'?after=0');assert.equal(history.events.filter(entry=>entry.type==='message'&&entry.message.id===sent.message.id).length,1);assert(!JSON.stringify(history).includes('VLAMPIE-V5-CHAT'));
 const view=await h.community();assert.equal(view.queue.length,0);assert.equal(view.approved.length,1);for(const privateValue of [h.familyA,h.profiles.get(h.familyA).id,h.game.books[0].code])assert(!JSON.stringify(view).includes(privateValue));
});

test('rejected content is wiped and never appears for another family; ordinary chat keeps its unencoded approved behavior',async t=>{
 const h=await fixture(t),sent=await h.send(h.familyA,'DO-NOT-PUBLISH');await h.community({action:'reject',messageId:sent.message.id});
 for(const path of ['', '?after=0'])assert(!JSON.stringify(await h.chat(h.familyB,null,path)).includes('DO-NOT-PUBLISH'));
 const stored=await h.DB.prepare('SELECT body FROM bingo_chat_messages WHERE id=?').bind(sent.message.id).first();assert(!stored.body.includes('DO-NOT-PUBLISH'));assert.equal((await h.community()).queue.length,0);
 await h.community({action:'approve',messageId:sent.message.id},409);
 const ordinary=await fixture(t,{privateV5:false}),normal=await ordinary.send(ordinary.familyA,'Plain chat');assert.equal(normal.message.moderationState,undefined);assert.equal((await ordinary.chat(ordinary.familyB)).messages[0].text,'Plain chat');
 const raw=await ordinary.DB.prepare('SELECT body FROM bingo_chat_messages WHERE id=?').bind(normal.message.id).first();assert.equal(raw.body,'Plain chat');await ordinary.community(null,404);
});

test('approved deletions reach family deltas and SSE; pending rejection reaches only its sender and moderators',async t=>{
 const h=await fixture(t),sse=async(actor,after)=>{
  const controller=new AbortController(),response=await handleChat(new Request(origin+'/api/bingo/games/'+h.game.id+'/chat/stream?after='+after,{headers:{Origin:origin},signal:controller.signal}),{...h.env,AUTH_IDENTITY:{user:actor,admin:actor===h.owner}});
  assert.equal(response.status,200);const reader=response.body.getReader(),frame=new TextDecoder().decode((await reader.read()).value);controller.abort();await reader.cancel();return JSON.parse(frame.match(/^data: (.*)$/m)[1]);
 };
 const approved=await h.send(h.familyA,'Een zichtbaar proefbericht.');await h.community({action:'approve',messageId:approved.message.id});const visible=await h.chat(h.familyB);assert.equal(visible.messages[0].id,approved.message.id);
 await h.chat(h.owner,{},'/messages/'+approved.message.id+'/delete',200);
 for(const data of [await h.chat(h.familyB,null,'?after='+visible.cursor),await sse(h.familyB,visible.cursor),await h.chat(h.owner,null,'?after='+visible.cursor)]){
  const removed=data.events.find(event=>event.type==='delete'&&event.messageId===approved.message.id);assert(removed);assert.deepEqual(Object.keys(removed).sort(),['messageId','seq','type']);assert(!JSON.stringify(data).includes('Een zichtbaar proefbericht.'));
 }
 h.advance();const pending=await h.send(h.familyA,'Dit mag niet gepubliceerd worden.'),sender=await h.chat(h.familyA),other=await h.chat(h.familyB);await h.community({action:'reject',messageId:pending.message.id});
 for(const data of [await h.chat(h.familyA,null,'?after='+sender.cursor),await sse(h.familyA,sender.cursor),await h.chat(h.owner,null,'?after='+sender.cursor)])assert(data.events.some(event=>event.type==='delete'&&event.messageId===pending.message.id));
 for(const data of [await h.chat(h.familyB,null,'?after='+other.cursor),await sse(h.familyB,other.cursor),await h.chat(h.familyB,null,'?after=0')]){assert(!JSON.stringify(data).includes(pending.message.id));assert(!JSON.stringify(data).includes('Dit mag niet gepubliceerd worden.'));}
 const memberId=(await h.chat(h.familyB)).self.memberId;await h.chat(h.owner,{role:'moderator'},'/members/'+memberId+'/role',200);h.advance();const next=await h.send(h.familyA,'Ook deze tekst blijft privé.'),moderator=await h.chat(h.familyB);await h.community({action:'reject',messageId:next.message.id});
 for(const data of [await h.chat(h.familyB,null,'?after='+moderator.cursor),await sse(h.familyB,moderator.cursor)])assert(data.events.some(event=>event.type==='delete'&&event.messageId===next.message.id));
});

test('hidden events do not stall or skip the cursor when more than one page of pending posts precedes an approval',async t=>{
 const h=await fixture(t);await h.chat(h.familyB);let last;
 for(let index=0;index<105;index++){h.advance();last=await h.send(h.familyA,'Pending '+index);}
 let cursor=0,saw=0,pages=0;await h.community({action:'approve',messageId:last.message.id});
 do{const page=await h.chat(h.familyB,null,'?after='+cursor);assert(page.cursor>cursor);cursor=page.cursor;saw+=page.events.filter(entry=>entry.type==='message').length;pages++;if(!page.hasMore)break;}while(pages<5);
 assert.equal(saw,1);assert.equal(pages,2);
});

test('announcements require approved canonical text, preserve operations, target players/program separately and expire without replay',async t=>{
 const h=await fixture(t),sent=await h.send(h.familyA,'Deze tekst komt uit de chat.');await h.community({action:'announce',messageId:sent.message.id,target:'players'},409);await h.community({action:'approve',messageId:sent.message.id});
 const requestId=crypto.randomUUID(),expectedRevision=(await h.store.game(h.game.id)).revision,body={action:'announce',messageId:sent.message.id,target:'players',durationSeconds:5,requestId,expectedRevision,name:'Forged name',text:'Forged text'};
 const view=await h.community(body);assert.equal(view.playerAnnouncement.text,sent.message.text);assert.equal(view.announcement,null);assert.equal(view.playerAnnouncement.name,'Proefkind 1');
 const replay=await h.community(body);assert.equal(replay.replayed,true);let game=(await h.store.game(h.game.id)).data;assert.equal(game.v5Operations.announcements.length,1);assert.equal(game.v5Operations.preserve,'other operations stay intact');assert.equal(playerGame(game,h.familyB).v5Announcement.text,sent.message.text);
 const programme=await h.community({action:'announce',messageId:sent.message.id,target:'program',durationSeconds:5});assert(programme.announcement);assert.equal(programme.announcements.length,2);
 const packet=await h.response(handleVlampieV5ProgramMedia(h.request('/api/vlampie-v5/media/program?game='+h.game.id,{action:'program-poll',outputId:h.outputId,generation:1},'X-Vlampie-V5'),h.env));assert.equal(packet.announcement.id,programme.announcement.id);
 h.advance(5001);game=(await h.store.game(h.game.id)).data;assert.equal(activeV5Announcement(game,'players'),null);assert.equal(activeV5Announcement(game,'program'),null);assert.equal(playerGame(game,h.familyB).v5Announcement,null);
});

test('concurrent deletion cannot publish a stale approved message and deleting an active announcement stops both destinations',async t=>{
 const h=await fixture(t),sent=await h.send(h.owner,'Uitsluitend de officiële tekst.'),batch=h.DB.batch;let injected=false;
 h.DB.batch=async statements=>{if(!injected&&statements.some(statement=>statement.sql.startsWith('UPDATE bingo_games SET revision = ?'))){injected=true;await h.chat(h.owner,{requestId:crypto.randomUUID()},'/messages/'+sent.message.id+'/delete',200);}return batch(statements);};
 await h.community({action:'announce',messageId:sent.message.id,target:'both'},409);assert(injected);assert.equal((await h.store.game(h.game.id)).data.v5Operations.announcements,undefined);
 h.DB.batch=batch;h.advance();const next=await h.send(h.owner,'Even zichtbaar');await h.community({action:'announce',messageId:next.message.id,target:'both'});await h.chat(h.owner,{},'/messages/'+next.message.id+'/delete',200);
 const game=(await h.store.game(h.game.id)).data;assert.equal(activeV5Announcement(game,'players'),null);assert.equal(activeV5Announcement(game,'program'),null);assert.equal((await h.chat(h.familyB,null,'?after=0')).events.some(event=>event.type==='delete'&&event.messageId===next.message.id),true);
});

test('fixture gate, current actor role and producer generation are rechecked for moderation and programme announcements',async t=>{
 const h=await fixture(t),sent=await h.send(h.familyA,'Veilig voorbereiden.');
 await h.chat(h.familyB,{},'/messages/'+sent.message.id+'/approve',403);await h.community({action:'approve',messageId:sent.message.id},404,{...h.env,VLAMPIE_V5_REHEARSAL:''});
 await h.community({action:'approve',messageId:sent.message.id});await h.community({action:'announce',messageId:sent.message.id,target:'program',generation:2},409);
 await h.store.mutate(h.game.id,{},game=>{game.vlampieV5.ownerId=crypto.randomUUID();});await h.community(null,404);await h.chat(h.owner,null,'',404);
});

test('oversize legacy messages and stored announcements cannot exceed the renderer limit of 500 code points',async t=>{
 const h=await fixture(t),sent=await h.send(h.owner,'Legacy source'),text='🪄'.repeat(501);
 await h.DB.prepare('UPDATE bingo_chat_messages SET body=? WHERE id=?').bind(text,sent.message.id).run();
 await h.community({action:'announce',messageId:sent.message.id,target:'both'},400);assert.equal((await h.store.game(h.game.id)).data.v5Operations.announcements,undefined);
 await h.store.mutate(h.game.id,{},game=>{game.v5Operations.announcements=[{id:crypto.randomUUID(),gameId:game.id,messageId:sent.message.id,name:'Host',text,target:'both',at:Date.now(),expiresAt:Date.now()+15000,moderation:'approved',status:'active'}];});
 let game=(await h.store.game(h.game.id)).data;assert.equal(activeV5Announcement(game,'program'),null);assert.equal(playerGame(game,h.familyB).v5Announcement,null);
 await h.store.mutate(h.game.id,{},game=>{game.v5Operations.announcements[0].text='🪄'.repeat(500);});game=(await h.store.game(h.game.id)).data;assert.equal([...activeV5Announcement(game,'program').text].length,500);
});

test('real PostgreSQL preserves moderation and atomic chat/output/game guards on a private scratch schema',{skip:!process.env.MILO_TEST_DATABASE_URL},async t=>{
 const source=new URL(process.env.MILO_TEST_DATABASE_URL);assert(['localhost','127.0.0.1','[::1]'].includes(source.hostname)&&/test/i.test(source.pathname));
 const pool=new Pool({connectionString:source.toString()}),schema='vlampie_community_'+crypto.randomUUID().replaceAll('-','');await pool.query('CREATE SCHEMA '+schema);t.after(async()=>{await pool.query('DROP SCHEMA '+schema+' CASCADE');await pool.end();});
 const client=await pool.connect();try{await client.query('SET search_path TO '+schema);for(const name of (await readdir(new URL('../supabase/migrations/',import.meta.url))).filter(name=>name.endsWith('.sql')).sort())await client.query((await readFile(new URL('../supabase/migrations/'+name,import.meta.url),'utf8')).replaceAll('public.',schema+'.').replaceAll('SCHEMA public','SCHEMA '+schema));}finally{client.release();}
 source.searchParams.set('options','-c search_path='+schema);const DB=await createPostgresDatabase(source.toString(),{allowLoopback:true}),h=await fixture(t,{database:DB}),sent=await h.send(h.familyA,'Echte PostgreSQL-proef.');
 assert.equal((await h.chat(h.familyB)).messages.length,0);await h.community({action:'approve',messageId:sent.message.id});assert.equal((await h.chat(h.familyB)).messages.length,1);
 await h.community({action:'announce',messageId:sent.message.id,target:'both'});assert(activeV5Announcement((await h.store.game(h.game.id)).data,'program'));
 await h.chat(h.owner,{},'/messages/'+sent.message.id+'/delete',200);assert.equal(activeV5Announcement((await h.store.game(h.game.id)).data,'players'),null);
 h.advance();const next=await h.send(h.owner,'Concurrent verdwijnen'),guard=h.DB.withGameOutputGuard.bind(h.DB);let injected=false;
 // A separate HTTP request has no ambient transaction. Commit its deletion
 // before lock admission; a nested batch-hook write would be rolled back with
 // the transaction under test and cannot model a committed concurrent actor.
 h.DB.withGameOutputGuard=async(id,operation)=>{if(!injected){injected=true;await h.chat(h.owner,{},'/messages/'+next.message.id+'/delete',200);}return guard(id,operation);};
 await h.community({action:'announce',messageId:next.message.id,target:'both'},409);assert(injected);assert.equal(activeV5Announcement((await h.store.game(h.game.id)).data,'program'),null);
});
