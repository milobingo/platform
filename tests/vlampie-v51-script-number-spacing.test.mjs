// Actual staging provider58 transcript reproduced through a LOCAL fake socket.
// This file makes no provider request, caches no speech and approves no audio.
import test from 'node:test';import assert from 'node:assert/strict';
import {normalizedScript,synthesizeLiveScript} from '../server/gpt-live.js';import {CHARACTERS} from '../server/characters.js';import {fakeLiveSocket} from '../scripts/gpt-live-fixture.mjs';
test('correct Dutch number compounds retain their exact value despite provider transcript spacing',()=>{
 for(const [text,expected]of [['Nummer acht en vijftig. Acht en vijftig!','Nummer 58. 58!'],['Eén en twintig!','21'],['Twee en dertig!','32'],['Vijf en zeventig!','75'],['eenenvijftig','51'],['drieënzestig','63']])assert.equal(normalizedScript(text),normalizedScript(expected));
 for(const wrong of ['Nummer zeven en vijftig. Zeven en vijftig!','Nummer negen en vijftig. Negen en vijftig!','Nummer achtenvijftig!','Nummer fifty-eight. Fifty-eight!','Nummer 58. 58. 58!'])assert.notEqual(normalizedScript(wrong),normalizedScript('Nummer 58. 58!'));
 assert.notEqual(normalizedScript('acht en zeventig'),normalizedScript('achtenzeventig'),'no unlisted compound beyond75 is admitted');
});
test('the actual spaced58 transcript passes the unchanged full-script and PCM-end gates',async()=>{
 let input;const wave=await synthesizeLiveScript('local-fake-key',CHARACTERS.vlampie,'Nummer 58. 58!',new Request('https://studio.example'),async()=>fakeLiveSocket({text:'Nummer acht en vijftig. Acht en vijftig!',onStart:session=>{input=session.input[0].content[0].text;}}));assert.match(input,/Nummer 58\. 58!/);assert.equal(Buffer.from(wave.subarray(0,4)).toString(),'RIFF');assert(wave.length>48000);
});
test('a wrong number, English or a missing repeated number still cannot become a prepared WAV',async()=>{
 for(const [text,code]of [['Nummer negen en vijftig. Negen en vijftig!','speech_script_mismatch'],['Nummer fifty-eight. Fifty-eight!','speech_script_mismatch'],['Nummer achtenvijftig!','timeout']])await assert.rejects(synthesizeLiveScript('local-fake-key',CHARACTERS.vlampie,'Nummer 58. 58!',new Request('https://studio.example'),async()=>fakeLiveSocket({text}),{scriptTimeoutMs:25}),error=>error.code===code);
});
