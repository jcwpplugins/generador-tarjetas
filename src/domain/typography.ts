import type {
  CardSize,
  FontFamily,
  FontMetrics,
  ResolvedText,
  TextTemplate,
} from './types';
import { rotateOffsetMm } from './geometry';
import { FONT_FAMILIES, PT_TO_MM } from './types';

export type FontVariant = 'regular' | 'bold' | 'italic' | 'bolditalic';

export interface FontDefinition {
  label: string;
  /** Local @font-face family, self-hosted for preview and PDF parity. */
  cssName: string;
  category: 'Sans' | 'Redonda' | 'Display' | 'Script' | 'Serif';
  files: Record<FontVariant, string>;
  supportsBold: boolean;
  supportsItalic: boolean;
  /** Approximate average glyph width used only before the TTF is measured. */
  fallbackAverageWidth: number;
}

const FONT_DIRECTORY = '/fonts/google';

/**
 * Fonts are self-hosted TTF files so the browser preview reads the same glyphs
 * and metrics that pdf-lib embeds. The Google Fonts link in index.html exposes
 * the same families while developing and acts as a visual fallback.
 */
export const FONT_CATALOG: Record<FontFamily, FontDefinition> = {
  inter: {
    label: 'Inter',
    cssName: 'Tarjetas Inter',
    category: 'Sans',
    files: {
      regular: 'inter-400-normal.ttf',
      bold: 'inter-700-normal.ttf',
      italic: 'inter-400-normal.ttf',
      bolditalic: 'inter-700-normal.ttf',
    },
    supportsBold: true,
    supportsItalic: false,
    fallbackAverageWidth: 0.55,
  },
  montserrat: {
    label: 'Montserrat',
    cssName: 'Tarjetas Montserrat',
    category: 'Sans',
    files: {
      regular: 'montserrat-700-normal.ttf',
      bold: 'montserrat-800-normal.ttf',
      italic: 'montserrat-700-normal.ttf',
      bolditalic: 'montserrat-800-normal.ttf',
    },
    supportsBold: true,
    supportsItalic: false,
    fallbackAverageWidth: 0.58,
  },
  fredoka: {
    label: 'Fredoka',
    cssName: 'Tarjetas Fredoka',
    category: 'Redonda',
    files: {
      regular: 'fredoka-400-normal.ttf',
      bold: 'fredoka-600-normal.ttf',
      italic: 'fredoka-400-normal.ttf',
      bolditalic: 'fredoka-600-normal.ttf',
    },
    supportsBold: true,
    supportsItalic: false,
    fallbackAverageWidth: 0.55,
  },
  'anton-sc': {
    label: 'Anton SC',
    cssName: 'Tarjetas Anton SC',
    category: 'Display',
    files: {
      regular: 'anton-sc-400-normal.ttf',
      bold: 'anton-sc-400-normal.ttf',
      italic: 'anton-sc-400-normal.ttf',
      bolditalic: 'anton-sc-400-normal.ttf',
    },
    supportsBold: false,
    supportsItalic: false,
    fallbackAverageWidth: 0.42,
  },
  'bowlby-one': {
    label: 'Bowlby One',
    cssName: 'Tarjetas Bowlby One',
    category: 'Display',
    files: {
      regular: 'bowlby-one-400-normal.ttf',
      bold: 'bowlby-one-400-normal.ttf',
      italic: 'bowlby-one-400-normal.ttf',
      bolditalic: 'bowlby-one-400-normal.ttf',
    },
    supportsBold: false,
    supportsItalic: false,
    fallbackAverageWidth: 0.58,
  },
  'bowlby-one-sc': {
    label: 'Bowlby One SC',
    cssName: 'Tarjetas Bowlby One SC',
    category: 'Display',
    files: {
      regular: 'bowlby-one-sc-400-normal.ttf',
      bold: 'bowlby-one-sc-400-normal.ttf',
      italic: 'bowlby-one-sc-400-normal.ttf',
      bolditalic: 'bowlby-one-sc-400-normal.ttf',
    },
    supportsBold: false,
    supportsItalic: false,
    fallbackAverageWidth: 0.62,
  },
  'cherry-bomb-one': {
    label: 'Cherry Bomb One',
    cssName: 'Tarjetas Cherry Bomb One',
    category: 'Display',
    files: {
      regular: 'cherry-bomb-one-400-normal.ttf',
      bold: 'cherry-bomb-one-400-normal.ttf',
      italic: 'cherry-bomb-one-400-normal.ttf',
      bolditalic: 'cherry-bomb-one-400-normal.ttf',
    },
    supportsBold: false,
    supportsItalic: false,
    fallbackAverageWidth: 0.55,
  },
  chicle: {
    label: 'Chicle',
    cssName: 'Tarjetas Chicle',
    category: 'Display',
    files: {
      regular: 'chicle-400-normal.ttf',
      bold: 'chicle-400-normal.ttf',
      italic: 'chicle-400-normal.ttf',
      bolditalic: 'chicle-400-normal.ttf',
    },
    supportsBold: false,
    supportsItalic: false,
    fallbackAverageWidth: 0.5,
  },
  fruktur: {
    label: 'Fruktur',
    cssName: 'Tarjetas Fruktur',
    category: 'Display',
    files: {
      regular: 'fruktur-400-normal.ttf',
      bold: 'fruktur-400-normal.ttf',
      italic: 'fruktur-400-italic.ttf',
      bolditalic: 'fruktur-400-italic.ttf',
    },
    supportsBold: false,
    supportsItalic: true,
    fallbackAverageWidth: 0.55,
  },
  kavoon: {
    label: 'Kavoon',
    cssName: 'Tarjetas Kavoon',
    category: 'Display',
    files: {
      regular: 'kavoon-400-normal.ttf',
      bold: 'kavoon-400-normal.ttf',
      italic: 'kavoon-400-normal.ttf',
      bolditalic: 'kavoon-400-normal.ttf',
    },
    supportsBold: false,
    supportsItalic: false,
    fallbackAverageWidth: 0.55,
  },
  knewave: {
    label: 'Knewave',
    cssName: 'Tarjetas Knewave',
    category: 'Script',
    files: {
      regular: 'knewave-400-normal.ttf',
      bold: 'knewave-400-normal.ttf',
      italic: 'knewave-400-normal.ttf',
      bolditalic: 'knewave-400-normal.ttf',
    },
    supportsBold: false,
    supportsItalic: false,
    fallbackAverageWidth: 0.45,
  },
  'londrina-solid': {
    label: 'Londrina Solid',
    cssName: 'Tarjetas Londrina Solid',
    category: 'Display',
    files: {
      regular: 'londrina-solid-400-normal.ttf',
      bold: 'londrina-solid-900-normal.ttf',
      italic: 'londrina-solid-400-normal.ttf',
      bolditalic: 'londrina-solid-900-normal.ttf',
    },
    supportsBold: true,
    supportsItalic: false,
    fallbackAverageWidth: 0.5,
  },
  'luckiest-guy': {
    label: 'Luckiest Guy',
    cssName: 'Tarjetas Luckiest Guy',
    category: 'Display',
    files: {
      regular: 'luckiest-guy-400-normal.ttf',
      bold: 'luckiest-guy-400-normal.ttf',
      italic: 'luckiest-guy-400-normal.ttf',
      bolditalic: 'luckiest-guy-400-normal.ttf',
    },
    supportsBold: false,
    supportsItalic: false,
    fallbackAverageWidth: 0.55,
  },
  'rubik-spray-paint': {
    label: 'Rubik Spray Paint',
    cssName: 'Tarjetas Rubik Spray Paint',
    category: 'Display',
    files: {
      regular: 'rubik-spray-paint-400-normal.ttf',
      bold: 'rubik-spray-paint-400-normal.ttf',
      italic: 'rubik-spray-paint-400-normal.ttf',
      bolditalic: 'rubik-spray-paint-400-normal.ttf',
    },
    supportsBold: false,
    supportsItalic: false,
    fallbackAverageWidth: 0.58,
  },
  staatliches: {
    label: 'Staatliches',
    cssName: 'Tarjetas Staatliches',
    category: 'Display',
    files: {
      regular: 'staatliches-400-normal.ttf',
      bold: 'staatliches-400-normal.ttf',
      italic: 'staatliches-400-normal.ttf',
      bolditalic: 'staatliches-400-normal.ttf',
    },
    supportsBold: false,
    supportsItalic: false,
    fallbackAverageWidth: 0.45,
  },
  pacifico: {
    label: 'Pacifico',
    cssName: 'Tarjetas Pacifico',
    category: 'Script',
    files: {
      regular: 'pacifico-400-normal.ttf',
      bold: 'pacifico-400-normal.ttf',
      italic: 'pacifico-400-normal.ttf',
      bolditalic: 'pacifico-400-normal.ttf',
    },
    supportsBold: false,
    supportsItalic: false,
    fallbackAverageWidth: 0.45,
  },
  bellarina: {
    label: 'Bellarina',
    cssName: 'Tarjetas Bellarina',
    category: 'Script',
    files: {
      regular: 'bellarina-400-normal.otf',
      bold: 'bellarina-400-normal.otf',
      italic: 'bellarina-400-normal.otf',
      bolditalic: 'bellarina-400-normal.otf',
    },
    supportsBold: false,
    supportsItalic: false,
    fallbackAverageWidth: 0.36,
  },
  'photograph-signature': {
    label: 'Photograph Signature',
    cssName: 'Tarjetas Photograph Signature',
    category: 'Script',
    files: {
      regular: 'photograph-signature-400-normal.ttf',
      bold: 'photograph-signature-400-normal.ttf',
      italic: 'photograph-signature-400-normal.ttf',
      bolditalic: 'photograph-signature-400-normal.ttf',
    },
    supportsBold: false,
    supportsItalic: false,
    fallbackAverageWidth: 0.34,
  },
  amarillo: {
    label: 'Amarillo',
    cssName: 'Tarjetas Amarillo',
    category: 'Script',
    files: {
      regular: 'amarillo-400-normal.otf',
      bold: 'amarillo-400-normal.otf',
      italic: 'amarillo-400-normal.otf',
      bolditalic: 'amarillo-400-normal.otf',
    },
    supportsBold: false,
    supportsItalic: false,
    fallbackAverageWidth: 0.6,
  },
  charline: {
    label: 'Charline',
    cssName: 'Tarjetas Charline',
    category: 'Script',
    files: {
      regular: 'charline-400-normal.otf',
      bold: 'charline-400-normal.otf',
      italic: 'charline-400-normal.otf',
      bolditalic: 'charline-400-normal.otf',
    },
    supportsBold: false,
    supportsItalic: false,
    fallbackAverageWidth: 0.61,
  },
  crafting: {
    label: 'Crafting',
    cssName: 'Tarjetas Crafting',
    category: 'Script',
    files: {
      regular: 'crafting-400-normal.ttf',
      bold: 'crafting-400-normal.ttf',
      italic: 'crafting-400-normal.ttf',
      bolditalic: 'crafting-400-normal.ttf',
    },
    supportsBold: false,
    supportsItalic: false,
    fallbackAverageWidth: 0.36,
  },
  'times-new-roman': {
    label: 'Times New Roman',
    cssName: 'Tarjetas Times New Roman',
    category: 'Serif',
    files: {
      regular: 'times-new-roman-400-normal.ttf',
      bold: 'times-new-roman-700-normal.ttf',
      italic: 'times-new-roman-400-italic.ttf',
      bolditalic: 'times-new-roman-700-italic.ttf',
    },
    supportsBold: true,
    supportsItalic: true,
    fallbackAverageWidth: 0.5,
  },
};

