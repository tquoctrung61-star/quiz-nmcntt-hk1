const database = new Promise((resolve) => {
  try {
    let r = indexedDB.open('lat-the-v1', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('sets', { keyPath: 'id' });
    r.onerror = () => resolve(null);
    r.onsuccess = () => resolve(r.result);
  } catch {
    resolve(null);
  }
});
export async function run(op, value) {
  const base = await database;
  if (!base) throw Error('IndexedDB không dùng được');
  return new Promise((ok, fail) => {
    let tx = base.transaction('sets', op === 'getAll' ? 'readonly' : 'readwrite'),
      o = tx.objectStore('sets'),
      r = op === 'getAll' ? o.getAll() : o[op](value);
    tx.oncomplete = () => ok(r.result);
    tx.onabort = tx.onerror = fail;
  });
}
