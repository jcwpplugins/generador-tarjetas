import { describe, expect, it } from 'vitest';
import {
  centerTemplateX,
  centerTemplateY,
  clamp,
  createDefaultTemplate,
  fontAssetPath,
  fontFileName,
  fontSupportsBold,
  fontSupportsItalic,
  FONT_CATALOG,
  isHexColor,
  measureTextInk,
  parseHexColor,
  resolveText,
  textWidthMm,
} from '../src/domain/typography';
import { imageFitRect, rotatedTextBoxCenterOffset } from '../src/domain/geometry';
import type { FontMetrics, TextTemplate } from '../src/domain/types';
import { FONT_FAMILIES, PT_TO_MM } from '../src/domain/types';

const metrics: FontMetrics = {
  unitsPerEm: 1000,
  ascent: 800,
  descent: -200,
  advanceWidthUnits: (text: string) => Array.from(text).length * 500,
};

const card = { widthMm: 100, heightMm: 100 };

function template(overrides: Partial<TextTemplate> = {}): TextTemplate {
  return {
    family: 'inter',
    fontSizePt: 18,
    color: '#ffffff',
    bold: false,
    italic: false,
    hAlign: 'center',
    vAlign: 'middle',
    xMm: 50,
    yMm: 50,
    rotationDeg: 0,
    maxWidthMm: 80,
    autoFit: true,
    minFontSizePt: 2,
    allowOverflow: false,
    opacity: 1,
    ...overrides,
  };
}

describe('text measurement and auto-fit', () => {
  it('measures the text with the font metrics', () => {
    // 5 glyphs × 0.5 em × 18 pt = 45 pt = 15.875 mm
    expect(textWidthMm('María', 18, metrics)).toBeCloseTo(15.875, 3);
  });

  it('leaves short names at the configured size', () => {
    const resolved = resolveText('María', template(), card, { metrics });
    expect(resolved.fontSizePt).toBe(18);
    expect(resolved.autoFitted).toBe(false);
    expect(resolved.widthMm).toBeCloseTo(15.875, 3);
  });

  it('shrinks only names that exceed the maximum width', () => {
    const longName = 'Nombre'.repeat(20); // 120 chars
    const resolved = resolveText(longName, template(), card, { metrics });
    expect(resolved.autoFitted).toBe(true);
    expect(resolved.fontSizePt).toBeLessThan(18);
    expect(resolved.widthMm).toBeLessThanOrEqual(80.01);
    expect(resolved.fontSizePt).toBeGreaterThanOrEqual(2);
  });

  it('respects the minimum font size even if the name still does not fit', () => {
    const longName = 'X'.repeat(200);
    const resolved = resolveText(
      longName,
      template({ minFontSizePt: 10 }),
      card,
      { metrics },
    );
    expect(resolved.fontSizePt).toBe(10);
    expect(resolved.autoFitted).toBe(true);
    expect(resolved.widthMm).toBeGreaterThan(80);
  });

  it('does not auto-fit when the option is disabled', () => {
    const resolved = resolveText('X'.repeat(100), template({ autoFit: false }), card, {
      metrics,
    });
    expect(resolved.fontSizePt).toBe(18);
    expect(resolved.widthMm).toBeGreaterThan(100);
  });

  it('caps the maximum width at the card width', () => {
    const resolved = resolveText(
      'X'.repeat(100),
      template({ maxWidthMm: 500 }),
      card,
      { metrics },
    );
    expect(resolved.widthMm).toBeLessThanOrEqual(100.01);
  });
});

