import test from 'node:test';
import assert from 'node:assert/strict';
import {createCanvas} from '@napi-rs/canvas';
import {getDocument} from 'pdfjs-dist/legacy/build/pdf.mjs';
import {makeGame,generateBooks} from '../server/bingo-model.js';
import {bookPdf} from '../server/bingo-pdf.js';
import {publishGameRules} from '../server/game-rules.js';

const mm = 72/25.4;
const demo = () => makeGame({
 brandId:'vlampie',title:'Vlampie’s Oudejaarsbingo',date:'2028-12-31T18:00:00Z',
},'host','https://voorbeeld.invalid');
const rounds = game => game.plan.blocks.filter(b=>b.type==='round');
const clean = str => str.replace(/\s/gu,'');

test('V3 prints custom patterns in order, distinguishes row choices and wraps accented titles',async()=>{
 const game = demo();
 const [first,second,third,last] = rounds(game);
 const diagonal = [4,8,12,16,20];
 game.plan.patterns.push({id:'stijgend',variant:'fixed',title:'Schuine lijn',freeCenter:true,cells:diagonal});
 const steps = ids => ids.map((patternId,i)=>({id:'goal-'+i,patternId,prizeId:'prijs-hoofdprijs'}));
 first.title = 'Feestelijk oudjaar te midden van één héleboel gezelligheid!';
 first.goals = steps(['stijgend','patroon-rij','patroon-twee-rijen']);
 second.title = 'W'.repeat(60);
 third.goals = steps(Array.from({length:10},(_,i)=>'patroon-'+i));
 third.goals.forEach(({patternId},i)=>game.plan.patterns.push({
  id:patternId,variant:'fixed',title:'Stap '+(i+1),freeCenter:true,cells:[i,24-i],
 }));
 last.goals = steps(['stijgend']);
 const batch = generateBooks(game,1,'custom-goals',Date.now(),{layout:'staple',mode:'mono'});
 publishGameRules(game);
 const bytes = await bookPdf(game,batch.bookIds);
 const task = getDocument({data:bytes,isEvalSupported:false});
 try {
  const pdf = await task.promise;
  assert.equal(pdf.numPages,2);
  const front = await pdf.getPage(1), back = await pdf.getPage(2);
  const content = async page => clean((await page.getTextContent()).items.map(item=>item.str).join(''));
  const frontText = await content(front), backText = await content(back);
  assert(frontText.includes(clean(first.title)));
  assert(backText.includes(second.title));
  assert.match(frontText,/Schuinelijn1rijnaarkeuze2rijennaarkeuze/);
  assert.match(frontText,/Stap1Stap2Stap3Stap4Stap5Stap6Stap7Stap8Stap9Stap10/);
  assert.match(backText,/Finaleronde.*Schuinelijn/);
  assert(!backText.includes('Alleendevollekaarttelt'));
  // Read each printed cell of the first three thumbnails on the actual
  // front of the staple layout. The first card occupies the upper right.
  const scale = 3, viewport = front.getViewport({scale});
  const canvas = createCanvas(Math.ceil(viewport.width),Math.ceil(viewport.height));
  const ctx = canvas.getContext('2d');
  await front.render({canvasContext:ctx,viewport}).promise;
  for (const [j,goal] of game.rulesPublication.contract.rounds[0].goals.entries()) {
   const observed = [];
   for(let i=0; i<25; i++){
    const x = 105+8+j*89/3+(i%5+.4)*2;
    const y = 114+(Math.floor(i/5)+.4)*2;
    const [r,g,b] = ctx.getImageData(Math.round(x*mm*scale),Math.round(y*mm*scale),1,1).data;
    assert(r===g && g===b);
    if (r<100) observed.push(i);
   }
   assert.deepEqual(observed,goal.pattern.cells);
  }
 } finally { await task.destroy(); }
});

test('V3 rejects the entire selection if a later book or a goal is incomplete',async()=>{
 const game = demo(), batch = generateBooks(game,2,'invalid-data');
 for(const damage of [
  g=>{g.books[1].token='';},
  g=>{g.books[1].code='';},
  g=>{g.books[1].cards[3][12]=40;},
  g=>{g.books[1].cards[0][1]=g.books[1].cards[0][0];},
  g=>{g.books[1].cards.pop();},
  g=>{rounds(g)[3].goals[0].patternId='missing';},
  g=>{rounds(g)[1].goals[0].prizeId='missing';},
  g=>{rounds(g)[2].goals=[];},
  g=>{g.plan.patterns[0].cells=[12];},
 ]){
  const copy = structuredClone(game);
  damage(copy);
  await assert.rejects(bookPdf(copy,batch.bookIds,{layout:'fold'}),{status:409,code:'book_print_incomplete'});
 }
 await assert.rejects(bookPdf(game,batch.bookIds,{layout:'staple',demo:true}),{status:409});
 await assert.rejects(bookPdf(game,batch.bookIds,{layout:'staple',format:'a4'}),{status:400});
 await assert.rejects(bookPdf(game,Array.from({length:151},(_,i)=>String(i)),{layout:'fold'}),{status:400});
});
