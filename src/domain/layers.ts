import type {
  AppConfig,
  BackgroundImage,
  CardSize,
  FontFamily,
  FontMetrics,
  ImageLayer,
  LayerPositionMm,
  TextLayer,
  TextTemplate,
} from './types';
import { rotateOffsetMm } from './geometry';
import { PT_TO_MM } from './types';
import { fontVariant, measureTextInk, resolveFontMetrics } from './typography';

/**
 * Helpers for the inherited text and image layers. Layers belong to the card
 * design: every card in the document draws the very same ones, and only the
 * per-card name changes.
 */

/** Stable id of the per-card full name element. */
export const NAME_ELEMENT_ID = 'name';

/** Stable id of the optional variable layer that shows the name's initial. */
export const INITIAL_LAYER_ID = 'initial';

type ElementConfigSlice = Pick<
  AppConfig,
  'showName' | 'initialLayer' | 'extraTexts' | 'extraImages'
>;

/**
 * Default back-to-front stacking order. It preserves the original behaviour:
 * decorative images stay at the back, followed by the name, the optional
 * initial and finally the extra text layers.
 */
export function defaultElementOrder(config: ElementConfigSlice): string[] {
  const ids: string[] = [];
  for (const layer of config.extraImages) ids.push(layer.id);
  // The name always keeps its slot, even while hidden, so toggling
  // "Mostrar nombre" back on restores its stacking position. The initial
  // layer also keeps its slot while hidden ("Mostrar Inicial de nombre" off).
  ids.push(NAME_ELEMENT_ID);
  if (config.initialLayer) ids.push(INITIAL_LAYER_ID);
  for (const layer of config.extraTexts) ids.push(layer.id);
  return ids;
}

/**
 * Returns the effective back-to-front order for the current elements. Stored
 * order entries that no longer exist are ignored and any newly added element
 * is appended on top, so renderers always have a complete, duplicate-free list.
 */
export function resolveElementOrder(
  config: ElementConfigSlice & Pick<AppConfig, 'elementOrder'>,
): string[] {
  const fallback = defaultElementOrder(config);
  const valid = new Set(fallback);
  const result: string[] = [];
  const seen = new Set<string>();
  for (const id of config.elementOrder ?? []) {
    if (typeof id !== 'string' || !valid.has(id) || seen.has(id)) continue;
    seen.add(id);
    result.push(id);
  }
  for (const id of fallback) {
    if (seen.has(id)) continue;
    seen.add(id);
    result.push(id);
  }
  return result;
}

/**
 * Moves an element by `delta` positions in the back-to-front order. A positive
 * delta brings it towards the front; a negative one sends it backwards.
 */
export function moveElementInOrder(
  order: string[],
  id: string,
  delta: number,
): string[] {
  const index = order.indexOf(id);
  if (index < 0) return order;
  const target = Math.min(
    order.length - 1,
    Math.max(0, index + Math.sign(delta)),
  );
  if (target === index) return order;
  const next = [...order];
  const [moved] = next.splice(index, 1);
  next.splice(target, 0, moved);
  return next;
}

/**
 * Moves `sourceId` to the slot occupied by `targetId`, keeping the rest of the
 * order unchanged. Used by drag-and-drop reordering in the element list.
 */
export function placeElementInOrder(
  order: string[],
  sourceId: string,
  targetId: string,
): string[] {
  const sourceIndex = order.indexOf(sourceId);
  const targetIndex = order.indexOf(targetId);
  if (sourceIndex < 0 || targetIndex < 0 || sourceIndex === targetIndex) {
    return order;
  }
  const next = [...order];
  const [moved] = next.splice(sourceIndex, 1);
  next.splice(Math.min(Math.max(targetIndex, 0), next.length), 0, moved);
  return next;
}

let layerCounter = 0;

