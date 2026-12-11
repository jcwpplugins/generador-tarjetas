import { describe, expect, it } from 'vitest';
import { computeLayout } from '../src/domain/layout';
import {
  fitZoomPct,
  MAX_ZOOM_PCT,
  MIN_ZOOM_PCT,
  previewPageWidthPx,
} from '../src/domain/preview';
import type { PrintSettings } from '../src/domain/types';

function print(overrides: Partial<PrintSettings> = {}): PrintSettings {
  return {
    paper: 'A4',
    orientation: 'portrait',
    marginMm: 5,
    gapXMm: 2,
    gapYMm: 2,
    cutLines: false,
    centerGrid: true,
    ...overrides,
  };
}

describe('computeLayout · distribution', () => {
  it('places one card and one name on a single page', () => {
    const layout = computeLayout({
      card: { widthMm: 100, heightMm: 100 },
      print: print(),
      nameCount: 1,
    });

    expect(layout.error).toBeNull();
    expect(layout.capacity).toBe(4);
    expect(layout.pages).toHaveLength(1);
    expect(layout.pages[0].cards).toHaveLength(1);
    expect(layout.pages[0].cards[0]).toMatchObject({
      index: 0,
      pageIndex: 0,
      row: 0,
      col: 0,
    });
  });

  it('matches the 100 × 100 mm acceptance example: 4 cards per A4 page', () => {
    const layout = computeLayout({
      card: { widthMm: 100, heightMm: 100 },
      print: print({ marginMm: 5, gapXMm: 2, gapYMm: 2 }),
      nameCount: 10,
    });

    expect(layout.error).toBeNull();
    expect(layout.columns.count).toBe(2);
    expect(layout.rows.count).toBe(2);
    expect(layout.capacity).toBe(4);
    expect(layout.pages).toHaveLength(3);
    expect(layout.pages.map((page) => page.cards.length)).toEqual([4, 4, 2]);
    expect(layout.pages.flatMap((page) => page.cards.map((card) => card.index))).toEqual([
      0, 1, 2, 3, 4, 5, 6, 7, 8, 9,
    ]);
    // The requested margins cannot physically coexist with a 2 mm gap on a
    // 210 mm sheet; the near-miss rule keeps the column and reports it.
    expect(layout.columns.relaxed).toBe(true);
    expect(layout.columns.effectiveMarginMm).toBeCloseTo(4, 5);
    expect(layout.issues.some((entry) => entry.code === 'margin-relaxed-x')).toBe(
      true,
    );
  });

  it('does not create empty pages and never loses or duplicates indices', () => {
    for (const count of [0, 1, 4, 5, 10, 13, 17]) {
      const layout = computeLayout({
        card: { widthMm: 100, heightMm: 100 },
        print: print(),
        nameCount: count,
      });
      const expectedPages = count === 0 ? 0 : Math.ceil(count / 4);
      expect(layout.pages).toHaveLength(expectedPages);
      const indices = layout.pages.flatMap((page) =>
        page.cards.map((card) => card.index),
      );
      expect(indices).toEqual(Array.from({ length: count }, (_, index) => index));
      expect(layout.pages.every((page) => page.cards.length > 0)).toBe(true);
    }
  });

  it('fits cards inside the sheet and never overlaps them', () => {
    const layout = computeLayout({
      card: { widthMm: 100, heightMm: 100 },
      print: print(),
      nameCount: 10,
    });

    for (const page of layout.pages) {
      for (const card of page.cards) {
        expect(card.rect.x).toBeGreaterThanOrEqual(0);
        expect(card.rect.y).toBeGreaterThanOrEqual(0);
        expect(card.rect.x + card.rect.width).toBeLessThanOrEqual(
          page.widthMm + 1e-6,
        );
        expect(card.rect.y + card.rect.height).toBeLessThanOrEqual(
          page.heightMm + 1e-6,
        );
      }
      for (let a = 0; a < page.cards.length; a += 1) {
        for (let b = a + 1; b < page.cards.length; b += 1) {
          const one = page.cards[a].rect;
          const two = page.cards[b].rect;
          const overlaps =
            one.x < two.x + two.width &&
            one.x + one.width > two.x &&
            one.y < two.y + two.height &&
            one.y + one.height > two.y;
          expect(overlaps).toBe(false);
        }
      }
    }
  });

  it('recomputes the grid when the orientation changes', () => {
    const portrait = computeLayout({
      card: { widthMm: 100, heightMm: 100 },
      print: print({ orientation: 'portrait' }),
      nameCount: 10,
    });
    const landscape = computeLayout({
      card: { widthMm: 100, heightMm: 100 },
      print: print({ orientation: 'landscape' }),
      nameCount: 10,
    });

    expect(portrait.page).toEqual({ widthMm: 210, heightMm: 297 });
    expect(landscape.page).toEqual({ widthMm: 297, heightMm: 210 });
    expect(portrait.capacity).toBe(4);
    expect(landscape.capacity).toBe(4);
    expect(landscape.pages).toHaveLength(3);
    expect(landscape.columns.count).toBe(2);
    expect(landscape.rows.count).toBe(2);
    expect(landscape.rows.relaxed).toBe(true);
    expect(landscape.rows.effectiveMarginMm).toBeCloseTo(4, 5);
  });

  it('recomputes the grid when margin and gap change', () => {
    const wideMargins = computeLayout({
      card: { widthMm: 100, heightMm: 100 },
      print: print({ marginMm: 20, gapXMm: 10, gapYMm: 10 }),
      nameCount: 10,
    });
    expect(wideMargins.columns.count).toBe(1);
    expect(wideMargins.rows.count).toBe(2);
    expect(wideMargins.capacity).toBe(2);

    const noGaps = computeLayout({
      card: { widthMm: 100, heightMm: 100 },
      print: print({ marginMm: 5, gapXMm: 0, gapYMm: 0 }),
      nameCount: 10,
    });
    expect(noGaps.columns.count).toBe(2);
    expect(noGaps.rows.count).toBe(2);
    expect(noGaps.capacity).toBe(4);
    expect(noGaps.columns.relaxed).toBe(false);
    expect(noGaps.columns.effectiveMarginMm).toBe(5);
  });

  it('recomputes the grid when the card dimensions change', () => {
    const small = computeLayout({
      card: { widthMm: 50, heightMm: 50 },
      print: print(),
      nameCount: 10,
    });
    expect(small.columns.count).toBe(3);
    expect(small.rows.count).toBe(5);
    expect(small.capacity).toBe(15);
    expect(small.pages).toHaveLength(1);

    const medium = computeLayout({
      card: { widthMm: 85, heightMm: 55 },
      print: print(),
      nameCount: 10,
    });
    expect(medium.columns.count).toBe(2);
    expect(medium.rows.count).toBe(5);
    expect(medium.capacity).toBe(10);
    expect(medium.pages).toHaveLength(1);
  });

  it('centres the complete grid inside the printable area', () => {
    const centred = computeLayout({
      card: { widthMm: 50, heightMm: 50 },
      print: print({ centerGrid: true }),
      nameCount: 1,
    });
    const flush = computeLayout({
      card: { widthMm: 50, heightMm: 50 },
      print: print({ centerGrid: false }),
      nameCount: 1,
    });

    expect(centred.columns.gridMm).toBe(154);
    expect(centred.columns.offsetMm).toBeCloseTo(5 + (200 - 154) / 2, 5);
    expect(centred.rows.gridMm).toBe(258);
    expect(centred.rows.offsetMm).toBeCloseTo(5 + (287 - 258) / 2, 5);
    expect(flush.columns.offsetMm).toBe(5);
    expect(flush.rows.offsetMm).toBe(5);
    expect(centred.pages[0].cards[0].rect.x).toBeCloseTo(centred.columns.offsetMm, 5);
    expect(flush.pages[0].cards[0].rect.x).toBe(5);
  });

  it('reports a clear error when a card is larger than the printable area', () => {
    const layout = computeLayout({
      card: { widthMm: 205, heightMm: 100 },
      print: print({ marginMm: 5 }),
      nameCount: 1,
    });
    expect(layout.error).toMatch(/no cabe/i);
    expect(layout.pages).toHaveLength(0);
    expect(layout.capacity).toBe(0);
  });

  it('reports an error for zero or non-finite dimensions', () => {
    for (const card of [
      { widthMm: 0, heightMm: 100 },
      { widthMm: -10, heightMm: 100 },
      { widthMm: Number.NaN, heightMm: 100 },
      { widthMm: 100, heightMm: Number.POSITIVE_INFINITY },
    ]) {
      const layout = computeLayout({ card, print: print(), nameCount: 1 });
      expect(layout.error).toMatch(/positivos/i);
      expect(layout.pages).toHaveLength(0);
    }
  });

  it('fits a full-page card with zero margins', () => {
    const layout = computeLayout({
      card: { widthMm: 210, heightMm: 297 },
      print: print({ marginMm: 0, gapXMm: 0, gapYMm: 0 }),
      nameCount: 1,
    });
    expect(layout.error).toBeNull();
    expect(layout.capacity).toBe(1);
    expect(layout.pages[0].cards[0].rect).toEqual({
      x: 0,
      y: 0,
      width: 210,
      height: 297,
    });
  });

  it('reports zero pages for an empty name list while keeping capacity', () => {
    const layout = computeLayout({
      card: { widthMm: 100, heightMm: 100 },
      print: print(),
      nameCount: 0,
    });
    expect(layout.capacity).toBe(4);
    expect(layout.pages).toHaveLength(0);
    expect(layout.error).toBeNull();
  });
});

describe('preview zoom · full-page visibility', () => {
  it('fits the whole A4 sheet inside the panel, portrait and landscape', () => {
    for (const [availablePx, pageWidthMm] of [
      [631, 210],
      [631, 297],
      [900, 210],
      [1280, 297],
    ]) {
      const zoom = fitZoomPct(availablePx, pageWidthMm);
      expect(previewPageWidthPx(pageWidthMm, zoom)).toBeLessThanOrEqual(availablePx);
    }
  });

  it('keeps the zoom inside the allowed range', () => {
    expect(fitZoomPct(100, 400)).toBe(MIN_ZOOM_PCT);
    expect(fitZoomPct(100_000, 210)).toBe(MAX_ZOOM_PCT);
  });
});
