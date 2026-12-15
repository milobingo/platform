import {platformIdentity} from './player-identity.js';
import {vlampieV5Configuration} from './vlampie-v5-policy.js';
import {assertVlampieV5ProfileAccess} from './vlampie-v5-fixture.js';
import {V5_MEDIA_BANK} from './vlampie-v5-bank-catalog.js';
const headers={'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'};
export async function handleVlampieV5Bank(request,env={}){
 try{
  const url=new URL(request.url),identity=platformIdentity(request,env),origin=request.headers.get('origin');
  if(!identity.user||!identity.admin)throw Object.assign(Error('Meld je aan als bevoegde regie.'),{status:403,code:'owner_only'});
  if(request.method!=='GET')throw Object.assign(Error('Importeer via de bestaande beveiligde media-upload.'),{status:405,code:'method'});
  if(request.headers.get('sec-fetch-site')==='cross-site'||origin&&origin!==url.origin)throw Object.assign(Error('Open de mediabank vanuit deze studio.'),{status:403,code:'origin'});
  const config=vlampieV5Configuration(env,url.searchParams.get('game'));if(!config||url.origin!==config.environment||url.searchParams.get('game')!==config.gameId)throw Object.assign(Error('Deze werkruimte bestaat niet.'),{status:404,code:'not_found'});
  if(!env.DB?.prepare)throw Object.assign(Error('De media-administratie is niet beschikbaar.'),{status:503,code:'storage'});
  const row=await env.DB.prepare('SELECT owner_id,document FROM bingo_games WHERE id = ?').bind(url.searchParams.get('game')).first();if(!row||row.owner_id!==identity.user)throw Object.assign(Error('Deze werkruimte bestaat niet.'),{status:404,code:'not_found'});const game=JSON.parse(row.document);assertVlampieV5ProfileAccess(env,game,identity);const assets=game.vlampieV5Media?.assets||[];
  return Response.json({version:1,gameId:game.id,source:'Meegeleverde Vlampie Studio V5-bank',profile:'duindorp-v22',readOnly:true,limitPerShow:50,importedCount:assets.length,total:V5_MEDIA_BANK.length,assets:V5_MEDIA_BANK.map(entry=>({...entry,imported:assets.some(asset=>asset.id===entry.sha256)}))},{headers});
 }catch(error){return Response.json({error:{code:error.code||'bank_unavailable',message:error.status?error.message:'De vaste mediabank kon niet worden gecontroleerd.'}},{status:error.status||503,headers});}
}
