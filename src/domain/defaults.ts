import type {
  AppConfig,
  CardBackground,
  CardSize,
  ImageLayer,
  PrintSettings,
  TextLayer,
} from './types';
import { createDefaultTemplate } from './typography';
import { NAME_ELEMENT_ID } from './layers';

export const DEFAULT_CARD: CardSize = { widthMm: 50, heightMm: 70 };

/**
 * Default card background: the classic image mode, with a white colour used
 * as the fallback when the user picks the solid-colour mode.
 */
export const DEFAULT_CARD_BACKGROUND: CardBackground = {
  kind: 'image',
  colorHex: '#ffffff',
  imageOpacity: 1,
};

export const DEFAULT_PRINT: PrintSettings = {
  paper: 'A4',
  orientation: 'portrait',
  marginMm: 5,
  gapXMm: 2,
  gapYMm: 2,
  cutLines: false,
  centerGrid: true,
};

export const SAMPLE_NAMES = [
  'María',
  'Carlos',
  'Valentina',
  'Santiago',
  'Luciana',
  'Mateo',
  'Camila',
  'Daniel',
  'Sofía',
  'Benjamín',
].join('\n');

/**
 * A brand-new user starts without extra layers: the per-card name remains the
 * only content. Returns fresh arrays on every call so configs never share them.
 */
export function createDefaultLayers(): {
  extraTexts: TextLayer[];
  extraImages: ImageLayer[];
} {
  return { extraTexts: [], extraImages: [] };
}

export function createDefaultConfig(): AppConfig {
  const layers = createDefaultLayers();
  return {
    image: null,
    card: { ...DEFAULT_CARD },
    print: { ...DEFAULT_PRINT },
    template: createDefaultTemplate(DEFAULT_CARD),
    fitMode: 'cover',
    namesText: SAMPLE_NAMES,
    showName: true,
    showInitial: false,
    initialLayer: null,
    elementOrder: [NAME_ELEMENT_ID],
    extraTexts: layers.extraTexts,
    extraImages: layers.extraImages,
    cardBackground: { ...DEFAULT_CARD_BACKGROUND },
  };
}

export const SAMPLE_BACKGROUND_PATH = '/sample-background.png';
