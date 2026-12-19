import { createDefaultConfig } from './defaults';
import {
  MAX_PERSISTED_IMAGE_CHARS,
  sanitizeConfig,
} from './persistence';
import type { AppConfig } from './types';

/**
 * Saved designs, kept in `localStorage`.
 *
 * Every design is a full `AppConfig` plus its own identity, so opening one
 * restores the card size, print settings, typography, layers and background
 * exactly as they were saved. Everything read back is sanitised with the same
 * rules as the working copy: a corrupted entry is dropped instead of breaking
 * the list.
 */
export const DESIGNS_KEY = 'studioline.generador-tarjetas.designs.v1';
export const DESIGNS_VERSION = 1;

/** Upper bound so a corrupted payload can never grow the list unbounded. */
export const MAX_DESIGNS = 100;

export interface DesignRecord {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  config: AppConfig;
  /** True when the background image was left out to fit the quota. */
  imageOmitted: boolean;
  /** 'indexeddb' when the background image lives outside localStorage. */
  imageStore?: 'inline' | 'indexeddb';
  /** With `imageStore: 'indexeddb'`, whether an image should be restored. */
  hasImage?: boolean;
}

export interface SaveDesignOptions {
  /** Leave the image out of localStorage because it lives in IndexedDB. */
  externalImage?: boolean;
}

interface DesignsPayload {
  version: number;
  designs: DesignRecord[];
}

export interface SaveDesignResult {
  ok: boolean;
  /** True when the background image was dropped to fit the storage quota. */
  imageOmitted: boolean;
  error?: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function getStorage(): Storage | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

function newId(): string {
  const random = Math.random().toString(36).slice(2, 10);
  return `design-${Date.now().toString(36)}-${random}`;
}

function sanitizeName(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim().slice(0, 80);
  return trimmed.length > 0 ? trimmed : fallback;
}

function sanitizeDate(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const time = Date.parse(raw);
  return Number.isFinite(time) ? new Date(time).toISOString() : fallback;
}

function sanitizeDesign(raw: unknown, index: number): DesignRecord | null {
  if (!isRecord(raw)) return null;
  const now = new Date().toISOString();
  const id =
    typeof raw.id === 'string' && raw.id.trim().length > 0
      ? raw.id.trim().slice(0, 120)
      : newId();
  const createdAt = sanitizeDate(raw.createdAt, now);
  return {
    id,
    name: sanitizeName(raw.name, `Diseño ${index + 1}`),
    createdAt,
    updatedAt: sanitizeDate(raw.updatedAt, createdAt),
    config: sanitizeConfig(raw.config),
    imageOmitted: raw.imageOmitted === true,
    imageStore: raw.imageStore === 'indexeddb' ? 'indexeddb' : 'inline',
    hasImage: raw.hasImage === true,
  };
}

function readPayload(storage: Storage | null): DesignRecord[] {
  if (!storage) return [];
  let raw: string | null = null;
  try {
    raw = storage.getItem(DESIGNS_KEY);
  } catch {
    return [];
  }
  if (!raw) return [];

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!isRecord(parsed) || !Array.isArray(parsed.designs)) return [];

  const designs: DesignRecord[] = [];
  const seen = new Set<string>();
  for (const [index, entry] of parsed.designs.slice(0, MAX_DESIGNS).entries()) {
    const design = sanitizeDesign(entry, index);
    if (!design || seen.has(design.id)) continue;
    seen.add(design.id);
    designs.push(design);
  }
  return designs;
}

function writePayload(
  storage: Storage,
  designs: DesignRecord[],
): void {
  const payload: DesignsPayload = {
    version: DESIGNS_VERSION,
    designs: designs.slice(0, MAX_DESIGNS),
  };
  storage.setItem(DESIGNS_KEY, JSON.stringify(payload));
}

/** Every saved design, most recently edited first. */
export function listDesigns(storage: Storage | null = getStorage()): DesignRecord[] {
  return readPayload(storage).sort((a, b) =>
    a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : 0,
  );
}

export function findDesign(
  id: string,
  storage: Storage | null = getStorage(),
): DesignRecord | null {
  return readPayload(storage).find((design) => design.id === id) ?? null;
}

/**
 * Inserts or updates a design. If the payload does not fit the quota, it
 * retries without the background image so the rest of the design is kept.
 */
export function saveDesign(
  design: DesignRecord,
  storage: Storage | null = getStorage(),
  options: SaveDesignOptions = {},
): SaveDesignResult {
  if (!storage) {
    return {
      ok: false,
      imageOmitted: false,
      error: 'El almacenamiento del navegador no está disponible.',
    };
  }

  const existing = readPayload(storage);

  if (options.externalImage) {
    const record: DesignRecord = {
      ...design,
      config: { ...design.config, image: null },
      imageOmitted: false,
      imageStore: 'indexeddb',
      hasImage: design.config.image !== null,
    };
    const next = existing.filter((entry) => entry.id !== record.id);
    next.push(record);
    try {
      writePayload(storage, next);
      return { ok: true, imageOmitted: false };
    } catch (error) {
      return {
        ok: false,
        imageOmitted: false,
        error:
          error instanceof Error ? error.message : 'No se pudo guardar el diseño.',
      };
    }
  }

  const imageTooLarge =
    design.config.image !== null &&
    design.config.image.dataUrl.length > MAX_PERSISTED_IMAGE_CHARS;

  const attempts = imageTooLarge || !design.config.image ? [false] : [true, false];
  let lastError = 'No se pudo guardar el diseño.';

  for (const keepImage of attempts) {
    const record: DesignRecord = {
      ...design,
      config: keepImage ? design.config : { ...design.config, image: null },
      imageOmitted: !keepImage && design.config.image !== null,
      imageStore: 'inline',
      hasImage: keepImage && design.config.image !== null,
    };
    const next = existing.filter((entry) => entry.id !== record.id);
    next.push(record);
    try {
      writePayload(storage, next);
      return { ok: true, imageOmitted: record.imageOmitted };
    } catch (error) {
      lastError =
        error instanceof Error ? error.message : 'No se pudo guardar el diseño.';
    }
  }

  return { ok: false, imageOmitted: design.config.image !== null, error: lastError };
}

export function deleteDesign(
  id: string,
  storage: Storage | null = getStorage(),
): boolean {
  if (!storage) return false;
  const next = readPayload(storage).filter((design) => design.id !== id);
  try {
    writePayload(storage, next);
    return true;
  } catch {
    return false;
  }
}

/** Builds a brand-new design around a fresh default configuration. */
export function createDesign(
  name: string,
  config: AppConfig = createDefaultConfig(),
): DesignRecord {
  const now = new Date().toISOString();
  return {
    id: newId(),
    name: sanitizeName(name, 'Diseño sin título'),
    createdAt: now,
    updatedAt: now,
    config,
    imageOmitted: false,
  };
}
