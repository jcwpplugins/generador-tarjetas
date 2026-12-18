import {
  createDefaultConfig,
  DEFAULT_CARD,
  DEFAULT_CARD_BACKGROUND,
  DEFAULT_PRINT,
} from './defaults';
import type {
  AppConfig,
  BackgroundImage,
  CardBackground,
  CardSize,
  FitMode,
  FontFamily,
  ImageLayer,
  Orientation,
  PrintSettings,
  TextLayer,
  TextTemplate,
} from './types';
import { FONT_FAMILIES } from './types';
import {
  createDefaultTemplate,
  fontSupportsBold,
  fontSupportsItalic,
  isHexColor,
} from './typography';
import { defaultElementOrder, INITIAL_LAYER_ID } from './layers';

/**
 * Local persistence of the document configuration.
 *
 * The whole `AppConfig` is stored in `localStorage` so a reload keeps the
 * card size, print settings, typography, name list and background image.
 * Everything read back is sanitised field by field: a corrupted or outdated
 * payload must never break the editor, it just falls back to the defaults.
 */
export const STORAGE_KEY = 'studioline.generador-tarjetas.config.v1';
export const STORAGE_VERSION = 1;

/**
 * `localStorage` stores UTF-16 code units, so a data URL costs roughly two
 * bytes per character. Images above this size are kept in memory only.
 */
export const MAX_PERSISTED_IMAGE_CHARS = 2_500_000;

const MAX_NAMES_TEXT_CHARS = 50_000;
/** Upper bound for inherited layers, so a payload can never grow unbounded. */
export const MAX_LAYERS = 50;
const VALID_FAMILIES = new Set<string>(FONT_FAMILIES);
const VALID_FIT = new Set<FitMode>(['cover', 'contain']);
const DEFAULT_LAYER_FAMILY: FontFamily = FONT_FAMILIES[0];

export interface PersistedPayload {
  version: number;
  savedAt: string;
  config: AppConfig;
  /** 'indexeddb' when the image is stored outside localStorage. */
  imageStore?: 'inline' | 'indexeddb';
  /** With `imageStore: 'indexeddb'`, whether an image should be restored. */
  hasImage?: boolean;
}

export interface SaveConfigOptions {
  /** Leave the image out of localStorage because it lives in IndexedDB. */
  externalImage?: boolean;
}

export interface LoadConfigResult {
  config: AppConfig;
  /** True when a stored payload was found and accepted. */
  restored: boolean;
  /** True when the stored payload existed but could not be parsed. */
  corrupted: boolean;
  /** True when the stored image was dropped because it was too large. */
  imageOmitted: boolean;
  /** True when the image must be read from IndexedDB. */
  externalImage: boolean;
}

