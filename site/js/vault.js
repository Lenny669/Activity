// Odszyfrowanie danych w przeglądarce. Format zapisuje sync/crypt.py.
const DB = 'activity-vault';
const bytes = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

function store(mode, run) {
  return new Promise((ok, fail) => {
    const open = indexedDB.open(DB, 1);
    open.onupgradeneeded = () => open.result.createObjectStore('k');
    open.onerror = () => fail(open.error);
    open.onsuccess = () => {
      const tx = open.result.transaction('k', mode);
      const req = run(tx.objectStore('k'));
      tx.oncomplete = () => { open.result.close(); ok(req.result); };
      tx.onerror = () => fail(tx.error);
    };
  });
}

export const forget = () => store('readwrite', (s) => s.clear()).catch(() => {});

async function derive(password, box) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
  // extractable: false, więc zapamiętanego klucza nie da się odczytać jako tekst
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt: bytes(box.salt), iterations: box.iter },
    base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
}

async function open(key, box) {
  const raw = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes(box.iv) }, key, bytes(box.ct));
  return new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).json();
}

export async function openRemembered(box) {
  try {
    const saved = await store('readonly', (s) => s.get('key'));
    return saved && saved.salt === box.salt ? await open(saved.key, box) : null;
  } catch { return null; }
}

export async function openWith(password, box, remember) {
  const key = await derive(password, box);
  const data = await open(key, box); // złe hasło rzuca wyjątek
  if (remember) await store('readwrite', (s) => s.put({ salt: box.salt, key }, 'key')).catch(() => {});
  return data;
}
