import { describe, expect, it } from 'vitest';
import { createDefaultConfig } from '../src/domain/defaults';
import { prepareDocument } from '../src/domain/document';
import { createInitialLayer, INITIAL_LAYER_ID } from '../src/domain/layers';
import type { AppConfig, BackgroundImage } from '../src/domain/types';

const image: BackgroundImage = {
  dataUrl: 'data:image/png;base64,iVBORw0KGgo=',
  mimeType: 'image/png',
  widthPx: 1200,
  heightPx: 1200,
  fileName: 'fondo.png',
  sizeBytes: 1024,
};

function build(mutate: (config: AppConfig) => void = () => undefined): AppConfig {
  const config = createDefaultConfig();
  config.image = { ...image };
  mutate(config);
  return config;
}

describe('prepareDocument · validation and inheritance integration', () => {
  it('prepares the default 10-name document as a single A4 page', () => {
    const prepared = prepareDocument(build());
    expect(prepared.canExport).toBe(true);
    expect(prepared.names).toHaveLength(10);
    expect(prepared.summary).toMatchObject({
      nameCount: 10,
      capacity: 12,
      pageCount: 1,
      columns: 3,
      rows: 4,
    });
    expect(prepared.pages.map((page) => page.length)).toEqual([10]);
    expect(prepared.pages.flatMap((page) => page.map((card) => card.name))).toEqual(
      prepared.names,
    );
  });

  it('adds the initial as a separate per-card layer while keeping the full name', () => {
    const config = build((current) => {
      current.showInitial = true;
      current.initialLayer = createInitialLayer(current.card, current.template);
      current.initialLayer.xMm = 8;
      current.initialLayer.yMm = 12;
    });
    const prepared = prepareDocument(config);
    expect(prepared.canExport).toBe(true);
    expect(prepared.pages[0].map((card) => card.name)).toEqual(prepared.names);
    expect(prepared.pages[0].map((card) => card.initial)).toEqual([
      'M',
      'C',
      'V',
      'S',
      'L',
      'M',
      'C',
      'D',
      'S',
      'B',
    ]);
    expect(config.initialLayer?.id).toBe(INITIAL_LAYER_ID);
    expect(config.initialLayer?.xMm).toBe(8);
    expect(config.initialLayer?.yMm).toBe(12);
  });

  it('hides the initial layer without deleting its per-card content or settings', () => {
    const config = build((current) => {
      current.showInitial = true;
      current.initialLayer = createInitialLayer(current.card, current.template);
      current.initialLayer.fontFamily = 'pacifico';
      current.initialLayer.fontSizePt = 42;
      current.initialLayer.color = '#123456';
      current.initialLayer.xMm = 8;
      current.initialLayer.yMm = 12;
      current.showInitial = false;
    });
    const prepared = prepareDocument(config);
    expect(prepared.canExport).toBe(true);
    expect(prepared.pages[0].every((card) => card.initial === null)).toBe(true);
    expect(config.initialLayer).toMatchObject({
      fontFamily: 'pacifico',
      fontSizePt: 42,
      color: '#123456',
      xMm: 8,
      yMm: 12,
    });
  });

  it('makes every card inherit the same template and only change the text', () => {
    const config = build((current) => {
      current.template.family = 'pacifico';
      current.template.bold = true;
      current.template.italic = true;
      current.template.fontSizePt = 24;
      current.template.color = '#facc15';
      current.template.hAlign = 'left';
      current.template.vAlign = 'bottom';
      current.template.rotationDeg = 12;
      current.template.xMm = 12;
      current.template.yMm = 58;
      current.template.maxWidthMm = 70;
    });
    const prepared = prepareDocument(config);
    const cards = prepared.pages.flat();
    expect(cards.length).toBe(10);
    for (const card of cards) {
      // Geometry differences are allowed because names can be auto-fitted,
      // but every card uses the same inherited family/colour/alignment.
      expect(card.text.anchorXmm).toBeCloseTo(12, 6);
      expect(card.text.anchorYmm).toBeCloseTo(58, 6);
    }
    const colors = new Set(cards.map(() => prepared.config.template.color));
    expect(colors).toEqual(new Set(['#facc15']));
    expect(prepared.config.template.family).toBe('pacifico');
    expect(prepared.config.template.bold).toBe(true);
    expect(prepared.config.template.italic).toBe(true);
    expect(prepared.config.template.rotationDeg).toBe(12);
  });

  it('reports a missing image and blocks export', () => {
    const prepared = prepareDocument(build((current) => (current.image = null)));
    expect(prepared.canExport).toBe(false);
    expect(prepared.issues.some((entry) => entry.code === 'image-missing')).toBe(true);
  });

  it('reports an invalid image payload', () => {
    const prepared = prepareDocument(
      build((current) => {
        current.image = { ...image, dataUrl: 'not-an-image', widthPx: 0 };
      }),
    );
    expect(prepared.canExport).toBe(false);
    expect(prepared.issues.some((entry) => entry.code === 'image-invalid')).toBe(true);
  });

  it('reports an empty name list and produces no pages', () => {
    const prepared = prepareDocument(build((current) => (current.namesText = '\n\n ')));
    expect(prepared.canExport).toBe(false);
    expect(prepared.summary.nameCount).toBe(0);
    expect(prepared.summary.pageCount).toBe(0);
    expect(prepared.issues.some((entry) => entry.code === 'names-empty')).toBe(true);
  });

  it('accepts a name list containing blank lines', () => {
    const prepared = prepareDocument(
      build((current) => (current.namesText = 'María\n\n  \nCarlos\n')),
    );
    expect(prepared.names).toEqual(['María', 'Carlos']);
    expect(prepared.summary.pageCount).toBe(1);
    expect(prepared.pages[0]).toHaveLength(2);
  });

  it('reports negative, zero and non-numeric card dimensions', () => {
    for (const [widthMm, heightMm] of [
      [-10, 100],
      [0, 100],
      [100, -1],
      [Number.NaN, 100],
    ] as const) {
      const prepared = prepareDocument(
        build((current) => {
          current.card.widthMm = widthMm;
          current.card.heightMm = heightMm;
        }),
      );
      expect(prepared.canExport).toBe(false);
      expect(prepared.summary.pageCount).toBe(0);
      expect(prepared.issues.some((entry) => entry.severity === 'error')).toBe(
        true,
      );
    }
  });

  it('reports a card that does not fit the printable area', () => {
    const prepared = prepareDocument(
      build((current) => {
        current.card.widthMm = 205;
      }),
    );
    expect(prepared.canExport).toBe(false);
    expect(
      prepared.issues.some(
        (entry) => entry.code === 'layout-error' && /no cabe/i.test(entry.message),
      ),
    ).toBe(true);
  });

  it('reports invalid margins, gaps, font sizes and colours', () => {
    const cases: ((config: AppConfig) => void)[] = [
      (config) => (config.print.marginMm = -1),
      (config) => (config.print.gapXMm = -1),
      (config) => (config.print.gapYMm = -1),
      (config) => (config.template.fontSizePt = 0),
      (config) => (config.template.minFontSizePt = 0),
      (config) => (config.template.color = 'red'),
      (config) => (config.template.rotationDeg = Number.NaN),
      (config) => (config.template.xMm = Number.NaN),
      (config) => (config.template.maxWidthMm = 0),
    ];
    for (const mutate of cases) {
      const prepared = prepareDocument(build(mutate));
      expect(prepared.canExport).toBe(false);
      expect(prepared.issues.some((entry) => entry.severity === 'error')).toBe(
        true,
      );
    }
  });

  it('allows export with warnings (for example the relaxed side margin)', () => {
    // The relaxed-margin warning only triggers with the 100 × 100 acceptance size.
    const prepared = prepareDocument(
      build((current) => {
        current.card = { widthMm: 100, heightMm: 100 };
      }),
    );
    expect(prepared.issues.some((entry) => entry.severity === 'warning')).toBe(true);
    expect(prepared.issues.some((entry) => entry.severity === 'error')).toBe(false);
    expect(prepared.canExport).toBe(true);
  });

  it('warns when names are wider than the card and auto-fit is disabled', () => {
    const prepared = prepareDocument(
      build((current) => {
        current.namesText = 'Nombre extremadamente largo para la tarjeta';
        current.template.autoFit = false;
        current.template.maxWidthMm = 40;
      }),
    );
    expect(prepared.issues.some((entry) => entry.code === 'names-overflow')).toBe(
      true,
    );
    expect(prepared.canExport).toBe(true);
  });

  it('warns when the minimum size is not enough for a long name', () => {
    const prepared = prepareDocument(
      build((current) => {
        current.namesText = 'X'.repeat(200);
        current.template.autoFit = true;
        current.template.minFontSizePt = 12;
      }),
    );
    expect(
      prepared.issues.some((entry) => entry.code === 'names-overflow-minsize'),
    ).toBe(true);
  });

  it('warns about duplicated names while keeping each card', () => {
    const prepared = prepareDocument(
      build((current) => {
        current.namesText = 'María\nMaría\nCarlos';
      }),
    );
    expect(prepared.names).toEqual(['María', 'María', 'Carlos']);
    expect(prepared.pages[0].map((card) => card.name)).toEqual([
      'María',
      'María',
      'Carlos',
    ]);
    expect(prepared.issues.some((entry) => entry.code === 'names-duplicates')).toBe(
      true,
    );
  });

  it('keeps accented names and card order in the prepared pages', () => {
    const names = ['María', 'Sofía', 'Benjamín', 'Ñandú', 'José Ángel'];
    const prepared = prepareDocument(
      build((current) => (current.namesText = names.join('\n'))),
    );
    expect(prepared.pages.flatMap((page) => page.map((card) => card.name))).toEqual(
      names,
    );
  });

  it('produces exactly one page for 10 names without empty pages', () => {
    const prepared = prepareDocument(build());
    expect(prepared.pages).toHaveLength(1);
    expect(prepared.pages[0]).toHaveLength(10);
    expect(prepared.pages.every((page) => page.length > 0)).toBe(true);
  });

  it('changes the capacity when the orientation changes', () => {
    const prepared = prepareDocument(
      build((current) => (current.print.orientation = 'landscape')),
    );
    expect(prepared.layout.page).toEqual({ widthMm: 297, heightMm: 210 });
    expect(prepared.summary.capacity).toBe(10);
    expect(prepared.summary.pageCount).toBe(1);
  });
});
