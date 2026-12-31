import test from 'node:test';
import assert from 'node:assert/strict';
import {familyEntry,familyRegistration} from '../frontend/family-entry.js';
import {selectFamilyGameId} from '../frontend/family-brand.js';

const stored={gameId:'show-a',token:'A'.repeat(48)};
const entry=search=>familyEntry(new URLSearchParams(search),stored);
const data={game:{id:'show-a',status:'draft'},selected:'show-a',profiles:[{id:'p1'}],profileId:'p1'};

test('Exacte boekjesroute behoudt de show bij aanmelding en buiten de lijst met shows',()=>{
 const token='B'.repeat(72);
 const requested=entry('spel=show-b&boek='+token);
 assert.deepEqual(requested,{gameId:'show-b',token});
 assert.equal(selectFamilyGameId([{id:'show-a',brandId:'vlampie',status:'running'}],{requestedId:requested.gameId}),'show-b');
 assert.deepEqual(entry(''),stored);
 assert.deepEqual(entry('spel=show-a'),stored);
});

test('Geen overname van een oude QR bij een andere show of onvolledige link',()=>{
 assert.deepEqual(entry('spel=show-b'),{gameId:'show-b',token:''});
 assert.deepEqual(entry('spel='),{gameId:'',token:''});
 for(const search of ['spel=show-a&boek=', 'spel=show-a&boek=kort','boek='+stored.token,'spel=show%2Fb&boek='+stored.token]){
  const result=entry(search);
  assert(result.invalid);
  assert.equal(result.token,'');
 }
});

test('Registratie stuurt uitsluitend een QR-token of de handcode naast de speler',()=>{
 assert.deepEqual(familyRegistration({...data,token:stored.token,code:'ABCD-1234'}),{profileId:'p1',token:stored.token});
 assert.deepEqual(familyRegistration({...data,code:' ABCD-1234 '}),{profileId:'p1',code:'ABCD-1234'});
 assert.throws(()=>familyRegistration({...data,token:'incorrect',code:'ABCD-1234'}));
 assert.throws(()=>familyRegistration({...data,code:'   '}));
});

test('Toewijzing stopt bij een verouderde show, afgesloten registratie of onbekende speler',()=>{
 for(const stale of [{game:null},{selected:'show-b'},{game:{id:'show-a',status:'finished'}},{profiles:[]},{profileId:'p2'}])
  assert.throws(()=>familyRegistration({...data,token:stored.token,...stale}));
});

test('een laatkomer kan dezelfde show koppelen terwijl die loopt',()=>{
 assert.deepEqual(familyRegistration({...data,game:{...data.game,status:'running',startedAt:1},token:stored.token}),{profileId:'p1',token:stored.token});
});