describe('anchor and baseline geometry', () => {
  it('nearest clamp keeps the helper safe', () => {
    expect(clamp(5, 0, 10)).toBe(5);
    expect(clamp(-4, 0, 10)).toBe(0);
    expect(clamp(44, 0, 10)).toBe(10);
  });

  it('clamps a left-aligned name inside the card', () => {
    const resolved = resolveText('AB', template({ hAlign: 'left', xMm: 99 }), card, {
      metrics,
    });
    // AB = 6.35 mm wide → maximum left edge is 93.65 mm
    expect(resolved.anchorXmm).toBeCloseTo(93.65, 3);
    expect(resolved.leftMm).toBeCloseTo(93.65, 3);
  });

  it('clamps a centred name inside the card', () => {
    const resolved = resolveText(
      'AB',
      template({ hAlign: 'center', xMm: 0 }),
      card,
      { metrics },
    );
    expect(resolved.anchorXmm).toBeCloseTo(3.175, 3);
    expect(resolved.leftMm).toBeCloseTo(0, 3);
  });

  it('clamps a right-aligned name inside the card', () => {
    const resolved = resolveText(
      'AB',
      template({ hAlign: 'right', xMm: 1 }),
      card,
      { metrics },
    );
    expect(resolved.anchorXmm).toBeCloseTo(6.35, 3);
    expect(resolved.leftMm).toBeCloseTo(0, 3);
  });

  it('allows overflow when explicitly enabled', () => {
    const resolved = resolveText(
      'AB',
      template({ allowOverflow: true, xMm: 120, yMm: -10 }),
      card,
      { metrics },
    );
    expect(resolved.anchorXmm).toBe(120);
    expect(resolved.anchorYmm).toBe(-10);
  });

  it('computes baselines that match each vertical alignment', () => {
    const ascent = (800 / 1000) * 18 * (25.4 / 72);
    const descent = (200 / 1000) * 18 * (25.4 / 72);

    const top = resolveText('AB', template({ vAlign: 'top', yMm: 10 }), card, {
      metrics,
    });
    expect(top.baselineYmm).toBeCloseTo(10 + ascent, 5);

    const middle = resolveText('AB', template({ vAlign: 'middle', yMm: 10 }), card, {
      metrics,
    });
    expect(middle.baselineYmm).toBeCloseTo(10 + (ascent - descent) / 2, 5);

    const bottom = resolveText('AB', template({ vAlign: 'bottom', yMm: 10 }), card, {
      metrics,
    });
    expect(bottom.baselineYmm).toBeCloseTo(10 - descent, 5);
  });

  it('keeps text inside the card vertically', () => {
    const top = resolveText('AB', template({ vAlign: 'top', yMm: 99 }), card, {
      metrics,
    });
    // height = 6.35 mm → max y = 93.65
    expect(top.anchorYmm).toBeCloseTo(93.65, 3);

    const bottom = resolveText(
      'AB',
      template({ vAlign: 'bottom', yMm: 1 }),
      card,
      { metrics },
    );
    expect(bottom.anchorYmm).toBeCloseTo(6.35, 3);
  });

  it('centres the initial template on the card', () => {
    const t = createDefaultTemplate(card);
    expect(t.xMm).toBe(50);
    expect(t.yMm).toBe(70);
    expect(t.maxWidthMm).toBeNull();
    expect(t.fontSizePt).toBe(18);
  });

  it('computes centring anchors for every alignment', () => {
    const width = textWidthMm('AB', 18, metrics); // 6.35 mm
    const height = 18 * PT_TO_MM; // 6.35 mm (ascent 800 + descent 200)
    expect(centerTemplateX(template({ hAlign: 'left' }), 'AB', card, metrics))
      .toBeCloseTo((100 - width) / 2, 5);
    expect(centerTemplateX(template({ hAlign: 'center' }), 'AB', card, metrics))
      .toBeCloseTo(50, 5);
    expect(centerTemplateX(template({ hAlign: 'right' }), 'AB', card, metrics))
      .toBeCloseTo((100 + width) / 2, 5);
    expect(centerTemplateY(template({ vAlign: 'top' }), 'AB', card, metrics))
      .toBeCloseTo((100 - height) / 2, 5);
    expect(centerTemplateY(template({ vAlign: 'middle' }), 'AB', card, metrics))
      .toBeCloseTo(50, 5);
    expect(centerTemplateY(template({ vAlign: 'bottom' }), 'AB', card, metrics))
      .toBeCloseTo((100 + height) / 2, 5);
  });

  it('centres the rotated visual box of the name template', () => {
    const rotated = template({
      hAlign: 'center',
      vAlign: 'middle',
      rotationDeg: 90,
    });
    const resolved = resolveText(
      'AB',
      {
        ...rotated,
        xMm: centerTemplateX(rotated, 'AB', card, metrics),
        yMm: centerTemplateY(rotated, 'AB', card, metrics),
      },
      card,
      { metrics },
    );
    const offset = rotatedTextBoxCenterOffset(
      {
        widthMm: resolved.widthMm,
        ascentMm: resolved.ascentMm,
        descentMm: resolved.descentMm,
      },
      rotated.rotationDeg,
    );
    // resolveText places the box pivot at leftMm/baselineYmm; the rotated
    // box centre is that pivot plus the rotated offset.
    expect(resolved.leftMm + offset.dxMm).toBeCloseTo(50, 5);
    expect(resolved.baselineYmm + offset.dyMm).toBeCloseTo(50, 5);
  });
});

