import {makeV5Fixture} from '../vlampie-v5/staging-fixture.mjs';
import {maakOudejaarsplan} from '../../server/oudejaarsplan.js';
import {lotingPrijzen} from '../../frontend/oudejaarsprijzen.js';
import {normalizeBingoPlan} from '../../server/bingo-model.js';
import {publishGameRules} from '../../server/game-rules.js';
import {P6B_GAME,P6B_OWNER,P6B_MARKER,P6B_ACCOUNTS,P6B_CONTRACT,isP6BFixture} from '../../server/vlampie-p6b-fixture.js';

// Administration-only factory, never an HTTP endpoint. Creates draft data;
// every ball, claim, result, cue receipt and start still uses its real route.
export function makeP6BFixture(manifest,now=Date.now()){
 if(manifest.gameId!==P6B_GAME||manifest.marker!==P6B_MARKER||manifest.accounts?.[0]?.id!==P6B_OWNER||!P6B_ACCOUNTS.every((id,i)=>manifest.accounts[i+1]?.id===id))throw Error('P6B fixture binding refused');
 const fixture=makeV5Fixture(manifest,now),{game,families}=fixture;
 game.title='P6B · Besloten fictieve Oudejaarsgenerale';
 game.date='2026-12-31T10:00:00.000Z';game.timeZone='Europe/Amsterdam';
 game.plan=normalizeBingoPlan(lotingPrijzen(maakOudejaarsplan(game.plan)),game);
 for(const [i,round]of game.plan.blocks.filter(b=>b.type==='round').entries()){
  round.id='p6b-round-'+(i+1);for(const [j,goal]of round.goals.entries())goal.id='p6b-goal-'+(i+1)+'-'+j;
 }
 game.technicalFixture.broadcastTag='vlampie-v5-private-broadcast-v1';
 game.technicalFixture.p6b={version:1,contractVersion:P6B_CONTRACT,runId:'P6B-WIN-20261230-103043Z',nativeTimeline:true,preparedAudioOnly:true};
 for(const [i,prize]of game.plan.prizes.entries())Object.assign(prize,{title:'Testprijs '+(i+1),description:'Fictieve prijs zonder waarde',image:''});
 for(const block of game.plan.blocks){if(block.text)block.text='Neutrale testcue '+block.id+'.';if(block.dialogue)block.dialogue=[];}
 for(const cue of game.plan.manualCues||[])if(cue.text)cue.text='Neutrale handmatige testcue.';
 game.plan.prizeSpeeches=[];
 game.production={...(game.production||{}),calls:{...(game.production?.calls||{}),enabled:true}};
 game.settings.mode='manual';game.settings.claimSeconds=30;
 // Published fictional cards with a controlled tie between different families.
 // This never seeds drawn balls, a winning claim or an official result.
 game.books[2].cards=structuredClone(game.books[0].cards);
 for(const entry of families){entry.family.onboardingComplete=true;entry.family.ownerName='Fictieve proefouder';}
 delete game.rulesPublication;publishGameRules(game,now);
 if(!isP6BFixture(game)||game.status!=='draft'||game.startedAt||game.state.drawn.length||game.results.length)throw Error('P6B draft validation failed');
 return fixture;
}
