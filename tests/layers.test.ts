import { describe, expect, it } from 'vitest';
import {
  createDefaultConfig,
  DEFAULT_CARD_BACKGROUND,
} from '../src/domain/defaults';
import { prepareDocument } from '../src/domain/document';
import {
  loadPersistedConfig,
  MAX_LAYERS,
  sanitizeConfig,
  savePersistedConfig,
  STORAGE_KEY,
} from '../src/domain/persistence';
import type {
  AppConfig,
  BackgroundImage,
  ImageLayer,
  TextLayer,
} from '../src/domain/types';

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

const background: BackgroundImage = {
  dataUrl: 'data:image/png;base64,iVBORw0KGgo=',
  mimeType: 'image/png',
  widthPx: 1200,
  heightPx: 1200,
  fileName: 'fondo.png',
  sizeBytes: 1024,
};

function textLayer(overrides: Partial<TextLayer> = {}): TextLayer {
  return {
    id: 'texto-1',
    text: 'Feliz cumpleaños',
    fontFamily: 'inter',
    fontSizePt: 12,
    color: '#333333',
    bold: false,
    italic: false,
    rotationDeg: 0,
    xMm: 10,
    yMm: 10,
    opacity: 1,
    ...overrides,
  };
}

function imageLayer(overrides: Partial<ImageLayer> = {}): ImageLayer {
  return {
    id: 'imagen-1',
    dataUrl: 'data:image/png;base64,iVBORw0KGgo=',
    mimeType: 'image/png',
    xMm: 2,
    yMm: 2,
    widthMm: 10,
    heightMm: 10,
    rotationDeg: 0,
    flipX: false,
    flipY: false,
    opacity: 1,
    ...overrides,
  };
}

function build(mutate: (config: AppConfig) => void = () => undefined): AppConfig {
  const config = createDefaultConfig();
  config.image = { ...background };
  mutate(config);
  return config;
}

function codes(issues: { code: string }[]): Set<string> {
  return new Set(issues.map((entry) => entry.code));
}

describe('default configuration · extra layers', () => {
  it('starts without extra layers and with the image background mode', () => {
    const config = createDefaultConfig();
    expect(config.extraTexts).toEqual([]);
    expect(config.extraImages).toEqual([]);
    expect(config.cardBackground).toEqual({
      kind: 'image',
      colorHex: '#ffffff',
    });
    expect(config.cardBackground).toEqual(DEFAULT_CARD_BACKGROUND);
  });

  it('returns fresh layer arrays on every call so configs never share them', () => {
    const first = createDefaultConfig();
    const second = createDefaultConfig();
    expect(first.extraTexts).not.toBe(second.extraTexts);
    expect(first.extraImages).not.toBe(second.extraImages);
    first.extraTexts.push(textLayer());
    first.extraImages.push(imageLayer());
    expect(second.extraTexts).toHaveLength(0);
    expect(second.extraImages).toHaveLength(0);
  });
});

