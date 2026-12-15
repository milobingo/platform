import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseHTML} from 'linkedom';
import {safeV5Announcement,renderV5Announcement} from '../public/vlampie-v5-announcement.js';
const now=Date.now(),item={id:crypto.randomUUID(),target:'both',name:'Fictieve speler',text:'<img src=x onerror=alert(1)> is gewone tekst.',expiresAt:now+15000};
test('messages are explicitly addressed and disappear at expiry, without audio, script, markup or replay actions',()=>{
 assert(safeV5Announcement(item,'program',now));assert(safeV5Announcement(item,'players',now));assert.equal(safeV5Announcement({...item,target:'program'},'players',now),null);assert.equal(safeV5Announcement({...item,target:'players'},'program',now),null);assert.equal(safeV5Announcement(item,'program',now+15000),null);assert.equal(safeV5Announcement({...item,expiresAt:now+122000},'program',now),null);
 const {document}=parseHTML('<html><body></body></html>');let layer=renderV5Announcement(document,null,item,now);assert.equal(layer.querySelector('img'),null);assert(layer.textContent.includes(item.text));assert.equal(document.querySelectorAll('aside').length,1);const original=layer;layer=renderV5Announcement(document,layer,item,now+1);assert.equal(layer,original);assert.equal(document.querySelectorAll('aside').length,1);layer=renderV5Announcement(document,layer,null,now+1);assert.equal(layer,null);assert.equal(document.querySelectorAll('aside').length,0);
});
test('invalid identities, oversized texts or wrong targets never render',()=>{for(const patch of [{id:'arbitrary'},{text:'x'.repeat(501)},{name:'x'.repeat(81)},{target:'backstage'},{expiresAt:NaN}])assert.equal(safeV5Announcement({...item,...patch},'program',now),null);});
