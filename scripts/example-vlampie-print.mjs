import {mkdir, writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createCanvas} from '@napi-rs/canvas';
import {getDocument} from 'pdfjs-dist/legacy/build/pdf.mjs';
import {makeGame, generateBooks} from '../server/bingo-model.js';
import {bookPdf} from '../server/bingo-pdf.js';

// All four examples share one set of fictional cards. No storage, account,
// actual ticket or registration token is involved, even when rerunning this.
const dir = resolve('public/assets/vlampie-print');
const game = makeGame({
  brandId:'vlampie', title:'Vlampie’s Oudejaarsbingo', date:'2028-12-31T18:00:00Z', roundCount:4,
}, 'print-preview', 'https://voorbeeld.invalid');
generateBooks(game, 1, 'preview');
const book = game.books[0];
Object.assign(book, {code:'DEMO0000', ticket:'0000'});
delete book.token;
await mkdir(dir, {recursive:true});

for (const layout of ['fold','staple']) for (const mode of ['color','mono']) {
  const name = resolve(dir, layout+'-'+mode);
  const bytes = await bookPdf(game, [book.id], {layout, mode, demo:true});
  await writeFile(name+'.pdf', bytes);
  const task = getDocument({data:bytes, isEvalSupported:false});
  try {
    const pdf = await task.promise;
    if (pdf.numPages !== 2) throw Error('Verwacht twee zijden op één A4.');
    for (const side of [1,2]) {
      const page = await pdf.getPage(side);
      const viewport = page.getViewport({scale:2});
      const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
      await page.render({canvasContext:canvas.getContext('2d'), viewport}).promise;
      await writeFile(name+'-'+side+'.webp', await canvas.encode('webp', 94));
    }
  } finally { await task.destroy(); }
}