/** Stable-enough unique id for a new layer (no crypto dependency). */
export function createLayerId(prefix = 'layer'): string {
  layerCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${layerCounter.toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 6)}`;
}

/** Key used to cache one font file per family + real style combination. */
export function fontKey(
  family: FontFamily,
  bold: boolean,
  italic: boolean,
): string {
  return `${family}|${fontVariant(bold, italic)}`;
}

export function createTextLayer(
  card: CardSize,
  overrides: Partial<TextLayer> = {},
): TextLayer {
  return {
    id: createLayerId('text'),
    text: 'Texto',
    fontFamily: 'inter',
    fontSizePt: 12,
    color: '#ffffff',
    bold: false,
    italic: false,
    rotationDeg: 0,
    xMm: card.widthMm / 2,
    yMm: card.heightMm / 2,
    opacity: 1,
    centerX: false,
    centerY: false,
    ...overrides,
  };
}

/**
 * Creates the optional variable initial layer using the name's current style.
 * It starts above the name so both texts remain visible until the user moves
 * or restyles the layer. Its `text` field is ignored: each card prints its own
 * first letter.
 */
export interface CreateInitialLayerOptions {
  /** Sample letter used to centre the layer with real glyph metrics. */
  text?: string;
  metrics?: FontMetrics | null;
}

export function createInitialLayer(
  card: CardSize,
  style: Pick<
    TextTemplate,
    'family' | 'fontSizePt' | 'color' | 'bold' | 'italic'
  >,
  options: CreateInitialLayerOptions = {},
): TextLayer {
  const fontSizePt = Math.min(500, Math.max(1, style.fontSizePt));
  const sample =
    options.text && Array.from(options.text).length > 0
      ? options.text
      : 'M';
  const font = resolveFontMetrics(options.metrics, style.family);
  const layer: TextLayer = {
    id: INITIAL_LAYER_ID,
    text: '',
    fontFamily: style.family,
    fontSizePt,
    color: style.color,
    bold: style.bold,
    italic: style.italic,
    rotationDeg: 0,
    xMm: card.widthMm / 2,
    yMm: card.heightMm * 0.3,
    opacity: 1,
    // The initial starts horizontally centred; keeping the flag on makes each
    // card's own letter (with its own width and side bearings) stay centred.
    centerX: true,
    centerY: false,
  };
  layer.xMm = Math.max(0, centerTextLayerX(layer, sample, card, font));
  return layer;
}

/**
 * Creates a decorative image layer sized to 40 % of the card width, keeping
 * the source aspect ratio and centring it inside the card.
 */
export function createImageLayer(
  image: BackgroundImage,
  card: CardSize,
  overrides: Partial<ImageLayer> = {},
): ImageLayer {
  const ratio =
    image.widthPx > 0 && image.heightPx > 0
      ? image.heightPx / image.widthPx
      : 1;
  let widthMm = card.widthMm * 0.4;
  let heightMm = widthMm * ratio;
  if (heightMm > card.heightMm * 0.8) {
    heightMm = card.heightMm * 0.8;
    widthMm = heightMm / ratio;
  }
  return {
    id: createLayerId('image'),
    dataUrl: image.dataUrl,
    mimeType: image.mimeType,
    xMm: (card.widthMm - widthMm) / 2,
    yMm: (card.heightMm - heightMm) / 2,
    widthMm,
    heightMm,
    rotationDeg: 0,
    flipX: false,
    flipY: false,
    opacity: 1,
    centerX: false,
    centerY: false,
    ...overrides,
  };
}

/** Keeps a text layer's baseline anchor inside the card. */
export function clampTextLayer(layer: TextLayer, card: CardSize): TextLayer {
  return {
    ...layer,
    xMm: Math.min(Math.max(layer.xMm, 0), card.widthMm),
    yMm: Math.min(Math.max(layer.yMm, 0), card.heightMm),
  };
}

/** Smallest part of an image layer that must stay over the card, in mm. */
export const MIN_IMAGE_VISIBLE_MM = 3;

/**
 * Allows an image layer to hang outside the card so only the wanted area is
 * shown, while keeping a grabbable part of it over the card. The card clips the
 * overflow in both the preview and the PDF.
 */
export function clampImageLayer(layer: ImageLayer, card: CardSize): ImageLayer {
  const visibleX = Math.min(MIN_IMAGE_VISIBLE_MM, layer.widthMm);
  const visibleY = Math.min(MIN_IMAGE_VISIBLE_MM, layer.heightMm);
  return {
    ...layer,
    xMm: Math.min(
      Math.max(layer.xMm, -layer.widthMm + visibleX),
      card.widthMm - visibleX,
    ),
    yMm: Math.min(
      Math.max(layer.yMm, -layer.heightMm + visibleY),
      card.heightMm - visibleY,
    ),
  };
}

/**
 * Measured text box of a baseline-anchored text layer in millimetres. The
 * figure matches the glyph origin/advance and ascent/descent used by the
 * preview and the PDF, so the editor selection frame fits the real letter or
 * text instead of a character-count approximation.
 */
export interface TextLayerBoxMm {
  leftMm: number;
  topMm: number;
  widthMm: number;
  heightMm: number;
  ascentMm: number;
  descentMm: number;
}

export function textLayerBoxMm(
  text: string,
  layer: Pick<
    TextLayer,
    'fontFamily' | 'fontSizePt' | 'xMm' | 'yMm'
  >,
  metrics: FontMetrics | null = null,
): TextLayerBoxMm {
  const font = resolveFontMetrics(metrics, layer.fontFamily);
  const size = Math.max(1, layer.fontSizePt);
  const ink = measureTextInk(text, size, font);
  return {
    leftMm: layer.xMm + ink.minXMm,
    topMm: layer.yMm + ink.minYMm,
    widthMm: ink.widthMm,
    heightMm: ink.heightMm,
    ascentMm: ink.ascentMm,
    descentMm: ink.descentMm,
  };
}

type TextLayerBoxInput = Pick<
  TextLayer,
  'fontFamily' | 'fontSizePt' | 'xMm' | 'yMm'
> & { rotationDeg?: number };

/** Baseline X that centres a text layer's real glyph box horizontally. */
export function centerTextLayerX(
  layer: TextLayerBoxInput,
  text: string,
  card: CardSize,
  metrics: FontMetrics | null = null,
): number {
  const font = resolveFontMetrics(metrics, layer.fontFamily);
  const ink = measureTextInk(text, Math.max(1, layer.fontSizePt), font);
  const rotated = rotateOffsetMm(
    ink.centerXMm,
    ink.centerYMm,
    layer.rotationDeg ?? 0,
  );
  return card.widthMm / 2 - rotated.dxMm;
}

/** Baseline Y that centres a text layer's real glyph box vertically. */
export function centerTextLayerY(
  layer: TextLayerBoxInput,
  text: string,
  card: CardSize,
  metrics: FontMetrics | null = null,
): number {
  const font = resolveFontMetrics(metrics, layer.fontFamily);
  const ink = measureTextInk(text, Math.max(1, layer.fontSizePt), font);
  const rotated = rotateOffsetMm(
    ink.centerXMm,
    ink.centerYMm,
    layer.rotationDeg ?? 0,
  );
  return card.heightMm / 2 - rotated.dyMm;
}

/** Left X that centres an image layer's unrotated box horizontally. */
export function centerImageLayerX(
  layer: Pick<ImageLayer, 'widthMm'>,
  card: CardSize,
): number {
  return (card.widthMm - layer.widthMm) / 2;
}

/** Top Y that centres an image layer's unrotated box vertically. */
export function centerImageLayerY(
  layer: Pick<ImageLayer, 'heightMm'>,
  card: CardSize,
): number {
  return (card.heightMm - layer.heightMm) / 2;
}

/**
 * Effective baseline-left anchor of a text layer after applying its persistent
 * centring flags. Callers that render or edit the layer must use this position
 * so preview, editor and PDF agree even when text or card size changes.
 */
export function resolveTextLayerPosition(
  layer: TextLayer,
  text: string,
  card: CardSize,
  metrics: FontMetrics | null = null,
): LayerPositionMm {
  return {
    xMm: layer.centerX ? centerTextLayerX(layer, text, card, metrics) : layer.xMm,
    yMm: layer.centerY ? centerTextLayerY(layer, text, card, metrics) : layer.yMm,
  };
}

/** Effective top-left position of an image layer after its centring flags. */
export function resolveImageLayerPosition(
  layer: ImageLayer,
  card: CardSize,
): LayerPositionMm {
  return {
    xMm: layer.centerX ? centerImageLayerX(layer, card) : layer.xMm,
    yMm: layer.centerY ? centerImageLayerY(layer, card) : layer.yMm,
  };
}

/**
 * Approximate width of a text layer, kept for compatibility. Editor geometry
 * and centring now use `textLayerBoxMm` with real font metrics.
 */
export function textLayerApproxWidthMm(layer: TextLayer): number {
  const characters = Array.from(layer.text).length;
  return Math.max(2, characters * layer.fontSizePt * PT_TO_MM * 0.6);
}

export function textLayerApproxHeightMm(layer: TextLayer): number {
  return Math.max(1, layer.fontSizePt * PT_TO_MM * 1.2);
}
