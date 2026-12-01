/* Datenspeicher: alle Einträge liegen als einzelne Datensätze in IndexedDB (nur in diesem Browser).
   Jeder Datensatz hat id, kind und updatedAt. Gelöschte Einträge bleiben als "deleted" stehen,
   damit die Synchronisierung das Löschen an andere Geräte weitergeben kann. */
window.LP = window.LP || {};
(function (LP) {
  const DB_NAME = 'lernplattform', STORE = 'records', VER = 1;
  let db = null;
  const mem = new Map();      // id -> Datensatz (auch gelöschte)
  const byKind = new Map();   // kind -> Map(id -> Datensatz), nur nicht gelöschte
  const pending = new Map();
  let timer = null;
  const listeners = [];

  function index(rec) {
    const old = mem.get(rec.id);
    if (old && old.kind && byKind.has(old.kind)) byKind.get(old.kind).delete(rec.id);
    mem.set(rec.id, rec);
    if (!rec.deleted) {
      if (!byKind.has(rec.kind)) byKind.set(rec.kind, new Map());
      byKind.get(rec.kind).set(rec.id, rec);
    }
  }

  function open() {
    return new Promise((res, rej) => {
      const r = indexedDB.open(DB_NAME, VER);
      r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'id' });
      r.onsuccess = () => { db = r.result; res(); };
      r.onerror = () => rej(r.error);
    });
  }

  async function load() {
    await open();
    await new Promise((res, rej) => {
      const req = db.transaction(STORE, 'readonly').objectStore(STORE).getAll();
      req.onsuccess = () => { req.result.forEach(index); res(); };
      req.onerror = () => rej(req.error);
    });
  }

  function flush() {
    clearTimeout(timer); timer = null;
    if (!pending.size || !db) return Promise.resolve();
    const batch = [...pending.values()];
    pending.clear();
    return new Promise((res, rej) => {
      const tx = db.transaction(STORE, 'readwrite');
      const st = tx.objectStore(STORE);
      batch.forEach(r => st.put(r));
      tx.oncomplete = res;
      tx.onerror = () => rej(tx.error);
    });
  }

  function put(rec, opts) {
    if (!(opts && opts.keepTime) || !rec.updatedAt) rec.updatedAt = Date.now();
    index(rec);
    pending.set(rec.id, rec);
    if (!timer) timer = setTimeout(flush, 400);
    if (!(opts && opts.silent)) listeners.forEach(f => f(rec));
    return rec;
  }

  function get(id) { const r = mem.get(id); return r && !r.deleted ? r : null; }
  function all(kind) { const m = byKind.get(kind); return m ? [...m.values()] : []; }
  function count(kind) { const m = byKind.get(kind); return m ? m.size : 0; }
  function remove(id) { const r = mem.get(id); if (r && !r.deleted) put({ id: r.id, kind: r.kind, deleted: true }); }
  function raw() { return [...mem.values()]; }
  function rawGet(id) { return mem.get(id); }
  function onChange(f) { listeners.push(f); }

  async function clearAll() {
    mem.clear(); byKind.clear(); pending.clear();
    await new Promise((res, rej) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).clear();
      tx.oncomplete = res; tx.onerror = () => rej(tx.error);
    });
  }

  window.addEventListener('pagehide', () => { flush(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });

  LP.db = { load, put, get, all, count, remove, raw, rawGet, flush, clearAll, onChange };
})(window.LP);
