/** Explicit disposable local PostgreSQL only. No staging, remote DSN, skip,
 * container creation or service lifecycle is implemented in this test. */
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {Pool} from 'pg';
import {createV51R4ReadOnlyDatabase} from '../scripts/vlampie-v51/rehearsal-r4-readonly-database.mjs';
import {V51_R4} from '../scripts/vlampie-v51/rehearsal-r4-binding.mjs';
const url=new URL(process.env.MILO_TEST_DATABASE_URL||'invalid:');
assert(url.protocol==='postgresql:'&&['127.0.0.1','localhost'].includes(url.hostname)&&url.port==='55451'&&url.pathname==='/milo_v51_test'&&!url.password,'isolated loopback test fixture required');
const admin=new Pool({connectionString:url.toString()}),name='milo_r4_readonly_'+randomUUID().replaceAll('-','');await admin.query('CREATE DATABASE "'+name+'"');url.pathname='/'+name;
const pool=new Pool({connectionString:url.toString(),max:3});let DB,passed=0,writes=0,result;
try{
 await pool.query('CREATE TABLE bingo_games(id text PRIMARY KEY,document text);CREATE TABLE studio_outputs(owner_id text PRIMARY KEY,document text)');
 await pool.query('INSERT INTO bingo_games VALUES($1,$2)',[V51_R4.gameId,JSON.stringify({pair:0})]);await pool.query('INSERT INTO studio_outputs VALUES($1,$2)',[V51_R4.ownerId,JSON.stringify({pair:0})]);
 await pool.query("CREATE FUNCTION observer_attempt_write() RETURNS integer LANGUAGE plpgsql AS $$ BEGIN UPDATE bingo_games SET document='changed'; RETURN 1; END $$");
 DB=await createV51R4ReadOnlyDatabase(url.toString(),{allowLoopback:true});
 const settings=await DB.withGameOutputGuard(V51_R4.gameId,()=>DB.prepare("SELECT current_setting('transaction_isolation') AS isolation,current_setting('transaction_read_only') AS readonly,current_setting('transaction_deferrable') AS deferrable,current_setting('statement_timeout') AS timeout").first());assert.deepEqual(settings,{isolation:'serializable',readonly:'on',deferrable:'on',timeout:'15s'});passed++;
 const before=(await pool.query('SELECT document FROM bingo_games')).rows[0];await assert.rejects(DB.withGameOutputGuard(V51_R4.gameId,()=>DB.prepare('SELECT observer_attempt_write()').first()),e=>e.code==='25006');assert.deepEqual((await pool.query('SELECT document FROM bingo_games')).rows[0],before);passed++;
 const pair=async()=>DB.withGameOutputGuard(V51_R4.gameId,async()=>{const g=await DB.prepare('SELECT document FROM bingo_games WHERE id=?').bind(V51_R4.gameId).first();await new Promise(r=>setTimeout(r,3));const o=await DB.prepare('SELECT document FROM studio_outputs WHERE owner_id=?').bind(V51_R4.ownerId).first();return [JSON.parse(g.document).pair,JSON.parse(o.document).pair];});
 let running=true;const writer=(async()=>{const c=await pool.connect();try{while(running&&writes<200){await c.query('BEGIN ISOLATION LEVEL SERIALIZABLE');const value=JSON.stringify({pair:writes+1});await c.query('UPDATE bingo_games SET document=$1 WHERE id=$2',[value,V51_R4.gameId]);await new Promise(r=>setTimeout(r,3));await c.query('UPDATE studio_outputs SET document=$1 WHERE owner_id=$2',[value,V51_R4.ownerId]);await c.query('COMMIT');writes++;}}finally{c.release();}})();
 try{for(let i=0;i<24;i++){const [g,o]=await pair();assert.equal(g,o,'one safe snapshot across concurrently written rows');}}finally{running=false;await writer;}assert(writes>0);passed++;
 const rows=(await pool.query('SELECT document FROM bingo_games')).rows[0];await assert.rejects(DB.withGameOutputGuard(V51_R4.gameId,()=>DB.prepare('SELECT observer_attempt_write()').first()),e=>e.code==='25006');assert.deepEqual((await pool.query('SELECT document FROM bingo_games')).rows[0],rows);passed++;
 await assert.rejects(DB.prepare('SELECT document FROM bingo_games').first(),e=>e.safeCode==='v51_r4_readonly_snapshot_required');passed++;
 result={version:1,profile:'vlampie-v51-r4-private-readonly-factory-test',actualPostgres:true,testsPassed:passed,testsSkipped:0,concurrentTransactions:writes,consistentPairs:24,settings,actualWriteRejected:'25006',stagingQueries:0,scopeIssued:false,processesStartedByTest:0,providerRequests:0,fixtureDroppedInFinally:true};
}finally{await DB?.close();await pool.end();await admin.query('DROP DATABASE "'+name+'"');await admin.end();}
process.stdout.write(JSON.stringify(result)+'\n');
