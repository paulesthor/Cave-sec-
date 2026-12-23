// Petit stockage clé/valeur sur le téléphone (IndexedDB), pour que l'app marche sans réseau.
const base = new Promise((ok, ko) => {
  const r = indexedDB.open('cave-a-vin', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('kv');
  r.onsuccess = () => ok(r.result);
  r.onerror = () => ko(r.error);
});

async function faire(mode, action) {
  const db = await base;
  return new Promise((ok, ko) => {
    const t = db.transaction('kv', mode);
    const r = action(t.objectStore('kv'));
    t.oncomplete = () => ok(r.result);
    t.onerror = t.onabort = () => ko(t.error);
  });
}

export const lire = (cle) => faire('readonly', (s) => s.get(cle));
export const ecrire = (cle, valeur) => faire('readwrite', (s) => s.put(valeur, cle));
export const vider = () => faire('readwrite', (s) => s.clear());
