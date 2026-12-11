// @vitest-environment node
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { createCanvas } from '@napi-rs/canvas';
import { PDFDict, PDFDocument, PDFName } from 'pdf-lib';
import { createDefaultConfig } from '../../src/domain/defaults';
import { prepareDocument } from '../../src/domain/document';
import { FONT_CATALOG, fontAssetPath } from '../../src/domain/typography';
import { metricsFromBytes } from '../../src/fonts/metrics';
import { createCardPdf } from '../../src/pdf/createPdf';
import type { AppConfig, BackgroundImage, Rect } from '../../src/domain/types';
import { FONT_FAMILIES, MM_TO_PT } from '../../src/domain/types';

const root = process.cwd();
const defaultTemplate = createDefaultConfig().template;
const fontPath = path.join(
  root,
  'public',
  fontAssetPath(
    defaultTemplate.family,
    defaultTemplate.bold,
    defaultTemplate.italic,
  ).replace(/^\//, ''),
);
const fontBytes = new Uint8Array(fs.readFileSync(fontPath));
const imagePath = path.join(root, 'public', 'sample-background.png');
const imageBytes = new Uint8Array(fs.readFileSync(imagePath));
const metrics = metricsFromBytes(fontBytes);

const background: BackgroundImage = {
  dataUrl: `data:image/png;base64,${Buffer.from(imageBytes).toString('base64')}`,
  mimeType: 'image/png',
  widthPx: 1200,
  heightPx: 1200,
  fileName: 'sample-background.png',
  sizeBytes: imageBytes.byteLength,
};

function makeConfig(mutate: (config: AppConfig) => void = () => undefined): AppConfig {
  const config = createDefaultConfig();
  config.image = background;
  mutate(config);
  return config;
}

async function buildPdf(config: AppConfig) {
  const prepared = prepareDocument(config, { metrics });
  const bytes = await createCardPdf({
    document: prepared,
    image: { bytes: imageBytes, mimeType: 'image/png' },
    fontBytes,
  });
  return { prepared, bytes };
}

async function openPdf(bytes: Uint8Array) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  return pdfjs.getDocument({
    data: bytes,
    useSystemFonts: true,
    disableFontFace: true,
  }).promise;
}

interface Pixels {
  data: Uint8ClampedArray;
  width: number;
  height: number;
  scale: number;
}

async function renderPage(
  pdf: Awaited<ReturnType<typeof openPdf>>,
  pageNumber: number,
  scale: number,
): Promise<Pixels> {
  const page = await pdf.getPage(pageNumber);
  const viewport = page.getViewport({ scale });
  const canvas = createCanvas(viewport.width, viewport.height);
  const context = canvas.getContext('2d');
  await page.render({
    canvas: null,
    canvasContext: context as never,
    viewport,
  }).promise;
  return {
    data: context.getImageData(0, 0, canvas.width, canvas.height).data,
    width: canvas.width,
    height: canvas.height,
    scale,
  };
}

interface InkBox {
  count: number;
  leftMm: number;
  rightMm: number;
  topMm: number;
  bottomMm: number;
}

