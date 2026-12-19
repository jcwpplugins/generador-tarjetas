import { describe, expect, it } from 'vitest';
import {
  createDesign,
  deleteDesign,
  DESIGNS_KEY,
  findDesign,
  listDesigns,
  saveDesign,
  type DesignRecord,
} from '../src/domain/designs';
import { createDefaultConfig } from '../src/domain/defaults';
import { MAX_PERSISTED_IMAGE_CHARS } from '../src/domain/persistence';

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

function designWith(name: string): DesignRecord {
  return createDesign(name);
}

describe('saved designs', () => {
  it('starts with an empty list', () => {
    expect(listDesigns(new MemoryStorage())).toEqual([]);
  });

  it('saves a design and lists it back', () => {
    const storage = new MemoryStorage();
    const design = designWith('Boda dorada');
    expect(saveDesign(design, storage).ok).toBe(true);

    const listed = listDesigns(storage);
    expect(listed).toHaveLength(1);
    expect(listed[0].id).toBe(design.id);
    expect(listed[0].name).toBe('Boda dorada');
    expect(listed[0].config.card).toEqual(createDefaultConfig().card);
  });

  it('updates an existing design instead of duplicating it', () => {
    const storage = new MemoryStorage();
    const design = designWith('Cumpleaños');
    saveDesign(design, storage);

    const updated: DesignRecord = {
      ...design,
      name: 'Cumpleaños infantil',
      config: { ...design.config, namesText: 'Ana\nLuis' },
      updatedAt: new Date(Date.now() + 1000).toISOString(),
    };
    saveDesign(updated, storage);

    const listed = listDesigns(storage);
    expect(listed).toHaveLength(1);
    expect(listed[0].name).toBe('Cumpleaños infantil');
    expect(listed[0].config.namesText).toBe('Ana\nLuis');
  });

  it('sorts the list by most recently edited first', () => {
    const storage = new MemoryStorage();
    const older = designWith('Antiguo');
    const newer = designWith('Reciente');
    saveDesign(older, storage);
    saveDesign(
      {
        ...newer,
        updatedAt: new Date(Date.now() + 60_000).toISOString(),
      },
      storage,
    );

    expect(listDesigns(storage).map((entry) => entry.name)).toEqual([
      'Reciente',
      'Antiguo',
    ]);
  });

  it('finds a design by id and returns null when it is missing', () => {
    const storage = new MemoryStorage();
    const design = designWith('Bautizo');
    saveDesign(design, storage);

    expect(findDesign(design.id, storage)?.name).toBe('Bautizo');
    expect(findDesign('no-existe', storage)).toBeNull();
  });

  it('deletes a design and keeps the rest', () => {
    const storage = new MemoryStorage();
    const first = designWith('Uno');
    const second = designWith('Dos');
    saveDesign(first, storage);
    saveDesign(second, storage);

    expect(deleteDesign(first.id, storage)).toBe(true);
    expect(listDesigns(storage).map((entry) => entry.name)).toEqual(['Dos']);
  });

  it('ignores a corrupted payload instead of throwing', () => {
    const storage = new MemoryStorage();
    storage.setItem(DESIGNS_KEY, '{no es json');
    expect(listDesigns(storage)).toEqual([]);

    storage.setItem(DESIGNS_KEY, JSON.stringify({ version: 1, designs: 'x' }));
    expect(listDesigns(storage)).toEqual([]);
  });

  it('drops entries without a usable config and keeps the valid ones', () => {
    const storage = new MemoryStorage();
    storage.setItem(
      DESIGNS_KEY,
      JSON.stringify({
        version: 1,
        designs: [
          { id: 'a', name: 'Válido', config: { namesText: 'Ana' } },
          { id: 'b', name: 'Roto', config: 'nada' },
        ],
      }),
    );

    const listed = listDesigns(storage);
    expect(listed).toHaveLength(2);
    expect(listed.every((entry) => typeof entry.config === 'object')).toBe(true);
  });

  it('omits an oversized background image and reports it', () => {
    const storage = new MemoryStorage();
    const design = designWith('Con fondo enorme');
    const huge = {
      ...design,
      config: {
        ...design.config,
        image: {
          dataUrl: `data:image/png;base64,${'A'.repeat(MAX_PERSISTED_IMAGE_CHARS + 10)}`,
          mimeType: 'image/png' as const,
          widthPx: 10,
          heightPx: 10,
          fileName: 'fondo.png',
          sizeBytes: 10,
        },
      },
    };

    const result = saveDesign(huge, storage);
    expect(result.ok).toBe(true);
    expect(result.imageOmitted).toBe(true);
    expect(listDesigns(storage)[0].config.image).toBeNull();
    expect(listDesigns(storage)[0].imageOmitted).toBe(true);
  });

  it('reports a failure when the storage is unavailable', () => {
    const result = saveDesign(designWith('Sin almacenamiento'), null);
    expect(result.ok).toBe(false);
    expect(result.error).toBeTruthy();
  });

  it('keeps the image out of localStorage when it lives in IndexedDB', () => {
    const storage = new MemoryStorage();
    const design = designWith('Con fondo externo');
    const withImage: DesignRecord = {
      ...design,
      config: {
        ...design.config,
        image: {
          dataUrl: 'data:image/png;base64,AAAA',
          mimeType: 'image/png',
          widthPx: 10,
          heightPx: 10,
          fileName: 'fondo.png',
          sizeBytes: 4,
        },
      },
    };

    const result = saveDesign(withImage, storage, { externalImage: true });
    expect(result.ok).toBe(true);
    expect(result.imageOmitted).toBe(false);

    const stored = listDesigns(storage)[0];
    expect(stored.config.image).toBeNull();
    expect(stored.imageStore).toBe('indexeddb');
    expect(stored.hasImage).toBe(true);
    expect(storage.getItem(DESIGNS_KEY)).not.toContain('data:image/png');
  });

  it('records that an external design has no image', () => {
    const storage = new MemoryStorage();
    saveDesign(designWith('Sin fondo'), storage, { externalImage: true });

    const stored = listDesigns(storage)[0];
    expect(stored.imageStore).toBe('indexeddb');
    expect(stored.hasImage).toBe(false);
  });
});
