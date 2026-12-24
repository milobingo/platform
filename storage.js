// The regular app uses its existing browser settings only. The standalone
// rehearsal build substitutes its own isolated, transactional IndexedDB store.
export const store = {
  getItem(key) { return globalThis.localStorage?.getItem(key) ?? null },
  setItem(key, value) { globalThis.localStorage?.setItem(key, value) },
  removeItem(key) { globalThis.localStorage?.removeItem(key) },
};
export async function updateRecord() {
  throw new Error('Gebruik voor showmomenten de lokale repetitie.');
}
