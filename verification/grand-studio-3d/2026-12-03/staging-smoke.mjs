import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const origin='https://milo-staging.dgwebservices.nl',sha='498ab1411bf582980fe8128f9dc557734a3c1da4',tests=[];
async function probe(name,path,options,status){const response=await fetch(origin+path,{...options,redirect:'manual',signal:AbortSignal.timeout(15000)});const bytes=Buffer.from(await response.arrayBuffer());assert.equal(response.status,status,name);let json;try{json=JSON.parse(bytes.toString())}catch{};tests.push({name,path,status:response.status,contentType:response.headers.get('content-type'),errorCode:json?.error?.code||null,passed:true});return {json,bytes,response};}
const health=await probe('exact staging release','/api/health',{},200);assert.equal(health.json.revision,sha);assert.equal(health.json.configVersion,'staging-2026-11-11-v2');
await probe('authenticated 3D workspace API','/api/studio-3d?game=00000000-0000-0000-0000-000000000001',{},401);
await probe('forged role headers grant no access','/api/studio-3d?game=00000000-0000-0000-0000-000000000001',{headers:{'X-Milo-Role':'regie','X-Milo-User':'not-an-owner'}},401);
const unpaired=await probe('limited engine route requires grant','/api/studio-3d/engine',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'},401);assert.equal(unpaired.json.error.code,'grant_required');
const cross=await probe('foreign origin rejected before engine access','/api/studio-3d/engine',{method:'POST',headers:{'Content-Type':'application/json',Origin:'https://foreign.example'},body:'{}'},403);assert.equal(cross.json.error.code,'origin');
const reference=await probe('labelled Blender reference deployed','/assets/grand-studio/v2-blender-reference.png',{},200);const hash=bytes=>createHash('sha256').update(bytes).digest('hex');assert.equal(hash(reference.bytes),hash(await readFile('public/assets/grand-studio/v2-blender-reference.png')));
await probe('application entry available','/',{},200);await probe('existing output entry available','/uitzending',{},200);
const production=await (await fetch('https://milo.dgwebservices.nl/api/health',{signal:AbortSignal.timeout(15000)})).json();assert.equal(production.revision,'d7d14958afe1b000d6da4f4310c0aab02c88da36');assert.equal(production.releaseId,'45229874387-1');
const result={checkedAt:new Date().toISOString(),origin,revision:sha,health:health.json,tests,productionHealth:production,databaseWrites:0,actualUnreal:false,actualOBS:false,hardwareCastTest:false};await writeFile('.local/grand-studio-staging-smoke.json',JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result,null,2));
