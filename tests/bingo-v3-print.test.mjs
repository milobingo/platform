import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {getDocument} from 'pdfjs-dist/legacy/build/pdf.mjs';
import {createCanvas} from '@napi-rs/canvas';
import jsQR from 'jsqr';
import {makeGame, generateBooks, activeGoal, claimContext} from '../server/bingo-model.js';
import {bookPdf} from '../server/bingo-pdf.js';
import {handleBingo} from '../server/bingo.js';
import {publishGameRules} from '../server/game-rules.js';
import {BingoStore} from '../server/bingo-store.js';
import {createSqliteDatabase} from '../server/node-storage.js';

const mm = 72/25.4;
const origin = 'https://bingo.example.test';
const layouts = {fold:[[8,1,6,3],[2,7,4,5]], staple:[[1,3,5,7],[4,2,8,6]]};
const show = () => makeGame({title:'Vlampie’s Oudejaarsbingo',brandId:'vlampie',date:'2028-12-31T18:00:00Z'}, 'organizer', origin);
const clean = value => value.replace(/\s+/gu,'').toLowerCase();
const headings = ['','bingoboekje','zospeeljemee','ronde1','ronde2','ronde3','finaleronde','bingo?','raadde eerstebal'].map(clean);

async function examine(bytes, layout, mode, book) {
  const task = getDocument({data:new Uint8Array(bytes),isEvalSupported:false});
  const ticket = book?.ticket ?? '0000';
  const code = (book?.code.slice(0,4) ?? 'DEMO')+'-'+ticket;
  const cards = [], order = [], scans = [];
  try {
    const pdf = await task.promise;
    assert.equal(pdf.numPages, 2);
    for (let side=0; side<2; side++) {
      const page = await pdf.getPage(side+1);
      const viewport = page.getViewport({scale:2});
      assert.equal(page.rotate, 0);
      assert(Math.abs(viewport.width/2/mm-210)<0.01 && Math.abs(viewport.height/2/mm-297)<0.01);
      const canvas = createCanvas(Math.ceil(viewport.width),Math.ceil(viewport.height));
      const ctx = canvas.getContext('2d');
      await page.render({canvasContext:ctx,viewport}).promise;
      if (mode === 'mono') {
        const pixels = ctx.getImageData(0,0,canvas.width,canvas.height).data;
        let ink = 0;
        for (let i=0; i<pixels.length; i+=4) {
          if (pixels[i]!==pixels[i+1] || pixels[i]!==pixels[i+2]) assert.fail('Gekleurde pixel in zwart-witdruk');
          ink += 255-pixels[i];
        }
        assert(ink/(255*canvas.width*canvas.height)<0.13,'Groot donker vlak in inktarme afdruk');
      }
      const {items} = await page.getTextContent();
      const slots = [[],[],[],[]];
      for (const {str,transform,width} of items) {
        if (!str?.trim()) continue;
        const x=(transform[4]+width/2)/mm, y=297-transform[5]/mm;
        assert(transform[0]>0 && transform[3]>0,'Omgekeerde tekst op het blad');
        slots[Number(x>=105)+2*Number(y>=148.5)].push({str,x:x%105,y:y%148.5});
      }
      const observed=[];
      for (const [slot,lines] of slots.entries()) {
        const text = clean(lines.map(item=>item.str).join(''));
        const number = headings.findIndex((heading,i)=>i>0 && text.includes(heading));
        observed.push(number);
        assert.equal(number,layouts[layout][side][slot], 'Onverwacht kwart op het drukvel');
        assert(text.includes(ticket),'Lot ontbreekt');
        if (book) assert(!/proefdruk|ongeldig|demo-0000|testcode/.test(text));
        else assert(text.includes('proefdruk/ongeldig'));
        if (number===2 || number===7) assert(text.includes(clean(code)), 'Boekjecode ontbreekt');
        if (number>=3 && number<=6) {
          const cells = Array(25);
          for (const {str,x,y} of lines) {
            if (y<30 || y>107 || x<8 || x>97) continue;
            const index = Math.floor((y-30)/15.4)*5+Math.floor((x-8)/17.8);
            if (clean(str)==='vrij') cells[index]=0;
            else if (/^\d+$/.test(str)) cells[index]=Number(str);
          }
          assert.equal(cells[12],0);
          assert.equal(new Set(cells.filter(Boolean)).size,24);
          cards[number-3]=cells;
        }
        // Decode the actual rasterized area. Search the entire sheet as well
        // via each quarter, so a second QR on the wrong page also fails.
        const w=Math.floor(viewport.width/2), h=Math.floor(viewport.height/2);
        const raster=ctx.getImageData((slot%2)*w,Math.floor(slot/2)*h,w,h);
        const qr=jsQR(raster.data,w,h,{inversionAttempts:'dontInvert'});
        assert.equal(!!qr?.data,number===2,`Exact één leesbare QR, alleen op pagina 2 (${layout} ${mode} p${number}, lengte ${qr?.data.length})`);
        if(qr?.data) scans.push(qr.data);
      }
      order.push(observed);
    }
    assert.equal(scans.length,1);
    // Turning a portrait sheet around its long edge swaps left/right.
    const pairs = order[0].map((n,i)=>[n,order[1][i^1]].sort().join('-')).sort();
    assert.deepEqual(pairs,['1-2','3-4','5-6','7-8']);
    if (book) assert.deepEqual(cards,book.cards);
    else assert.equal(scans[0],'PROEFDRUK / ONGELDIG');
    return {scan:scans[0],cards};
  } finally { await task.destroy(); }
}