export const FONT_FAMILY_LABELS = Object.fromEntries(
  FONT_FAMILIES.map((family) => [family, FONT_CATALOG[family].label]),
) as Record<FontFamily, string>;

export const FONT_CSS_NAMES = Object.fromEntries(
  FONT_FAMILIES.map((family) => [family, FONT_CATALOG[family].cssName]),
) as Record<FontFamily, string>;

export const FONT_FILES = Object.fromEntries(
  FONT_FAMILIES.map((family) => [family, FONT_CATALOG[family].files]),
) as Record<FontFamily, Record<FontVariant, string>>;

/** Requested style combination, before checking what the family provides. */
export function fontVariant(bold: boolean, italic: boolean): FontVariant {
  if (bold && italic) return 'bolditalic';
  if (bold) return 'bold';
  if (italic) return 'italic';
  return 'regular';
}

/**
 * Resolves the closest real file for a family. Families without a bold or
 * italic cut fall back to regular instead of synthesising a fake weight, so the
 * preview and the embedded PDF always show the same drawing.
 */
export function resolveFontVariant(
  family: FontFamily,
  bold: boolean,
  italic: boolean,
): FontVariant {
  const definition = FONT_CATALOG[family];
  const requested = fontVariant(bold, italic);
  if (requested === 'bolditalic') {
    if (definition.supportsBold && definition.supportsItalic) return 'bolditalic';
    if (definition.supportsBold) return 'bold';
    if (definition.supportsItalic) return 'italic';
    return 'regular';
  }
  if (requested === 'bold' && !definition.supportsBold) return 'regular';
  if (requested === 'italic' && !definition.supportsItalic) return 'regular';
  return requested;
}