/** Bounding box, in page millimetres, of the magenta text ink inside `rect`. */
function inkBox(pixels: Pixels, rect: Rect): InkBox | null {
  const pxPerMm = pixels.scale * MM_TO_PT;
  const x0 = Math.max(0, Math.floor(rect.x * pxPerMm));
  const x1 = Math.min(pixels.width, Math.ceil((rect.x + rect.width) * pxPerMm));
  const y0 = Math.max(0, Math.floor(rect.y * pxPerMm));
  const y1 = Math.min(pixels.height, Math.ceil((rect.y + rect.height) * pxPerMm));
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let count = 0;
  for (let y = y0; y < y1; y += 1) {
    for (let x = x0; x < x1; x += 1) {
      const index = (y * pixels.width + x) * 4;
      const r = pixels.data[index];
      const g = pixels.data[index + 1];
      const b = pixels.data[index + 2];
      if (r > 170 && b > 170 && g < 130) {
        count += 1;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (count === 0) return null;
  return {
    count,
    leftMm: minX / pxPerMm,
    rightMm: (maxX + 1) / pxPerMm,
    topMm: minY / pxPerMm,
    bottomMm: (maxY + 1) / pxPerMm,
  };
}

const magenta = (config: AppConfig) => {
  config.template.color = '#ff00ff';
};

describe('PDF export', () => {
  it('creates 3 A4 pages with every name drawn at the preview geometry', async () => {
    // The 3-page / 4-per-sheet expectation matches the 100 × 100 acceptance size.
    const { prepared, bytes } = await buildPdf(
      makeConfig((config) => {
        magenta(config);
        config.card = { widthMm: 100, heightMm: 100 };
      }),
    );
    expect(prepared.canExport).toBe(true);
    expect(prepared.pages).toHaveLength(3);

    const pdf = await openPdf(bytes);
    expect(pdf.numPages).toBe(3);

    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
      const page = await pdf.getPage(pageNumber);
      const viewport = page.getViewport({ scale: 1 });
      expect(viewport.width / MM_TO_PT).toBeCloseTo(210, 2);
      expect(viewport.height / MM_TO_PT).toBeCloseTo(297, 2);

      const pixels = await renderPage(pdf, pageNumber, 4);
      const cards = prepared.pages[pageNumber - 1];
      expect(cards.length).toBeGreaterThan(0);

      for (const card of cards) {
        const box = inkBox(pixels, card.rect);
        expect(box, `${card.name} should be painted`).not.toBeNull();
        if (!box) continue;

        const expectedLeft = card.rect.x + card.text.leftMm;
        const expectedRight = expectedLeft + card.text.widthMm;
        // The ink sits inside the advance box; side bearings only inset it.
        expect(box.leftMm).toBeGreaterThanOrEqual(expectedLeft - 0.4);
        expect(box.rightMm).toBeLessThanOrEqual(expectedRight + 0.4);
        expect(box.rightMm - box.leftMm).toBeGreaterThan(card.text.widthMm * 0.5);

        // Baseline sits inside the painted band, above the descent.
        const baseline = card.rect.y + card.text.baselineYmm;
        expect(box.topMm).toBeLessThan(baseline);
        expect(box.bottomMm).toBeGreaterThan(baseline - 0.4);
        expect(box.topMm).toBeGreaterThan(baseline - card.text.ascentMm - 0.4);
      }
    }
  });

  it('creates landscape A4 pages with four cards per sheet', async () => {
    const { prepared, bytes } = await buildPdf(
      makeConfig((config) => {
        magenta(config);
        config.card = { widthMm: 100, heightMm: 100 };
        config.print.orientation = 'landscape';
      }),
    );
    expect(prepared.pages).toHaveLength(3);
    const pdf = await openPdf(bytes);
    expect(pdf.numPages).toBe(3);
    const page = await pdf.getPage(1);
    const viewport = page.getViewport({ scale: 1 });
    expect(viewport.width / MM_TO_PT).toBeCloseTo(297, 2);
    expect(viewport.height / MM_TO_PT).toBeCloseTo(210, 2);

    const pixels = await renderPage(pdf, 1, 4);
    const cards = prepared.pages[0];
    expect(cards).toHaveLength(4);
    for (const card of cards) {
      expect(inkBox(pixels, card.rect), card.name).not.toBeNull();
    }
  });

  it('renders vector text in the configured colour over the background image', async () => {
    const config = makeConfig((current) => {
      current.namesText = 'Color';
      current.card = { widthMm: 60, heightMm: 60 };
      current.print.marginMm = 5;
      current.template.color = '#ff00ff';
      current.template.fontSizePt = 30;
      current.template.autoFit = false;
      current.template.xMm = 30;
      current.template.yMm = 30;
      current.template.maxWidthMm = 50;
    });
    const { prepared, bytes } = await buildPdf(config);
    expect(prepared.pages.flat()).toHaveLength(1);

    const pdf = await openPdf(bytes);
    const pixels = await renderPage(pdf, 1, 3);
    let magentaPixels = 0;
    let darkPixels = 0;
    for (let index = 0; index < pixels.data.length; index += 4) {
      const r = pixels.data[index];
      const g = pixels.data[index + 1];
      const b = pixels.data[index + 2];
      if (r > 180 && b > 180 && g < 120) magentaPixels += 1;
      if (r < 90 && g < 110 && b < 120) darkPixels += 1;
    }
    expect(magentaPixels).toBeGreaterThan(100);
    expect(darkPixels).toBeGreaterThan(1000);

    const card = prepared.pages[0][0];
    const box = inkBox(pixels, card.rect);
    expect(box).not.toBeNull();
    expect(box!.count).toBeGreaterThan(100);
  });

  it('uses the auto-fitted size and keeps a long name inside the card width', async () => {
    const longName = 'Nombre'.repeat(20);
    const { prepared, bytes } = await buildPdf(
      makeConfig((current) => {
        magenta(current);
        current.card = { widthMm: 100, heightMm: 100 };
        current.namesText = longName;
        current.template.autoFit = true;
        current.template.maxWidthMm = 80;
        current.template.minFontSizePt = 2;
      }),
    );
    const card = prepared.pages[0][0];
    expect(card.text.autoFitted).toBe(true);
    expect(card.text.fontSizePt).toBeLessThan(18);

    const pdf = await openPdf(bytes);
    const pixels = await renderPage(pdf, 1, 4);
    const box = inkBox(pixels, card.rect);
    expect(box).not.toBeNull();
    expect(box!.rightMm).toBeLessThanOrEqual(card.rect.x + card.rect.width + 0.4);
    expect(box!.rightMm - box!.leftMm).toBeLessThanOrEqual(80 + 0.4);
    expect(box!.rightMm - box!.leftMm).toBeGreaterThan(60);
  });

  it('applies cut lines without changing pagination', async () => {
    const plain = await buildPdf(
      makeConfig((config) => {
        magenta(config);
        config.card = { widthMm: 100, heightMm: 100 };
      }),
    );
    const cut = await buildPdf(
      makeConfig((config) => {
        magenta(config);
        config.card = { widthMm: 100, heightMm: 100 };
        config.print.cutLines = true;
      }),
    );
    expect(cut.prepared.pages).toHaveLength(plain.prepared.pages.length);
    expect(cut.bytes.byteLength).not.toBe(plain.bytes.byteLength);

    const pdf = await openPdf(cut.bytes);
    expect(pdf.numPages).toBe(3);
    const pixels = await renderPage(pdf, 1, 4);
    for (const card of cut.prepared.pages[0]) {
      expect(inkBox(pixels, card.rect), card.name).not.toBeNull();
    }
  });

  it('paints exactly one name per card, matching the preview distribution', async () => {
    const { prepared, bytes } = await buildPdf(makeConfig(magenta));
    const pdf = await openPdf(bytes);
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
      const pixels = await renderPage(pdf, pageNumber, 3);
      const cards = prepared.pages[pageNumber - 1];
      for (const card of cards) {
        expect(inkBox(pixels, card.rect), card.name).not.toBeNull();
      }
      // Nothing is painted in the empty area below the grid.
      const lastCard = cards[cards.length - 1];
      const below = {
        x: 0,
        y: lastCard.rect.y + lastCard.rect.height + 2,
        width: 210,
        height: Math.max(0, 297 - (lastCard.rect.y + lastCard.rect.height + 2)),
      };
      if (below.height > 1) {
        expect(inkBox(pixels, below)).toBeNull();
      }
    }
  });

  it('embeds no font program, so no viewer can substitute the typeface', async () => {
    const { bytes } = await buildPdf(makeConfig(magenta));
    const pdf = await PDFDocument.load(bytes, { updateMetadata: false });
    const fonts: string[] = [];
    for (const [ref, object] of pdf.context.enumerateIndirectObjects()) {
      if (!(object instanceof PDFDict)) continue;
      if (object.get(PDFName.of('Type'))?.toString() === '/Font') {
        fonts.push(ref.toString());
      }
    }
    expect(fonts).toEqual([]);
  });

  it('refuses to generate a PDF from an invalid document', async () => {
    const config = makeConfig((current) => {
      current.image = null;
    });
    const prepared = prepareDocument(config, { metrics });
    await expect(
      createCardPdf({
        document: prepared,
        image: { bytes: imageBytes, mimeType: 'image/png' },
        fontBytes,
      }),
    ).rejects.toThrow(/imagen de fondo/i);
  });

  it('bundles every TTF referenced by the font catalog', () => {
    const checked = new Set<string>();
    for (const family of FONT_FAMILIES) {
      for (const file of Object.values(FONT_CATALOG[family].files)) {
        if (checked.has(file)) continue;
        checked.add(file);
        const filePath = path.join(root, 'public', 'fonts', 'google', file);
        expect(fs.existsSync(filePath), filePath).toBe(true);
        const bytes = new Uint8Array(fs.readFileSync(filePath));
        expect(bytes.byteLength).toBeGreaterThan(10_000);
        expect(() => metricsFromBytes(bytes)).not.toThrow();
      }
    }
    expect(checked.size).toBeGreaterThanOrEqual(20);
  });
});
