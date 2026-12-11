import * as fontkitModule from '@pdf-lib/fontkit';
import type { FontFamily, FontMetrics } from '../domain/types';
import { fontAssetPath, fontFileName } from '../domain/typography';

type FontkitFont = {
  unitsPerEm: number;
  ascent: number;
  descent: number;
  layout(text: string): { advanceWidth: number };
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
  return {
    unitsPerEm: font.unitsPerEm,
    ascent: font.ascent,
    descent: font.descent,
    advanceWidthUnits: (text: string) => font.layout(text).advanceWidth,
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
