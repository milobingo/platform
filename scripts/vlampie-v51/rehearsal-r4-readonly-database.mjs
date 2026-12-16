/** Private observer adapter, never a game mutation adapter. PostgreSQL itself
 * enforces a safe SERIALIZABLE READ ONLY DEFERRABLE snapshot without row locks.
 * This module is inert until the root explicitly creates the observer. */
import {AsyncLocalStorage} from 'node:async_hooks';
import {postgresSql} from '../../server/node-storage.js';
import {postgresTlsOptions} from '../../server/node-postgres-tls.js';
import {rehearsalRequire as check} from './rehearsal-journal.mjs';
export const V51_R4_READ_CONSISTENCY=Object.freeze({isolation:'serializable',readOnly:true,deferrable:true,rowLocks:false,statementTimeoutMs:15000});
export async function createV51R4ReadOnlyDatabase(connectionString,{caBase64,allowLoopback=false,Pool:TestPool}={}){
 const tls=postgresTlsOptions(connectionString,{caBase64,allowLoopback}),Pool=TestPool||(await import('pg')).Pool;
 const pool=new Pool({...tls,max:2,connectionTimeoutMillis:10000,idleTimeoutMillis:30000,statement_timeout:15000,idle_in_transaction_session_timeout:45000});pool.on('error',()=>{});
 const transactions=new AsyncLocalStorage();let closed=false;
 const db={kind:'postgres',readConsistency:V51_R4_READ_CONSISTENCY,
  async withGameOutputGuard(id,operation){
   check(!closed&&typeof id==='string'&&id.length>0&&id.length<=100&&typeof operation==='function'&&!transactions.getStore(),'v51_r4_readonly_transaction');
   const client=await pool.connect(),frame={client,active:true};
   try{
    await client.query('BEGIN ISOLATION LEVEL SERIALIZABLE READ ONLY DEFERRABLE');
    await client.query("SET LOCAL statement_timeout = '15s'");
    const settings=(await client.query("SELECT current_setting('transaction_isolation') AS isolation,current_setting('transaction_read_only') AS readonly,current_setting('transaction_deferrable') AS deferrable,current_setting('statement_timeout') AS timeout")).rows[0];
    check(settings?.isolation==='serializable'&&settings.readonly==='on'&&settings.deferrable==='on'&&settings.timeout==='15s','v51_r4_readonly_settings');
    const result=await transactions.run(frame,operation);frame.active=false;await client.query('COMMIT');return result;
   }catch(error){try{await client.query('ROLLBACK');}catch{}throw error;}finally{frame.active=false;client.release();}
  },
  prepare(sql){
   check(typeof sql==='string'&&/^SELECT\b/i.test(sql.trim())&&!/[;]/.test(sql)&&!/(?:FOR\s+(?:UPDATE|SHARE)|pg_(?:advisory|terminate|cancel))/i.test(sql),'v51_r4_readonly_select');
   const statement=args=>({bind(...values){return statement(values);},async all(){const frame=transactions.getStore();check(!closed&&frame?.active,'v51_r4_readonly_snapshot_required');const r=await frame.client.query(postgresSql(sql),args);return {success:true,results:r.rows};},async first(){return (await this.all()).results[0]??null;}});return statement([]);
  },
  async close(){check(!transactions.getStore(),'v51_r4_readonly_close_in_transaction');closed=true;await pool.end();}
 };return db;
}
