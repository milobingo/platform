// Render-only, explicitly addressed messages. Never executes cues or audio.
export function safeV5Announcement(value,target,now=Date.now()){
 if(!value||typeof value.id!=='string'||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value.id)||!['program','players','both'].includes(value.target)||!['program','players'].includes(target)||!['both',target].includes(value.target)||typeof value.text!=='string'||!value.text.trim()||[...value.text].length>500||typeof value.name!=='string'||value.name.length>80||!Number.isFinite(value.expiresAt)||value.expiresAt<=now||value.expiresAt>now+121000)return null;
 return {id:value.id,name:value.name,text:value.text,expiresAt:value.expiresAt};
}
export function renderV5Announcement(document,previous,value,now){
 const safe=safeV5Announcement(value,'program',now);if(!safe){previous?.remove();return null;}
 if(previous?.dataset?.announcement===JSON.stringify(safe))return previous;
 previous?.remove();const element=document.createElement('aside');element.dataset.announcement=JSON.stringify(safe);element.dataset.vlampieAnnouncement='true';element.setAttribute('role','status');element.style.cssText='position:fixed;left:8%;right:8%;bottom:8%;z-index:25;padding:22px 30px;background:rgba(32,16,47,.95);border:2px solid #e6bd69;border-radius:20px;color:#fff4d8;font:600 clamp(20px,3vw,42px)/1.3 sans-serif;pointer-events:none;white-space:pre-wrap;overflow-wrap:anywhere;box-shadow:0 12px 40px #0008';
 const title=document.createElement('small');title.textContent=safe.name||'Bericht van de regie';title.style.cssText='display:block;color:#e6bd69;font-size:.55em;margin-bottom:8px';const text=document.createElement('div');text.textContent=safe.text;element.append(title,text);document.body.append(element);return element;
}