describe('painted ink bounds and persistent centring', () => {
  const glyphBoxes: Record<string, { minX: number; minY: number; maxX: number; maxY: number }> = {
    C: { minX: 55, minY: -15, maxX: 465, maxY: 710 },
    J: { minX: -35, minY: -130, maxX: 420, maxY: 730 },
    I: { minX: 170, minY: 0, maxX: 330, maxY: 690 },
  };
  const inkMetrics: FontMetrics = {
    unitsPerEm: 1000,
    ascent: 800,
    descent: -200,
    advanceWidthUnits: (text: string) => Array.from(text).length * 500,
    textBoundsUnits: (text: string) => glyphBoxes[text] ?? null,
  };

  it('uses real glyph ink bounds when available and falls back otherwise', () => {
    const ink = measureTextInk('I', 18, inkMetrics);
    const scale = (18 * PT_TO_MM) / 1000;
    expect(ink.inkBased).toBe(true);
    expect(ink.minXMm).toBeCloseTo(170 * scale, 6);
    expect(ink.maxXMm).toBeCloseTo(330 * scale, 6);
    expect(ink.minYMm).toBeCloseTo(-690 * scale, 6);
    expect(ink.maxYMm).toBeCloseTo(0, 6);
    expect(ink.widthMm).toBeCloseTo(160 * scale, 6);
    expect(ink.heightMm).toBeCloseTo(690 * scale, 6);

    const fallback = measureTextInk('I', 18, metrics);
    expect(fallback.inkBased).toBe(false);
    expect(fallback.minXMm).toBe(0);
    expect(fallback.widthMm).toBeCloseTo(textWidthMm('I', 18, metrics), 6);
    expect(fallback.heightMm).toBeCloseTo((1.0 * 18 * PT_TO_MM), 6);
  });

  it('centres the real ink box of different glyphs with persistent flags', () => {
    for (const letter of ['C', 'J', 'I']) {
      const resolved = resolveText(
        letter,
        template({ centerX: true, centerY: true, xMm: 3, yMm: 7 }),
        card,
        { metrics: inkMetrics },
      );
      const ink = measureTextInk(letter, resolved.fontSizePt, inkMetrics);
      expect(resolved.leftMm + ink.centerXMm).toBeCloseTo(50, 6);
      expect(resolved.baselineYmm + ink.centerYMm).toBeCloseTo(50, 6);
      expect(resolved.inkWidthMm).toBeCloseTo(ink.widthMm, 6);
      expect(resolved.inkHeightMm).toBeCloseTo(ink.heightMm, 6);
    }
  });

  it('centres each axis independently and recomputes when text or rotation changes', () => {
    const onlyX = template({ centerX: true, centerY: false, xMm: 3, yMm: 70 });
    const first = resolveText('J', onlyX, card, { metrics: inkMetrics });
    const firstInk = measureTextInk('J', 18, inkMetrics);
    expect(first.leftMm + firstInk.centerXMm).toBeCloseTo(50, 6);
    // Vertical centring is off, so the anchor stays at its configured Y.
    expect(first.anchorYmm).toBeCloseTo(70, 6);

    const widerCard = { widthMm: 120, heightMm: 80 };
    const movedCard = resolveText('C', onlyX, widerCard, { metrics: inkMetrics });
    const movedInk = measureTextInk('C', 18, inkMetrics);
    expect(movedCard.leftMm + movedInk.centerXMm).toBeCloseTo(60, 6);
    expect(movedCard.anchorYmm).toBeCloseTo(70, 6);

    const rotated = resolveText(
      'I',
      template({
        centerX: true,
        centerY: true,
        rotationDeg: 90,
        hAlign: 'left',
        vAlign: 'bottom',
      }),
      card,
      { metrics: inkMetrics },
    );
    // At 90° the rotated ink box is centred around the baseline-left pivot.
    const ink = measureTextInk('I', 18, inkMetrics);
    const dx = ink.centerXMm * 0 - ink.centerYMm * 1;
    const dy = ink.centerXMm * 1 + ink.centerYMm * 0;
    expect(rotated.leftMm + dx).toBeCloseTo(50, 6);
    expect(rotated.baselineYmm + dy).toBeCloseTo(50, 6);
  });
});

describe('image fitting', () => {
  it('covers the card and crops the overflow', () => {
    const fit = imageFitRect(100, 100, 200, 100, 'cover');
    expect(fit.width).toBe(200);
    expect(fit.height).toBe(100);
    expect(fit.x).toBe(-50);
    expect(fit.y).toBe(0);
  });

  it('contains the image and letterboxes the free space', () => {
    const fit = imageFitRect(100, 100, 200, 100, 'contain');
    expect(fit.width).toBe(100);
    expect(fit.height).toBe(50);
    expect(fit.x).toBe(0);
    expect(fit.y).toBe(25);
  });

  it('does not deform a portrait image', () => {
    const fit = imageFitRect(100, 50, 100, 200, 'contain');
    expect(fit.width).toBeCloseTo(25, 5);
    expect(fit.height).toBe(50);
    expect(fit.x).toBeCloseTo(37.5, 5);
    expect(fit.y).toBe(0);
  });
});

