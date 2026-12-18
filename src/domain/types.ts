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
  'bellarina',
  'photograph-signature',
  'amarillo',
  'charline',
  'crafting',
  'times-new-roman',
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
  /**
   * Keeps the rendered text centred horizontally in the card. When enabled,
   * the effective X is recalculated from the current text, size, font and
   * rotation instead of reusing the stored `xMm`.
   */
  centerX?: boolean;
  /** Keeps the rendered text centred vertically in the card. */
  centerY?: boolean;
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
  /**
   * When false the layer keeps its style, position and stacking slot but is
   * not drawn. Missing means visible, so older payloads stay unchanged.
   */
  visible?: boolean;
  /** Keeps the layer centred horizontally in the card. */
  centerX?: boolean;
  /** Keeps the layer centred vertically in the card. */
  centerY?: boolean;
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
  /**
   * When false the layer keeps its size, position and stacking slot but is
   * not drawn. Missing means visible, so older payloads stay unchanged.
   */
  visible?: boolean;
  /** Keeps the image centred horizontally in the card. */
  centerX?: boolean;
  /** Keeps the image centred vertically in the card. */
  centerY?: boolean;
}

/**
 * General card background: either the uploaded image or a solid colour.
 * In 'color' mode no background image is required to export.
 */
export interface CardBackground {
  kind: 'image' | 'color';
  /** Solid colour used when `kind` is 'color'. Hexadecimal format. */
  colorHex: string;
  /** Opacity of the background image, 0 (invisible) to 1 (opaque). */
  imageOpacity: number;
}

export interface AppConfig {
  image: BackgroundImage | null;
  card: CardSize;
  print: PrintSettings;
  template: TextTemplate;
  fitMode: FitMode;
  namesText: string;
  /** When false the full-name element is not drawn on the cards. */
  showName: boolean;
  /**
   * Visibility of the optional initial layer. Turning it off only hides the
   * layer: `initialLayer` keeps its style, position and stacking slot so
   * enabling it again restores the exact same adjustments.
   */
  showInitial: boolean;
  /**
   * Optional variable layer that prints the first letter of each name. It is
   * styled and positioned like a text layer, but its content changes per card.
   * `null` means the layer has not been created yet.
   */
  initialLayer: TextLayer | null;
  /**
   * Back-to-front stacking order of all card elements (name, optional initial,
   * extra texts and extra images). Missing ids are appended on top by
   * `resolveElementOrder`.
   */
  elementOrder: string[];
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

/** Painted outline bounds of a shaped string in font units, Y up. */
export interface GlyphBoundsUnits {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/** Metrics needed to lay out single-line text consistently in preview and PDF. */
export interface FontMetrics {
  unitsPerEm: number;
  ascent: number;
  descent: number;
  /** Advance width in font units for the whole string. */
  advanceWidthUnits: (text: string) => number;
  /**
   * Optional painted ink bounds for the shaped string, relative to the
   * baseline-left origin. Real TTF metrics provide it so centring and editor
   * frames follow the visible glyphs instead of the typographic ascent band.
   */
  textBoundsUnits?: (text: string) => GlyphBoundsUnits | null;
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
  /** Left edge of the advance box, in mm from the card's left edge. */
  leftMm: number;
  /** Visible (painted) bounds relative to the baseline-left origin, in mm. */
  inkLeftOffsetMm: number;
  /** Top of the visible glyphs relative to the baseline (negative = above). */
  inkTopOffsetMm: number;
  inkWidthMm: number;
  inkHeightMm: number;
  /** Whether the name had to be shrunk by the auto-fit rule. */
  autoFitted: boolean;
}

/** Effective baseline/left anchor of an element, in mm from the card's top-left. */
export interface LayerPositionMm {
  xMm: number;
  yMm: number;
}

export interface ResolvedCard extends CardPlacement {
  text: ResolvedText;
  /** First letter printed per card while the initial layer is visible. */
  initial: string | null;
  /**
   * Effective position of the initial for this card, once its per-card glyph
   * and centring flags are applied. `null` while the initial is hidden.
   */
  initialPosition: LayerPositionMm | null;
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
  /** Effective anchor positions of inherited layers, keyed by layer id. */
  layerPositions: Record<string, LayerPositionMm>;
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
