import {BingoError,resolveBookPrint} from './bingo-model.js';
import {assertOrderBookIntegrity} from './bingo-order-model.js';
import {bookPdf,printVersion} from './bingo-pdf.js';
import {rulesContract} from './game-rules.js';
import {digest} from './player-identity.js';
import {brandId,showBrand} from './show-brands.js';

export function generationPrintOptions(game,body,params){
 const fields=['requestId','regieId','count','printMode','printLayout','printFormat'];
 if(params.size||Object.keys(body).some(key=>!fields.includes(key)))throw new BingoError('Onbekende instelling. Kies de uitvoering en bindwijze in Boekjes genereren.');
 // Validate retries too. The store can return an earlier batch without invoking generateBooks.
 return resolveBookPrint(game,{mode:body.printMode,layout:body.printLayout,format:body.printFormat});
}

function downloadPrintOptions(game,params,batch,order){
 for(const [key,value] of params){
  if(!['mode','layout','format','player'].includes(key)||key==='player'&&value!=='1')throw new BingoError('Onbekende instelling voor het downloaden van boekjes.');
  if(params.getAll(key).length!==1)throw new BingoError('Geef elke afdrukinstelling maar één keer op.');
 }
 const {mode,layout,format}=Object.fromEntries(params);
 // Very old orders defaulted to color. Manual batches without metadata were mono.
 return resolveBookPrint(game,{mode,layout,format},batch?.print??(order?{mode:'color'}:{}));
}

async function printFingerprint(game,books){
 // A draft's patterns and titles can still change before a publication exists.
 // Hash only printable values, never expose QR contents in storage paths.
 let contract;
 try{contract=rulesContract(game);}
 catch{throw new BingoError('De spelregels zijn onvolledig. Controleer alle rondes en patronen.',409,'print_rules');}
 return digest(JSON.stringify([game.rulesPublication?.version,game.rulesPublication?.contract?.rounds,contract,game.title,game.origin,game.date,
  books.map(({id,ticket,code,token,cards})=>[id,ticket,code,token,cards])]));
}

// The caller checks access to the game and the requested batch, order or book.
// Recheck the whole set against the current payment and revocation state before
// touching storage, including when a previous download populated the cache.
export async function downloadBookPdf({game,bookIds,batch,fileId,order,accountId,params,env}){
 const selected=new Set(Array.isArray(bookIds)?bookIds:[]);
 if(!selected.size||selected.size>150||selected.size!==bookIds.length)throw new BingoError('Een PDF moet 1 tot en met 150 verschillende boekjes bevatten.',409);
 const byId=new Map();
 for(const book of game.books){
  if(!selected.has(book.id))continue;
  if(byId.has(book.id))throw new BingoError('Een boekje komt dubbel voor in deze show. Vraag de organisatie om controle.',409);
  byId.set(book.id,book);
 }
 const books=bookIds.map(id=>{
  const book=byId.get(id);
  if(batch&&book?.batchId&&book.batchId!==batch.id)throw new BingoError('Een boekje hoort bij een andere printbatch. Vraag de organisatie om controle.',409);
  if(order&&book?.orderId!==order.id)throw new BingoError('De boekjes van deze bestelling moeten door de organisatie worden gecontroleerd.',409);
  return assertOrderBookIntegrity(game,book,{accountId:accountId??book?.accountId,download:true});
 });
 const options=downloadPrintOptions(game,params,batch,order),{mode,layout,format}=options;
 const version=printVersion(game,options),appearance=layout||format.toUpperCase();
 const fingerprint=await printFingerprint(game,books);
 const prefix=order?'bingo-orders':'bingo-pdfs';
 const file=order?`${order.id}/${await digest(bookIds.join(':'))}`:fileId;
 const key=`${prefix}/${version}/${brandId(game)}/${appearance}/${mode}/${game.id}/${file}/${fingerprint}`;
 const label=layout?(layout==='fold'?'A4-Vouwboekje':'A4-Nietboekje'):appearance;
 const name=order?`Bingobladen-${order.number}`:showBrand(game).name.replace(/ /g,'-');
 const count=order?'':`-${bookIds.length}-${bookIds.length===1?'boekje':'boekjes'}`;
 const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Content-Type':'application/pdf',
  'Content-Disposition':`attachment; filename="${name}-${label}-${mode==='color'?'kleur':'zwart-wit'}${count}.pdf"`};
 const cached=await env.SETTINGS?.get(key);
 if(cached)return new Response(cached.body,{headers});
 const bytes=await bookPdf(game,bookIds,options);
 await env.SETTINGS?.put(key,bytes,{httpMetadata:{contentType:'application/pdf'}});
 return new Response(bytes,{headers});
}