describe('persistence · migration and sanitisation of layers', () => {
  it('migrates an old payload without the new fields to the defaults', () => {
    const storage = new MemoryStorage();
    storage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        version: 1,
        savedAt: '2026-01-01T00:00:00.000Z',
        config: {
          card: { widthMm: 50, heightMm: 70 },
          print: { orientation: 'portrait', marginMm: 5 },
          template: { family: 'inter', fontSizePt: 18, color: '#ffffff' },
          fitMode: 'cover',
          namesText: 'Ana',
          image: null,
        },
      }),
    );

    const loaded = loadPersistedConfig(storage);
    expect(loaded.restored).toBe(true);
    expect(loaded.corrupted).toBe(false);
    expect(loaded.config.extraTexts).toEqual([]);
    expect(loaded.config.extraImages).toEqual([]);
    expect(loaded.config.cardBackground).toEqual(DEFAULT_CARD_BACKGROUND);
  });

  it('drops corrupted layer entries and sanitises the rest field by field', () => {
    const sanitized = sanitizeConfig({
      extraTexts: [
        null,
        'basura',
        42,
        { id: '', text: 'sin id' },
        {
          id: 't1',
          text: 'Hola',
          fontFamily: 'no-existe',
          color: 'rojo',
          fontSizePt: 'grande',
          bold: 'yes',
          italic: 1,
          rotationDeg: 9999,
          xMm: Number.NaN,
          yMm: null,
        },
      ],
      extraImages: [
        null,
        {
          id: 'i1',
          dataUrl: 'https://example.com/a.png',
          mimeType: 'image/png',
          widthMm: 10,
          heightMm: 10,
        },
        { id: 'i2', dataUrl: 'data:image/png;base64,AAAA', mimeType: 'image/gif' },
        {
          id: 'i3',
          dataUrl: 'data:image/png;base64,AAAA',
          mimeType: 'image/png',
          xMm: 'lejos',
          yMm: -5000,
          widthMm: Number.NaN,
          heightMm: 99999,
        },
      ],
    });

    // Only the structurally valid text layer survives, with sane field values.
    expect(sanitized.extraTexts).toHaveLength(1);
    expect(sanitized.extraTexts[0]).toEqual({
      id: 't1',
      text: 'Hola',
      fontFamily: 'inter',
      fontSizePt: 18,
      color: '#ffffff',
      bold: false,
      italic: false,
      rotationDeg: 360,
      xMm: 0,
      yMm: 0,
      opacity: 1,
    });

    // The invalid data URL and the invalid mime type are dropped; the valid
    // image layer keeps its identity with clamped geometry.
    expect(sanitized.extraImages).toHaveLength(1);
    expect(sanitized.extraImages[0].id).toBe('i3');
    expect(sanitized.extraImages[0].xMm).toBe(0);
    // Out-of-range values are clamped to the same bounds as the template.
    expect(sanitized.extraImages[0].yMm).toBe(-1000);
    expect(sanitized.extraImages[0].widthMm).toBe(0);
    expect(sanitized.extraImages[0].heightMm).toBe(1000);
  });

  it('sanitises an invalid card background to the defaults', () => {
    expect(sanitizeConfig({ cardBackground: { kind: 'diagonal', colorHex: 'rojo' } }))
      .toMatchObject({ cardBackground: { kind: 'image', colorHex: '#ffffff' } });
    expect(sanitizeConfig({}))
      .toMatchObject({ cardBackground: { kind: 'image', colorHex: '#ffffff' } });
    expect(
      sanitizeConfig({ cardBackground: { kind: 'color', colorHex: '#123456' } }),
    ).toMatchObject({ cardBackground: { kind: 'color', colorHex: '#123456' } });
  });

  it('round-trips layers and the background through storage', () => {
    const storage = new MemoryStorage();
    const config = build((current) => {
      current.extraTexts = [
        textLayer(),
        textLayer({
          id: 'texto-2',
          text: 'Segundo texto',
          fontFamily: 'pacifico',
          fontSizePt: 24,
          color: '#ff8800',
          rotationDeg: -15,
          xMm: 12.5,
          yMm: 33.25,
        }),
      ];
      current.extraImages = [imageLayer(), imageLayer({ id: 'imagen-2', widthMm: 20 })];
      current.cardBackground = { kind: 'color', colorHex: '#ff8800' };
    });

    const saved = savePersistedConfig(config, storage);
    expect(saved.ok).toBe(true);
    expect(loadPersistedConfig(storage).config).toEqual(config);
  });

  it('caps the number of persisted layers', () => {
    const storage = new MemoryStorage();
    const config = build((current) => {
      current.extraTexts = Array.from({ length: MAX_LAYERS + 10 }, (_, index) =>
        textLayer({ id: `texto-${index}`, text: `Texto ${index}` }),
      );
    });

    expect(savePersistedConfig(config, storage).ok).toBe(true);
    expect(loadPersistedConfig(storage).config.extraTexts).toHaveLength(MAX_LAYERS);
  });
});

