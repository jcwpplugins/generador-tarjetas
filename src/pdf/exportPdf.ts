import type { AppConfig, FontMetrics } from '../domain/types';
import { prepareDocument, issueMessages } from '../domain/document';
import { fontKey } from '../domain/layers';
import { loadFontBytes, loadFontMetrics } from '../fonts/metrics';
import { dataUrlToBytes } from '../lib/binary';
import { createCardPdf, type PdfImageInput } from './createPdf';

export const DEFAULT_PDF_FILENAME = 'tarjetas_personalizadas.pdf';

export interface ExportResult {
  bytes: Uint8Array;
  filename: string;
  pageCount: number;
}

/**
 * Re-prepares the document with real font metrics, then builds the PDF. This
 * guarantees that auto-fit and text anchors are identical to the preview.
 */
export async function buildPdf(
  config: AppConfig,
  metrics?: FontMetrics | null,
): Promise<ExportResult> {
  const resolvedMetrics =
    metrics ??
    (await loadFontMetrics(
      config.template.family,
      config.template.bold,
      config.template.italic,
    ));

  // Layer centring and editor frames use each layer variant's real glyph
  // metrics, so export must resolve the same metrics the preview uses.
  const layerMetrics: Record<string, FontMetrics> = {
    [fontKey(config.template.family, config.template.bold, config.template.italic)]:
      resolvedMetrics,
  };
  const metricSpecs = new Map<
    string,
    { family: AppConfig['template']['family']; bold: boolean; italic: boolean }
  >();
  const collectSpec = (layer: {
    fontFamily: AppConfig['template']['family'];
    bold: boolean;
    italic: boolean;
  }) => {
    const key = fontKey(layer.fontFamily, layer.bold, layer.italic);
    if (!metricSpecs.has(key)) {
      metricSpecs.set(key, {
        family: layer.fontFamily,
        bold: layer.bold,
        italic: layer.italic,
      });
    }
  };
  if (config.initialLayer) collectSpec(config.initialLayer);
  for (const layer of config.extraTexts) collectSpec(layer);
  await Promise.all(
    Array.from(metricSpecs.entries()).map(async ([key, spec]) => {
      if (layerMetrics[key]) return;
      try {
        layerMetrics[key] = await loadFontMetrics(
          spec.family,
          spec.bold,
          spec.italic,
        );
      } catch {
        // Fall back to catalog metrics when a layer font cannot be measured.
      }
    }),
  );

  const prepared = prepareDocument(config, {
    metrics: resolvedMetrics,
    layerMetrics,
  });
  const needsImage = prepared.config.cardBackground.kind === 'image';
  if (!prepared.canExport || (needsImage && !prepared.config.image)) {
    throw new Error(
      issueMessages(prepared)[0] ??
        'La configuración no es válida para exportar el PDF.',
    );
  }

  const fontBytes = await loadFontBytes(
    config.template.family,
    config.template.bold,
    config.template.italic,
  );

  // One font file per family + real style used by the extra text layers.
  const layerFonts: Record<string, Uint8Array> = {};
  const styledLayers =
    prepared.config.showInitial && prepared.config.initialLayer
      ? [...prepared.config.extraTexts, prepared.config.initialLayer]
      : prepared.config.extraTexts;
  for (const layer of styledLayers) {
    const key = fontKey(layer.fontFamily, layer.bold, layer.italic);
    if (layerFonts[key]) continue;
    layerFonts[key] = await loadFontBytes(
      layer.fontFamily,
      layer.bold,
      layer.italic,
    );
  }

  const layerImages: PdfImageInput[] = prepared.config.extraImages.map(
    (layer) => ({
      bytes: dataUrlToBytes(layer.dataUrl),
      mimeType: layer.mimeType,
    }),
  );

  const imageBytes = prepared.config.image
    ? dataUrlToBytes(prepared.config.image.dataUrl)
    : null;

  const bytes = await createCardPdf({
    document: prepared,
    image:
      imageBytes && prepared.config.image
        ? { bytes: imageBytes, mimeType: prepared.config.image.mimeType }
        : null,
    fontBytes,
    layerFonts,
    layerImages,
  });

  return {
    bytes,
    filename: DEFAULT_PDF_FILENAME,
    pageCount: prepared.pages.length,
  };
}

export function downloadBytes(
  bytes: Uint8Array,
  filename = DEFAULT_PDF_FILENAME,
): void {
  // Copy into a fresh ArrayBuffer so TypeScript's BlobPart accepts it.
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  const blob = new Blob([buffer], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const anchor = window.document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = 'noopener';
  window.document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function imageFileNameForPdf(config: AppConfig): string {
  const source = config.image?.fileName?.replace(/\.[^.]+$/, '') ?? '';
  const safe = source
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
  return safe ? `tarjetas_${safe}.pdf` : DEFAULT_PDF_FILENAME;
}
