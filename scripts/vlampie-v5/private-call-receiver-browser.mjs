import {ProgramBroadcastController} from '../../frontend/program-broadcast-player.js';
import {installPrivateCallBrowser} from './private-call-browser.mjs';

/** Ordinary programme receiver. Credentials are already issued by the normal
 * server route; this document cannot create a token, publish, or claim control. */
window.startPrivateCallReceiver=async config=>{
 if(window.privateCallReceiver)throw Error('Receiver already exists.');
 const receiver=new ProgramBroadcastController({request:async(gameId,action,{body}={})=>{
  if(gameId!==config.gameId||action!=='token'||!body||Object.keys(body).length||Date.now()>=config.expiresAt)throw Error('Scoped receiver token expired.');
  return config.viewer;
 }});
 window.privateCallReceiver=receiver;
 receiver.mount(document.querySelector('main'),{gameId:config.gameId,title:'Besloten technische ontvangst',config:{enabled:true,state:'live',hls:{available:false}}});
 installPrivateCallBrowser({gameId:config.gameId,generation:config.generation,fixtureMarker:config.fixtureMarker,role:'receiver'});
};