describe('prepareDocument · inherited layers', () => {
  it('makes every card inherit the same layers and background', () => {
    const config = build((current) => {
      current.extraTexts = [textLayer(), textLayer({ id: 'texto-2', text: 'Otro' })];
      current.extraImages = [imageLayer()];
      current.cardBackground = { kind: 'color', colorHex: '#000000' };
    });
    const prepared = prepareDocument(config);
    const cards = prepared.pages.flat();
    expect(cards).toHaveLength(10);
    for (const card of cards) {
      expect(card.extraTexts).toEqual(config.extraTexts);
      expect(card.extraImages).toEqual(config.extraImages);
      expect(card.background).toEqual(config.cardBackground);
    }
  });

  it('warns about empty text layers without blocking the export', () => {
    const prepared = prepareDocument(
      build((current) => {
        current.extraTexts = [textLayer({ text: '   ' })];
      }),
    );
    expect(prepared.issues.some((entry) => entry.code === 'layers-empty')).toBe(true);
    expect(
      prepared.issues.every((entry) => entry.code !== 'layers-empty' || entry.severity === 'warning'),
    ).toBe(true);
    expect(prepared.canExport).toBe(true);
  });

  it('blocks the export when an image layer has non-positive dimensions', () => {
    const prepared = prepareDocument(
      build((current) => {
        current.extraImages = [imageLayer({ widthMm: 0 })];
      }),
    );
    expect(prepared.issues.some((entry) => entry.code === 'image-layer-invalid')).toBe(
      true,
    );
    expect(prepared.canExport).toBe(false);
  });

  it('reports invalid families and colours in text layers', () => {
    const badFamily = prepareDocument(
      build((current) => {
        current.extraTexts = [textLayer({ fontFamily: 'no-existe' as TextLayer['fontFamily'] })];
      }),
    );
    expect(badFamily.issues.some((entry) => entry.code === 'font-invalid')).toBe(true);
    expect(badFamily.canExport).toBe(false);

    const badColor = prepareDocument(
      build((current) => {
        current.extraTexts = [textLayer({ color: 'red' })];
      }),
    );
    expect(badColor.issues.some((entry) => entry.code === 'color-invalid')).toBe(true);
    expect(badColor.canExport).toBe(false);
  });

  it('warns when a text layer is positioned outside the card', () => {
    const prepared = prepareDocument(
      build((current) => {
        current.extraTexts = [textLayer({ xMm: current.card.widthMm + 5 })];
      }),
    );
    expect(prepared.issues.some((entry) => entry.code === 'layers-out-of-card')).toBe(
      true,
    );
    // A warning never blocks the export.
    expect(prepared.canExport).toBe(true);
  });
});

describe('prepareDocument · card background mode', () => {
  it('allows export with a solid-colour background and no image', () => {
    const prepared = prepareDocument(
      build((current) => {
        current.image = null;
        current.cardBackground = { kind: 'color', colorHex: '#ff8800' };
      }),
    );
    expect(codes(prepared.issues).has('image-missing')).toBe(false);
    expect(prepared.issues.some((entry) => entry.severity === 'error')).toBe(false);
    expect(prepared.canExport).toBe(true);
  });

  it('still blocks export with the image background mode and no image', () => {
    const prepared = prepareDocument(build((current) => (current.image = null)));
    expect(prepared.issues.some((entry) => entry.code === 'image-missing')).toBe(true);
    expect(prepared.canExport).toBe(false);
  });

  it('reports an invalid colour when the background mode is colour', () => {
    const prepared = prepareDocument(
      build((current) => {
        current.cardBackground = { kind: 'color', colorHex: 'rojo' };
      }),
    );
    expect(
      prepared.issues.some((entry) => entry.code === 'card-background-invalid'),
    ).toBe(true);
    expect(prepared.canExport).toBe(false);
  });
});