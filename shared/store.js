// One save per game in IndexedDB. Works without storage too: reads give null, writes do nothing.
const open = new Promise((ok) => {
  try {
    const r = indexedDB.open('vivarium', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('saves');
    r.onsuccess = () => ok(r.result);
    r.onerror = r.onblocked = () => ok(null);
  } catch { ok(null); }
});

const run = async (mode, f) => {
  const db = await open;
  if (!db) return null;
  return new Promise((ok) => {
    const t = db.transaction('saves', mode, { durability: 'relaxed' }), r = f(t.objectStore('saves'));
    t.oncomplete = () => ok(r.result ?? null);
    t.onerror = t.onabort = () => ok(null);
  }).catch(() => null);
};

export const load = (id) => run('readonly', (s) => s.get(id));
export const store = (id, value) => run('readwrite', (s) => s.put(value, id));
