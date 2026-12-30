// Public identifiers, not credentials. Only the protected provisioner writes
// this marker. The root-owned runtime lease separately authorizes execution.
export const P6B_GAME='17234863-d8fd-4b38-95d4-2604c33ee600';
export const P6B_OWNER='8320a058-e9b6-4d8b-aa19-05ba856c1ecf';
export const P6B_MARKER='e3d2fa37-435e-4f61-b986-e7735f91d17e';
export const P6B_ORIGIN='https://milo-staging.dgwebservices.nl';
export const P6B_CONTRACT='2026-12-30.1';
export const P6B_ACCOUNTS=Object.freeze(['0c1e07bf-72f7-447d-b51b-0992986fc15c','1d0531c9-c8b8-415a-87f2-88571d6ad2e5']);
const plain=(id,type)=>[id,type,false,[]];
const patterns=['patroon-hoeken','patroon-boven-onder','patroon-vol'];
const layout=[plain('v31-aftellen','countdown'),plain('v31-intro','story'),plain('v31-welkom','welcome'),plain('v31-uitleg-bingo','explanation'),plain('v31-uitleg-prijzen','explanation')];
for(let n=1;n<=4;n++){
 if(n===4)layout.push(plain('v31-finaleverhaal','story'));
 layout.push(['p6b-round-'+n,'round',true,(n===4?[patterns[2]]:patterns).map((pattern,i)=>['p6b-goal-'+n+'-'+i,pattern,n===4?'prijs-hoofdprijs':'prijs-verrassing'])],plain('v31-bel-winnaar-'+n,'call'));
 if(n<4)layout.push(plain('v31-tussenverhaal-'+n,'story'),plain('v31-bel-loting-'+n,'call'),plain('v31-loting-'+n,'call'));
}
layout.push(plain('v31-eindshow','story'),plain('v31-outro','finale'));
const planBinding=JSON.stringify(layout);
export function isP6BFixture(game){
 const f=game?.technicalFixture,p=f?.p6b,v=game?.vlampieV5,blocks=game?.plan?.blocks;
 if(game?.id!==P6B_GAME||game.ownerId!==P6B_OWNER||game.origin!==P6B_ORIGIN||game.brandId!=='vlampie'||game.testOnly!==true||game.repetitie||game.plan?.leadId!=='vlampie'||!Array.isArray(blocks))return false;
 if(f?.tag!=='vlampie-v5-rehearsal-v1'||f.broadcastTag!=='vlampie-v5-private-broadcast-v1'||f.hidden!==true||f.gameId!==P6B_GAME||f.ownerId!==P6B_OWNER||f.marker!==P6B_MARKER||f.v51||f.broadcastReadyVersion||f.capabilities)return false;
 if(!p||Object.keys(p).sort().join(',')!=='contractVersion,nativeTimeline,preparedAudioOnly,runId,version'||p.version!==1||p.contractVersion!==P6B_CONTRACT||p.runId!=='P6B-WIN-20261230-103043Z'||p.nativeTimeline!==true||p.preparedAudioOnly!==true)return false;
 if(v?.version!==1||v.profile!=='duindorp-v22'||v.rehearsal!==true||v.gameId!==P6B_GAME||v.ownerId!==P6B_OWNER||!Array.isArray(game.rehearsalAccounts)||game.rehearsalAccounts.length!==2||!game.rehearsalAccounts.every((id,i)=>id===P6B_ACCOUNTS[i]))return false;
 if(JSON.stringify(blocks.map(b=>[b.id,b.type,b.newBoard===true,(b.goals||[]).map(g=>[g.id,g.patternId,g.prizeId])]))!==planBinding)return false;
 const cells=[[0,4,20,24],[0,1,2,3,4,20,21,22,23,24],Array.from({length:25},(_,i)=>i)];
 return patterns.every((id,i)=>{const matches=game.plan.patterns?.filter(p=>p.id===id)||[],p=matches[0];return matches.length===1&&p.variant==='fixed'&&p.freeCenter===true&&JSON.stringify(p.cells)===JSON.stringify(cells[i]);})&&JSON.stringify(game.plan.prizes?.map(p=>p.id))===JSON.stringify(['prijs-verrassing','prijs-hoofdprijs','v31-prijs-loting-1','v31-prijs-loting-2','v31-prijs-loting-3']);
}
