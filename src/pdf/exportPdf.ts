import type { AppConfig, FontMetrics } from '../domain/types';
import { prepareDocument, issueMessages } from '../domain/document';
import { loadFontBytes, loadFontMetrics } from '../fonts/metrics';
import { dataUrlToBytes } from '../lib/binary';
import { createCardPdf } from './createPdf';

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

  const prepared = prepareDocument(config, { metrics: resolvedMetrics });
  if (!prepared.canExport || !prepared.config.image) {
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
  const imageBytes = dataUrlToBytes(prepared.config.image.dataUrl);

  const bytes = await createCardPdf({
    document: prepared,
    image: {
      bytes: imageBytes,
      mimeType: prepared.config.image.mimeType,
    },
    fontBytes,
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
