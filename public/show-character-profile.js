// Show-specific editorial context. Technical voice settings stay owner-scoped.
const limits=Object.freeze({persona:4000,knowledge:5000,conversationStyle:2000,examples:3000});
export function normalizePresenterProfile(value){
 if(!value||typeof value!=='object'||Array.isArray(value)||value.version!==1||value.characterId!=='vlampie'||typeof value.source!=='string'||value.source.length>200||!value.source.trim()||Object.keys(value).some(key=>!['version','characterId','source','fields'].includes(key)))throw Error('Kies een geldig showgebonden personageprofiel.');
 if(!value.fields||typeof value.fields!=='object'||Array.isArray(value.fields)||!Object.keys(value.fields).length||Object.keys(value.fields).some(key=>!Object.hasOwn(limits,key)))throw Error('Wijzig hier alleen de redactionele personagevelden.');
 const fields={};
 for(const [key,text]of Object.entries(value.fields)){
  if(typeof text!=='string'||!text.trim()||text.length>limits[key])throw Error('Controleer het showgebonden personageveld '+key+'.');
  fields[key]=text.trim();
 }
 return {version:1,characterId:'vlampie',source:value.source.trim(),fields};
}
export function presenterForShow(presenter,game){
 if(!presenter||presenter.id!=='vlampie'||game?.brandId!=='vlampie'||game.plan?.leadId!=='vlampie'||!game.plan.presenterProfile)return presenter;
 const profile=normalizePresenterProfile(game.plan.presenterProfile);
 return {...presenter,...profile.fields};
}
