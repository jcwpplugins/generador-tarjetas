import type { Rect } from './types';
import { MM_TO_PT, PT_TO_MM } from './types';

export function mmToPt(mm: number): number {
  return mm * MM_TO_PT;
}

export function ptToMm(pt: number): number {
  return pt * PT_TO_MM;
}

export function roundMm(value: number, decimals = 2): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

/**
 * Rectangle (card-relative, mm) where an image must be drawn for `cover` or
 * `contain`. For `cover` the rectangle can extend outside the card; the caller
 * is responsible for clipping it to the card bounds.
 */
export function imageFitRect(
  cardWidthMm: number,
  cardHeightMm: number,
  imageWidthPx: number,
  imageHeightPx: number,
  mode: 'cover' | 'contain',
): Rect {
  if (
    cardWidthMm <= 0 ||
    cardHeightMm <= 0 ||
    imageWidthPx <= 0 ||
    imageHeightPx <= 0
  ) {
    return { x: 0, y: 0, width: cardWidthMm, height: cardHeightMm };
  }
  const scale =
    mode === 'cover'
      ? Math.max(cardWidthMm / imageWidthPx, cardHeightMm / imageHeightPx)
      : Math.min(cardWidthMm / imageWidthPx, cardHeightMm / imageHeightPx);
  const width = imageWidthPx * scale;
  const height = imageHeightPx * scale;
  return {
    x: (cardWidthMm - width) / 2,
    y: (cardHeightMm - height) / 2,
    width,
    height,
  };
}

export interface RotatedTextBoxMm {
  widthMm: number;
  ascentMm: number;
  descentMm: number;
}

/**
 * Centre offset of a text box rotated around its baseline-left pivot
 * `(0, 0)`. The unrotated box spans x = [0, width] and
 * y = [-ascent, descent]. Subtracting this offset from the card centre gives
 * the pivot position whose rotated visual box is centred in the card.
 */
export function rotateOffsetMm(
  xMm: number,
  yMm: number,
  rotationDeg: number,
): { dxMm: number; dyMm: number } {
  const rad = (rotationDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return {
    dxMm: xMm * cos - yMm * sin,
    dyMm: xMm * sin + yMm * cos,
  };
}

export function rotatedTextBoxCenterOffset(
  box: RotatedTextBoxMm,
  rotationDeg: number,
): { dxMm: number; dyMm: number } {
  const rad = (rotationDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const corners: [number, number][] = [
    [0, -box.ascentMm],
    [box.widthMm, -box.ascentMm],
    [box.widthMm, box.descentMm],
    [0, box.descentMm],
  ];
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [x, y] of corners) {
    const rx = x * cos - y * sin;
    const ry = x * sin + y * cos;
    minX = Math.min(minX, rx);
    maxX = Math.max(maxX, rx);
    minY = Math.min(minY, ry);
    maxY = Math.max(maxY, ry);
  }
  return { dxMm: (minX + maxX) / 2, dyMm: (minY + maxY) / 2 };
}

export function rectsOverlap(a: Rect, b: Rect): boolean {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
}

export function rectWithin(inner: Rect, outer: Rect, epsilon = 1e-6): boolean {
  return (
    inner.x >= outer.x - epsilon &&
    inner.y >= outer.y - epsilon &&
    inner.x + inner.width <= outer.x + outer.width + epsilon &&
    inner.y + inner.height <= outer.y + outer.height + epsilon
  );
}

/**
 * Anchor (PDF points, Y up) for `drawImage` so that a rotation plus an optional
 * mirror happen around the box centre instead of the anchor corner.
 *
 * `drawImage` always transforms around the point it is given, and it applies
 * `scale(width, height)`; a negative width or height mirrors the image. The
 * local centre therefore moves to half the signed size, and the anchor is the
 * centre pulled back through the inverse rotation.
 *
 * `x`/`y` are absolute page coordinates in mm with Y down, `pageHeightMm` is the
 * page height, and the result is in mm with Y up.
 */
export function imageTransformAnchor(
  x: number,
  y: number,
  width: number,
  height: number,
  rotationDeg: number,
  flipX = false,
  flipY = false,
  pageHeightMm = 0,
): { x: number; y: number } {
  const theta = (-rotationDeg * Math.PI) / 180;
  const cos = Math.cos(theta);
  const sin = Math.sin(theta);
  const centerX = x + width / 2;
  const centerY = pageHeightMm - y - height / 2;
  const localX = (flipX ? -width : width) / 2;
  const localY = (flipY ? -height : height) / 2;
  return {
    x: centerX - (localX * cos - localY * sin),
    y: centerY - (localX * sin + localY * cos),
  };
}
