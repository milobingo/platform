#!/usr/bin/env node
// Root-only staging administration. No HTTP entry, mail, payment or start.
import {readFile,open,rename,lstat} from 'node:fs/promises';
import {constants} from 'node:fs';
import {validateV5FixtureTarget,ensureV5FixtureRoles} from '../vlampie-v5/staging-fixture.mjs';
import {createPostgresDatabase} from '../../server/node-storage.js';
import {BingoStore} from '../../server/bingo-store.js';
import {makeP6BFixture} from './fixture.mjs';
import {P6B_GAME,P6B_OWNER,P6B_MARKER,isP6BFixture} from '../../server/vlampie-p6b-fixture.js';
const root='/var/lib/milobingo-p6b-20261230';
let DB;
try{
 if(process.getuid()!==0)throw Error('root required');
 const env={...JSON.parse(await readFile('/etc/dg-sites/milobingo-staging/configs/staging-vlampie-v5-2026-12-15/runtime.json','utf8')),NODE_ENV:'production',MAIL_ENVIRONMENT:'staging',MILO_LOCAL_AUTH:'false'};
 validateV5FixtureTarget(env);
 const stat=await lstat(root+'/fixture.json');if(!stat.isFile()||stat.uid!==0||(stat.mode&0o077)||stat.nlink!==1)throw Error('private journal required');
 const manifest=JSON.parse(await readFile(root+'/fixture.json','utf8'));
 if(manifest.gameId!==P6B_GAME||manifest.marker!==P6B_MARKER||manifest.accounts?.[0]?.id!==P6B_OWNER||!['prepared','ready'].includes(manifest.status))throw Error('wrong manifest');
 DB=await createPostgresDatabase(env.DATABASE_URL,{caBase64:env.SUPABASE_DB_CA_BASE64});
 await ensureV5FixtureRoles(env,{DB,manifest});
 const store=new BingoStore(DB),existing=await store.game(P6B_GAME);
 if(existing){if(!isP6BFixture(existing.data))throw Error('existing unrelated record');}
 else{
  const {game,families}=makeP6BFixture(manifest);
  for(const entry of families)if(await DB.prepare('SELECT account_id FROM bingo_families WHERE account_id = ?').bind(entry.accountId).first())throw Error('family already exists');
  game.revision=1;
  await DB.batch([
   ...families.map(f=>DB.prepare('INSERT INTO bingo_families (account_id,revision,document) VALUES (?,1,?)').bind(f.accountId,JSON.stringify(f.family))),
   DB.prepare('INSERT INTO bingo_games (id,owner_id,revision,document,updated_at) VALUES (?,?,1,?,?)').bind(game.id,game.ownerId,store.serialize(game),Date.now()),
   ...game.books.map(b=>DB.prepare('INSERT INTO bingo_codes (code,game_id) VALUES (?,?)').bind(b.code,game.id)),
  ]);
 }
 const game=(await store.game(P6B_GAME)).data;
 if(!isP6BFixture(game)||game.status!=='draft'||game.startedAt||game.state.drawn.length||game.results.length||game.orders?.length)throw Error('draft verification failed');
 manifest.status='ready';manifest.provisionedAt??=Date.now();
 const tmp=root+'/fixture.'+crypto.randomUUID()+'.tmp',file=await open(tmp,constants.O_CREAT|constants.O_EXCL|constants.O_WRONLY|constants.O_NOFOLLOW,0o600);
 try{await file.writeFile(JSON.stringify(manifest,null,2)+'\n');await file.sync();}finally{await file.close();}await rename(tmp,root+'/fixture.json');
 console.log(JSON.stringify({gameId:game.id,ownerId:game.ownerId,status:game.status,books:game.books.length,rounds:4,goals:10,lotteries:3,mail:0,orders:0,started:false,credentialsPrinted:false}));
}catch{console.error('P6B draft provisioning failed; inspect the protected journal without printing credentials.');process.exitCode=1;}
finally{await DB?.close();}
