import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import fontkit from '@pdf-lib/fontkit';
import {PDFDocument,concatTransformationMatrix,drawObject,popGraphicsState,pushGraphicsState,translate} from 'pdf-lib';
import qrcode from 'qrcode-generator';
import {BingoError} from './bingo-model.js';
import {MM} from './bingo-print-layout.js';
import {rulesContract} from './game-rules.js';
import {drawBookData,drawBookPage,drawMarks,printPalette} from './bingo-pdf-v3-layout.js';

const SIDES = {
 fold: [[8,1,6,3],[2,7,4,5]],
 staple: [[1,3,5,7],[4,2,8,6]],
};
const QUARTER = [105*MM,148.5*MM];
const PROOF = 'PROEFDRUK / ONGELDIG';
const filled = value => typeof value === 'string' && value.trim();
const invalid = message => { throw new BingoError(message,409,'book_print_incomplete'); };

function printRounds(game) {
 let rounds;
 try { rounds = rulesContract(game).rounds; }
 catch { invalid('Controleer de rondes, patronen en prijzen in de spelregels.'); }
 if (rounds.length !== 4) invalid('Dit boekje vereist vier complete rondes.');
 const published = game.rulesPublication?.contract?.rounds;
 if (published && JSON.stringify(rounds) !== JSON.stringify(published)) {
  invalid('De rondes wijken af van de gepubliceerde spelregels. Controleer de regels vóór het afdrukken.');
 }
 for (const [i,round] of rounds.entries()) {
  if (!filled(round.title) || !round.goals.length || round.goals.length > 10) {
   invalid(`Controleer de titel en prijsstappen van ronde ${i+1}.`);
  }
  for (const {pattern,prize} of round.goals) {
   if (!filled(prize?.title) || !filled(pattern?.title)
       || !['fixed','rows','doubleRows'].includes(pattern.variant)
       || !pattern.cells.some(n => n !== 12)
       || pattern.cells.some(n => !Number.isInteger(n) || n < 0 || n >= 25)
       || new Set(pattern.cells).size !== pattern.cells.length) {
    invalid(`Controleer de patronen en prijzen van ronde ${i+1}.`);
   }
  }
 }
 return rounds;
}

function validCard(card) {
 return Array.isArray(card) && card.length === 25 && new Set(card).size === 25
  && Array.from(card).every((n,i) => i === 12 ? n === 0
   : Number.isInteger(n) && Math.floor((n-1)/15) === i%5);
}

