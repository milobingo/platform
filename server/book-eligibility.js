// Pure read-time checks shared by digital participation and service reminders.
// These checks never repair, revoke or rewrite an issued paper booklet.
const present=value=>typeof value==='string'&&value.length>0;
const inactive=value=>!!(value?.blocked||value?.deleted===true||value?.inactive===true||value?.disabledAt||value?.revokedAt||value?.deletedAt||value?.inactiveAt||value?.active===false||value?.status==='deleted'||value?.status==='inactive');
export function assignedBookProfile(book,family){
 if(!present(book?.accountId)||!present(book?.profileId)||!Array.isArray(family?.profiles))return null;
 return family.profiles.find(profile=>profile.id===book.profileId&&!inactive(profile))||null;
}
export function bookPhysicallyValid(game,book){
 if(!book||book.revokedAt)return false;
 const related=(game.orders||[]).filter(order=>book.orderId&&order.id===book.orderId||order.bookIds?.includes(book.id)||order.batchId&&order.batchId===book.batchId);
 if(related.some(order=>order.refund?.state))return false;
 if(!book.orderId)return book.admitted===true&&!related.length&&!(game.batches||[]).some(batch=>batch.id===book.batchId&&batch.requestId?.startsWith('order:'));
 const order=related.find(order=>order.id===book.orderId);
 const paid=order?.payment?.state==='verified'||!order?.payment&&order?.status==='fulfilled'&&!!(order.paymentVerifiedAt||order.approvedAt);
 return !!order&&paid&&order.status==='fulfilled'&&order.show?.id===game.id&&order.show?.brandId===(game.brandId||'vlampie')&&
  order.accountId===book.accountId&&Array.isArray(order.bookIds)&&order.bookIds.length===order.quantity&&new Set(order.bookIds).size===order.quantity&&order.bookIds.includes(book.id)&&
  ['assigned','paid-ready'].includes(book.issueStatus)&&(book.admitted===true||book.issueStatus==='paid-ready');
}
export function bookValidForAccount(game,book,accountId){
 return present(accountId)&&book?.accountId===accountId&&bookPhysicallyValid(game,book);
}
export function bookDigitallyEligible(game,book,family,accountId=book?.accountId){
 return bookValidForAccount(game,book,accountId)&&book.admitted===true&&!!assignedBookProfile(book,family)&&!inactive(family)&&
  !family.blockedGames?.[game.id]&&!game.blockedAccounts?.includes(accountId)&&!book.blocked&&!book.blockedForShow;
}
export function familyBookRevision(game,accountId){return game.bookAssignmentRevisions?.[accountId]||0;}
export const bookLinkingOpen=game=>!!game&&!game.cancellation&&!game.cancelledAt&&(game.status==='running'||game.status==='draft'&&!game.startedAt);
export function familyBookCapabilities(game,accountId,{enabled=false}={}){
 const open=bookLinkingOpen(game);
 return {version:1,wizardEnabled:enabled,canRegister:enabled&&open,canAssign:enabled&&open,canReassign:enabled&&open&&game.status==='draft',maxBooks:150,assignmentRevision:familyBookRevision(game,accountId)};
}
