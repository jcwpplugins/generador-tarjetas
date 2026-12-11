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
