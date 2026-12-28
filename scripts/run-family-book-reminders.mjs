// Run only from the protected production runtime, using its current runtime
// environment. Initialization deliberately schedules tomorrow when 08.00 has
// already passed. This command never generates books or alters show state.
import {createStorageEnvironment} from '../server/node-storage.js';
import {createOrderMailDelivery} from '../server/node-mail-gateway.js';
import {initializeBookReminderScheduler,runBookReminders} from '../server/mail-book-reminders.js';
const args=process.argv.slice(2);
if(new Set(args).size!==args.length||args.includes('--initialize')&&args.includes('--dry-run')||args.some(arg=>!['--production','--initialize','--dry-run'].includes(arg))||!args.includes('--production')||process.env.MAIL_ENVIRONMENT!=='production')throw Error('Use the protected production runtime and explicit --production.');
let storage;
try{
 const allowedOrigin=process.env.APP_URL==='https://milo.dgwebservices.nl';
 if(!allowedOrigin)throw Error('production_target');
 storage=await createStorageEnvironment(process.env);
 const env={...process.env,...storage,NATIVE_PROVIDER_SETTINGS:true,OPENAI_ENV_ONLY:true,ORDER_MAIL_DELIVERY:createOrderMailDelivery(process.env)};
 if(args.includes('--initialize')){const scheduler=await initializeBookReminderScheduler(env);console.log(JSON.stringify({status:'initialized',nextAt:new Date(scheduler.nextAt).toISOString(),timeZone:'Europe/Amsterdam'}));}
 else console.log(JSON.stringify(await runBookReminders({env,dryRun:args.includes('--dry-run')})));
}catch{
 console.error(JSON.stringify({status:'failed',message:'De boekjesherinnering kon niet veilig worden verwerkt. Controleer de beschermde verzendadministratie.'}));process.exitCode=1;
}finally{
 try{await storage?.close();}catch{console.error(JSON.stringify({status:'failed',message:'De opslagverbinding kon niet bevestigd worden afgesloten.'}));process.exitCode=1;}
}
