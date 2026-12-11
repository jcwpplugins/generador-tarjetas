import type {
  AxisFit,
  CardPlacement,
  LayoutResult,
  Orientation,
  PageLayout,
  PrintSettings,
  Rect,
  ValidationIssue,
} from './types';
import { pageInfo } from './types';

const EPS = 1e-7;

function nonNegative(value: number): number {
  return Number.isFinite(value) && value > 0 ? value : 0;
}

function countThatFits(availableMm: number, cardMm: number, gapMm: number): number {
  if (cardMm <= 0 || availableMm + EPS < cardMm) return 0;
  return Math.max(0, Math.floor((availableMm + gapMm + EPS) / (cardMm + gapMm)));
}

function gridSize(count: number, cardMm: number, gapMm: number): number {
  if (count <= 0) return 0;
  return count * cardMm + (count - 1) * gapMm;
}

/**
 * Fits one axis of the grid.
 *
 * Margins are honoured whenever the requested layout fits. A small, explicit
 * exception exists for the case described in the requirements: two 100 mm
 * cards with 5 mm margins and a 2 mm gap need 202 mm on a 200 mm printable
 * width. If the row misses the printable area by no more than the requested
 * gap, it is allowed to use the physical page width (still keeping a positive
 * margin) instead of dropping a whole column. This is reported as a warning;
 * preview and PDF use the same resulting geometry.
 */
function fitAxis(
  pageMm: number,
  cardMm: number,
  gapMm: number,
  marginMm: number,
  center: boolean,
): AxisFit {
  const requestedAvailable = Math.max(0, pageMm - 2 * marginMm);
  const requestedCount = countThatFits(requestedAvailable, cardMm, gapMm);
  const physicalCount = countThatFits(pageMm, cardMm, gapMm);

  let count = requestedCount;
  let relaxed = false;

  if (requestedCount > 0 && physicalCount > requestedCount) {
    const nextCount = requestedCount + 1;
    const nextGrid = gridSize(nextCount, cardMm, gapMm);
    const overflow = nextGrid - requestedAvailable;
    // Allow only a near miss (at most one gap) and only if it fits the sheet.
    if (nextGrid <= pageMm + EPS && overflow > EPS && overflow <= gapMm + EPS) {
      count = nextCount;
      relaxed = true;
    }
  }

  if (count <= 0) {
    return {
      count: 0,
      offsetMm: marginMm,
      gridMm: 0,
      requestedMarginMm: marginMm,
      effectiveMarginMm: marginMm,
      relaxed: false,
    };
  }

  const grid = gridSize(count, cardMm, gapMm);
  const effectiveMargin = relaxed
    ? Math.max(0, (pageMm - grid) / 2)
    : marginMm;
  const offset = relaxed
    ? effectiveMargin
    : marginMm + (center ? Math.max(0, requestedAvailable - grid) / 2 : 0);

  return {
    count,
    offsetMm: offset,
    gridMm: grid,
    requestedMarginMm: marginMm,
    effectiveMarginMm: effectiveMargin,
    relaxed,
  };
}

export interface ComputeLayoutInput {
  card: { widthMm: number; heightMm: number };
  print: PrintSettings;
  nameCount: number;
}

