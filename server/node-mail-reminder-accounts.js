// Server-only account verification for service reminders. The narrow transport
// permits only Auth's get-user-by-ID read and never creates sessions or users.
const uuid=value=>typeof value==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value);
export function activeReminderAuthUser(user,accountId,email,now=Date.now()){
 return !!user&&user.id===accountId&&typeof user.email==='string'&&user.email.trim().toLowerCase()===email.trim().toLowerCase()&&
  !!user.email_confirmed_at&&!user.deleted_at&&!user.is_anonymous&&!user.banned&&!user.app_metadata?.testOnly&&!user.app_metadata?.test_account&&!user.app_metadata?.rehearsal&&!(Date.parse(user.banned_until)>now)&&user.aud==='authenticated';
}
export async function createReminderAccountCheck(env,{clientFactory,fetcher=fetch}={}){
 let origin;
 try{const source=new URL(env.SUPABASE_URL);if(source.protocol!=='https:'||source.username||source.password||source.pathname!=='/'||source.search||source.hash)throw Error();origin=source.origin;}catch{return async()=>false;}
 const key=env.SUPABASE_SECRET_KEY||env.SUPABASE_SERVICE_ROLE_KEY;if(typeof key!=='string'||!key.trim())return async()=>false;
 const factory=clientFactory||(await import('@supabase/supabase-js')).createClient;
 const client=factory(origin,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{fetch:async(input,options={})=>{
  const target=new URL(typeof input==='string'?input:input.url);if(target.origin!==origin||(options.method||'GET').toUpperCase()!=='GET'||!/^\/auth\/v1\/admin\/users\/[a-f0-9-]{36}$/i.test(target.pathname)||target.search||target.hash)throw Error('Reminder account lookup refused');
  return fetcher(input,{...options,redirect:'error',signal:options.signal?AbortSignal.any([options.signal,AbortSignal.timeout(5000)]):AbortSignal.timeout(5000)});
 }}});
 return async(accountId,email)=>{if(!uuid(accountId)||typeof email!=='string')return false;try{const {data,error}=await client.auth.admin.getUserById(accountId);return !error&&activeReminderAuthUser(data?.user,accountId,email);}catch{return false;}};
}
const lookups=new WeakMap();
export async function reminderAccountActive(env,accountId,email){
 if(typeof env.FAMILY_REMINDER_ACCOUNT_CHECK==='function')return await env.FAMILY_REMINDER_ACCOUNT_CHECK(accountId,email)===true;
 let check=lookups.get(env);if(!check){check=createReminderAccountCheck(env);lookups.set(env,check);}return (await check)(accountId,email);
}
