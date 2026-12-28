import {familyBookRevision} from './book-eligibility.js';
import {BingoError,familyDefault,assertCancelledGameInvariant} from './bingo-model.js';
import {GAME_DOCUMENT_BYTES,assertGameMutationCapacity} from './game-capacity.js';
import {repairLegacyPlanBrand} from './show-brands.js';
import {syncProgramMediaClock} from './vlampie-v5-program-media.js';
import {vlampieV5MediaHold,holdVlampieV5Media} from './vlampie-v5-media-state.js';
// Interpret inherited stock copy once at the shared read boundary. GET performs
// no write; an authorized mutation persists the same repaired cue IDs/order.
const decode=row=>{if(!row)return null;const data=JSON.parse(row.document);if(data.brandId==='milo'&&Array.isArray(data.plan?.blocks)&&Array.isArray(data.books))data.plan=repairLegacyPlanBrand(data.plan,data);return {...row,data};};
const storageConflict=Symbol('bingoStorageConflict');
const conflict=()=>Object.assign(new BingoError('Het spel wordt tegelijk bijgewerkt. Probeer opnieuw.',409,'conflict'),{[storageConflict]:true});
const retryDelay=tries=>new Promise(resolve=>setTimeout(resolve,25+crypto.getRandomValues(new Uint32Array(1))[0]%Math.min(400,50*(tries+1))));
export class BingoStore{
 constructor(db){this.db=db;}
 async game(id){return decode(await this.db.prepare('SELECT * FROM bingo_games WHERE id = ?').bind(id).first());}
 async games(){return (await this.db.prepare('SELECT * FROM bingo_games ORDER BY updated_at DESC').all()).results.map(decode);}
 async family(id,email=''){
  await this.db.prepare('INSERT INTO bingo_families (account_id,revision,document) VALUES (?,1,?) ON CONFLICT(account_id) DO NOTHING').bind(id,JSON.stringify(familyDefault(email))).run();
  return decode(await this.db.prepare('SELECT * FROM bingo_families WHERE account_id = ?').bind(id).first());
 }
 async families(){return (await this.db.prepare('SELECT * FROM bingo_families').all()).results.map(decode);}
 serialize(data){const serialized=JSON.stringify(data);if(new TextEncoder().encode(serialized).length>GAME_DOCUMENT_BYTES)throw new BingoError('Deze wijziging past niet binnen de showcapaciteit. Maak een volgend spel voor nieuwe boekjes.',409,'game_capacity');return serialized;}
 async create(game){game.revision=1;await this.db.prepare('INSERT INTO bingo_games (id,owner_id,revision,document,updated_at) VALUES (?,?,1,?,?)').bind(game.id,game.ownerId,this.serialize(game),Date.now()).run();return game;}
 async editFamily(id,email,operation){for(let tries=0;tries<8;tries++){const row=await this.family(id,email),data=structuredClone(row.data),result=await operation(data);const saved=await this.db.prepare('UPDATE bingo_families SET revision = ?, document = ? WHERE account_id = ? AND revision = ? RETURNING revision').bind(row.revision+1,this.serialize(data),id,row.revision).first();if(saved)return {family:data,result};}throw new BingoError('Een andere wijziging loopt nog. Probeer opnieuw.',409,'conflict');}
 async mutate(id,options={},operation){
  if(options.requestId===undefined)options={...options,requestId:crypto.randomUUID()};
  // Only explicitly selected internal family actions use the native queue.
  // Other writers remain concurrent and every original CAS guard still runs.
  const run=async()=>{
   if(options.lockedFamilyState===true){
    if(!options.accountId||options.outputGuard||options.chatGuard||options.receiptClaim||typeof options.authorize!=='function'||typeof options.durableReplay!=='function'||typeof options.binding!=='string')throw new BingoError('Deze gezinsclaim mag geen uitvoer, chat of uitgifte wijzigen.',409,'family_guard');
    if(this.db.kind==='postgres'){
     if(typeof this.db.withGameFamilyGuard!=='function')throw new BingoError('De gezinsclaimtransactie is niet beschikbaar.',409,'family_guard');
     for(let tries=0;tries<8;tries++){
      try{return await this.db.withGameFamilyGuard(id,options.accountId,()=>this.#mutateCurrent(id,options,operation,1,false,true));}
      catch(error){if(!error?.[storageConflict]&&!['40001','40P01'].includes(error?.code))throw error;if(tries===7)throw conflict();await retryDelay(tries);}
     }
    }
   }
   if(!options.outputGuard||this.db.kind!=='postgres'||typeof this.db.withGameOutputGuard!=='function')return this.#mutateCurrent(id,options,operation);
   // Only the two locked game/output rows use READ COMMITTED. Chat predicates
   // keep the original SERIALIZABLE scope; family/issuance/payment paths may
   // never enter the opt-in, including a guard accidentally returning null.
   const lockedState=options.lockedOutputState===true&&!options.chatGuard;
   if(lockedState&&(options.accountId||options.receiptClaim))throw new BingoError('Deze uitvoermutatie mag geen deelnemers of uitgifte wijzigen.',409,'output_guard');
   // Keep the original eight-attempt budget. Every retry reacquires both rows
   // and rechecks authority and idempotence after waiting.
   for(let tries=0;tries<8;tries++){
    try{return await this.db.withGameOutputGuard(id,()=>this.#mutateCurrent(id,options,operation,1,lockedState),{lockedState});}
    catch(error){if(!error?.[storageConflict]&&!['40001','40P01'].includes(error?.code))throw error;if(tries===7)throw conflict();await retryDelay(tries);}
   }
  };
  if(options.serializeLocal===true&&this.db.kind==='postgres'&&typeof this.db.withGameMutation==='function')return this.db.withGameMutation(id,run);
  return run();
 }
 async #mutateCurrent(id,{accountId=null,email='',requestId=crypto.randomUUID(),binding=null,authorize=null,receiptClaim=null,durableReplay=null,outputGuard=null,chatGuard=null}={},operation,maxTries=8,lockedOutput=false,lockedFamily=false){
  for(let tries=0;tries<maxTries;tries++){
   const row=await this.game(id);if(!row)throw new BingoError('Dit spel bestaat niet.',404);
   // Authorization always precedes replay lookup, including an exact retry.
   if(authorize)await authorize(row.data);
   if(outputGuard){const version=await outputGuard(row.data);if(lockedOutput&&(!version||version.ownerId!==row.owner_id||!Number.isSafeInteger(version.revision)||version.revision<0))throw new BingoError('De uitvoerbinding kon niet worden gecontroleerd.',409,'output_guard');}
   if(chatGuard){
    if(chatGuard.gameId!==id||typeof chatGuard.id!=='string'||!/^[a-f0-9-]{36}$/.test(chatGuard.id)||typeof chatGuard.body!=='string'||chatGuard.body.length>20000)throw new BingoError('Deze berichtkoppeling kon niet worden gecontroleerd.',409,'chat_guard');
    const message=await this.db.prepare('SELECT body,deleted_at FROM bingo_chat_messages WHERE game_id = ? AND id = ?').bind(id,chatGuard.id).first();
    if(!message||message.deleted_at>0||message.body!==chatGuard.body)throw new BingoError('Het chatbericht is intussen gewijzigd of verwijderd. Kies opnieuw.',409,'chat_changed');
   }
   const familyRow=accountId?(lockedFamily?decode(await this.db.prepare('SELECT * FROM bingo_families WHERE account_id = ?').bind(accountId).first()):await this.family(accountId,email)):null,game=structuredClone(row.data),family=familyRow?structuredClone(familyRow.data):null;
   if(lockedFamily&&!familyRow)throw new BingoError('De actuele gezinsbinding ontbreekt.',409,'family_guard');
   const durable=durableReplay?await durableReplay(row.data):null;if(durable)return {game:row.data,family,result:structuredClone(durable.result),replayed:true};
   const receipt=binding!==null?(row.data.operationReceipts||[]).find(receipt=>receipt.id===requestId):null;
   if(receipt){if(receipt.binding!==binding)throw new BingoError('Dit verzoek is met andere invoer gebruikt. Bevestig opnieuw.',409,'request_conflict');return {game:row.data,family,result:structuredClone(receipt.result),replayed:true};}
   if(row.data.ops?.includes(requestId)){if(binding!==null)throw new BingoError('Dit verzoek kan niet veilig worden herhaald. Bevestig opnieuw.',409,'request_conflict');return {game:row.data,family,result:null,replayed:true};}
   // Recompute on every attempt, after waiting and fresh authorization/replay.
   // Callbacks must use this server time for deadlines, cooldowns and leases.
   const executionNow=Date.now(),result=await operation(game,family,executionNow);if(lockedOutput&&(game.id!==id||game.ownerId!==row.owner_id))throw new BingoError('De uitvoerbinding kon niet worden gewijzigd.',409,'output_guard');if(lockedOutput&&(game.books.length>row.data.books.length||JSON.stringify(game.orders||[])!==JSON.stringify(row.data.orders||[])))throw new BingoError('Deze uitvoermutatie mag geen deelnemers of uitgifte wijzigen.',409,'output_guard');if(lockedFamily&&(game.id!==id||game.ownerId!==row.owner_id||JSON.stringify(game.books)!==JSON.stringify(row.data.books)||JSON.stringify(game.orders||[])!==JSON.stringify(row.data.orders||[])||JSON.stringify(game.chat)!==JSON.stringify(row.data.chat)||['epoch','roundIndex','goalIndex','drawn','deck','lastCommit'].some(key=>JSON.stringify(game.state[key])!==JSON.stringify(row.data.state[key]))))throw new BingoError('Deze gezinsclaim mag geen boekjes, trekking of uitgifte wijzigen.',409,'family_guard');syncProgramMediaClock(row.data,game,executionNow);const outputVersion=outputGuard?await outputGuard(game):null;if(lockedOutput&&!outputVersion||outputVersion&&(!Number.isSafeInteger(outputVersion.revision)||outputVersion.revision<0||typeof outputVersion.ownerId!=='string'||outputVersion.ownerId!==game.ownerId))throw new BingoError('De uitvoerbinding kon niet worden gecontroleerd.',409,'output_guard');const mediaHold=vlampieV5MediaHold(game);if(mediaHold)holdVlampieV5Media(game,mediaHold,executionNow);assertCancelledGameInvariant(row.data,game);const payment=receiptClaim?receiptClaim(game,result):null;if(payment){if(!/^[a-f0-9]{64}$/.test(payment.receiptHash)||typeof payment.orderId!=='string'||!game.orders?.some(order=>order.id===payment.orderId))throw new BingoError('Het betaalbewijs kon niet veilig worden gekoppeld.',409,'payment_receipt_conflict');const used=await this.db.prepare('SELECT game_id,order_id FROM bingo_payment_receipts WHERE receipt_hash = ?').bind(payment.receiptHash).first();if(used&&(used.game_id!==id||used.order_id!==payment.orderId))throw new BingoError('Dit betaalbewijs kan niet voor deze bestelling worden gebruikt.',409,'payment_receipt_conflict');}if(binding!==null)game.operationReceipts=[...(game.operationReceipts||[]),{id:requestId,binding,result:structuredClone(result??null)}].slice(-250);const attempt=crypto.randomUUID();game.lastOp=attempt;game.revision=row.revision+1;game.ops=[...(game.ops||[]),requestId].slice(-250);
   // Registration, legacy corrections and order assignments share one family
   // allocation revision. A stale bulk confirmation can never overwrite a
   // change made through another device or another supported API.
   const beforeBooks=new Map(row.data.books.map(book=>[book.id,book])),changedAccounts=new Set();
   for(const book of game.books){const before=beforeBooks.get(book.id);if(JSON.stringify([before?.accountId,before?.profileId,before?.name,before?.age,before?.admitted,before?.revokedAt])!==JSON.stringify([book.accountId,book.profileId,book.name,book.age,book.admitted,book.revokedAt])){if(before?.accountId)changedAccounts.add(before.accountId);if(book.accountId)changedAccounts.add(book.accountId);}}
   if(changedAccounts.size){game.bookAssignmentRevisions={...(row.data.bookAssignmentRevisions||{})};for(const account of changedAccounts)game.bookAssignmentRevisions[account]=familyBookRevision(row.data,account)+1;}
   assertGameMutationCapacity(row.data,game);
   const priorOrderIds=new Set((row.data.orders||[]).map(order=>order.id)),newReferences=(game.orders||[]).filter(order=>!priorOrderIds.has(order.id)).map(order=>order.number).filter(value=>typeof value==='string');
   if(new Set(newReferences).size!==newReferences.length)throw new BingoError('De nieuwe bestelnummers zijn niet uniek. Probeer opnieuw.',409,'order_reference_conflict');
   // The predicate is part of the same SERIALIZABLE batch as the game/family
   // write. A concurrent creation in another show must retry its random code;
   // an application-level read before the write would not provide that guard.
   const referencePlaceholders=newReferences.map(()=>'?').join(','),orderValues=[...newReferences,...newReferences];
   const orderGuard=newReferences.length?` AND NOT EXISTS (SELECT 1 FROM bingo_games reference_game,json_each(COALESCE(json_extract(reference_game.document,'$.orders'),'[]')) reference_order WHERE json_extract(reference_order.value,'$.number') IN (${referencePlaceholders}) OR json_extract(reference_order.value,'$.reference') IN (${referencePlaceholders}))`:'';
   const revision=row.revision+1,receiptGuard=payment?' AND NOT EXISTS (SELECT 1 FROM bingo_payment_receipts WHERE receipt_hash = ? AND (game_id <> ? OR order_id <> ?))':'',receiptValues=payment?[payment.receiptHash,id,payment.orderId]:[],serialized=this.serialize(game),newBooks=game.books.slice(row.data.books.length),codes=newBooks.map(b=>b.code),codeValues=codes.length?[JSON.stringify(codes)]:[],codeGuard=codes.length?' AND NOT EXISTS (SELECT 1 FROM bingo_codes WHERE code IN (SELECT value FROM json_each(?)))':'',extra=codes.length?[this.db.prepare("INSERT INTO bingo_codes (code,game_id) SELECT value,? FROM json_each(?) WHERE EXISTS (SELECT 1 FROM bingo_games WHERE id = ? AND revision = ? AND json_extract(document,'$.lastOp') = ?)").bind(id,JSON.stringify(codes),id,revision,attempt)]:[];if(payment)extra.push(this.db.prepare("INSERT INTO bingo_payment_receipts (receipt_hash,game_id,order_id,created_at) SELECT ?,?,?,? WHERE EXISTS (SELECT 1 FROM bingo_games WHERE id = ? AND revision = ? AND json_extract(document,'$.lastOp') = ?) ON CONFLICT(receipt_hash) DO NOTHING").bind(payment.receiptHash,id,payment.orderId,Date.now(),id,revision,attempt),this.db.prepare('UPDATE bingo_games SET revision = revision WHERE id = ? AND revision = ? AND EXISTS (SELECT 1 FROM bingo_payment_receipts WHERE receipt_hash = ? AND game_id = ? AND order_id = ?) RETURNING revision').bind(id,revision,payment.receiptHash,id,payment.orderId));let saved;
   const chatPredicate=chatGuard?' AND EXISTS (SELECT 1 FROM bingo_chat_messages WHERE game_id = ? AND id = ? AND body = ? AND deleted_at = 0)':'',chatValues=chatGuard?[id,chatGuard.id,chatGuard.body]:[];
   if(chatGuard&&(familyRow||codes.length||payment||newReferences.length))throw new BingoError('Een mededeling mag geen deelnemers of uitgifte wijzigen.',409,'chat_guard');
   if(outputVersion){
    // Presentation control and the current output lease commit atomically.
    // This opt-in path never issues books, orders or private family changes.
    if(familyRow||codes.length||payment||newReferences.length)throw new BingoError('Deze uitvoermutatie mag geen deelnemers of uitgifte wijzigen.',409,'output_guard');
    const results=await this.db.batch([
     this.db.prepare('UPDATE bingo_games SET revision = ?,document = ?,updated_at = ? WHERE id = ? AND revision = ? AND EXISTS (SELECT 1 FROM studio_outputs WHERE owner_id = ? AND revision = ?)'+chatPredicate+' RETURNING revision').bind(revision,serialized,Date.now(),id,row.revision,outputVersion.ownerId,outputVersion.revision,...chatValues),
     this.db.prepare("UPDATE studio_outputs SET revision = revision WHERE owner_id = ? AND revision = ? AND EXISTS (SELECT 1 FROM bingo_games WHERE id = ? AND revision = ? AND json_extract(document,'$.lastOp') = ?) RETURNING revision").bind(outputVersion.ownerId,outputVersion.revision,id,revision,attempt),
    ]);saved=results[0]?.results?.length&&results[1]?.results?.length;
   }else if(familyRow){
    const results=await this.db.batch([
     this.db.prepare('UPDATE bingo_games SET revision = ?,document = ?,updated_at = ? WHERE id = ? AND revision = ? AND EXISTS (SELECT 1 FROM bingo_families WHERE account_id = ? AND revision = ?)'+codeGuard+receiptGuard+orderGuard+' RETURNING revision').bind(revision,serialized,Date.now(),id,row.revision,accountId,familyRow.revision,...codeValues,...receiptValues,...orderValues),
     this.db.prepare("UPDATE bingo_families SET revision = ?,document = ? WHERE account_id = ? AND revision = ? AND EXISTS (SELECT 1 FROM bingo_games WHERE id = ? AND revision = ? AND json_extract(document,'$.lastOp') = ?) RETURNING revision").bind(familyRow.revision+1,this.serialize(family),accountId,familyRow.revision,id,revision,attempt),
     ...extra,
    ]);saved=results[0]?.results?.length&&results[1]?.results?.length;
   }else if(codes.length||payment||newReferences.length){const results=await this.db.batch([this.db.prepare('UPDATE bingo_games SET revision = ?,document = ?,updated_at = ? WHERE id = ? AND revision = ?'+codeGuard+receiptGuard+orderGuard+' RETURNING revision').bind(revision,serialized,Date.now(),id,row.revision,...codeValues,...receiptValues,...orderValues),...extra]);saved=results[0]?.results?.length;}else saved=await this.db.prepare('UPDATE bingo_games SET revision = ?,document = ?,updated_at = ? WHERE id = ? AND revision = ?'+chatPredicate+' RETURNING revision').bind(revision,serialized,Date.now(),id,row.revision,...chatValues).first();
   if(saved)return {game,family,result};if(tries+1<maxTries)await retryDelay(tries);
  }throw conflict();
 }
}
