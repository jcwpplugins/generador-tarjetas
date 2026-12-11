/** Physical size of the on-screen preview: 1 mm = 3 CSS px at 100 %. */
export const BASE_PX_PER_MM = 3;

export const MIN_ZOOM_PCT = 35;
export const MAX_ZOOM_PCT = 200;

/** Width in CSS pixels of an A4 sheet at the requested zoom. */
export function previewPageWidthPx(pageWidthMm: number, zoomPct: number): number {
  return pageWidthMm * BASE_PX_PER_MM * (zoomPct / 100);
}

/**
 * Zoom that shows a complete page inside the preview panel, leaving a small
 * breathing room for the shadows. It is the default zoom so the preview never
 * crops an A4 sheet (which would make it disagree with the exported PDF).
 */
export function fitZoomPct(availablePx: number, pageWidthMm: number): number {
  const usable = Math.max(240, availablePx - 64);
  const next = Math.round((usable / (pageWidthMm * BASE_PX_PER_MM)) * 100);
  return Math.min(MAX_ZOOM_PCT, Math.max(MIN_ZOOM_PCT, next));
}
