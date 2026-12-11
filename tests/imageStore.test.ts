import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { createDefaultConfig } from '../src/domain/defaults';
import {
  clearStoredImage,
  loadStoredImage,
  saveStoredImage,
} from '../src/domain/imageStore';
import {
  loadPersistedConfig,
  savePersistedConfig,
  STORAGE_KEY,
} from '../src/domain/persistence';
import type { BackgroundImage } from '../src/domain/types';

function bigImage(chars: number): BackgroundImage {
  return {
    dataUrl: `data:image/png;base64,${'A'.repeat(chars)}`,
    mimeType: 'image/png',
    widthPx: 1400,
    heightPx: 900,
    fileName: 'grande.png',
    sizeBytes: Math.round(chars * 0.75),
  };
}

class MemoryStorage implements Storage {
  private data = new Map<string, string>();
  get length(): number {
    return this.data.size;
  }
  clear(): void {
    this.data.clear();
  }
  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }
  key(index: number): string | null {
    return Array.from(this.data.keys())[index] ?? null;
  }
  removeItem(key: string): void {
    this.data.delete(key);
  }
  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }
}

describe('background image store (IndexedDB)', () => {
  it('round-trips an image far larger than the localStorage quota', async () => {
    const factory = new IDBFactory();
    const image = bigImage(7_000_000);
    await saveStoredImage(image, factory);
    const loaded = await loadStoredImage(factory);
    expect(loaded?.fileName).toBe('grande.png');
    expect(loaded?.dataUrl.length).toBe(image.dataUrl.length);
  });

  it('returns null when nothing is stored and after clearing', async () => {
    const factory = new IDBFactory();
    expect(await loadStoredImage(factory)).toBeNull();
    await saveStoredImage(bigImage(100), factory);
    await clearStoredImage(factory);
    expect(await loadStoredImage(factory)).toBeNull();
  });

  it('keeps the image out of localStorage and flags it for IndexedDB', () => {
    const storage = new MemoryStorage();
    const config = { ...createDefaultConfig(), image: bigImage(7_000_000) };
    const saved = savePersistedConfig(config, storage, { externalImage: true });
    expect(saved.ok).toBe(true);
    expect(storage.getItem(STORAGE_KEY)!.length).toBeLessThan(5_000);

    const loaded = loadPersistedConfig(storage);
    expect(loaded.restored).toBe(true);
    expect(loaded.externalImage).toBe(true);
    expect(loaded.imageOmitted).toBe(false);
    expect(loaded.config.image).toBeNull();
  });

  it('does not ask for an IndexedDB image when the background was removed', () => {
    const storage = new MemoryStorage();
    savePersistedConfig(createDefaultConfig(), storage, { externalImage: true });
    expect(loadPersistedConfig(storage).externalImage).toBe(false);
  });
});
