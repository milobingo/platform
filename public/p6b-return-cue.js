export const P6B_RETURN_WORDS=Object.freeze(['anker','duin','ster','boot','zee','schelp','vuurtoren','golf']);
export const p6bReturnText=(word,lastNumber)=>`Terug bij de show, controlewoord ${word}. Het laatste officiële nummer is ${lastNumber??'nog niet getrokken'}.`;
export const p6bReturnCandidates=()=>P6B_RETURN_WORDS.flatMap(word=>Array.from({length:76},(_,n)=>p6bReturnText(word,n||null)));
