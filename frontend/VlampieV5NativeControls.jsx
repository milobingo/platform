import {preview as rehearsalServices} from './studio-environment.js';
import React from 'react';
import {Button} from './components.jsx';

const entries=value=>Array.isArray(value)?value.map(item=>typeof item==='string'?{id:item,label:item}:item).filter(item=>item&&typeof item.id==='string'):[];
const looks=[['camera','Camera'],['machine','Bingomolen'],['desk','Desk'],['audience','Publiek']];

/** Sends only deliberate commands through the existing producer-bound studio API. */
export default function VlampieV5NativeControls({capabilities,disabled,command}){
 const functions=entries(capabilities.functions),has=type=>functions.some(item=>item.id===type),actor=entries(capabilities.actors).some(item=>item.id==='vlampie'),expressions=entries(capabilities.expressions),effects=entries(capabilities.effects),scenes=entries(capabilities.scenes);
 const blocked=type=>disabled||!has(type);
 return <section className="v5-panel v5-native-controls" aria-label="Native presentatiecues"><header><h2>Blik, expressie & presentatiecues</h2><span>{rehearsalServices?'Lokale demonstratie':'Werkelijke buildcatalogus'} · bewust GO</span></header><div className="v5-native-control-grid">
  <fieldset disabled={disabled||!actor}><legend>Vlampies blik</legend><div className="v5-inline">{looks.map(([target,label])=><Button key={target} disabled={blocked('actor.look')} onClick={()=>command('actor.look',{actor:'vlampie',target})}>Blik naar {label.toLocaleLowerCase('nl-NL')}</Button>)}</div><small>De huidige V22-rig kent camera, molen, desk en publiek. Een gastacteur wordt niet verondersteld.</small></fieldset>
  <fieldset disabled={disabled||!actor}><legend>Expressie</legend>{expressions.length?<div className="v5-inline">{expressions.map(item=><Button key={item.id} disabled={blocked('actor.expression')} onClick={()=>command('actor.expression',{actor:'vlampie',expression:item.id})}>{item.label||item.id}</Button>)}</div>:<p className="v5-empty">Deze build heeft geen afzonderlijke expressies gemeld. De bestaande scènegebonden reactie blijft leidend.</p>}</fieldset>
  <fieldset disabled={disabled}><legend>Eenmalig studio-effect</legend>{effects.length?<div className="v5-inline">{effects.map(item=><Button key={item.id} disabled={blocked('effect.play')} onClick={()=>command('effect.play',{effect:item.id})}>GO {item.label||item.id}</Button>)}</div>:<p className="v5-empty">Geen native effecten door deze build gemeld.</p>}<small>Herladen of herstellen herhaalt geen effect. Pauze en spelblokkades blijven leidend.</small></fieldset>
  <fieldset disabled={disabled}><legend>Presentatiescène</legend>{scenes.length?<div className="v5-inline">{scenes.map(item=><Button key={item.id} disabled={blocked('scene.cue')} onClick={()=>command('scene.cue',{cue:item.id})}>Scène {item.label||item.id}</Button>)}</div>:<p className="v5-empty">Geen losse presentatiescènes door deze build gemeld.</p>}<small>Een scène verandert geen spelronde of uitslag. Ballen, kaartcontrole en winnaars volgen uitsluitend de officiële serverstand.</small></fieldset>
 </div><p className="v5-capability-note">Ontvangst en native toepassing zijn afzonderlijke bevestigingen. Een studioactie bewijst geen OBS-beeld of tv-ontvangst.</p></section>;
}
