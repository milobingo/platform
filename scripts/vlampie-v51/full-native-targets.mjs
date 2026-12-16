/** Exact independent fixture bindings; this creates or renews no authorisation. */
export const FULL_NATIVE_ORIGIN='https://milo-staging.dgwebservices.nl';
export const FULL_NATIVE_TARGETS=Object.freeze({
 '25adab81-caf4-4f25-b6c0-2cc3a30ba93a':Object.freeze({gameId:'25adab81-caf4-4f25-b6c0-2cc3a30ba93a',marker:'c5b67543-005d-42cc-9b80-1c0c36305683',runtime:'/tmp/vlampie-v51-staging-full-show-20261216'}),
 'ab6f0711-f4a4-4ae5-aebc-a33ffb81d7e6':Object.freeze({gameId:'ab6f0711-f4a4-4ae5-aebc-a33ffb81d7e6',marker:'b4fdfca3-8e7d-496a-b6cb-36ddcb0213d0',runtime:'/tmp/vlampie-v51-staging-full-show-r2-20261216'})
});
export function fullNativeTarget(gameId){return typeof gameId==='string'&&Object.hasOwn(FULL_NATIVE_TARGETS,gameId)?FULL_NATIVE_TARGETS[gameId]:null;}
