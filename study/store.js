const open = (name, store) =>
  new Promise((resolve) => {
    try {
      const r = indexedDB.open(name, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(store, { keyPath: 'id' });
      r.onerror = () => resolve(null);
      r.onsuccess = () => resolve(r.result);
    } catch {
      resolve(null);
    }
  });
// Nhật ký nằm ở kho riêng để kho "lat-the-v1" giữ nguyên phiên bản: lùi về bản web cũ vẫn mở được bộ thẻ
const databases = { sets: open('lat-the-v1', 'sets'), logs: open('lat-the-nhat-ky', 'logs') };

// value có thể là một mảng khi op là "put"
export async function run(op, value, store = 'sets') {
  const base = await databases[store];
  if (!base) throw Error('IndexedDB không dùng được');
  return new Promise((ok, fail) => {
    const tx = base.transaction(store, op === 'getAll' ? 'readonly' : 'readwrite'),
      o = tx.objectStore(store);
    let r;
    if (op === 'getAll') r = o.getAll();
    else for (const v of [].concat(value)) o[op](v);
    tx.oncomplete = () => ok(r?.result);
    tx.onabort = tx.onerror = fail;
  });
}
