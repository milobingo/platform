// Treat the show ID and QR token as one credential across sign-in and redirects.
// A different explicit show may never inherit the previous scan.
import {bookLinkingOpen} from '../server/book-eligibility.js';
const validId = value => typeof value === 'string' && /^[a-zA-Z0-9_-]{1,180}$/.test(value);
const validToken = value => typeof value === 'string' && /^[a-zA-Z0-9_-]{32,180}$/.test(value);

export function familyEntry(params, stored) {
 const explicit = params.get('spel');
 const gameId = validId(explicit) ? explicit : '';
 if (params.has('boek')) {
  const token = params.get('boek');
  if (!gameId || !validToken(token)) return {gameId,token:'',invalid:true};
  return {gameId,token};
 }
 if (validId(stored?.gameId) && validToken(stored?.token) &&
     (!params.has('spel') || gameId === stored.gameId)) {
  return {gameId:stored.gameId,token:stored.token};
 }
 return {gameId,token:''};
}

export function familyRegistration({game,selected,profileId,profiles,token,code}) {
 if (!selected || game?.id !== selected) throw Error('Wacht tot de juiste show is geladen.');
 if (!bookLinkingOpen(game)) throw Error('Je kunt voor deze show geen boekjes meer koppelen.');
 if (!profileId || !profiles.some(p=>p.id === profileId)) throw Error('Kies een speler uit je gezin.');
 if (token) {
  if (!validToken(token)) throw Error('Scan de QR-code opnieuw.');
  return {profileId,token};
 }
 if (!code?.trim()) throw Error('Vul je volledige boekjescode in.');
 return {profileId,code:code.trim()};
}
