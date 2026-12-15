import {assertVlampieV5ProfileAccess} from './vlampie-v5-fixture.js';
import {normalizeV5RundownMedia} from './plan-model.js';

const problem=(message,status=400,code='rundown_media')=>Object.assign(Error(message),{status,code});
const kinds=Object.freeze({'image/png':'image','image/jpeg':'image','image/webp':'image','audio/wav':'audio','audio/mpeg':'audio','audio/ogg':'audio','video/mp4':'video','video/webm':'video'});

export function assertV5RundownMediaScope(env,game,plan,identity){
 if(!Array.isArray(plan?.blocks)||!plan.blocks.some(block=>block?.v5Media!==undefined))return;
 assertVlampieV5ProfileAccess(env,game,identity);
 if(identity.admin!==true||identity.user!==game.ownerId)throw problem('Dit mediablok hoort niet bij deze regie.',404,'not_found');
}

// Draft preparation reads the same immutable private assets as the existing
// media queue. It never uploads, queues, plays or creates an audio owner.
export async function assertV5RundownMediaAssets(env,game,plan,identity){
 const blocks=plan.blocks.filter(block=>block.v5Media!==undefined);if(!blocks.length)return;
 assertV5RundownMediaScope(env,game,plan,identity);
 if(identity.admin!==true||identity.user!==game.ownerId||plan.leadId!=='vlampie')throw problem('Dit mediablok hoort niet bij deze regie.',404,'not_found');
 if(game.vlampieV5Media?.version!==1||!Array.isArray(game.vlampieV5Media.assets))throw problem('Upload eerst het mediabestand voor deze show.',400,'rundown_media_asset');
 if(!env.SETTINGS?.head&&!env.SETTINGS?.get)throw problem('De private mediaopslag is niet beschikbaar. De invoer blijft behouden.',503,'media_storage');
 const checked=new Set();
 for(const block of blocks){
  let media;try{media=normalizeV5RundownMedia(block.v5Media);}catch(error){throw problem(error.message);}
  if(block.type!=='story'||block.text!==''||block.hold!==0)throw problem('Gebruik voor media een apart verhaalmoment zonder gesproken tekst.');
  if(checked.has(media.assetId))continue;checked.add(media.assetId);
  const asset=game.vlampieV5Media.assets.find(item=>item.id===media.assetId);
  if(!asset||!Object.hasOwn(kinds,asset.mime)||asset.kind!==kinds[asset.mime]||!Number.isSafeInteger(asset.size)||asset.size<12||asset.size>(asset.kind==='image'?5:24)*1024*1024)throw problem('Dit mediabestand hoort niet bij deze show. Upload of kies het hier opnieuw.',400,'rundown_media_asset');
  const key=`vlampie-v5/media/${encodeURIComponent(game.ownerId)}/${game.id}/${asset.id}`,object=env.SETTINGS.head?await env.SETTINGS.head(key):await env.SETTINGS.get(key);
  if(!object||object.size!==asset.size||object.httpMetadata?.contentType!==asset.mime||object.customMetadata?.sha256!==asset.id)throw problem('Het opgeslagen mediabestand kon niet worden gecontroleerd. Upload het bestand opnieuw.',409,'rundown_media_asset');
 }
}
