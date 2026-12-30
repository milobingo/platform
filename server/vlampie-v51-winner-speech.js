import {isNativePresentationFixture} from './native-presentation-fixture.js';

const name=value=>typeof value==='string'&&value.length<=60&&/^[\p{L}\p{M}][\p{L}\p{M} '\u2019-]*$/u.test(value.trim())?value.trim():null;
const prize=value=>typeof value==='string'&&value.length<=140&&/^[\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N} '\u2019€.,()!&-]*$/u.test(value.trim())?value.trim():null;
export const V51_WINNER_SPEECH_VERSION='vlampie-v51-winner-v1';
const text=(child,title)=>`Bingo bevestigd! Gefeliciteerd ${child}! Jij wint ${title}! Een groot applaus voor jou.`;

// Only the explicitly provisioned fictitious children and canonical planned
// prizes are predictable. Preparing these candidates does not select a winner.
export function v51WinnerSpeechCandidates(game){
 if(!isNativePresentationFixture(game)||game.brandId!=='vlampie'||!Array.isArray(game.books)||game.books.length>16||!Array.isArray(game.rehearsalAccounts)||game.rehearsalAccounts.length!==2)return [];
 const children=new Map();
 for(const book of game.books){if(!game.rehearsalAccounts.includes(book.accountId)||!book.profileId||!name(book.name))return [];const key=JSON.stringify([book.accountId,book.profileId]);if(children.has(key)&&children.get(key)!==name(book.name))return [];children.set(key,name(book.name));}
 const rounds=game.plan?.blocks?.filter(block=>block.type==='round')||[],goals=rounds.flatMap(round=>round.goals||[]),titles=new Map();if(!goals.length||goals.length>16||!children.size)return [];
 for(const goal of goals){const matches=game.plan.prizes?.filter(item=>item.id===goal.prizeId)||[];if(matches.length!==1||!prize(matches[0].title))return [];titles.set(matches[0].id,prize(matches[0].title));}
 return [...new Set([...children.values()].flatMap(child=>[...titles.values()].map(title=>text(child,title))))];
}
export function v51WinnerSpeechBinding(game){
 if(!v51WinnerSpeechCandidates(game).length)return null;
 return {version:V51_WINNER_SPEECH_VERSION,leadId:game.plan.leadId||'vlampie',children:game.books.map(book=>[book.id,book.accountId,book.profileId,book.name]).sort((a,b)=>a[0].localeCompare(b[0])),goals:game.plan.blocks.filter(block=>block.type==='round').flatMap(round=>round.goals.map(goal=>[round.id,goal.id,goal.prizeId,game.plan.prizes.find(item=>item.id===goal.prizeId).title]))};
}

// The runtime names no winner from a preview, first claim or client proposal.
// It consumes the one acknowledged official result, still bound to its card,
// entrant, goal and prize, and only returns a previously prepared candidate.
export function v51OfficialWinnerSpeech(game,resultId){
 const candidates=v51WinnerSpeechCandidates(game),matches=game.results?.filter(result=>result.id===resultId)||[];if(!candidates.length||matches.length!==1)return null;
 const result=matches[0];if(result.type!=='bingo'||result.acknowledged!==true||!result.winner)return null;
 const round=game.plan.blocks.filter(block=>block.type==='round')[result.roundIndex],goal=round?.goals?.[result.goalIndex],planned=game.plan.prizes.filter(item=>item.id===goal?.prizeId);
 if(!round||round.id!==result.roundId||goal?.id!==result.goalId||planned.length!==1||result.prize?.id!==planned[0].id||result.prize?.title!==planned[0].title)return null;
 const winner=result.winner,books=game.books.filter(book=>book.id===winner.bookId&&book.accountId===winner.accountId&&book.profileId===winner.profileId&&book.name===winner.name),entrants=result.entrants?.filter(entry=>entry.bookId===winner.bookId&&entry.accountId===winner.accountId&&entry.profileId===winner.profileId&&entry.name===winner.name)||[];
 if(books.length!==1||entrants.length!==1||!name(winner.name)||!prize(result.prize.title))return null;
 const line=text(name(winner.name),prize(result.prize.title));return candidates.includes(line)?line:null;
}
