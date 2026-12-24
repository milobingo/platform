// The isolated Sites preview owns its test family and never sends requests to a provider.
import { requestFamilyDemo } from '../frontend/family-demo.js';

export async function familieApi(path, method = 'GET', body, url) {
 const player = /^\/api\/player\//.test(path);
 const familyPage = /^\/spelen(?:\/|$)/.test(globalThis.location?.pathname || '');
 if (!player && !(familyPage && /^\/api\/bingo\/(?:me|profiles|orders|games)(?:\/|$)/.test(path))) return undefined;
 const query = url ? new URL(String(url), globalThis.location?.href || 'https://family-demo.invalid/').search : '';
 return requestFamilyDemo('', path + query, { method, body });
}
