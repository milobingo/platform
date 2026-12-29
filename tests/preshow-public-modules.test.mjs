import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

test('pre-show dependencies are available in the existing static browser model',async()=>{
 for(const name of ['preshow-media-scope','vlampie-v5-program-media','bingo-model'])assert.equal(await readFile(new URL('../public/'+name+'.js',import.meta.url),'utf8'),await readFile(new URL('../server/'+name+'.js',import.meta.url),'utf8'));
 const browserModel=await import('../public/bingo-model.js');
 assert.equal(typeof browserModel.makeGame,'function');
 const preparation=await readFile(new URL('../scripts/prepare-next.mjs',import.meta.url),'utf8');
 assert(preparation.includes("'preshow-media-scope'"));
});
