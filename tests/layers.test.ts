import { describe, expect, it } from 'vitest';
import {
  createDefaultConfig,
  DEFAULT_CARD_BACKGROUND,
} from '../src/domain/defaults';
import { prepareDocument } from '../src/domain/document';
import {
  centerImageLayerX,
  centerImageLayerY,
  centerTextLayerX,
  centerTextLayerY,
  createInitialLayer,
  defaultElementOrder,
  fontKey,
  INITIAL_LAYER_ID,
  moveElementInOrder,
  NAME_ELEMENT_ID,
  placeElementInOrder,
  resolveElementOrder,
  resolveImageLayerPosition,
  resolveTextLayerPosition,
  textLayerBoxMm,
} from '../src/domain/layers';
import { rotatedTextBoxCenterOffset } from '../src/domain/geometry';
import { PT_TO_MM } from '../src/domain/types';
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
  FontMetrics,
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
    centerX: false,
    centerY: false,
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
    centerX: false,
    centerY: false,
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
    expect(config.showInitial).toBe(false);
    expect(config.initialLayer).toBeNull();
    expect(config.cardBackground).toEqual({
      kind: 'image',
      colorHex: '#ffffff',
      imageOpacity: 1,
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

describe('text layer geometry and centring', () => {
  const card = { widthMm: 50, heightMm: 70 };
  const metrics: FontMetrics = {
    unitsPerEm: 1000,
    ascent: 800,
    descent: -200,
    advanceWidthUnits: (text: string) =>
      Array.from(text).reduce(
        (total, char) => total + (char === 'W' ? 900 : 500),
        0,
      ),
  };

  it('creates the initial layer centred with the real glyph advance', () => {
    const layer = createInitialLayer(
      card,
      {
        family: 'inter',
        fontSizePt: 20,
        color: '#ffffff',
        bold: false,
        italic: false,
      },
      { text: 'W', metrics },
    );
    const glyphWidth = (900 / 1000) * 20 * PT_TO_MM;
    expect(layer.xMm).toBeCloseTo((50 - glyphWidth) / 2, 6);
    expect(layer.yMm).toBeCloseTo(70 * 0.3, 6);
  });

  it('measures the real glyph box around the baseline anchor', () => {
    const layer = textLayer({
      text: 'WW',
      fontSizePt: 24,
      xMm: 12.5,
      yMm: 30,
    });
    const box = textLayerBoxMm('WW', layer, metrics);
    const ascent = 0.8 * 24 * PT_TO_MM;
    const descent = 0.2 * 24 * PT_TO_MM;
    expect(box.leftMm).toBe(12.5);
    expect(box.topMm).toBeCloseTo(30 - ascent, 6);
    expect(box.widthMm).toBeCloseTo((1800 / 1000) * 24 * PT_TO_MM, 6);
    expect(box.ascentMm).toBeCloseTo(ascent, 6);
    expect(box.descentMm).toBeCloseTo(descent, 6);
    expect(box.heightMm).toBeCloseTo(ascent + descent, 6);
  });

  it('centres a text layer baseline box horizontally and vertically', () => {
    const layer = textLayer({ fontSizePt: 24, rotationDeg: 0 });
    const box = textLayerBoxMm('Feliz cumpleaños', layer, metrics);
    const x = centerTextLayerX(layer, 'Feliz cumpleaños', card, metrics);
    const y = centerTextLayerY(layer, 'Feliz cumpleaños', card, metrics);
    expect(x).toBeCloseTo((50 - box.widthMm) / 2, 6);
    expect(y).toBeCloseTo(35 + (box.ascentMm - box.descentMm) / 2, 6);
    const centred = textLayerBoxMm(
      'Feliz cumpleaños',
      { ...layer, xMm: x, yMm: y },
      metrics,
    );
    expect(centred.leftMm + centred.widthMm / 2).toBeCloseTo(25, 6);
    expect(centred.topMm + centred.heightMm / 2).toBeCloseTo(35, 6);
  });

  it('centres the rotated visual box of a text layer', () => {
    const layer = textLayer({
      text: 'Feliz cumpleaños',
      fontSizePt: 24,
      rotationDeg: 90,
    });
    const box = textLayerBoxMm(layer.text, layer, metrics);
    const offset = rotatedTextBoxCenterOffset(
      {
        widthMm: box.widthMm,
        ascentMm: box.ascentMm,
        descentMm: box.descentMm,
      },
      layer.rotationDeg,
    );
    expect(centerTextLayerX(layer, layer.text, card, metrics)).toBeCloseTo(
      25 - offset.dxMm,
      6,
    );
    expect(centerTextLayerY(layer, layer.text, card, metrics)).toBeCloseTo(
      35 - offset.dyMm,
      6,
    );
  });

  it('centres image layers with their unrotated width and height', () => {
    expect(centerImageLayerX({ widthMm: 20 }, card)).toBe(15);
    expect(centerImageLayerY({ heightMm: 10 }, card)).toBe(30);
  });

  const glyphBoxes: Record<
    string,
    { minX: number; minY: number; maxX: number; maxY: number }
  > = {
    C: { minX: 55, minY: -15, maxX: 465, maxY: 710 },
    J: { minX: -35, minY: -130, maxX: 420, maxY: 730 },
    I: { minX: 170, minY: 0, maxX: 330, maxY: 690 },
  };
  const inkMetrics: FontMetrics = {
    ...metrics,
    advanceWidthUnits: () => 500,
    textBoundsUnits: (text: string) => glyphBoxes[text] ?? null,
  };

  it('centres text layers from the real ink box of each glyph', () => {
    for (const letter of ['C', 'J', 'I']) {
      const layer = textLayer({
        text: letter,
        fontSizePt: 24,
        xMm: 3,
        yMm: 7,
        centerX: true,
        centerY: true,
      });
      const position = resolveTextLayerPosition(layer, letter, card, inkMetrics);
      const box = textLayerBoxMm(
        letter,
        { ...layer, xMm: position.xMm, yMm: position.yMm },
        inkMetrics,
      );
      expect(box.leftMm + box.widthMm / 2).toBeCloseTo(card.widthMm / 2, 6);
      expect(box.topMm + box.heightMm / 2).toBeCloseTo(card.heightMm / 2, 6);
    }
  });

  it('keeps layer centring flags per axis and recomputes for card or text changes', () => {
    const layer = textLayer({
      text: 'J',
      fontSizePt: 24,
      xMm: 3,
      yMm: 12,
      centerX: true,
      centerY: false,
    });
    const first = resolveTextLayerPosition(layer, 'J', card, inkMetrics);
    const firstBox = textLayerBoxMm(
      'J',
      { ...layer, xMm: first.xMm, yMm: first.yMm },
      inkMetrics,
    );
    expect(firstBox.leftMm + firstBox.widthMm / 2).toBeCloseTo(25, 6);
    expect(first.yMm).toBe(12);

    const widerCard = { widthMm: 80, heightMm: 60 };
    const moved = resolveTextLayerPosition(layer, 'I', widerCard, inkMetrics);
    const movedBox = textLayerBoxMm(
      'I',
      { ...layer, xMm: moved.xMm, yMm: moved.yMm },
      inkMetrics,
    );
    expect(movedBox.leftMm + movedBox.widthMm / 2).toBeCloseTo(40, 6);
    expect(moved.yMm).toBe(12);
  });

  it('resolves image layer centring per axis and ignores the raw coordinate on active axes', () => {
    const centeredX = imageLayer({
      xMm: 2,
      yMm: 9,
      widthMm: 20,
      heightMm: 10,
      centerX: true,
      centerY: false,
    });
    expect(resolveImageLayerPosition(centeredX, card)).toEqual({
      xMm: 15,
      yMm: 9,
    });
    const both = { ...centeredX, centerX: true, centerY: true };
    expect(resolveImageLayerPosition(both, card)).toEqual({
      xMm: 15,
      yMm: 30,
    });
    const manual = { ...both, centerX: false, centerY: false };
    expect(resolveImageLayerPosition(manual, card)).toEqual({
      xMm: 2,
      yMm: 9,
    });
  });
});

describe('element stacking order', () => {
  it('keeps the original back-to-front default order', () => {
    const config = build((current) => {
      current.extraImages = [imageLayer()];
      current.initialLayer = textLayer({ id: INITIAL_LAYER_ID });
      current.extraTexts = [textLayer()];
    });
    expect(defaultElementOrder(config)).toEqual([
      'imagen-1',
      NAME_ELEMENT_ID,
      INITIAL_LAYER_ID,
      'texto-1',
    ]);
  });

  it('keeps a slot for the initial layer while Mostrar Inicial de nombre is disabled', () => {
    const config = build((current) => {
      current.extraImages = [imageLayer()];
      current.showInitial = false;
      current.initialLayer = textLayer({ id: INITIAL_LAYER_ID });
      current.extraTexts = [textLayer()];
    });
    expect(defaultElementOrder(config)).toEqual([
      'imagen-1',
      NAME_ELEMENT_ID,
      INITIAL_LAYER_ID,
      'texto-1',
    ]);
    expect(resolveElementOrder(config)).toContain(INITIAL_LAYER_ID);
  });

  it('keeps a slot for the name even when Mostrar nombre is disabled', () => {
    const config = build((current) => {
      current.extraImages = [imageLayer()];
      current.showName = false;
      current.extraTexts = [textLayer()];
    });
    expect(defaultElementOrder(config)).toEqual([
      'imagen-1',
      NAME_ELEMENT_ID,
      'texto-1',
    ]);
    expect(resolveElementOrder(config)).toContain(NAME_ELEMENT_ID);
  });

  it('ignores unknown or repeated stored ids and appends new elements on top', () => {
    const config = build((current) => {
      current.extraImages = [imageLayer(), imageLayer({ id: 'imagen-2' })];
      current.extraTexts = [textLayer({ id: 'texto-1' })];
      current.initialLayer = null;
      current.elementOrder = [
        'texto-1',
        'no-existe',
        'texto-1',
        'imagen-1',
        INITIAL_LAYER_ID,
      ];
    });
    // "imagen-2" and the name were missing from the stored order, so they are
    // appended on top; the stale "initial" entry is dropped.
    expect(resolveElementOrder(config)).toEqual([
      'texto-1',
      'imagen-1',
      'imagen-2',
      NAME_ELEMENT_ID,
    ]);
  });

  it('moves elements one step and clamps at both ends', () => {
    const order = ['a', 'b', 'c'];
    expect(moveElementInOrder(order, 'b', 1)).toEqual(['a', 'c', 'b']);
    expect(moveElementInOrder(order, 'b', -1)).toEqual(['b', 'a', 'c']);
    expect(moveElementInOrder(order, 'a', -1)).toBe(order);
    expect(moveElementInOrder(order, 'c', 1)).toBe(order);
    expect(moveElementInOrder(order, 'missing', 1)).toBe(order);
  });

  it('places a dragged element in the target slot', () => {
    const order = ['a', 'b', 'c', 'd'];
    expect(placeElementInOrder(order, 'a', 'c')).toEqual(['b', 'c', 'a', 'd']);
    expect(placeElementInOrder(order, 'd', 'b')).toEqual(['a', 'd', 'b', 'c']);
    expect(placeElementInOrder(order, 'a', 'a')).toBe(order);
    expect(placeElementInOrder(order, 'missing', 'a')).toBe(order);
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
    expect(loaded.config.showName).toBe(true);
    expect(loaded.config.elementOrder).toEqual([NAME_ELEMENT_ID]);
    expect(loaded.config.cardBackground).toEqual(DEFAULT_CARD_BACKGROUND);
  });

  it('sanitises showName and elementOrder independently of the layer lists', () => {
    const sanitized = sanitizeConfig({
      showName: 'yes',
      extraTexts: [{ id: 't1', text: 'Hola' }],
      extraImages: [
        { id: 'i1', dataUrl: 'data:image/png;base64,AAAA', mimeType: 'image/png' },
      ],
      initialLayer: { id: INITIAL_LAYER_ID, text: '', fontFamily: 'inter' },
      elementOrder: ['t1', 't1', 42, 'ghost', 'name', 'i1', INITIAL_LAYER_ID],
    });
    expect(sanitized.showName).toBe(true);
    expect(sanitized.showInitial).toBe(true);
    expect(sanitized.elementOrder).toEqual([
      't1',
      NAME_ELEMENT_ID,
      'i1',
      INITIAL_LAYER_ID,
    ]);

    const hidden = sanitizeConfig({
      showName: false,
      extraTexts: [],
      extraImages: [],
      elementOrder: ['name'],
    });
    expect(hidden.showName).toBe(false);
    expect(hidden.elementOrder).toEqual([NAME_ELEMENT_ID]);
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
      centerX: false,
      centerY: false,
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
      sanitizeConfig({ cardBackground: { kind: 'color', colorHex: '#123456', imageOpacity: 1 } }),
    ).toMatchObject({ cardBackground: { kind: 'color', colorHex: '#123456', imageOpacity: 1 } });
  });

  it('clamps the background image opacity and defaults it to fully opaque', () => {
    expect(sanitizeConfig({}).cardBackground.imageOpacity).toBe(1);
    expect(
      sanitizeConfig({ cardBackground: { kind: 'image', imageOpacity: 0.4 } })
        .cardBackground.imageOpacity,
    ).toBe(0.4);
    expect(
      sanitizeConfig({ cardBackground: { kind: 'image', imageOpacity: 2 } })
        .cardBackground.imageOpacity,
    ).toBe(1);
    expect(
      sanitizeConfig({ cardBackground: { kind: 'image', imageOpacity: -1 } })
        .cardBackground.imageOpacity,
    ).toBe(0);
    expect(
      sanitizeConfig({ cardBackground: { kind: 'image', imageOpacity: 'mucho' } })
        .cardBackground.imageOpacity,
    ).toBe(1);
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
          centerX: true,
          centerY: true,
        }),
      ];
      current.extraImages = [
        imageLayer({ centerX: true, centerY: true }),
        imageLayer({ id: 'imagen-2', widthMm: 20 }),
      ];
      current.showName = false;
      current.elementOrder = [
        'imagen-1',
        'texto-2',
        NAME_ELEMENT_ID,
        'texto-1',
        'imagen-2',
      ];
      current.cardBackground = { kind: 'color', colorHex: '#ff8800', imageOpacity: 1 };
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
  it('resolves persistent centring per card for the initial and once for extra layers', () => {
    const glyphBoxes: Record<
      string,
      { minX: number; minY: number; maxX: number; maxY: number }
    > = {
      C: { minX: 55, minY: -15, maxX: 465, maxY: 710 },
      J: { minX: -35, minY: -130, maxX: 420, maxY: 730 },
      I: { minX: 170, minY: 0, maxX: 330, maxY: 690 },
    };
    const inkMetrics: FontMetrics = {
      unitsPerEm: 1000,
      ascent: 800,
      descent: -200,
      advanceWidthUnits: () => 500,
      textBoundsUnits: (text: string) => glyphBoxes[text] ?? null,
    };
    const config = build((current) => {
      current.namesText = 'Carla\nJulia\nInés';
      current.showInitial = true;
      current.initialLayer = createInitialLayer(
        current.card,
        current.template,
        { text: 'C', metrics: inkMetrics },
      );
      current.initialLayer = {
        ...current.initialLayer,
        fontSizePt: 24,
        xMm: 1,
        yMm: 2,
        centerX: true,
        centerY: true,
      };
      current.extraTexts = [
        textLayer({
          id: 'texto-1',
          text: 'J',
          fontSizePt: 24,
          xMm: 1,
          yMm: 2,
          centerX: true,
          centerY: true,
        }),
      ];
      current.extraImages = [
        imageLayer({
          id: 'imagen-1',
          xMm: 1,
          yMm: 2,
          widthMm: 10,
          heightMm: 10,
          centerX: true,
          centerY: true,
        }),
      ];
    });
    const prepared = prepareDocument(config, {
      layerMetrics: { [fontKey('inter', false, false)]: inkMetrics },
    });
    const cards = prepared.pages.flat();
    expect(cards.map((card) => card.initial)).toEqual(['C', 'J', 'I']);
    for (const card of cards) {
      expect(card.initialPosition).not.toBeNull();
      const box = textLayerBoxMm(
        card.initial!,
        {
          ...config.initialLayer!,
          xMm: card.initialPosition!.xMm,
          yMm: card.initialPosition!.yMm,
        },
        inkMetrics,
      );
      expect(box.leftMm + box.widthMm / 2).toBeCloseTo(25, 6);
      expect(box.topMm + box.heightMm / 2).toBeCloseTo(35, 6);
    }
    const textPosition = prepared.layerPositions['texto-1'];
    expect(textPosition).toBeDefined();
    const textBox = textLayerBoxMm(
      'J',
      { ...config.extraTexts[0], ...textPosition },
      inkMetrics,
    );
    expect(textBox.leftMm + textBox.widthMm / 2).toBeCloseTo(25, 6);
    expect(textBox.topMm + textBox.heightMm / 2).toBeCloseTo(35, 6);
    expect(prepared.layerPositions['imagen-1']).toEqual({
      xMm: 20,
      yMm: 30,
    });
  });

  it('makes every card inherit the same layers and background', () => {
    const config = build((current) => {
      current.extraTexts = [textLayer(), textLayer({ id: 'texto-2', text: 'Otro' })];
      current.extraImages = [imageLayer()];
      current.cardBackground = { kind: 'color', colorHex: '#000000', imageOpacity: 1 };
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
        current.cardBackground = { kind: 'color', colorHex: '#ff8800', imageOpacity: 1 };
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
        current.cardBackground = { kind: 'color', colorHex: 'rojo', imageOpacity: 1 };
      }),
    );
    expect(
      prepared.issues.some((entry) => entry.code === 'card-background-invalid'),
    ).toBe(true);
    expect(prepared.canExport).toBe(false);
  });
});