test('V3 drukvellen, dubbelzijdige paren, alle cijfers, inktdekking, proefdruk en QR tot en met een geldige claim', async t=>{
  const game = show();
  generateBooks(game,2,'offline-roundtrip');
  const book=game.books[1];
  publishGameRules(game);
  const db=createSqliteDatabase(':memory:');
  t.after(()=>db.close());
  const store=new BingoStore(db);
  await store.create(game);
  const initial=JSON.stringify(game);
  const user='demo-family', email='gezin@example.test', profileId=crypto.randomUUID();
  await store.editFamily(user,email,f=>f.profiles.push({id:profileId,name:'Proefspeler',age:9}));
  const post=async(path,data,expected=200,admin=false)=>{
    const req=new Request(origin+'/api/bingo/games/'+game.id+'/'+path,{
      method:'POST',headers:{Origin:origin,'Content-Type':'application/json','X-Vlampie-Bingo':'1'},
      body:JSON.stringify({regieId:'test-regie',requestId:crypto.randomUUID(),...data}),
    });
    const res=await handleBingo(req,{DB:db,APP_URL:origin,AUTH_IDENTITY:admin?{user:game.ownerId,email:'host@example.test',admin}:{user,email,admin}});
    const json=await res.json();
    assert.equal(res.status,expected,json.error?.message);
    return json;
  };
  let example, scan;
  for (const layout of Object.keys(layouts)) for (const mode of ['color','mono']) {
    const proof=await examine(await readFile('public/assets/vlampie-print/'+layout+'-'+mode+'.pdf'),layout,mode);
    if (example) assert.deepEqual(proof,example);
    example=proof;
    const bytes=await bookPdf(game,[book.id],{layout,mode});
    const result=await examine(bytes,layout,mode,book);
    assert(result.scan===origin+'/spelen?spel='+game.id+'&boek='+book.token, 'QR wijkt af van het spel en boekje');
    scan=new URL(result.scan);
  }
  assert(JSON.stringify(game)===initial,'Renderer heeft het spel gewijzigd');
  await post('register',{profileId,token:example.scan},400);
  await post('register',{profileId,code:'DEMO-0000'},400);
  const linked=await post('register',{profileId,token:scan.searchParams.get('boek')});
  assert.equal(linked.game.books.length,1);
  assert.equal(linked.game.books[0].id,book.id);
  assert.deepEqual(linked.game.books[0].cards,book.cards);
  await post('start',{},200,true);
  await post('activate',{blockIndex:game.plan.blocks.findIndex(b=>b.type==='round')},200,true);
  // Complete the first goal on the isolated board using the printed numbers.
  const {game:running}=await store.mutate(game.id,{},g=>{
    g.state.drawn=activeGoal(g).pattern.cells.map(i=>book.cards[0][i]).filter(Boolean);
  });
  const window=await post('begin',{claimContext:claimContext(running)});
  const {claim}=await post('claim',{bookId:book.id,claimContext:window.game.state.claimContext});
  assert.equal(claim.status,'valid');
  assert.equal(claim.bookId,book.id);
});
