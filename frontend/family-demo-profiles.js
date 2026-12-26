// The demo edits its own copy of the family. It never writes to the show or its booklets.
function reject(message){
 throw Object.assign(new Error(message),{status:409,code:'demo_invalid',simulated:true});
}

export function editDemoProfile({family,games},{operation='add',profileId,name,age}){
 const profiles=family.profiles;
 const profile=profiles.find(p=>p.id===profileId);
 if(operation!=='add'&&!profile)reject('Kies een speler uit je gezin.');
 if(operation==='delete'){
  if(profiles.length===1)reject('Laat minstens één speler in je gezin staan.');
  if([...games.values()].some(game=>game.books.some(b=>b.profileId===profileId&&!b.revokedAt)))reject('Aan deze speler is nog een boekje gekoppeld.');
  profiles.splice(profiles.indexOf(profile),1);
  if(family.accountProfileId===profileId)family.accountProfileId=profiles[0].id;
 }else{
  name=typeof name==='string'?name.trim():'';
  if(!name||name.length>40||/[<>\x00-\x1f]/.test(name))reject('Vul een voornaam of roepnaam van maximaal 40 tekens in.');
  if(!Number.isInteger(age)||age<0||age>120)reject('Vul de leeftijd in hele jaren in, van 0 tot en met 120.');
  if(operation==='add'){
   if(profiles.length>=30)reject('Je kunt maximaal 30 spelers toevoegen.');
   const player={id:'family-demo-profiel-'+crypto.randomUUID(),name,age};
   profiles.push(player);
   return player;
  }
  if(operation!=='update')reject('Kies een geldige spelersactie.');
  Object.assign(profile,{name,age});
 }
 const main=profiles.find(p=>p.id===family.accountProfileId);
 if(main)family.ownerName=main.name;
 return operation==='delete'?{id:profileId}:profile;
}

export function registerDemoFamily(state,players){
 if(!Array.isArray(players)||players.length<1||players.length>30)reject('Voeg minimaal één en maximaal 30 spelers toe.');
 const family=structuredClone(state.family);
 const submitted=players.map(({profileId,name,age})=>editDemoProfile({family,games:state.games},{operation:profileId?'update':'add',profileId,name,age}));
 const primary=family.profiles.find(p=>p.id===family.accountProfileId)||submitted[0];
 family.accountProfileId=primary.id;
 family.ownerName=primary.name;
 state.family=family;
}
