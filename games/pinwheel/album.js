// Keeps the pictures cut from the galaxy, in this browser only. Without storage they last as long as the page.
const live = new Map(), MAX = 240;
let db = null;
const open = new Promise((ok) => {
  try { const r = indexedDB.open('pinwheel-plates', 1); r.onupgradeneeded = () => r.result.createObjectStore('p'); r.onsuccess = () => { db = r.result; ok(); }; r.onerror = () => ok(); } catch { ok(); }
});
const store = (mode) => db.transaction('p', mode).objectStore('p');
export const album = {
  url: (key) => live.get(key),
  async load(prefix, done) {
    await open; if (!db) return;
    const r = store('readonly').openCursor(IDBKeyRange.bound(prefix, prefix + '\uffff'));
    r.onsuccess = () => { const c = r.result; if (c) { if (!live.has(c.key)) live.set(c.key, URL.createObjectURL(c.value.blob)); c.continue(); } else done?.(); };
  },
  put(key, canvas, keep) {
    canvas.toBlob((blob) => {
      if (!blob) return; URL.revokeObjectURL(live.get(key)); live.set(key, URL.createObjectURL(blob));
      for (const [k, u] of live) if (live.size > MAX && !k.includes(':f:')) { URL.revokeObjectURL(u); live.delete(k); }
      if (!keep || !db) return;
      const s = store('readwrite'); s.put({ blob, at: Date.now() }, key);
      const all = s.getAllKeys(); all.onsuccess = () => { for (const k of all.result.filter((k) => !k.includes(':f:')).slice(0, Math.max(0, all.result.length - MAX))) s.delete(k); };
    }, 'image/jpeg', 0.82);
  },
};
