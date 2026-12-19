import type { BackgroundImage } from './types';
import { sanitizeImage } from './persistence';

/**
 * Background image persistence in IndexedDB.
 *
 * Print-quality images easily exceed the ~5 MB `localStorage` quota, so the
 * image lives in IndexedDB (quota measured in hundreds of MB) while the rest
 * of the configuration stays in `localStorage`.
 */
export const IMAGE_DB_NAME = 'studioline.generador-tarjetas';
const IMAGE_DB_VERSION = 1;
const IMAGE_STORE = 'images';
const IMAGE_KEY = 'background';

function defaultFactory(): IDBFactory | null {
  try {
    return typeof indexedDB !== 'undefined' && indexedDB ? indexedDB : null;
  } catch {
    return null;
  }
}

export function isImageStoreAvailable(
  factory: IDBFactory | null = defaultFactory(),
): boolean {
  return factory !== null;
}

function openDb(factory: IDBFactory): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = factory.open(IMAGE_DB_NAME, IMAGE_DB_VERSION);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(IMAGE_STORE)) {
        request.result.createObjectStore(IMAGE_STORE);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error('No se pudo abrir IndexedDB.'));
    request.onblocked = () => reject(new Error('IndexedDB está bloqueado.'));
  });
}

async function run<T>(
  factory: IDBFactory,
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await openDb(factory);
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(IMAGE_STORE, mode);
      const request = action(tx.objectStore(IMAGE_STORE));
      let result: T;
      request.onsuccess = () => {
        result = request.result;
      };
      tx.oncomplete = () => resolve(result);
      tx.onerror = () =>
        reject(tx.error ?? request.error ?? new Error('Error de IndexedDB.'));
      tx.onabort = () =>
        reject(tx.error ?? new Error('La operación de IndexedDB se canceló.'));
    });
  } finally {
    db.close();
  }
}

/** Stores the background image, or deletes it when `image` is null. */
export async function saveStoredImage(
  image: BackgroundImage | null,
  factory: IDBFactory | null = defaultFactory(),
): Promise<void> {
  if (!factory) throw new Error('IndexedDB no está disponible.');
  if (image) {
    await run(factory, 'readwrite', (store) =>
      store.put({ ...image }, IMAGE_KEY),
    );
  } else {
    await run(factory, 'readwrite', (store) => store.delete(IMAGE_KEY));
  }
}

/** Reads the stored background image (sanitised), or null if there is none. */
export async function loadStoredImage(
  factory: IDBFactory | null = defaultFactory(),
): Promise<BackgroundImage | null> {
  if (!factory) return null;
  const raw = await run<unknown>(factory, 'readonly', (store) =>
    store.get(IMAGE_KEY),
  );
  return sanitizeImage(raw);
}

export async function clearStoredImage(
  factory: IDBFactory | null = defaultFactory(),
): Promise<void> {
  if (!factory) return;
  try {
    await saveStoredImage(null, factory);
  } catch {
    // Ignore: a blocked storage must not break the reset.
  }
}

/**
 * Background image of a saved design. Designs keep their image here so the
 * `localStorage` entry stays small and never hits the ~5 MB quota.
 */
function designImageKey(designId: string): string {
  return `design:${designId}`;
}

export async function saveDesignImage(
  designId: string,
  image: BackgroundImage | null,
  factory: IDBFactory | null = defaultFactory(),
): Promise<void> {
  if (!factory) throw new Error('IndexedDB no está disponible.');
  const key = designImageKey(designId);
  if (image) {
    await run(factory, 'readwrite', (store) => store.put({ ...image }, key));
  } else {
    await run(factory, 'readwrite', (store) => store.delete(key));
  }
}

export async function loadDesignImage(
  designId: string,
  factory: IDBFactory | null = defaultFactory(),
): Promise<BackgroundImage | null> {
  if (!factory) return null;
  const key = designImageKey(designId);
  const raw = await run<unknown>(factory, 'readonly', (store) => store.get(key));
  return sanitizeImage(raw);
}

export async function deleteDesignImage(
  designId: string,
  factory: IDBFactory | null = defaultFactory(),
): Promise<void> {
  if (!factory) return;
  try {
    await saveDesignImage(designId, null, factory);
  } catch {
    // Ignore: a blocked storage must not break deleting a design.
  }
}