export function computeLayout({
  card,
  print,
  nameCount,
}: ComputeLayoutInput): LayoutResult {
  const page = pageInfo(print.orientation, print.paper);
  const margin = Math.max(0, nonNegative(print.marginMm));
  const gapX = nonNegative(print.gapXMm);
  const gapY = nonNegative(print.gapYMm);
  const cardW = card.widthMm;
  const cardH = card.heightMm;
  const issues: ValidationIssue[] = [];

  const base: LayoutResult = {
    page,
    marginMm: margin,
    columns: fitAxis(page.widthMm, 0, gapX, margin, print.centerGrid),
    rows: fitAxis(page.heightMm, 0, gapY, margin, print.centerGrid),
    capacity: 0,
    pages: [],
    issues,
    error: null,
  };

  if (!Number.isFinite(cardW) || !Number.isFinite(cardH) || cardW <= 0 || cardH <= 0) {
    base.error = 'El ancho y el alto de la tarjeta deben ser números positivos.';
    return base;
  }

  const availableW = page.widthMm - 2 * margin;
  const availableH = page.heightMm - 2 * margin;
  if (availableW <= 0 || availableH <= 0) {
    base.error =
      'Los márgenes no dejan área imprimible. Reduce el margen para el tamaño de papel seleccionado.';
    return base;
  }
  if (cardW > availableW + EPS || cardH > availableH + EPS) {
    base.error = `La tarjeta de ${formatMm(cardW)} × ${formatMm(cardH)} mm no cabe en el área imprimible de ${formatMm(availableW)} × ${formatMm(availableH)} mm. Reduce el tamaño de la tarjeta o los márgenes.`;
    return base;
  }

  const columns = fitAxis(page.widthMm, cardW, gapX, margin, print.centerGrid);
  const rows = fitAxis(page.heightMm, cardH, gapY, margin, print.centerGrid);

  if (columns.count === 0 || rows.count === 0) {
    base.error =
      'La tarjeta no cabe en la hoja con los márgenes indicados. Revisa las dimensiones y los márgenes.';
    base.columns = columns;
    base.rows = rows;
    return base;
  }

  const capacity = columns.count * rows.count;

  if (columns.relaxed) {
    issues.push({
      code: 'margin-relaxed-x',
      field: 'print.marginMm',
      severity: 'warning',
      message: `Para mantener la separación horizontal solicitada, el margen lateral efectivo se ha ajustado a ${formatMm(columns.effectiveMarginMm)} mm (solicitado: ${formatMm(margin)} mm).`,
    });
  }
  if (rows.relaxed) {
    issues.push({
      code: 'margin-relaxed-y',
      field: 'print.marginMm',
      severity: 'warning',
      message: `Para mantener la separación vertical solicitada, el margen superior/inferior efectivo se ha ajustado a ${formatMm(rows.effectiveMarginMm)} mm (solicitado: ${formatMm(margin)} mm).`,
    });
  }

  const pages: PageLayout[] = [];
  const totalPages = nameCount > 0 ? Math.ceil(nameCount / capacity) : 0;

  for (let pageIndex = 0; pageIndex < totalPages; pageIndex += 1) {
    const cards: CardPlacement[] = [];
    const first = pageIndex * capacity;
    const last = Math.min(first + capacity, nameCount);
    for (let index = first; index < last; index += 1) {
      const localIndex = index - first;
      const row = Math.floor(localIndex / columns.count);
      const col = localIndex % columns.count;
      const rect: Rect = {
        x: columns.offsetMm + col * (cardW + gapX),
        y: rows.offsetMm + row * (cardH + gapY),
        width: cardW,
        height: cardH,
      };
      cards.push({ index, name: '', pageIndex, row, col, rect });
    }
    pages.push({
      index: pageIndex,
      widthMm: page.widthMm,
      heightMm: page.heightMm,
      printable: {
        x: margin,
        y: margin,
        width: Math.max(0, availableW),
        height: Math.max(0, availableH),
      },
      cards,
    });
  }

  return {
    page,
    marginMm: margin,
    columns,
    rows,
    capacity,
    pages,
    issues,
    error: null,
  };
}

export function formatMm(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return Number.isInteger(rounded)
    ? String(rounded)
    : rounded.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
}

export function orientationLabel(orientation: Orientation): string {
  return orientation === 'portrait' ? 'Vertical' : 'Horizontal';
}

/** Useful for tests and for the summary strip. */
export function layoutSummary(layout: LayoutResult, nameCount: number) {
  return {
    capacity: layout.capacity,
    columns: layout.columns.count,
    rows: layout.rows.count,
    pageCount: nameCount > 0 && layout.capacity > 0
      ? Math.ceil(nameCount / layout.capacity)
      : 0,
  };
}
