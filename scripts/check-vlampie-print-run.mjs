// Isolated capacity check. Nothing is written to the filesystem or a game store.
import assert from 'node:assert/strict';
import {PDFDocument} from 'pdf-lib';
import {cardSignature, makeGame, generateBooks} from '../server/bingo-model.js';
import {bookPdf} from '../server/bingo-pdf.js';

const game = makeGame({title:'Fictieve drukproef', brandId:'vlampie', date:'2028-12-31T18:00:00Z'}, 'local', 'https://show.example.test');
assert.throws(() => generateBooks(game, 151, 'too-many'), /150/);
const results = [];
for (const count of [150,150,150,50]) {
  const start = performance.now();
  const batch = generateBooks(game, count, 'test-'+results.length);
  const pdf = await bookPdf(game, batch.bookIds, {layout:'fold', mode:'color'});
  const pages = (await PDFDocument.load(pdf)).getPageCount();
  assert.equal(pages, count*2);
  results.push({count, pages, bytes:pdf.length, milliseconds:Math.round(performance.now()-start),
    processPeakMiB:Math.round(process.resourceUsage().maxRSS/1024)});
}
assert.equal(game.books.length, 500);
for (const key of ['ticket','id','code','token']) assert.equal(new Set(game.books.map(b => b[key])).size, 500);
assert.equal(new Set(game.books.flatMap(b => b.cards.map(cardSignature))).size, 2000);
console.log(JSON.stringify({tickets:500, cards:2000, results}, null, 2));