export interface SaveConfigResult {
  ok: boolean;
  /** True when the image was left out to fit the storage quota. */
  imageOmitted: boolean;
  error?: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function finiteNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function clampNumber(
  value: unknown,
  fallback: number,
  min: number,
  max: number,
): number {
  return Math.min(Math.max(finiteNumber(value, fallback), min), max);
}

function bool(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function sanitizeCard(raw: unknown): CardSize {
  if (!isRecord(raw)) return { ...DEFAULT_CARD };
  return {
    widthMm: clampNumber(raw.widthMm, DEFAULT_CARD.widthMm, 1, 1000),
    heightMm: clampNumber(raw.heightMm, DEFAULT_CARD.heightMm, 1, 1000),
  };
}

function sanitizePrint(raw: unknown): PrintSettings {
  if (!isRecord(raw)) return { ...DEFAULT_PRINT };
  const orientation: Orientation =
    raw.orientation === 'landscape' ? 'landscape' : 'portrait';
  return {
    paper: 'A4',
    orientation,
    marginMm: clampNumber(raw.marginMm, DEFAULT_PRINT.marginMm, 0, 50),
    gapXMm: clampNumber(raw.gapXMm, DEFAULT_PRINT.gapXMm, 0, 50),
    gapYMm: clampNumber(raw.gapYMm, DEFAULT_PRINT.gapYMm, 0, 50),
    cutLines: bool(raw.cutLines, DEFAULT_PRINT.cutLines),
    centerGrid: bool(raw.centerGrid, DEFAULT_PRINT.centerGrid),
  };
}

function sanitizeTemplate(raw: unknown, card: CardSize): TextTemplate {
  const base = createDefaultTemplate(card);
  if (!isRecord(raw)) return base;

  const family =
    typeof raw.family === 'string' && VALID_FAMILIES.has(raw.family)
      ? (raw.family as TextTemplate['family'])
      : base.family;
  const fontSizePt = clampNumber(raw.fontSizePt, base.fontSizePt, 1, 500);
  const maxWidthMm = null;

  return {
    family,
    fontSizePt,
    color:
      typeof raw.color === 'string' && isHexColor(raw.color)
        ? raw.color
        : base.color,
    bold: fontSupportsBold(family) && bool(raw.bold, base.bold),
    italic: fontSupportsItalic(family) && bool(raw.italic, base.italic),
    hAlign: 'center',
    vAlign: 'middle',
    xMm: clampNumber(raw.xMm, base.xMm, -1000, 1000),
    yMm: clampNumber(raw.yMm, base.yMm, -1000, 1000),
    rotationDeg: clampNumber(raw.rotationDeg, base.rotationDeg, -360, 360),
    maxWidthMm,
    autoFit: false,
    minFontSizePt: base.minFontSizePt,
    allowOverflow: false,
    opacity: clampNumber(raw.opacity, base.opacity, 0, 1),
    centerX: bool(raw.centerX, base.centerX ?? false),
    centerY: bool(raw.centerY, base.centerY ?? false),
  };
}

/**
 * Sanitises one inherited text layer field by field, following the same
 * pattern as `sanitizeTemplate`. Entries that are not plain objects, or that
 * lack a usable id, are dropped instead of breaking the editor.
 */
function sanitizeTextLayer(raw: unknown): TextLayer | null {
  if (!isRecord(raw)) return null;
  if (typeof raw.id !== 'string' || raw.id.length === 0) return null;

  const family =
    typeof raw.fontFamily === 'string' && VALID_FAMILIES.has(raw.fontFamily)
      ? (raw.fontFamily as FontFamily)
      : DEFAULT_LAYER_FAMILY;

  return {
    id: raw.id,
    text: typeof raw.text === 'string' ? raw.text : '',
    fontFamily: family,
    fontSizePt: clampNumber(raw.fontSizePt, 18, 1, 500),
    color:
      typeof raw.color === 'string' && isHexColor(raw.color)
        ? raw.color
        : DEFAULT_CARD_BACKGROUND.colorHex,
    bold: fontSupportsBold(family) && bool(raw.bold, false),
    italic: fontSupportsItalic(family) && bool(raw.italic, false),
    rotationDeg: clampNumber(raw.rotationDeg, 0, -360, 360),
    xMm: clampNumber(raw.xMm, 0, -1000, 1000),
    yMm: clampNumber(raw.yMm, 0, -1000, 1000),
    opacity: clampNumber(raw.opacity, 1, 0, 1),
    ...(raw.visible === false ? { visible: false } : {}),
    centerX: bool(raw.centerX, false),
    centerY: bool(raw.centerY, false),
  };
}

/** Rebuilds the optional initial layer; broken or missing data disables it. */
function sanitizeInitialLayer(raw: unknown): TextLayer | null {
  if (!isRecord(raw)) return null;
  const layer = sanitizeTextLayer({ ...raw, id: INITIAL_LAYER_ID });
  if (!layer) return null;
  return { ...layer, id: INITIAL_LAYER_ID, text: '' };
}

/** Sanitises one decorative image layer; broken entries are dropped. */
function sanitizeImageLayer(raw: unknown): ImageLayer | null {
  if (!isRecord(raw)) return null;
  if (typeof raw.id !== 'string' || raw.id.length === 0) return null;
  if (typeof raw.dataUrl !== 'string' || !raw.dataUrl.startsWith('data:image/')) {
    return null;
  }
  if (raw.mimeType !== 'image/png' && raw.mimeType !== 'image/jpeg') {
    return null;
  }
  return {
    id: raw.id,
    dataUrl: raw.dataUrl,
    mimeType: raw.mimeType,
    xMm: clampNumber(raw.xMm, 0, -1000, 1000),
    yMm: clampNumber(raw.yMm, 0, -1000, 1000),
    widthMm: clampNumber(raw.widthMm, 0, 0, 1000),
    heightMm: clampNumber(raw.heightMm, 0, 0, 1000),
    rotationDeg: clampNumber(raw.rotationDeg, 0, -360, 360),
    flipX: raw.flipX === true,
    flipY: raw.flipY === true,
    opacity: clampNumber(raw.opacity, 1, 0, 1),
    ...(raw.visible === false ? { visible: false } : {}),
    centerX: bool(raw.centerX, false),
    centerY: bool(raw.centerY, false),
  };
}

/**
 * Migrates the layer arrays: payloads saved by older versions of the app have
 * no arrays at all, and corrupted entries are discarded one by one.
 */
function sanitizeLayerList<T>(
  raw: unknown,
  sanitize: (entry: unknown) => T | null,
): T[] {
  if (!Array.isArray(raw)) return [];
  const layers: T[] = [];
  for (const entry of raw) {
    const layer = sanitize(entry);
    if (layer) layers.push(layer);
    if (layers.length >= MAX_LAYERS) break;
  }
  return layers;
}

/** Old payloads without this field migrate to the image background mode. */
function sanitizeCardBackground(raw: unknown): CardBackground {
  const kind = isRecord(raw) && raw.kind === 'color' ? 'color' : 'image';
  const colorHex =
    isRecord(raw) && typeof raw.colorHex === 'string' && isHexColor(raw.colorHex)
      ? raw.colorHex
      : DEFAULT_CARD_BACKGROUND.colorHex;
  const imageOpacity = clampNumber(
    isRecord(raw) ? raw.imageOpacity : undefined,
    DEFAULT_CARD_BACKGROUND.imageOpacity,
    0,
    1,
  );
  return { kind, colorHex, imageOpacity };
}

export function sanitizeImage(raw: unknown): BackgroundImage | null {
  if (!isRecord(raw)) return null;
  const dataUrl = raw.dataUrl;
  const mimeType = raw.mimeType;
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) {
    return null;
  }
  if (mimeType !== 'image/png' && mimeType !== 'image/jpeg') return null;
  const widthPx = finiteNumber(raw.widthPx, 0);
  const heightPx = finiteNumber(raw.heightPx, 0);
  if (widthPx <= 0 || heightPx <= 0) return null;
  return {
    dataUrl,
    mimeType,
    widthPx,
    heightPx,
    fileName:
      typeof raw.fileName === 'string' && raw.fileName.length > 0
        ? raw.fileName
        : mimeType === 'image/png'
          ? 'imagen.png'
          : 'imagen.jpg',
    sizeBytes: Math.max(0, finiteNumber(raw.sizeBytes, 0)),
  };
}

/** Rebuilds a safe `AppConfig` from untrusted data, field by field. */
export function sanitizeConfig(raw: unknown): AppConfig {
  const defaults = createDefaultConfig();
  if (!isRecord(raw)) return defaults;

  const card = sanitizeCard(raw.card);
  const fitMode =
    typeof raw.fitMode === 'string' && VALID_FIT.has(raw.fitMode as FitMode)
      ? (raw.fitMode as FitMode)
      : defaults.fitMode;

  const showName = bool(raw.showName, defaults.showName);
  const initialLayer = sanitizeInitialLayer(raw.initialLayer);
  // Older payloads had no showInitial flag: an existing initial layer meant
  // it was enabled. Current payloads keep the layer while hidden.
  const showInitial = initialLayer
    ? bool(raw.showInitial, true)
    : false;
  const extraTexts = sanitizeLayerList(raw.extraTexts, sanitizeTextLayer);
  const extraImages = sanitizeLayerList(raw.extraImages, sanitizeImageLayer);
  const validIds = new Set(
    defaultElementOrder({ showName, initialLayer, extraTexts, extraImages }),
  );
  let elementOrder: string[];
  if (Array.isArray(raw.elementOrder)) {
    const seen = new Set<string>();
    elementOrder = [];
    for (const entry of raw.elementOrder) {
      if (typeof entry !== 'string' || !validIds.has(entry) || seen.has(entry)) {
        continue;
      }
      seen.add(entry);
      elementOrder.push(entry);
    }
  } else {
    elementOrder = defaultElementOrder({
      showName,
      initialLayer,
      extraTexts,
      extraImages,
    });
  }

  return {
    image: sanitizeImage(raw.image),
    card,
    print: sanitizePrint(raw.print),
    template: sanitizeTemplate(raw.template, card),
    fitMode,
    namesText:
      typeof raw.namesText === 'string'
        ? raw.namesText.slice(0, MAX_NAMES_TEXT_CHARS)
        : defaults.namesText,
    showName,
    showInitial,
    initialLayer,
    elementOrder,
    extraTexts,
    extraImages,
    cardBackground: sanitizeCardBackground(raw.cardBackground),
  };
}

function getStorage(): Storage | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

/** Reads the stored configuration, falling back to the defaults. */
export function loadPersistedConfig(
  storage: Storage | null = getStorage(),
): LoadConfigResult {
  const fallback: LoadConfigResult = {
    config: createDefaultConfig(),
    restored: false,
    corrupted: false,
    imageOmitted: false,
    externalImage: false,
  };
  if (!storage) return fallback;

  let raw: string | null = null;
  try {
    raw = storage.getItem(STORAGE_KEY);
  } catch {
    return fallback;
  }
  if (!raw) return fallback;

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ...fallback, corrupted: true };
  }
  if (!isRecord(parsed) || !isRecord(parsed.config)) {
    return { ...fallback, corrupted: true };
  }

  const config = sanitizeConfig(parsed.config);
  const externalImage =
    parsed.imageStore === 'indexeddb' && parsed.hasImage === true;
  return {
    config,
    restored: true,
    corrupted: false,
    imageOmitted:
      !externalImage &&
      parsed.config.image !== null &&
      parsed.config.image !== undefined &&
      !config.image,
    externalImage,
  };
}

