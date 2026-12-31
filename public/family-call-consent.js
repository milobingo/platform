export function callConsentDecision(entry){
 if(!entry)return null;
 if(entry.callConsentChoice==='no'||entry.callStatus==='withdrawn')return 'no';
 if(entry.callConsentEnabled===true||entry.callConsentAt)return 'yes';
 return entry.callConsentChoice==='yes'?'yes':null;
}
export const activeConsentProfile=profile=>!!profile&&!profile.blocked&&!profile.deleted&&!profile.deletedAt&&!profile.disabledAt&&!profile.revokedAt&&!profile.inactive&&!profile.inactiveAt&&profile.active!==false&&!['deleted','inactive'].includes(profile.status);
