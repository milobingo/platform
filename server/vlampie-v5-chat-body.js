// Only the protected V5 chat uses this internal storage document. The leading
// control character is removed by the public chat-text sanitizer, so a family
// cannot submit a document or choose its own moderation status.
const PREFIX='\u001eVLAMPIE-V5-CHAT:1:';
const statuses=['pending','approved','rejected'];
export function encodeV5ChatBody(text,moderation,{submitted=moderation==='pending'?'pending':'approved'}={}){
 if(typeof text!=='string'||[...text].length>500||!statuses.includes(moderation)||!['pending','approved'].includes(submitted))throw Error('Ongeldig intern chatbericht.');
 return PREFIX+JSON.stringify({v:1,text:moderation==='rejected'?'':text,moderation,submitted});
}
export function decodeV5ChatBody(body){
 if(typeof body!=='string')return {text:'',moderation:'rejected',valid:false};
 if(!body.startsWith(PREFIX))return {text:body,moderation:'approved',submitted:'approved',valid:true,legacy:true};
 let value;try{value=JSON.parse(body.slice(PREFIX.length));}catch{}
 if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).length!==4||Object.keys(value).some(key=>!['v','text','moderation','submitted'].includes(key))||value.v!==1||typeof value.text!=='string'||[...value.text].length>500||!statuses.includes(value.moderation)||!['pending','approved'].includes(value.submitted))return {text:'',moderation:'rejected',valid:false};
 return {text:value.moderation==='rejected'?'':value.text,moderation:value.moderation,submitted:value.submitted,valid:true};
}
export function projectV5ChatMessage(message){
 const decoded=decodeV5ChatBody(message.text);
 return {...message,text:message.deleted?'':decoded.text,deleted:!!message.deleted||decoded.moderation==='rejected',moderationState:decoded.moderation};
}