export function fontSupportsBold(family: FontFamily): boolean {
  return FONT_CATALOG[family].supportsBold;
}

export function fontSupportsItalic(family: FontFamily): boolean {
  return FONT_CATALOG[family].supportsItalic;
}

export function fontFileName(
  family: FontFamily,
  bold: boolean,
  italic: boolean,
): string {
  return FONT_FILES[family][resolveFontVariant(family, bold, italic)];
}

export function fontAssetPath(
  family: FontFamily,
  bold: boolean,
  italic: boolean,
): string {
  return `${FONT_DIRECTORY}/${fontFileName(family, bold, italic)}`;
}

/**
 * Approximate metrics used only while the real font file is being loaded.
 * Once metrics are available, auto-fit and the text bounding box are exact.
 */
export const FALLBACK_METRICS = Object.fromEntries(
  FONT_FAMILIES.map((family) => [
    family,
    fallbackMetrics(
      1000,
      800,
      -200,
      FONT_CATALOG[family].fallbackAverageWidth,
    ),
  ]),
) as Record<FontFamily, FontMetrics>;

function fallbackMetrics(
  unitsPerEm: number,
  ascent: number,
  descent: number,
  averageWidth: number,
): FontMetrics {
  return {
    unitsPerEm,
    ascent,
    descent,
    advanceWidthUnits: (text: string) =>
      Array.from(text).reduce(
        (total, char) => total + (char === ' ' ? unitsPerEm * 0.318 : unitsPerEm * averageWidth),
        0,
      ),
  };
}

