/**
 * Core domain types. All physical measurements are expressed in millimetres
 * unless a name explicitly says otherwise.
 */

export const A4_MM = { width: 210, height: 297 } as const;
export const MM_PER_INCH = 25.4;
export const PT_PER_INCH = 72;
export const MM_TO_PT = PT_PER_INCH / MM_PER_INCH;
export const PT_TO_MM = MM_PER_INCH / PT_PER_INCH;

export type Orientation = 'portrait' | 'landscape';
export type PaperFormat = 'A4';
export type FitMode = 'cover' | 'contain';

/**
 * Font families bundled with the app. IDs are stable and stored in projects;
 * the visible name lives in the typography catalog.
 */
export const FONT_FAMILIES = [
  'inter',
  'montserrat',
  'fredoka',
  'anton-sc',
  'bowlby-one',
  'bowlby-one-sc',
  'cherry-bomb-one',
  'chicle',
  'fruktur',
  'kavoon',
  'knewave',
  'londrina-solid',
  'luckiest-guy',
  'rubik-spray-paint',
  'staatliches',
  'pacifico',
] as const;

export type FontFamily = (typeof FONT_FAMILIES)[number];
export type HorizontalAlign = 'left' | 'center' | 'right';
export type VerticalAlign = 'top' | 'middle' | 'bottom';
export type ImageMime = 'image/png' | 'image/jpeg';

export interface BackgroundImage {
  dataUrl: string;
  mimeType: ImageMime;
  widthPx: number;
  heightPx: number;
  fileName: string;
  sizeBytes: number;
}

export interface CardSize {
  widthMm: number;
  heightMm: number;
}

export interface PrintSettings {
  paper: PaperFormat;
  orientation: Orientation;
  marginMm: number;
  gapXMm: number;
  gapYMm: number;
  cutLines: boolean;
  centerGrid: boolean;
}

export interface TextTemplate {
  family: FontFamily;
  fontSizePt: number;
  color: string;
  bold: boolean;
  italic: boolean;
  hAlign: HorizontalAlign;
  vAlign: VerticalAlign;
  /** Anchor X in mm from the card's left edge. */
  xMm: number;
  /** Anchor Y in mm from the card's top edge. */
  yMm: number;
  /** Clockwise rotation in degrees. */
  rotationDeg: number;
  /** Maximum line width in mm. `null` disables the constraint. */
  maxWidthMm: number | null;
  autoFit: boolean;
  minFontSizePt: number;
  allowOverflow: boolean;
  /** 0 = invisible, 1 = opaque. */
  opacity: number;
}

/**
 * Extra static text layer. Layers are inherited by every card: they belong to
 * the design, not to the per-card content (the name remains the only variable
 * text). Coordinates follow the same convention as `TextTemplate`: millimetres
 * from the card's top-left corner, clockwise rotation in degrees.
 */
export interface TextLayer {
  id: string;
  text: string;
  fontFamily: FontFamily;
  fontSizePt: number;
  color: string;
  bold: boolean;
  italic: boolean;
  /** Clockwise rotation in degrees. */
  rotationDeg: number;
  /** Anchor X in mm from the card's left edge. */
  xMm: number;
  /** Anchor Y in mm from the card's top edge. */
  yMm: number;
  /** 0 = invisible, 1 = opaque. */
  opacity: number;
}

/**
 * Decorative image layer inherited by every card. Position and size are in
 * millimetres, relative to the card's top-left corner.
 */
export interface ImageLayer {
  id: string;
  dataUrl: string;
  mimeType: ImageMime;
  /** Left edge X in mm from the card's left edge. */
  xMm: number;
  /** Top edge Y in mm from the card's top edge. */
  yMm: number;
  widthMm: number;
  heightMm: number;
  /** Clockwise rotation in degrees around the layer's centre. */
  rotationDeg: number;
  /** Mirrors the image horizontally around its centre. */
  flipX: boolean;
  /** Mirrors the image vertically around its centre. */
  flipY: boolean;
  /** 0 = invisible, 1 = opaque. */
  opacity: number;
}

