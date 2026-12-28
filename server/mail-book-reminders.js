import {MailStore,MailError} from './mail-store.js';
import {dispatchMailEvent,readEffectiveMailTemplate} from './mail-service.js';
import {BOOK_REMINDER_TEMPLATE,BOOK_REMINDER_SCHEDULER,nextReminderAt,reminderLocalParts,reminderSettingId,reminderRecipient,reminderShowOpen} from './mail-book-reminder-policy.js';
import {brandId} from './show-brands.js';

export async function initializeBookReminderScheduler(env,{now=Date.now()}={}){
 if(env.MAIL_ENVIRONMENT!=='production')throw new MailError('De productiescheduler kan hier niet worden ingeschakeld.',403);
 const at=nextReminderAt(now);return new MailStore(env.DB).create({id:BOOK_REMINDER_SCHEDULER,kind:'reminder-scheduler',brandId:'vlampie',ownerId:'system',enabled:true,notBefore:at,nextAt:at,createdAt:now,updatedAt:now});
}
export async function bookReminderState(env,{ownerId,now=Date.now()}={}){
 const store=new MailStore(env.DB),rows=(await env.DB.prepare('SELECT owner_id,document FROM bingo_games ORDER BY updated_at DESC').all()).results,shows=[];
 for(const row of rows){const game=JSON.parse(row.document);if(row.owner_id!==ownerId||!reminderShowOpen(game,now))continue;
  const setting=await store.get(reminderSettingId(game.id));let recipients=0,books=0;
  for(const accountId of new Set((game.books||[]).map(b=>b.accountId).filter(Boolean))){const eligible=await reminderRecipient(env,{gameId:game.id,accountId,now,requireEnabled:false});if(eligible){recipients++;books+=eligible.count;}}
  shows.push({id:game.id,title:game.title,date:game.date,enabled:setting?.enabled===true,revision:setting?.revision||null,recipients,unassignedBooks:books});
 }
 const scheduler=await store.get(BOOK_REMINDER_SCHEDULER);
 return {enabled:scheduler?.enabled===true&&env.MAIL_ENVIRONMENT==='production',nextAt:scheduler?.nextAt||nextReminderAt(now),timeZone:'Europe/Amsterdam',time:'08:00',shows};
}
export async function setBookReminderShow(env,{ownerId,gameId,enabled,revision,now=Date.now()}){
 if(typeof enabled!=='boolean')throw new MailError('Kies of de herinnering aan of uit staat.');
 const row=await env.DB.prepare('SELECT owner_id,document FROM bingo_games WHERE id = ?').bind(gameId).first();
 if(!row||row.owner_id!==ownerId||brandId(JSON.parse(row.document))!=='vlampie')throw new MailError('Deze show hoort niet bij jouw werkplek.',403);
 const store=new MailStore(env.DB),id=reminderSettingId(gameId),prior=await store.get(id);
 if(prior){await store.mutate(id,r=>{if(r.revision!==revision)throw new MailError('De herinneringsinstelling is gewijzigd. Ververs eerst.',409);r.enabled=enabled;r.changedBy=ownerId;r.changedAt=now;});}
 else {if(revision!==null&&revision!==undefined)throw new MailError('Ververs eerst de herinneringsinstelling.',409);const created=await store.create({id,kind:'reminder-setting',brandId:'vlampie',ownerId,gameId,enabled,changedBy:ownerId,changedAt:now,createdAt:now,updatedAt:now});if(created.enabled!==enabled)throw new MailError('De herinneringsinstelling is tegelijk gewijzigd. Ververs eerst.',409);}
 return bookReminderState(env,{ownerId,now});
}
export async function runBookReminders({env,now=Date.now(),dryRun=false}={}){
 const summary={dryRun,eligible:0,accepted:0,failed:0,uncertain:0,skipped:0};
 if(env.MAIL_ENVIRONMENT!=='production'&&!dryRun)return {...summary,status:'disabled'};
 const store=new MailStore(env.DB),scheduler=await store.get(BOOK_REMINDER_SCHEDULER),parts=reminderLocalParts(now);
 if(!dryRun&&(!scheduler?.enabled||now<scheduler.notBefore||parts.time<'08:00'||parts.time>='08:15'||scheduler.nextAt>now))return {...summary,status:'not_due',nextAt:scheduler?.nextAt||nextReminderAt(now)};
 if((await readEffectiveMailTemplate(env,'vlampie',BOOK_REMINDER_TEMPLATE)).enabled===false)return {...summary,status:'template_disabled'};
 const rows=(await env.DB.prepare('SELECT owner_id,document FROM bingo_games ORDER BY updated_at DESC').all()).results;
 for(const row of rows){const game=JSON.parse(row.document);if(!reminderShowOpen(game,now)||(await store.get(reminderSettingId(game.id)))?.enabled!==true)continue;
  for(const accountId of new Set((game.books||[]).map(b=>b.accountId).filter(Boolean))){
   const eligible=await reminderRecipient(env,{gameId:game.id,accountId,now});if(!eligible)continue;summary.eligible++;if(dryRun)continue;
   const eventId=`books-unassigned/${game.id}/${accountId}/${parts.date}`;
   const result=await dispatchMailEvent({env,eventId,templateId:BOOK_REMINDER_TEMPLATE,brandId:'vlampie',context:{},recipient:eligible.recipient,origin:env.APP_URL,ownerId:game.ownerId,repairPreparation:true,reminder:{gameId:game.id,date:parts.date}});
   if(Object.hasOwn(summary,result.status))summary[result.status]++;else summary.skipped++;
  }
 }
 if(!dryRun)await store.mutate(BOOK_REMINDER_SCHEDULER,r=>{r.lastAt=now;r.lastSummary=summary;r.nextAt=nextReminderAt(now);});
 return {...summary,status:dryRun?'dry_run':'completed',nextAt:nextReminderAt(now)};
}