export function resolveFontMetrics(
  metrics: FontMetrics | null | undefined,
  family: FontFamily,
): FontMetrics {
  return metrics ?? FALLBACK_METRICS[family];
}

export function textWidthMm(
  text: string,
  sizePt: number,
  metrics: FontMetrics,
): number {
  return (metrics.advanceWidthUnits(text) / metrics.unitsPerEm) * sizePt * PT_TO_MM;
}

/**
 * Visible ink box of a single-line text relative to its baseline-left origin,
 * in millimetres with Y pointing down. When the metrics provide real outline
 * bounds, the box follows the painted glyphs; otherwise it falls back to the
 * typographic advance/ascent/descent band so measurements remain predictable.
 */
export interface TextInkBoxMm {
  minXMm: number;
  maxXMm: number;
  minYMm: number;
  maxYMm: number;
  widthMm: number;
  heightMm: number;
  /** Positive distance above the baseline (top = -ascentMm). */
  ascentMm: number;
  /** Positive distance below the baseline (bottom = descentMm). */
  descentMm: number;
  /** Box centre relative to the baseline-left origin. */
  centerXMm: number;
  centerYMm: number;
  /** True when the values come from real glyph outline bounds. */
  inkBased: boolean;
}

export function measureTextInk(
  text: string,
  sizePt: number,
  metrics: FontMetrics,
): TextInkBoxMm {
  const unitsPerEm = metrics.unitsPerEm > 0 ? metrics.unitsPerEm : 1000;
  const scale = (sizePt * PT_TO_MM) / unitsPerEm;
  const raw = metrics.textBoundsUnits?.(text) ?? null;
  let minX = 0;
  let maxX = metrics.advanceWidthUnits(text);
  let minY = metrics.descent;
  let maxY = metrics.ascent;
  let inkBased = false;
  if (
    raw &&
    Number.isFinite(raw.minX) &&
    Number.isFinite(raw.minY) &&
    Number.isFinite(raw.maxX) &&
    Number.isFinite(raw.maxY) &&
    raw.maxX >= raw.minX &&
    raw.maxY >= raw.minY &&
    (raw.maxX > raw.minX || raw.maxY > raw.minY)
  ) {
    minX = raw.minX;
    maxX = raw.maxX;
    minY = raw.minY;
    maxY = raw.maxY;
    inkBased = true;
  }
  const minXMm = minX * scale;
  const maxXMm = maxX * scale;
  const minYMm = -maxY * scale;
  const maxYMm = -minY * scale;
  return {
    minXMm,
    maxXMm,
    minYMm,
    maxYMm,
    widthMm: Math.max(0, maxXMm - minXMm),
    heightMm: Math.max(0, maxYMm - minYMm),
    ascentMm: maxY * scale,
    descentMm: -minY * scale,
    centerXMm: ((minX + maxX) / 2) * scale,
    centerYMm: -((minY + maxY) / 2) * scale,
    inkBased,
  };
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function clampAnchorX(
  x: number,
  width: number,
  cardWidth: number,
  align: TextTemplate['hAlign'],
): number {
  if (width >= cardWidth) return clamp(x, 0, cardWidth);
  switch (align) {
    case 'left':
      return clamp(x, 0, cardWidth - width);
    case 'right':
      return clamp(x, width, cardWidth);
    case 'center':
    default:
      return clamp(x, width / 2, cardWidth - width / 2);
  }
}

function clampAnchorY(
  y: number,
  height: number,
  cardHeight: number,
  align: TextTemplate['vAlign'],
): number {
  if (height >= cardHeight) return clamp(y, 0, cardHeight);
  switch (align) {
    case 'top':
      return clamp(y, 0, cardHeight - height);
    case 'bottom':
      return clamp(y, height, cardHeight);
    case 'middle':
    default:
      return clamp(y, height / 2, cardHeight - height / 2);
  }
}

export interface ResolveTextOptions {
  metrics?: FontMetrics | null;
  /** Overrides the template size, useful for tiny thumbnail previews. */
  sizeOverridePt?: number;
}

interface ResolvedTemplateBase {
  size: number;
  autoFitted: boolean;
  widthMm: number;
  ascentMm: number;
  descentMm: number;
  heightMm: number;
  ink: TextInkBoxMm;
}

function measureTemplateText(
  text: string,
  template: TextTemplate,
  card: CardSize,
  metrics: FontMetrics,
  sizeOverridePt?: number,
): ResolvedTemplateBase {
  const baseSize = clamp(
    Number.isFinite(template.fontSizePt) ? template.fontSizePt : 18,
    1,
    500,
  );
  const minSize = clamp(
    Number.isFinite(template.minFontSizePt) ? template.minFontSizePt : 6,
    1,
    baseSize,
  );
  const configuredMax = template.maxWidthMm;
  const maxWidthMm =
    configuredMax !== null && Number.isFinite(configuredMax) && configuredMax > 0
      ? Math.min(configuredMax, card.widthMm)
      : card.widthMm;

  let size = sizeOverridePt ?? baseSize;
  let autoFitted = false;

  if (!sizeOverridePt && template.autoFit) {
    const widthAtBase = textWidthMm(text, baseSize, metrics);
    if (widthAtBase > maxWidthMm + 1e-6) {
      const target = (baseSize * maxWidthMm) / widthAtBase;
      size = Math.max(minSize, Math.floor(target * 10) / 10);
      autoFitted = size < baseSize - 0.05;
    }
  }

  const widthMm = textWidthMm(text, size, metrics);
  const ascentMm = (metrics.ascent / metrics.unitsPerEm) * size * PT_TO_MM;
  const descentMm = (-metrics.descent / metrics.unitsPerEm) * size * PT_TO_MM;
  return {
    size,
    autoFitted,
    widthMm,
    ascentMm,
    descentMm,
    heightMm: ascentMm + descentMm,
    ink: measureTextInk(text, size, metrics),
  };
}

function centeredTemplateAnchorX(
  template: TextTemplate,
  base: ResolvedTemplateBase,
  card: CardSize,
): number {
  const rotated = rotateOffsetMm(
    base.ink.centerXMm,
    base.ink.centerYMm,
    template.rotationDeg,
  );
  const leftMm = card.widthMm / 2 - rotated.dxMm;
  switch (template.hAlign) {
    case 'left':
      return leftMm;
    case 'right':
      return leftMm + base.widthMm;
    case 'center':
    default:
      return leftMm + base.widthMm / 2;
  }
}

function centeredTemplateAnchorY(
  template: TextTemplate,
  base: ResolvedTemplateBase,
  card: CardSize,
): number {
  const rotated = rotateOffsetMm(
    base.ink.centerXMm,
    base.ink.centerYMm,
    template.rotationDeg,
  );
  const baselineY = card.heightMm / 2 - rotated.dyMm;
  switch (template.vAlign) {
    case 'top':
      return baselineY - base.ascentMm;
    case 'bottom':
      return baselineY + base.descentMm;
    case 'middle':
    default:
      return baselineY - (base.ascentMm - base.descentMm) / 2;
  }
}

export function resolveText(
  text: string,
  template: TextTemplate,
  card: CardSize,
  options: ResolveTextOptions = {},
): ResolvedText {
  const metrics = resolveFontMetrics(options.metrics, template.family);
  const base = measureTemplateText(
    text,
    template,
    card,
    metrics,
    options.sizeOverridePt,
  );

  const anchorX = template.centerX
    ? centeredTemplateAnchorX(template, base, card)
    : template.allowOverflow
      ? template.xMm
      : clampAnchorX(template.xMm, base.widthMm, card.widthMm, template.hAlign);
  const anchorY = template.centerY
    ? centeredTemplateAnchorY(template, base, card)
    : template.allowOverflow
      ? template.yMm
      : clampAnchorY(template.yMm, base.heightMm, card.heightMm, template.vAlign);

  let baselineFromAnchor: number;
  switch (template.vAlign) {
    case 'top':
      baselineFromAnchor = base.ascentMm;
      break;
    case 'bottom':
      baselineFromAnchor = -base.descentMm;
      break;
    case 'middle':
    default:
      baselineFromAnchor = (base.ascentMm - base.descentMm) / 2;
      break;
  }

  const baselineY = anchorY + baselineFromAnchor;
  const left =
    template.hAlign === 'left'
      ? anchorX
      : template.hAlign === 'right'
        ? anchorX - base.widthMm
        : anchorX - base.widthMm / 2;

  return {
    fontSizePt: base.size,
    widthMm: base.widthMm,
    ascentMm: base.ascentMm,
    descentMm: base.descentMm,
    heightMm: base.heightMm,
    anchorXmm: anchorX,
    anchorYmm: anchorY,
    baselineYmm: baselineY,
    leftMm: left,
    inkLeftOffsetMm: base.ink.minXMm,
    inkTopOffsetMm: base.ink.minYMm,
    inkWidthMm: base.ink.widthMm,
    inkHeightMm: base.ink.heightMm,
    autoFitted: base.autoFitted,
  };
}

/** Moves the text anchor so its unrotated box is centred in the card. */
export function centerTemplate(
  template: TextTemplate,
  card: CardSize,
): TextTemplate {
  return {
    ...template,
    xMm: card.widthMm / 2,
    yMm: card.heightMm / 2,
  };
}

/**
 * Text-template anchor X that centres the visible text box horizontally in the
 * card, honouring `hAlign`. The template anchor is not always the box centre:
 * with left/right alignment it is the corresponding advance edge.
 */
export function centerTemplateX(
  template: TextTemplate,
  text: string,
  card: CardSize,
  metrics?: FontMetrics | null,
): number {
  const resolvedMetrics = resolveFontMetrics(metrics, template.family);
  const base = measureTemplateText(text, template, card, resolvedMetrics);
  return centeredTemplateAnchorX(template, base, card);
}

/**
 * Text-template anchor Y that centres the visible text box vertically in the
 * card, honouring `vAlign`. For top/bottom alignment the anchor is a box edge
 * rather than the box centre.
 */
export function centerTemplateY(
  template: TextTemplate,
  text: string,
  card: CardSize,
  metrics?: FontMetrics | null,
): number {
  const resolvedMetrics = resolveFontMetrics(metrics, template.family);
  const base = measureTemplateText(text, template, card, resolvedMetrics);
  return centeredTemplateAnchorY(template, base, card);
}

export function createDefaultTemplate(card: CardSize): TextTemplate {
  return {
    family: 'inter',
    fontSizePt: 18,
    color: '#ffffff',
    bold: false,
    italic: false,
    hAlign: 'center',
    vAlign: 'middle',
    xMm: card.widthMm / 2,
    yMm: card.heightMm * 0.7,
    rotationDeg: 0,
    maxWidthMm: null,
    autoFit: false,
    minFontSizePt: 6,
    allowOverflow: false,
    opacity: 1,
    centerX: false,
    centerY: false,
  };
}

export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export function parseHexColor(color: string): RgbColor {
  const normalized = color.trim().replace(/^#/, '');
  const expanded =
    normalized.length === 3
      ? normalized
          .split('')
          .map((char) => char + char)
          .join('')
      : normalized;
  if (!/^[0-9a-fA-F]{6}$/.test(expanded)) {
    return { r: 1, g: 1, b: 1 };
  }
  return {
    r: parseInt(expanded.slice(0, 2), 16) / 255,
    g: parseInt(expanded.slice(2, 4), 16) / 255,
    b: parseInt(expanded.slice(4, 6), 16) / 255,
  };
}

export function isHexColor(color: string): boolean {
  return /^#?([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(color.trim());
}
