import type {
  BackgroundImage,
  CardSize,
  FontFamily,
  ImageLayer,
  TextLayer,
} from './types';
import { PT_TO_MM } from './types';
import { fontVariant } from './typography';

/**
 * Helpers for the inherited text and image layers. Layers belong to the card
 * design: every card in the document draws the very same ones, and only the
 * per-card name changes.
 */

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
    ...overrides,
  };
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
 * Approximate width of a text layer, used only for the on-screen hit area.
 * The PDF and the preview draw the real glyphs; this never affects geometry.
 */
export function textLayerApproxWidthMm(layer: TextLayer): number {
  const characters = Array.from(layer.text).length;
  return Math.max(2, characters * layer.fontSizePt * PT_TO_MM * 0.6);
}

export function textLayerApproxHeightMm(layer: TextLayer): number {
  return Math.max(1, layer.fontSizePt * PT_TO_MM * 1.2);
}
