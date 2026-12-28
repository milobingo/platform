import {reminderAccountActive} from './node-mail-reminder-accounts.js';
import {MailStore} from './mail-store.js';
import {bookValidForAccount,assignedBookProfile} from './book-eligibility.js';
import {birthAge} from './player-identity.js';
import {showTimeParts,normalizeShowTime} from './show-time.js';
import {brandId} from './show-brands.js';

export const BOOK_REMINDER_TEMPLATE='books-unassigned';
export const BOOK_REMINDER_SCHEDULER='books-unassigned/scheduler/v1';
const localFormat=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Amsterdam',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
export function reminderLocalParts(now=Date.now()){const [date,time]=localFormat.format(new Date(now)).split(' ');return {date,time};}
export function nextReminderAt(now=Date.now()){
 const {date,time}=reminderLocalParts(now);let day=date;
 if(time>='08:00')day=new Date(Date.parse(date+'T12:00:00Z')+86400000).toISOString().slice(0,10);
 return Date.parse(normalizeShowTime(day+'T08:00',{timeZone:'Europe/Amsterdam'}).date);
}
export const reminderSettingId=gameId=>'books-unassigned/show/'+gameId;
export const reminderPreferenceId=(accountId,brand='vlampie')=>'books-unassigned/preference/'+brand+'/'+accountId;
export function reminderShowOpen(game,now=Date.now()){
 if(!game||brandId(game)!=='vlampie'||game.status!=='draft'||game.startedAt||game.finishedAt||game.cancelledAt||game.cancellation||game.v5Operations?.archive?.at||game.archivedAt||game.testOnly||game.demo||game.rehearsal||game.technicalFixture||game.duplication)return false;
 try{return !showTimeParts(game.date).reviewRequired&&Date.parse(game.date)>now;}catch{return false;}
}
export function validReminderFamily(family,game){
 if(!family||family.onboardingComplete!==true||family.blocked||family.blockedGames?.[game.id]||family.deleted===true||family.inactive===true||family.deletedAt||family.inactiveAt||family.disabledAt||family.disabled||family.revokedAt||family.active===false||['deleted','inactive'].includes(family.status)||family.testOnly||family.testAccount||family.demo||family.rehearsal)return false;
 const adult=family.profiles?.find(p=>p.id===family.accountProfileId);
 if(!adult||adult.blocked||adult.deleted===true||adult.inactive===true||adult.disabledAt||adult.revokedAt||adult.deletedAt||adult.inactiveAt||adult.active===false||['deleted','inactive'].includes(adult.status))return false;
 let age=adult?.age;try{if(adult?.dateOfBirth)age=birthAge(adult.dateOfBirth);}catch{return false;}
 return Number.isInteger(age)&&age>=18&&age<=120&&typeof family.email==='string'&&/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(family.email)&&!/@(?:[^@]+\.)?(?:invalid|test|localhost)$/.test(family.email.toLowerCase());
}
export function unassignedReminderBooks(game,accountId,family){
 return (game.books||[]).filter(book=>bookValidForAccount(game,book,accountId)&&!assignedBookProfile(book,family));
}
export function reminderCallInfo(game,accountId){
 if(game.production?.calls?.enabled!==true)return false;
 const entries=(game.participation||[]).filter(entry=>entry.accountId===accountId);
 return !entries.some(entry=>['withdrawn','declined'].includes(entry.callStatus)||entry.callConsentEnabled===false&&entry.callConsentAt);
}
export function reminderContext(game,count,origin,showCallInfo){
 const when=showTimeParts(game.date),account=new URL('/spelen',origin);account.searchParams.set('spel',game.id);account.searchParams.set('tab','books');account.searchParams.set('verdelen','1');
 const participate=new URL('/spelen',origin);participate.searchParams.set('spel',game.id);participate.searchParams.set('tab','participate');
 return {show_naam:game.title,show_datum:when.date,show_tijd:when.time,aantal_te_verdelen:String(count),account_link:account.href,belmomenten_link:participate.href,reminder_preferences_link:new URL('/spelen?tab=account',origin).href,reminder_call_info:showCallInfo};
}
async function selectReminderRecipient(env,{gameId,accountId,now=Date.now(),requireEnabled=true}){
 const store=new MailStore(env.DB),row=await env.DB.prepare('SELECT owner_id,document FROM bingo_games WHERE id = ?').bind(gameId).first();
 if(!row)return null;const game=JSON.parse(row.document);
 if(game.ownerId!==row.owner_id||game.rehearsalAccounts?.includes(accountId)||game.blockedAccounts?.includes(accountId)||!reminderShowOpen(game,now)||requireEnabled&&(await store.get(reminderSettingId(gameId)))?.enabled!==true)return null;
 const familyRow=await env.DB.prepare('SELECT document FROM bingo_families WHERE account_id = ?').bind(accountId).first();if(!familyRow)return null;
 const family=JSON.parse(familyRow.document);if(!validReminderFamily(family,game)||(await store.get(reminderPreferenceId(accountId)))?.enabled===false)return null;
 const books=unassignedReminderBooks(game,accountId,family);if(!books.length)return null;
 return {game,count:books.length,recipient:{accountId,email:family.email.trim().toLowerCase(),name:'Volwassen accountbeheerder'},callInfo:reminderCallInfo(game,accountId)};
}
// Auth may take several seconds. Re-read only local state after its reply,
// binding the fresh count and flags to the email that was actually verified.
export async function reminderRecipient(env,options){
 const selected=await selectReminderRecipient(env,options);
 if(!selected||!await reminderAccountActive(env,options.accountId,selected.recipient.email))return null;
 const current=await selectReminderRecipient(env,{...options,now:Math.max(options.now??Date.now(),Date.now())});
 return current?.recipient.email===selected.recipient.email?current:null;
}
export async function reminderDeliveryPolicy(env,record,now=Date.now()){
 if(record.templateId!==BOOK_REMINDER_TEMPLATE||record.test)return {reason:''};
 if(env.MAIL_ENVIRONMENT!=='production')return {reason:'Verdelingsherinneringen worden uitsluitend op productie aangeboden.'};
 const scheduler=await new MailStore(env.DB).get(BOOK_REMINDER_SCHEDULER);
 if(scheduler?.enabled!==true||!record.reminder||record.reminder.date!==reminderLocalParts(now).date||now<scheduler.notBefore)return {reason:'De geplande herinnering is niet meer geldig.'};
 const current=await reminderRecipient(env,{gameId:record.reminder.gameId,accountId:record.accountId,now});
 if(!current||current.recipient.email!==record.recipientEmail||current.game.ownerId!==record.ownerId)return {reason:'Er zijn geen actuele te verdelen boekjes voor dit account of de herinnering is uitgeschakeld.'};
 return {reason:'',context:reminderContext(current.game,current.count,env.APP_URL, current.callInfo)};
}