/**
 * General card background: either the uploaded image or a solid colour.
 * In 'color' mode no background image is required to export.
 */
export interface CardBackground {
  kind: 'image' | 'color';
  /** Solid colour used when `kind` is 'color'. Hexadecimal format. */
  colorHex: string;
}

export interface AppConfig {
  image: BackgroundImage | null;
  card: CardSize;
  print: PrintSettings;
  template: TextTemplate;
  fitMode: FitMode;
  namesText: string;
  /** Inherited static text layers (identical in every card). */
  extraTexts: TextLayer[];
  /** Inherited decorative image layers (identical in every card). */
  extraImages: ImageLayer[];
  /** General card background: image or solid colour. */
  cardBackground: CardBackground;
}

/** Rectangle in mm. `x`/`y` is the top-left corner. */
export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PageInfo {
  widthMm: number;
  heightMm: number;
}

export type IssueSeverity = 'error' | 'warning' | 'info';

export interface ValidationIssue {
  code: string;
  field: string;
  message: string;
  severity: IssueSeverity;
}

export interface CardPlacement {
  /** Index in the parsed names list. */
  index: number;
  name: string;
  pageIndex: number;
  row: number;
  col: number;
  rect: Rect;
}

export interface PageLayout extends PageInfo {
  index: number;
  cards: CardPlacement[];
  /** Actual printable area, after any automatic margin adjustment. */
  printable: Rect;
}

export interface AxisFit {
  count: number;
  offsetMm: number;
  gridMm: number;
  requestedMarginMm: number;
  effectiveMarginMm: number;
  relaxed: boolean;
}

export interface LayoutResult {
  page: PageInfo;
  marginMm: number;
  columns: AxisFit;
  rows: AxisFit;
  capacity: number;
  pages: PageLayout[];
  issues: ValidationIssue[];
  /** Present when no layout can be computed. */
  error: string | null;
}

export interface DocumentSummary {
  nameCount: number;
  capacity: number;
  pageCount: number;
  columns: number;
  rows: number;
}

/** Metrics needed to lay out single-line text consistently in preview and PDF. */
export interface FontMetrics {
  unitsPerEm: number;
  ascent: number;
  descent: number;
  /** Advance width in font units for the whole string. */
  advanceWidthUnits: (text: string) => number;
}

export interface ResolvedText {
  fontSizePt: number;
  /** Width of the actual name at the resolved size, in mm. */
  widthMm: number;
  /** Distance from the top of the text band to the baseline, in mm. */
  ascentMm: number;
  /** Positive descent distance, in mm. */
  descentMm: number;
  /** Full text-band height, in mm. */
  heightMm: number;
  /** Clamped anchor X (mm, card-relative). */
  anchorXmm: number;
  /** Clamped anchor Y (mm, card-relative). */
  anchorYmm: number;
  /** Baseline Y measured from the top of the card, in mm. */
  baselineYmm: number;
  /** Left edge of the text, in mm from the card's left edge. */
  leftMm: number;
  /** Whether the name had to be shrunk by the auto-fit rule. */
  autoFitted: boolean;
}

export interface ResolvedCard extends CardPlacement {
  text: ResolvedText;
  /** Inherited text layers; identical in every card of the document. */
  extraTexts: TextLayer[];
  /** Inherited image layers; identical in every card of the document. */
  extraImages: ImageLayer[];
  /** Inherited card background (image mode or solid colour). */
  background: CardBackground;
}

export interface PreparedDocument {
  config: AppConfig;
  names: string[];
  layout: LayoutResult;
  pages: ResolvedCard[][];
  issues: ValidationIssue[];
  summary: DocumentSummary;
  canExport: boolean;
}

export function pageInfo(
  orientation: Orientation,
  paper: PaperFormat = 'A4',
): PageInfo {
  void paper; // A4 is the only paper size for now.
  return orientation === 'portrait'
    ? { widthMm: A4_MM.width, heightMm: A4_MM.height }
    : { widthMm: A4_MM.height, heightMm: A4_MM.width };
}
