import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
import {readFile,readdir} from 'node:fs/promises';
import {Pool} from 'pg';
import {createPostgresDatabase} from '../server/node-storage.js';
import {MailStore} from '../server/mail-store.js';
import {BingoStore} from '../server/bingo-store.js';
import {makeGame,generateBooks} from '../server/bingo-model.js';
import {sendOutbox,saveMailSettings} from '../server/mail-service.js';
import {initializeBookReminderScheduler,runBookReminders,bookReminderState,setBookReminderShow} from '../server/mail-book-reminders.js';
import {reminderRecipient,reminderLocalParts,nextReminderAt,BOOK_REMINDER_SCHEDULER,reminderPreferenceId} from '../server/mail-book-reminder-policy.js';
import {activeReminderAuthUser,createReminderAccountCheck} from '../server/node-mail-reminder-accounts.js';
import {handleMailAPI} from '../server/mail-api.js';
import {verifiedTestEnvironment} from '../scripts/verified-test-identity.mjs';
const originalClock=Date.now;
const origin='https://studio.example',before=Date.parse('2026-12-28T07:30:00+01:00'),due=Date.parse('2026-12-28T08:00:00+01:00');
async function postgresFixture(t){
 if(!process.env.MILO_TEST_DATABASE_URL)return null;
 const source=new URL(process.env.MILO_TEST_DATABASE_URL);assert(['127.0.0.1','localhost','[::1]'].includes(source.hostname)&&/test/i.test(source.pathname),'local fictional test DB only');
 const admin=new Pool({connectionString:source.toString()}),schema='mailreminders_'+crypto.randomUUID().replaceAll('-','');let db;
 await admin.query('CREATE SCHEMA '+schema);t.after(async()=>{try{await db?.close();await admin.query('DROP SCHEMA '+schema+' CASCADE');}finally{await admin.end();}});
 const client=await admin.connect();try{await client.query('SET search_path TO '+schema);const dir=new URL('../supabase/migrations/',import.meta.url);for(const name of (await readdir(dir)).filter(value=>value.endsWith('.sql')).sort())await client.query((await readFile(new URL(name,dir),'utf8')).replaceAll('public.',schema+'.').replaceAll('SCHEMA public','SCHEMA '+schema));}finally{client.release();}
 source.searchParams.set('options','-c search_path='+schema);db=await createPostgresDatabase(source.toString(),{allowLoopback:true});return db;
}
async function fixture(t){
 const postgres=await postgresFixture(t),db=postgres?null:new DatabaseSync(':memory:');if(db){t.after(()=>db.close());for(const file of readdirSync(new URL('../drizzle/',import.meta.url)).filter(x=>x.endsWith('.sql')).sort())db.exec(readFileSync(new URL('../drizzle/'+file,import.meta.url),'utf8'));}
 const statement=(sql,args=[])=>({sql,args,bind:(...next)=>statement(sql,next),first:async()=>db.prepare(sql).get(...args)||null,all:async()=>({results:db.prepare(sql).all(...args)}),run:async()=>({meta:db.prepare(sql).run(...args)})});
 const objects=new Map(),env={FAMILY_REMINDER_ACCOUNT_CHECK:async()=>true,APP_URL:origin,MAIL_ENVIRONMENT:'production',VLAMPIE_ADMIN_EMAIL:'host@example.org',VLAMPIE_SETTINGS_KEY:'07'.repeat(32),MAIL_FROM:'studio@example.org',DB:postgres||{prepare:sql=>statement(sql),batch:async rows=>{db.exec('BEGIN');try{const output=rows.map(r=>/RETURNING|^SELECT/i.test(r.sql)?{results:db.prepare(r.sql).all(...r.args)}:{results:[],meta:db.prepare(r.sql).run(...r.args)});db.exec('COMMIT');return output;}catch(e){db.exec('ROLLBACK');throw e;}}},SETTINGS:{get:async key=>{const value=objects.get(key);return value?{etag:value.etag,json:async()=>JSON.parse(value.data)}:null;},put:async(key,data,options={})=>{const prior=objects.get(key),condition=options.onlyIf;if(condition?.etagDoesNotMatch==='*'&&prior||condition?.etagMatches&&condition.etagMatches!==prior?.etag)return null;const result={etag:crypto.randomUUID(),data};objects.set(key,result);return result;}}};
 const sent=[],providerKeys=[];let provider='accepted';env.ORDER_MAIL_DELIVERY={id:'fixture-only',send:async input=>{providerKeys.push(input.idempotencyKey);sent.push(structuredClone(input.message));if(provider==='timeout')throw Error('fixture timeout');if(provider==='rejected')return {accepted:false,uncertain:false};return {accepted:true,messageId:'fixture-'+sent.length};}};
 const store=new BingoStore(env.DB),mail=new MailStore(env.DB),game=makeGame({title:'Oudejaarsbingo',date:'2026-12-31T10:00:00Z',brandId:'vlampie'},'host',origin);generateBooks(game,50,'fixture-books');game.production={calls:{enabled:true}};
 for(const [index,account] of ['parent1','parent2'].entries()){const family={email:account+'@example.org',ownerName:'Volwassene',accountProfileId:'adult',onboardingComplete:true,profiles:[{id:'adult',name:'Ouder',age:40},{id:'child',name:'Kind',age:9}],blocked:false};await env.DB.prepare('INSERT INTO bingo_families(account_id,revision,document) VALUES(?,1,?)').bind(account,JSON.stringify(family)).run();for(const book of game.books.slice(index*20,index*20+20))book.accountId=account;}
 await store.create(game);await setBookReminderShow(env,{ownerId:'host',gameId:game.id,enabled:true,revision:null,now:before});await initializeBookReminderScheduler(env,{now:before});
 Date.now=()=>due;t.after(()=>{Date.now=originalClock;});
 const api=async(path,body,who='host',email=who==='host'?'host@example.org':who+'@example.org')=>{const request=new Request(origin+path,{method:body?'POST':'GET',headers:{Origin:origin,'Content-Type':'application/json','X-Milo-Mail':'1','oai-authenticated-user-id':who,'oai-authenticated-user-email':email},...(body?{body:JSON.stringify(body)}:{})});const response=await handleMailAPI(request,verifiedTestEnvironment(request,env));return {status:response.status,data:await response.json()};};
 return {db,env,store,mail,game,sent,providerKeys,objects,api,provider:value=>{provider=value;},change:fn=>store.mutate(game.id,{},fn),family:async(id,fn)=>store.editFamily(id,'',fn)};
}
test('08.00 Amsterdam scheduling follows winter, summer and both DST boundaries without catch-up on initialization',()=>{
 for(const [input,expected] of [['2026-12-28T06:59:00Z','2026-12-28T07:00:00.000Z'],['2026-12-28T07:00:00Z','2026-12-29T07:00:00.000Z'],['2026-06-01T05:30:00Z','2026-06-01T06:00:00.000Z'],['2026-03-28T07:01:00Z','2026-03-29T06:00:00.000Z'],['2026-10-24T06:01:00Z','2026-10-25T07:00:00.000Z']])assert.equal(new Date(nextReminderAt(Date.parse(input))).toISOString(),expected);
 assert.deepEqual(reminderLocalParts(due),{date:'2026-12-28',time:'08:00'});
});
test('two families with dozens of books receive one current-count service message each, independent of newsletter consent',async t=>{
 const h=await fixture(t);await saveMailSettings(h.env,'vlampie',null,value=>{value.newsletterEnabled=false;});const result=await runBookReminders({env:h.env,now:due});assert.equal(result.accepted,2);assert.equal(h.sent.length,2);assert(h.sent.every(message=>message.text.includes('20 bingoboekjes')&&message.text.includes('31 december 2026')&&message.text.includes('11:00')));assert(h.sent.every(message=>message.html.includes('Verdeel je boekjes')&&!message.text.includes('inlogcode')));assert(h.sent.every(message=>message.text.includes('vrijwillig')&&message.text.includes('gewoon meespelen')));assert(h.sent.every(message=>message.text.includes('tab=books')&&message.text.includes('verdelen=1')));assert(!JSON.stringify(h.sent).includes(h.game.books[0].token));assert(!JSON.stringify(h.sent).includes(h.game.books[0].code));
 assert.equal((await runBookReminders({env:h.env,now:due})).status,'not_due');assert.equal(h.sent.length,2);
});
test('duplicate simultaneous cron workers and redeployment cannot duplicate a daily family delivery',async t=>{
 const h=await fixture(t);await Promise.all([runBookReminders({env:h.env,now:due}),runBookReminders({env:h.env,now:due})]);assert.equal(h.sent.length,2);await initializeBookReminderScheduler(h.env,{now:due+60000});assert.equal(h.sent.length,2);assert.equal((await h.mail.list('delivery','vlampie')).length,2);
});
test('dry-run is recipient counts only and staging cannot offer participant reminders through worker or outbox retry',async t=>{
 const h=await fixture(t);h.env.MAIL_ENVIRONMENT='staging';const state=await bookReminderState(h.env,{ownerId:'host',now:due});assert.equal(state.shows[0].recipients,2);assert.equal((await runBookReminders({env:h.env,now:due,dryRun:true})).eligible,2);assert.equal(h.sent.length,0);assert.equal((await h.mail.list('delivery','vlampie')).length,0);assert.equal((await runBookReminders({env:h.env,now:due})).status,'disabled');
});
test('fully assigned, revoked, refunded, wrong-profile and ownerless books are selected safely',async t=>{
 const h=await fixture(t);await h.change(g=>{g.books.filter(b=>b.accountId==='parent1').forEach(b=>b.profileId='adult');g.books[20].revokedAt=due;g.books[21].profileId='foreign-profile';g.books[22].profileId='adult';});const one=await reminderRecipient(h.env,{gameId:h.game.id,accountId:'parent1',now:due}),two=await reminderRecipient(h.env,{gameId:h.game.id,accountId:'parent2',now:due});assert.equal(one,null);assert.equal(two.count,18);await h.change(g=>{g.orders=[{id:'refund',refund:{state:'verified'},bookIds:[g.books[23].id]}];});assert.equal((await reminderRecipient(h.env,{gameId:h.game.id,accountId:'parent2',now:due})).count,17);assert.equal((await runBookReminders({env:h.env,now:due})).accepted,1);
});
test('started, cancelled, archived, past, duplicated and rehearsal shows never produce a reminder',async t=>{
 for(const patch of [{status:'running'},{cancelledAt:due},{v5Operations:{archive:{at:due}}},{date:'2026-12-27T10:00:00Z'},{duplication:{sourceId:'original'}},{technicalFixture:{tag:'test'}},{testOnly:true}]){const h=await fixture(t);await h.change(g=>Object.assign(g,patch));assert.equal((await runBookReminders({env:h.env,now:due})).eligible,0);assert.equal(h.sent.length,0);}
});
test('unknown, blocked, unverified-onboarding, child-owned and test families do not receive mail',async t=>{
 for(const patch of [{blocked:true},{deleted:true},{inactive:true},{disabledAt:due},{revokedAt:due},{onboardingComplete:false},{profiles:[{id:'adult',age:12}]},...['deleted','inactive','disabledAt','revokedAt'].map(flag=>({profiles:[{id:'adult',age:40,[flag]:true}]})),{testOnly:true},{email:'fiction@example.test'},{deletedAt:due}]){const h=await fixture(t);await h.family('parent1',f=>Object.assign(f,patch));assert.equal((await runBookReminders({env:h.env,now:due})).accepted,1);assert(h.sent.every(message=>message.to[0]==='parent2@example.org'));}
});
test('per-family reminder objection, per-show toggle and scheduler kill switch are independent of essential mail',async t=>{
 const h=await fixture(t);const pref=await h.api('/api/mail/reminder-preferences',{brandId:'vlampie',enabled:false},'parent1');assert.equal(pref.status,200);assert.equal(pref.data.enabled,false);assert.equal((await runBookReminders({env:h.env,now:due})).accepted,1);assert.equal(h.sent[0].to[0],'parent2@example.org');await h.mail.mutate(BOOK_REMINDER_SCHEDULER,r=>{r.enabled=false;r.nextAt=due;});assert.equal((await runBookReminders({env:h.env,now:due})).status,'not_due');
});
test('declined or withdrawn call choice removes optional call info while preserving normal service content',async t=>{
 const h=await fixture(t);await h.change(g=>{g.participation=[{accountId:'parent1',profileId:'adult',callStatus:'withdrawn'}];});await runBookReminders({env:h.env,now:due});assert(!h.sent.find(message=>message.to[0]==='parent1@example.org').text.includes('mogelijk belt'));assert(h.sent.find(message=>message.to[0]==='parent2@example.org').text.includes('mogelijk belt'));assert.equal(h.sent.length,2);
});
test('a definitive provider rejection can be explicitly retried after a fresh count recheck; uncertain status is never retried',async t=>{
 const h=await fixture(t);h.provider('rejected');await runBookReminders({env:h.env,now:due});const record=(await h.mail.list('delivery','vlampie')).find(r=>r.accountId==='parent1');await h.change(g=>{g.books.filter(b=>b.accountId==='parent1').slice(0,19).forEach(b=>b.profileId='adult');});h.provider('accepted');assert.equal((await sendOutbox({env:h.env,id:record.id,retry:true})).status,'accepted');assert(h.sent.at(-1).text.includes('1 bingoboekjes'));assert(h.providerKeys.at(-1).endsWith('/attempt-2'));assert.equal(h.providerKeys.filter(key=>key.endsWith('/attempt-1')).length,2);h.provider('timeout');const second=(await h.mail.list('delivery','vlampie')).find(r=>r.accountId==='parent2');assert.equal((await sendOutbox({env:h.env,id:second.id,retry:true})).status,'uncertain');const count=h.sent.length;await sendOutbox({env:h.env,id:second.id,retry:true});assert.equal(h.sent.length,count);
});
test('eligibility is rechecked just before provider contact and a completed distribution cancels a queued retry',async t=>{
 const h=await fixture(t);h.provider('rejected');await runBookReminders({env:h.env,now:due});const record=(await h.mail.list('delivery','vlampie')).find(r=>r.accountId==='parent1');await h.change(g=>{g.books.filter(b=>b.accountId==='parent1').forEach(b=>b.profileId='adult');});const count=h.sent.length;h.provider('accepted');assert.equal((await sendOutbox({env:h.env,id:record.id,retry:true})).status,'blocked');assert.equal(h.sent.length,count);
});
test('show reminder controls require authenticated organization and current revision; tests cannot target another admin',async t=>{
 const h=await fixture(t);assert.equal((await h.api('/api/mail/book-reminders?brand=vlampie',undefined,'parent1')).status,403);const state=await h.api('/api/mail/book-reminders?brand=vlampie');assert.equal(state.data.shows.length,1);const show=state.data.shows[0];assert.equal((await h.api('/api/mail/book-reminders',{brandId:'vlampie',gameId:show.id,revision:show.revision,enabled:false})).status,200);assert.equal((await h.api('/api/mail/book-reminders',{brandId:'vlampie',gameId:show.id,revision:show.revision,enabled:true})).status,409);assert.equal(h.sent.length,0);delete h.env.VLAMPIE_ADMIN_EMAIL;h.env.AUTH_IDENTITY={user:'other-admin',email:'other-admin@example.org',admin:true,method:'supabase'};const foreignRequest=new Request(origin+'/api/mail/test',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json','X-Milo-Mail':'1'},body:JSON.stringify({brandId:'vlampie',templateId:'books-unassigned'})});const foreign=await handleMailAPI(foreignRequest,h.env);assert.equal(foreign.status,403);assert.equal(h.sent.length,0);h.env.AUTH_IDENTITY={user:'host',email:'verified-owner@example.org',admin:true,method:'supabase'};const ownRequest=new Request(origin+'/api/mail/test',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json','X-Milo-Mail':'1'},body:JSON.stringify({brandId:'vlampie',templateId:'books-unassigned',to:'someoneelse@example.org',recipient:'child@example.org'})});const own=await handleMailAPI(ownRequest,h.env);assert.equal(own.status,200);assert.deepEqual(h.sent.at(-1).to,['verified-owner@example.org']);assert(h.sent.at(-1).subject.startsWith('[TEST · VOORBEELD]'));assert(h.sent.at(-1).text.includes('FICTIEF'));
});

