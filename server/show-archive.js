import {v5OperationsDocument,v5OperationsProblem} from './vlampie-v5-operations-model.js';

// All studio generations share the same reversible archive marker. An archive
// changes discoverability, never the identity or ownership of existing books.
export function showArchiveMetadata(game){
 const document=v5OperationsDocument(game);
 return {archivedAt:document.archive?.at||null,archiveRevision:document.revision};
}

export function showVisibleToFamily(game,accountId){
 return !showArchiveMetadata(game).archivedAt||game.books.some(book=>book.accountId===accountId)||(game.orders||[]).some(order=>order.accountId===accountId);
}

export async function inactiveArchiveOutput(db,ownerId,game){
 if(game.status!=='finished')return null;
 const row=await db.prepare('SELECT revision,document FROM studio_outputs WHERE owner_id = ?').bind(ownerId).first(),producer=row&&JSON.parse(row.document).producer;
 if(producer?.gameId===game.id&&producer.until>Date.now())throw v5OperationsProblem('Deze afgeronde show heeft nog een actieve uitzendverbinding. Sluit de regieverbinding of wacht tot die is verlopen en probeer opnieuw.','archive_active');
 // The store binds this version atomically to the archive write. A completed
 // result checkpoint may remain, but a newly claimed output must be rechecked.
 return row?{ownerId,revision:row.revision}:null;
}
