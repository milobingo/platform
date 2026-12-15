import {vlampieV22Profile} from './vlampie-v5-minigames.js';
const uuid=value=>typeof value==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value);
export function activeV5Announcement(game,target,now=Date.now()){
 if(!vlampieV22Profile(game)||!['program','players'].includes(target))return null;
 const entry=[...(game.v5Operations?.announcements||[])].reverse().find(item=>item.gameId===game.id&&item.status==='active'&&item.moderation==='approved'&&['both',target].includes(item.target)&&uuid(item.id)&&uuid(item.messageId)&&typeof item.name==='string'&&item.name.length<=40&&typeof item.text==='string'&&[...item.text].length<=500&&item.text.trim()&&Number.isSafeInteger(item.at)&&Number.isSafeInteger(item.expiresAt)&&item.at<=now&&item.expiresAt>now&&item.expiresAt-item.at<=120000);
 return entry?{id:entry.id,name:entry.name,text:entry.text,expiresAt:entry.expiresAt,target:entry.target}:null;
}
export function stopV5MessageAnnouncements(game,messageId,now=Date.now()){
 let stopped=false;for(const entry of game.v5Operations?.announcements||[])if(entry.messageId===messageId&&entry.status==='active'){entry.status='stopped';entry.stoppedAt=now;entry.reason='message-removed';stopped=true;}return stopped;
}
