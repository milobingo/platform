// A late GET may not undo a newer acknowledged write or moderation cursor.
export function acceptV5PanelView(previous,document,gameId,sequence=0){
 if(!document||document.gameId!==gameId||!Number.isSafeInteger(document.revision)||document.revision<0)return false;
 if(!previous)return true;
 const old=previous.document;if(document.revision<old.revision)return false;
 if(Number.isSafeInteger(old.chatCursor)&&(!Number.isSafeInteger(document.chatCursor)||document.chatCursor<old.chatCursor))return false;
 const same=document.revision===old.revision&&document.chatCursor===old.chatCursor;
 return !same||sequence>=previous.sequence;
}
