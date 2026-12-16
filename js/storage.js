const DB = 'mesa-nominatas-v1';
const SHOP = 'workspace';
const SAVED = 'nominata.autosave.v1';
let database;

function open() {
  if (!database) database = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(SHOP);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return database;
}

async function run(mode, action) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(SHOP, mode);
    const request = action(tx.objectStore(SHOP));
    tx.oncomplete = () => resolve(request?.result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Operação cancelada.'));
  });
}

export function savedEnabled() {
  try { return localStorage.getItem(SAVED) !== '0'; }
  catch { return false; }
}

export function setSavedEnabled(enabled) {
  localStorage.setItem(SAVED, enabled ? '1' : '0');
}

export const readSession = () => run('readonly', store => store.get('session'));
export const readStoredSource = id => run('readonly', store => store.get(`source:${id}`));
export const clearSession = () => run('readwrite', store => store.clear());

export function saveSession(state, arrivals) {
  return run('readwrite', store => {
    const references = new Set(state.sources.map(source => `source:${source.id}`));
    const request = store.getAllKeys();
    request.onsuccess = () => {
      for (const key of request.result) {
        if (String(key).startsWith('source:') && !references.has(key)) store.delete(key);
      }
      for (const [id, blob] of arrivals) store.put(blob, `source:${id}`);
      store.put(state, 'session');
    };
  });
}