function payloadFor(
  config: AppConfig,
  includeImage: boolean,
  externalImage: boolean,
): string {
  const payload: PersistedPayload = {
    version: STORAGE_VERSION,
    savedAt: new Date().toISOString(),
    config: includeImage && !externalImage ? config : { ...config, image: null },
    imageStore: externalImage ? 'indexeddb' : 'inline',
    hasImage: config.image !== null,
  };
  return JSON.stringify(payload);
}

/**
 * Saves the configuration. If the image makes the payload exceed the quota,
 * it retries without the image so the rest of the settings are never lost.
 */
export function savePersistedConfig(
  config: AppConfig,
  storage: Storage | null = getStorage(),
  options: SaveConfigOptions = {},
): SaveConfigResult {
  if (!storage) {
    return { ok: false, imageOmitted: false, error: 'Almacenamiento no disponible.' };
  }
  if (options.externalImage) {
    try {
      storage.setItem(STORAGE_KEY, payloadFor(config, false, true));
      return { ok: true, imageOmitted: false };
    } catch (error) {
      return {
        ok: false,
        imageOmitted: false,
        error:
          error instanceof Error ? error.message : 'No se pudo guardar la configuración.',
      };
    }
  }

  const imageTooLarge =
    config.image !== null &&
    config.image.dataUrl.length > MAX_PERSISTED_IMAGE_CHARS;

  const attempts = imageTooLarge || !config.image ? [false] : [true, false];
  let lastError = 'No se pudo guardar la configuración.';

  for (const includeImage of attempts) {
    try {
      storage.setItem(STORAGE_KEY, payloadFor(config, includeImage, false));
      return { ok: true, imageOmitted: !includeImage && config.image !== null };
    } catch (error) {
      lastError =
        error instanceof Error ? error.message : 'No se pudo guardar la configuración.';
    }
  }

  return { ok: false, imageOmitted: config.image !== null, error: lastError };
}

/** Removes the stored configuration (used by "restablecer"). */
export function clearPersistedConfig(storage: Storage | null = getStorage()): void {
  if (!storage) return;
  try {
    storage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore: a blocked storage must not break the reset.
  }
}
