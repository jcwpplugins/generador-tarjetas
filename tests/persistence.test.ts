import { describe, expect, it } from 'vitest';
import { createDefaultConfig } from '../src/domain/defaults';
import {
  clearPersistedConfig,
  loadPersistedConfig,
  MAX_PERSISTED_IMAGE_CHARS,
  savePersistedConfig,
  STORAGE_KEY,
} from '../src/domain/persistence';
import type { AppConfig, BackgroundImage } from '../src/domain/types';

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

function image(dataUrl: string): BackgroundImage {
  return {
    dataUrl,
    mimeType: 'image/png',
    widthPx: 10,
    heightPx: 10,
    fileName: 'fondo.png',
    sizeBytes: 128,
  };
}

function customized(): AppConfig {
  const config = createDefaultConfig();
  return {
    ...config,
    card: { widthMm: 50, heightMm: 70 },
    print: { ...config.print, orientation: 'landscape', marginMm: 8, cutLines: true },
    template: {
      ...config.template,
      family: 'pacifico',
      fontSizePt: 24,
      color: '#ff8800',
      xMm: 12.5,
      yMm: 33.25,
      rotationDeg: -15,
      centerX: true,
      centerY: false,
    },
    fitMode: 'contain',
    namesText: 'Ana\nLuis',
    elementOrder: ['name', 'initial'],
    showInitial: true,
    initialLayer: {
      id: 'initial',
      text: '',
      fontFamily: 'inter',
      fontSizePt: 24,
      color: '#00ff00',
      bold: false,
      italic: false,
      rotationDeg: 0,
      xMm: 20,
      yMm: 15,
      opacity: 1,
      centerX: true,
      centerY: true,
    },
    image: image('data:image/png;base64,AAAA'),
  };
}

describe('configuration persistence', () => {
  it('returns the defaults when nothing is stored', () => {
    const result = loadPersistedConfig(new MemoryStorage());
    expect(result.restored).toBe(false);
    expect(result.corrupted).toBe(false);
    expect(result.config).toEqual(createDefaultConfig());
  });

  it('round-trips every configuration field', () => {
    const storage = new MemoryStorage();
    const config = customized();
    const saved = savePersistedConfig(config, storage);
    expect(saved.ok).toBe(true);
    expect(saved.imageOmitted).toBe(false);

    const loaded = loadPersistedConfig(storage);
    expect(loaded.restored).toBe(true);
    expect(loaded.config).toEqual(config);
  });

  it('keeps a hidden initial layer and its settings through storage', () => {
    const storage = new MemoryStorage();
    const config = customized();
    config.showInitial = false;
    const saved = savePersistedConfig(config, storage);
    expect(saved.ok).toBe(true);

    const loaded = loadPersistedConfig(storage);
    expect(loaded.config.showInitial).toBe(false);
    expect(loaded.config.initialLayer).toEqual(config.initialLayer);
    expect(loaded.config.elementOrder).toContain('initial');
  });

  it('migrates payloads with an initial layer but no showInitial flag as visible', () => {
    const storage = new MemoryStorage();
    const config = customized();
    const legacy = { ...config } as Record<string, unknown>;
    delete legacy.showInitial;
    storage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        version: 1,
        savedAt: '2026-01-01T00:00:00.000Z',
        config: legacy,
      }),
    );

    const loaded = loadPersistedConfig(storage);
    expect(loaded.config.showInitial).toBe(true);
    expect(loaded.config.initialLayer).toEqual(config.initialLayer);
  });

  it('reports a corrupted payload and falls back to the defaults', () => {
    const storage = new MemoryStorage();
    storage.setItem(STORAGE_KEY, '{not json');
    const loaded = loadPersistedConfig(storage);
    expect(loaded.restored).toBe(false);
    expect(loaded.corrupted).toBe(true);
    expect(loaded.config).toEqual(createDefaultConfig());
  });

  it('sanitises out-of-range and unknown values instead of failing', () => {
    const storage = new MemoryStorage();
    storage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        version: 1,
        savedAt: '2026-01-01T00:00:00.000Z',
        config: {
          card: { widthMm: 50, heightMm: 70 },
          print: { orientation: 'diagonal', marginMm: -4, gapXMm: 'x' },
          template: {
            family: 'no-existe',
            fontSizePt: 9000,
            minFontSizePt: 5000,
            color: 'rojo',
            hAlign: 'justify',
            vAlign: 'middle',
            maxWidthMm: 999,
            autoFit: 'yes',
          },
          fitMode: 'stretch',
          namesText: 'Ana',
          image: { dataUrl: 'https://example.com/a.png', widthPx: 1, heightPx: 1 },
        },
      }),
    );

    const loaded = loadPersistedConfig(storage);
    expect(loaded.restored).toBe(true);
    expect(loaded.config.card).toEqual({ widthMm: 50, heightMm: 70 });
    expect(loaded.config.print.orientation).toBe('portrait');
    expect(loaded.config.print.marginMm).toBe(0);
    expect(loaded.config.template.family).toBe('inter');
    expect(loaded.config.template.fontSizePt).toBe(500);
    expect(loaded.config.template.minFontSizePt).toBe(6);
    expect(loaded.config.template.color).toBe('#ffffff');
    expect(loaded.config.template.hAlign).toBe('center');
    expect(loaded.config.template.vAlign).toBe('middle');
    expect(loaded.config.template.maxWidthMm).toBeNull();
    expect(loaded.config.template.autoFit).toBe(false);
    expect(loaded.config.template.allowOverflow).toBe(false);
    expect(loaded.config.fitMode).toBe('cover');
    expect(loaded.config.initialLayer).toBeNull();
    expect(loaded.config.image).toBeNull();
  });

  it('drops an oversized image but keeps the rest of the settings', () => {
    const storage = new MemoryStorage();
    const config = {
      ...customized(),
      image: image(`data:image/png;base64,${'A'.repeat(MAX_PERSISTED_IMAGE_CHARS)}`),
    };
    const saved = savePersistedConfig(config, storage);
    expect(saved.ok).toBe(true);
    expect(saved.imageOmitted).toBe(true);

    const loaded = loadPersistedConfig(storage);
    expect(loaded.config.image).toBeNull();
    expect(loaded.config.namesText).toBe('Ana\nLuis');
    expect(loaded.config.template.family).toBe('pacifico');
  });

  it('retries without the image when the quota is exceeded', () => {
    const storage = new MemoryStorage();
    let calls = 0;
    const original = storage.setItem.bind(storage);
    storage.setItem = (key: string, value: string) => {
      calls += 1;
      if (calls === 1) throw new Error('QuotaExceededError');
      original(key, value);
    };

    const saved = savePersistedConfig(customized(), storage);
    expect(saved.ok).toBe(true);
    expect(saved.imageOmitted).toBe(true);
    expect(loadPersistedConfig(storage).config.image).toBeNull();
  });

  it('clears the stored configuration', () => {
    const storage = new MemoryStorage();
    savePersistedConfig(customized(), storage);
    clearPersistedConfig(storage);
    expect(storage.getItem(STORAGE_KEY)).toBeNull();
    expect(loadPersistedConfig(storage).restored).toBe(false);
  });
});