test('current Auth verification excludes deleted, banned, unconfirmed, anonymous, wrong-email and unknown users',async()=>{
 const id='00000000-0000-4000-8000-000000000001',user={id,email:'parent@example.org',email_confirmed_at:'2026-01-01T00:00:00Z',aud:'authenticated'};
 assert.equal(activeReminderAuthUser(user,id,user.email,due),true);
 for(const patch of [{deleted_at:'2026-12-01T00:00:00Z'},{banned_until:'2027-01-01T00:00:00Z'},{email_confirmed_at:null},{is_anonymous:true},{email:'someoneelse@example.org'},{aud:'anonymous'}])assert.equal(activeReminderAuthUser({...user,...patch},id,user.email,due),false);
 assert.equal(activeReminderAuthUser(null,id,user.email,due),false);
 let result={data:{user},error:null},calls=0;
 const lookup=await createReminderAccountCheck({SUPABASE_URL:'https://fixture.supabase.co',SUPABASE_SECRET_KEY:'fixture-secret'},{clientFactory:()=>({auth:{admin:{getUserById:async()=>{calls++;return result;}}}})});
 assert.equal(await lookup(id,user.email),true);result={data:{user:null},error:{status:404}};assert.equal(await lookup(id,user.email),false);assert.equal(await lookup('untrusted-id',user.email),false);assert.equal(calls,2);assert.equal(await (await createReminderAccountCheck({}))(id,user.email),false);
});
test('a removed Auth account is excluded even when its old family document and books remain',async t=>{
 const h=await fixture(t);h.env.FAMILY_REMINDER_ACCOUNT_CHECK=async accountId=>accountId!=='parent1';const result=await runBookReminders({env:h.env,now:due});assert.equal(result.accepted,1);assert.equal(h.sent[0].to[0],'parent2@example.org');
});
test('a distribution change during encrypted payload preparation prevents a stale reminder before provider contact',async t=>{
 const h=await fixture(t);h.provider('rejected');await runBookReminders({env:h.env,now:due});const record=(await h.mail.list('delivery','vlampie')).find(r=>r.accountId==='parent1'),original=h.env.SETTINGS.put;let changed=false;
 h.env.SETTINGS.put=async(key,...args)=>{const saved=await original(key,...args);if(!changed&&key==='private/mail-message-'+record.id+'.v1'){changed=true;await h.change(g=>{g.books.filter(b=>b.accountId==='parent1').forEach(b=>b.profileId='adult');});}return saved;};
 const count=h.sent.length;h.provider('accepted');assert.equal((await sendOutbox({env:h.env,id:record.id,retry:true})).status,'blocked');assert.equal(changed,true);assert.equal(h.sent.length,count);assert.equal((await h.mail.get(record.id)).status,'blocked');
});
test('Auth lookup transport permits only read-only single-account requests to the configured project',async()=>{
 let transport,calls=0;const id='00000000-0000-4000-8000-000000000001';
 await createReminderAccountCheck({SUPABASE_URL:'https://fixture.supabase.co',SUPABASE_SECRET_KEY:'fixture-secret'},{clientFactory:(_url,_key,options)=>{transport=options.global.fetch;assert.equal(options.auth.persistSession,false);return {};},fetcher:async()=>{calls++;return Response.json({});}});
 await assert.rejects(transport('https://attacker.example/auth/v1/admin/users/'+id),/refused/);await assert.rejects(transport('https://fixture.supabase.co/auth/v1/admin/users/'+id,{method:'DELETE'}),/refused/);await assert.rejects(transport('https://fixture.supabase.co/auth/v1/admin/users'),/refused/);await transport('https://fixture.supabase.co/auth/v1/admin/users/'+id,{method:'GET'});assert.equal(calls,1);
});