describe('colours and fonts', () => {
  it('parses hex colours into components', () => {
    expect(parseHexColor('#ffff00')).toEqual({ r: 1, g: 1, b: 0 });
    expect(parseHexColor('#0a0b0c').r).toBeCloseTo(10 / 255, 6);
    expect(parseHexColor('#fff')).toEqual({ r: 1, g: 1, b: 1 });
    expect(parseHexColor('not-a-colour')).toEqual({ r: 1, g: 1, b: 1 });
  });

  it('validates hex colours for the form', () => {
    expect(isHexColor('#abc')).toBe(true);
    expect(isHexColor('#A1B2C3')).toBe(true);
    expect(isHexColor('A1B2C3')).toBe(true);
    expect(isHexColor('#12')).toBe(false);
    expect(isHexColor('red')).toBe(false);
  });

  it('maps style combinations to the correct font files', () => {
    expect(fontFileName('inter', false, false)).toBe('inter-400-normal.ttf');
    expect(fontFileName('inter', true, true)).toBe('inter-700-normal.ttf');
    expect(fontFileName('fruktur', false, true)).toBe('fruktur-400-italic.ttf');
    expect(fontFileName('pacifico', true, false)).toBe('pacifico-400-normal.ttf');
    expect(fontFileName('times-new-roman', false, false)).toBe(
      'times-new-roman-400-normal.ttf',
    );
    expect(fontFileName('times-new-roman', true, false)).toBe(
      'times-new-roman-700-normal.ttf',
    );
    expect(fontFileName('times-new-roman', false, true)).toBe(
      'times-new-roman-400-italic.ttf',
    );
    expect(fontFileName('times-new-roman', true, true)).toBe(
      'times-new-roman-700-italic.ttf',
    );
  });

  it('exposes real bold and italic support for every family', () => {
    expect(fontSupportsBold('inter')).toBe(true);
    expect(fontSupportsBold('pacifico')).toBe(false);
    expect(fontSupportsItalic('fruktur')).toBe(true);
    expect(fontSupportsItalic('inter')).toBe(false);
    expect(FONT_CATALOG['rubik-spray-paint'].label).toBe('Rubik Spray Paint');
    expect(FONT_CATALOG['times-new-roman']).toMatchObject({
      label: 'Times New Roman',
      cssName: 'Tarjetas Times New Roman',
      category: 'Serif',
      supportsBold: true,
      supportsItalic: true,
    });
    expect(fontSupportsBold('times-new-roman')).toBe(true);
    expect(fontSupportsItalic('times-new-roman')).toBe(true);
    expect(fontAssetPath('times-new-roman', true, true)).toBe(
      '/fonts/google/times-new-roman-700-italic.ttf',
    );
    expect(FONT_CATALOG.bellarina).toMatchObject({
      label: 'Bellarina',
      cssName: 'Tarjetas Bellarina',
      category: 'Script',
      supportsBold: false,
      supportsItalic: false,
    });
    expect(fontAssetPath('bellarina', false, false)).toBe(
      '/fonts/google/bellarina-400-normal.otf',
    );
    expect(FONT_CATALOG['photograph-signature']).toMatchObject({
      label: 'Photograph Signature',
      cssName: 'Tarjetas Photograph Signature',
      category: 'Script',
      supportsBold: false,
      supportsItalic: false,
    });
    expect(fontAssetPath('photograph-signature', true, true)).toBe(
      '/fonts/google/photograph-signature-400-normal.ttf',
    );
    expect(FONT_CATALOG.amarillo).toMatchObject({
      label: 'Amarillo',
      cssName: 'Tarjetas Amarillo',
      category: 'Script',
      supportsBold: false,
      supportsItalic: false,
    });
    expect(fontAssetPath('amarillo', false, false)).toBe(
      '/fonts/google/amarillo-400-normal.otf',
    );
    expect(FONT_CATALOG.charline).toMatchObject({
      label: 'Charline',
      cssName: 'Tarjetas Charline',
      category: 'Script',
      supportsBold: false,
      supportsItalic: false,
    });
    expect(fontAssetPath('charline', true, true)).toBe(
      '/fonts/google/charline-400-normal.otf',
    );
    expect(FONT_CATALOG.crafting).toMatchObject({
      label: 'Crafting',
      cssName: 'Tarjetas Crafting',
      category: 'Script',
      supportsBold: false,
      supportsItalic: false,
    });
    expect(fontAssetPath('crafting', false, false)).toBe(
      '/fonts/google/crafting-400-normal.ttf',
    );
    expect(FONT_FAMILIES).toHaveLength(22);
  });
});
