import {BingoError,assertShowNotCancelled,assertBookAccountLimit,assertBookAssignmentCallSafe,checkAccount} from './bingo-model.js';
import {assertOrderBookIntegrity,assignOrderBook} from './bingo-order-model.js';
import {birthAge} from './player-identity.js';
import {assignedBookProfile,bookPhysicallyValid,bookValidForAccount,familyBookRevision,bookLinkingOpen} from './book-eligibility.js';
export const familyBooksWizardEnabled=(env,game)=>typeof game?.familyBookSettings?.wizardEnabled==='boolean'?game.familyBookSettings.wizardEnabled:env?.FAMILY_BOOKS_WIZARD_ENABLED===true||env?.FAMILY_BOOKS_WIZARD_ENABLED==='1'||env?.FAMILY_BOOKS_WIZARD_ENABLED==='true';
export function assertFamilyBooksOpen(game){
 assertShowNotCancelled(game);
 if(!bookLinkingOpen(game))throw new BingoError('Boekjes koppelen is voor deze show gesloten. Vraag de organisatie om hulp.',409,'book_registration_closed');
}
function codeBook(game,body){
 if(body.token!==undefined&&body.code!==undefined)throw new BingoError('Gebruik één QR-code of handcode.',400,'book_code');
 if(body.token!==undefined){if(typeof body.token!=='string'||body.token.length>150)return null;return game.books.find(book=>book.token===body.token)||null;}
 if(typeof body.code!=='string'||body.code.length>50)return null;
 const code=body.code.toUpperCase().replace(/[^A-Z0-9]/g,'');return code?game.books.find(book=>book.code===code)||null:null;
}
export function registerFamilyBook(game,family,accountId,body,now=Date.now()){
 assertFamilyBooksOpen(game);checkAccount(family,game,now);
 // Resolve a valid code before applying the invalid-attempt limit. A real
 // booklet remains usable after typing mistakes, including on another device.
 const book=codeBook(game,body);
 if(!book){
  family.codeAttempts=family.codeAttempts?.until>now?family.codeAttempts:{count:0,until:now+600000};
  if(family.codeAttempts.count>=10)return {error:{message:'Te veel onjuiste codes. Probeer over tien minuten opnieuw of scan een geldige QR-code.',status:429,code:'book_code_limit'}};
  family.codeAttempts.count++;
  return {error:{message:'Deze code hoort niet bij deze show. Controleer het boekje en probeer opnieuw.',status:400,code:'book_code_invalid'}};
 }
 if(book.accountId&&book.accountId!==accountId)throw new BingoError('Dit boekje is al aan een ander gezin gekoppeld. Vraag de organisatie om hulp.',409,'book_owned');
 if(book.revokedAt)throw new BingoError('Dit boekje is ingetrokken. Vraag de organisatie om hulp.',409,'book_revoked');
 assertOrderBookIntegrity(game,book);
 if(!bookPhysicallyValid(game,book))throw new BingoError('Dit boekje is niet geldig toegelaten. Vraag de organisatie om hulp.',409,'book_not_admitted');
 if(book.accountId===accountId){family.codeAttempts={count:0,until:now+600000};return {book:{id:book.id,ticket:book.ticket},added:false};}
 if(book.profileId)throw new BingoError('De bestaande toewijzing van dit boekje moet door de organisatie worden gecontroleerd.',409,'book_assignment_invalid');
 assertBookAccountLimit(game,accountId,book.id);
 book.accountId=accountId;
 // A scan only establishes ownership. It never grants personal participation,
 // call permission, sound checks or a player identity.
 family.codeAttempts={count:0,until:now+600000};
 return {book:{id:book.id,ticket:book.ticket},added:true};
}
export function assignFamilyBooks(game,family,accountId,body,now=Date.now()){
 assertFamilyBooksOpen(game);checkAccount(family,game,now);
 if(!Array.isArray(body.bookIds)||body.bookIds.length<1||body.bookIds.length>150||body.bookIds.some(id=>typeof id!=='string')||new Set(body.bookIds).size!==body.bookIds.length)throw new BingoError('Kies één tot en met 150 verschillende eigen boekjes.',400,'book_selection');
 if(!Number.isSafeInteger(body.expectedRevision)||body.expectedRevision!==familyBookRevision(game,accountId))throw new BingoError('De verdeling is op een ander apparaat gewijzigd. Bekijk de actuele boekjes en bevestig opnieuw.',409,'book_assignment_conflict');
 const profile=assignedBookProfile({accountId,profileId:body.profileId},family);
 if(!profile)throw new BingoError('Kies een actieve speler uit jouw eigen gezin.',403,'profile_forbidden');
 const books=body.bookIds.map(id=>game.books.find(book=>book.id===id));
 for(const book of books){
  if(!bookValidForAccount(game,book,accountId))throw new BingoError('Een gekozen boekje hoort niet bij jouw gezin of is niet meer geldig. Er is niets veranderd.',403,'book_forbidden');
  assertOrderBookIntegrity(game,book,{accountId});
 }
 const changed=books.filter(book=>book.profileId!==profile.id),switched=changed.filter(book=>book.profileId).length;
 if(switched&&game.status!=='draft')throw new BingoError('Een gekoppeld boekje blijft tijdens de show bij dezelfde speler. Nieuwe boekjes kun je nog wel koppelen.',409,'book_assignment_closed');
 if(switched&&body.confirmReassignment!==true)throw new BingoError('Bevestig eerst dat deze boekjes naar een andere speler gaan. Bestaande beltoestemming blijft bij de oorspronkelijke speler.',409,'book_reassignment_confirmation');
 for(const book of changed)assertBookAssignmentCallSafe(game,book,accountId,profile.id);
 const age=profile.dateOfBirth?birthAge(profile.dateOfBirth):profile.age;
 for(const book of books){
  if(changed.includes(book)&&!assignedBookProfile(book,family)&&book.issueStatus==='paid-ready'&&book.orderId){const order=game.orders.find(order=>order.id===book.orderId);assignOrderBook(game,family,order,{bookId:book.id,profileId:profile.id,confirmReassignment:body.confirmReassignment,expectedRevision:body.expectedRevision},now);}
  else Object.assign(book,{profileId:profile.id,name:profile.name,age});
 }
 if(changed.length){game.events.push({type:'family-books-assigned',accountId,bookIds:changed.map(book=>book.id),profileId:profile.id,assigned:changed.length,switched,at:now});}
 return {assigned:changed.length,switched};
}