// Validate the whole selection before constructing any playable page. A proof
// must use the dedicated fictitious identity, never an actual book or its QR.
function printBooks(game,ids,demo) {
 if (!demo && (!filled(game.id) || !/^https?:\/\/[^/?#\s]+$/.test(game.origin))) {
  invalid('De koppeling met deze show ontbreekt.');
 }
 if (!Array.isArray(game.books)) invalid('De boekjes van deze show ontbreken.');
 const books = new Map(game.books.filter(Boolean).map(book => [book.id,book]));
 return ids.map(id => {
  const book = books.get(id);
  if (!filled(id) || !book || !filled(book.ticket) || !/^\d{4}$/.test(book.ticket) || !filled(book.code)
      || !/^[A-Z0-9]{4}\d{4}$/.test(book.code) || book.code.slice(4) !== book.ticket) {
   invalid('Een boekje, lotnummer of boekjecode ontbreekt of is ongeldig.');
  }
  if (demo ? book.code !== 'DEMO0000' || book.token
           : book.ticket === '0000' || !filled(book.token) || !/^[\w-]+$/.test(book.token)) {
   invalid('De boekjekoppeling past niet bij deze afdruk.');
  }
  if (!Array.isArray(book.cards) || book.cards.length !== 4 || !Array.from(book.cards).every(validCard)) {
   invalid('Elk boekje moet vier complete, geldige kaarten hebben met een vrij middenvak.');
  }
  return book;
 });
}

// One bit per module, no interpolation. Include the four-module white border
// in the image itself, so no frame, type or neighbouring colour enters it.
function drawQr(page,url) {
 const qr = qrcode(0,'M');
 qr.addData(url);
 qr.make();
 const count = qr.getModuleCount(), size = count+8, stride = Math.ceil(size/8);
 const pixels = new Uint8Array(size*stride).fill(255);
 for (let row=0; row<count; row++) for (let col=0; col<count; col++) {
  if (qr.isDark(row,col)) pixels[(row+4)*stride+((col+4)>>3)] &= ~(128 >> ((col+4)%8));
 }
 const context = page.doc.context;
 const stream = context.flateStream(pixels,{
  Type:'XObject',Subtype:'Image',Width:size,Height:size,
  ColorSpace:'DeviceGray',BitsPerComponent:1,Interpolate:false,
 });
 const name = page.node.newXObject('QR',context.register(stream));
 page.pushOperators(pushGraphicsState(),concatTransformationMatrix(35*MM,0,0,35*MM,10*MM,(148.5-81)*MM),drawObject(name),popGraphicsState());
}

async function printAssets(pdf,mono) {
 const asset = name => readFile(join(process.cwd(),'public/assets/vlampie-print/bron',name));
 pdf.registerFontkit(fontkit);
 const font = async name => pdf.embedFont(await asset(name+'-normal.woff'),{subset:true});
 const image = async name => mono ? pdf.embedJpg(await asset(name+'-mono.jpg')) : pdf.embedPng(await asset(name+'-color.png'));
 const [heading,bold,body,caps,number,logo,mascot] = await Promise.all([
  font('fraunces-latin-700'),font('dm-sans-latin-700'),font('dm-sans-latin-400'),
  font('montserrat-latin-700'),font('barlow-condensed-latin-700'),image('logo'),image('vlampie'),
 ]);
 const numbers = Array.from({length:76},(_,n) => ({
  label:bold.encodeText(String(n)),width:bold.widthOfTextAtSize(String(n),24),
 }));
 return {heading,bold,body,caps,number,logo,mascot,numbers};
}

export async function vlampieBookPdf(game,ids,{mode,layout,demo}) {
 const rounds = printRounds(game), books = printBooks(game,ids,demo);
 const pdf = await PDFDocument.create();
 const style = {
  ...printPalette(mode),...await printAssets(pdf,mode === 'mono'),
  title:game.title,rounds,proof:demo ? PROOF : null,
 };

 // Embed each logical page as a form once. Only tickets, codes, the QR and
 // the 96 original numbers vary between books. No extra physical sheets.
 const forms = [];
 for (let logical=1; logical<=8; logical++) {
  const page = pdf.addPage(QUARTER);
  drawBookPage(page,style,logical);
  forms[logical] = await pdf.embedPage(page);
  pdf.removePage(0);
 }
 for (const book of books) {
  for (const [side,order] of SIDES[layout].entries()) {
   const page = pdf.addPage([210*MM,297*MM]);
   for (const [slot,logical] of order.entries()) {
    // The backs already account for long-edge duplexing. Translate only.
    page.pushOperators(pushGraphicsState(),translate((slot%2)*QUARTER[0],slot<2 ? QUARTER[1] : 0));
    page.drawPage(forms[logical]);
    drawBookData(page,style,logical,book);
    if (logical === 2) drawQr(page,demo ? PROOF : `${game.origin}/spelen?spel=${game.id}&boek=${book.token}`);
    page.pushOperators(popGraphicsState());
   }
   if (side === 0) drawMarks(page,style,layout);
  }
 }
 pdf.setTitle(`Vlampie’s Oudejaarsbingo · ${layout === 'fold' ? 'Vouwboekje' : 'Nietboekje'} · ${mode === 'color' ? 'Kleur' : 'Zwart-wit'}${demo ? ' · '+PROOF : ''}`);
 pdf.setCreator('Vlampie Studio');
 pdf.setProducer('Vlampie A4 V3');
 return pdf.save();
}