test('blocked show accounts and mismatched stored show owners cannot receive reminders',async t=>{
 const blocked=await fixture(t);await blocked.change(g=>{g.blockedAccounts=['parent1'];});assert.equal((await runBookReminders({env:blocked.env,now:due})).accepted,1);assert(blocked.sent.every(message=>message.to[0]==='parent2@example.org'));
 const mismatched=await fixture(t);await mismatched.change(g=>{g.ownerId='another-owner';});assert.equal((await runBookReminders({env:mismatched.env,now:due})).eligible,0);assert.equal(mismatched.sent.length,0);
});


test('a completed assignment, changed adult address or reminder objection during the final Auth lookup prevents provider contact',async t=>{
 for(const change of ['assigned','email','preference']){
  const h=await fixture(t);h.provider('rejected');await runBookReminders({env:h.env,now:due});
  const record=(await h.mail.list('delivery','vlampie')).find(item=>item.accountId==='parent1'),originalPut=h.env.SETTINGS.put;let armed=false,changed=false;
  h.env.SETTINGS.put=async(key,...args)=>{const saved=await originalPut(key,...args);if(key==='private/mail-message-'+record.id+'.v1')armed=true;return saved;};
  h.env.FAMILY_REMINDER_ACCOUNT_CHECK=async accountId=>{
   if(accountId==='parent1'&&armed&&!changed){changed=true;
    if(change==='assigned')await h.change(game=>{game.books.filter(book=>book.accountId==='parent1').forEach(book=>book.profileId='adult');});
    if(change==='email')await h.family('parent1',family=>{family.email='new-adult@example.org';});
    if(change==='preference')await h.mail.create({id:reminderPreferenceId('parent1'),kind:'reminder-preference',brandId:'vlampie',ownerId:'parent1',enabled:false,createdAt:due,updatedAt:due});
   }
   return true;
  };
  const contacts=h.sent.length;h.provider('accepted');assert.equal((await sendOutbox({env:h.env,id:record.id,retry:true})).status,'blocked');assert.equal(changed,true);assert.equal(h.sent.length,contacts);assert.equal((await h.mail.get(record.id)).status,'blocked');
 }
});
test('a partial distribution and withdrawn call choice during Auth lookup use only the fresh count and flags',async t=>{
 const h=await fixture(t);await h.change(game=>{game.books.filter(book=>book.accountId==='parent2').forEach(book=>book.profileId='adult');});let changed=false;
 h.env.FAMILY_REMINDER_ACCOUNT_CHECK=async accountId=>{if(accountId==='parent1'&&!changed){changed=true;await h.change(game=>{game.books.filter(book=>book.accountId==='parent1').slice(0,19).forEach(book=>book.profileId='adult');game.participation=[{accountId:'parent1',profileId:'adult',callStatus:'withdrawn'}];});}return true;};
 const selected=await reminderRecipient(h.env,{gameId:h.game.id,accountId:'parent1',now:due});assert.equal(selected.count,1);assert.equal(selected.callInfo,false);
 const result=await runBookReminders({env:h.env,now:due});assert.equal(result.accepted,1);assert.equal(h.sent.length,1);assert.deepEqual(h.sent[0].to,['parent1@example.org']);assert(h.sent[0].text.includes('1 bingoboekjes'));assert(!h.sent[0].text.includes('20 bingoboekjes'));assert(!h.sent[0].text.includes('mogelijk belt'));
});
