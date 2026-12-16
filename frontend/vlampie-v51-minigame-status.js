// A rehearsal capability is deliberately not promoted to approved/live support.
export function v51RehearsalMinigameLabel(profile,gameId){
 if(profile?.integrations?.calls?.profile!=='vlampie-v51-presenter-v1'||!profile.broadcastRehearsal||!profile.studio?.engine?.capabilities?.rehearsalMinigames?.some(item=>(typeof item==='string'?item:item.id)===gameId))return null;
 return 'Native repetitie-uitvoering gemeld · uitzendbewijs apart controleren';
}
