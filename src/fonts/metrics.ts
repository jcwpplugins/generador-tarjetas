import * as fontkitModule from '@pdf-lib/fontkit';
import type { FontFamily, FontMetrics, GlyphBoundsUnits } from '../domain/types';
import { fontAssetPath, fontFileName } from '../domain/typography';

interface FontkitBBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

interface FontkitGlyph {
  advanceWidth?: number;
  bbox?: FontkitBBox;
  cbox?: FontkitBBox;
}

interface FontkitPosition {
  xAdvance?: number;
  xOffset?: number;
  yOffset?: number;
}

interface FontkitLayout {
  advanceWidth: number;
  glyphs?: FontkitGlyph[];
  positions?: FontkitPosition[];
}

type FontkitFont = {
  unitsPerEm: number;
  ascent: number;
  descent: number;
  layout(text: string): FontkitLayout;
  hasGlyphForCodePoint?: (codePoint: number) => boolean;
};

type FontkitApi = {
  create: (bytes: Uint8Array) => FontkitFont;
};

const fontkit = (
  (fontkitModule as unknown as { default?: FontkitApi }).default ?? fontkitModule
) as unknown as FontkitApi;

const bytesCache = new Map<string, Promise<Uint8Array>>();
const metricsCache = new Map<string, FontMetrics>();
const pendingMetrics = new Map<string, Promise<FontMetrics>>();

export function metricsFromBytes(bytes: Uint8Array): FontMetrics {
  const font = fontkit.create(bytes);
  const boundsCache = new Map<string, GlyphBoundsUnits | null>();

  const textBoundsUnits = (text: string): GlyphBoundsUnits | null => {
    const cached = boundsCache.get(text);
    if (cached !== undefined) return cached;
    const run = font.layout(text);
    const glyphs = run.glyphs ?? [];
    const positions = run.positions ?? [];
    let penX = 0;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    let hasInk = false;
    for (let index = 0; index < glyphs.length; index += 1) {
      const glyph = glyphs[index];
      const position = positions[index];
      const box = glyph?.bbox ?? glyph?.cbox;
      const xOffset = penX + (position?.xOffset ?? 0);
      const yOffset = position?.yOffset ?? 0;
      if (
        box &&
        Number.isFinite(box.minX) &&
        Number.isFinite(box.minY) &&
        Number.isFinite(box.maxX) &&
        Number.isFinite(box.maxY) &&
        (box.maxX > box.minX || box.maxY > box.minY)
      ) {
        hasInk = true;
        minX = Math.min(minX, xOffset + box.minX);
        minY = Math.min(minY, yOffset + box.minY);
        maxX = Math.max(maxX, xOffset + box.maxX);
        maxY = Math.max(maxY, yOffset + box.maxY);
      }
      penX += position?.xAdvance ?? glyph?.advanceWidth ?? 0;
    }
    const result = hasInk ? { minX, minY, maxX, maxY } : null;
    boundsCache.set(text, result);
    return result;
  };

  return {
    unitsPerEm: font.unitsPerEm,
    ascent: font.ascent,
    descent: font.descent,
    advanceWidthUnits: (text: string) => font.layout(text).advanceWidth,
    textBoundsUnits,
  };
}

function cacheKey(family: FontFamily, bold: boolean, italic: boolean): string {
  return fontFileName(family, bold, italic);
}

/** Fetches and caches a font file. Kept separate so PDF export can reuse it. */
export function loadFontBytes(
  family: FontFamily,
  bold: boolean,
  italic: boolean,
  fetchImpl: typeof fetch = fetch,
): Promise<Uint8Array> {
  const key = cacheKey(family, bold, italic);
  const existing = bytesCache.get(key);
  if (existing) return existing;

  const request = (async () => {
    const response = await fetchImpl(fontAssetPath(family, bold, italic));
    if (!response.ok) {
      throw new Error(`No se pudo cargar la fuente (${response.status}).`);
    }
    return new Uint8Array(await response.arrayBuffer());
  })();

  bytesCache.set(key, request);
  request.catch(() => bytesCache.delete(key));
  return request;
}

export function loadFontMetrics(
  family: FontFamily,
  bold: boolean,
  italic: boolean,
  fetchImpl: typeof fetch = fetch,
): Promise<FontMetrics> {
  const key = cacheKey(family, bold, italic);
  const cached = metricsCache.get(key);
  if (cached) return Promise.resolve(cached);
  const pending = pendingMetrics.get(key);
  if (pending) return pending;

  const request = loadFontBytes(family, bold, italic, fetchImpl)
    .then((bytes) => {
      const metrics = metricsFromBytes(bytes);
      metricsCache.set(key, metrics);
      pendingMetrics.delete(key);
      return metrics;
    })
    .catch((error) => {
      pendingMetrics.delete(key);
      throw error;
    });

  pendingMetrics.set(key, request);
  return request;
}

export function getCachedMetrics(
  family: FontFamily,
  bold: boolean,
  italic: boolean,
): FontMetrics | null {
  return metricsCache.get(cacheKey(family, bold, italic)) ?? null;
}

export function clearFontCaches(): void {
  bytesCache.clear();
  metricsCache.clear();
  pendingMetrics.clear();
}
