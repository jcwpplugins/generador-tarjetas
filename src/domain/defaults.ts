import type { AppConfig, CardSize, PrintSettings } from './types';
import { createDefaultTemplate } from './typography';

export const DEFAULT_CARD: CardSize = { widthMm: 50, heightMm: 70 };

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

export function createDefaultConfig(): AppConfig {
  return {
    image: null,
    card: { ...DEFAULT_CARD },
    print: { ...DEFAULT_PRINT },
    template: createDefaultTemplate(DEFAULT_CARD),
    fitMode: 'cover',
    namesText: SAMPLE_NAMES,
  };
}

export const SAMPLE_BACKGROUND_PATH = '/sample-background.png';
