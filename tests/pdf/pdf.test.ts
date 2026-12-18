// @vitest-environment node
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { createCanvas } from '@napi-rs/canvas';
import { PDFDict, PDFDocument, PDFName } from 'pdf-lib';
import { createDefaultConfig } from '../../src/domain/defaults';
import { prepareDocument } from '../../src/domain/document';
import { NAME_ELEMENT_ID, fontKey } from '../../src/domain/layers';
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

/** Builds a PDF honouring the card background mode and the extra layers. */
async function buildPdfWithLayers(config: AppConfig) {
  const layerFonts: Record<string, Uint8Array> = {};
  const layerMetrics: Record<string, ReturnType<typeof metricsFromBytes>> = {};
  const styledLayers = config.initialLayer
    ? [...config.extraTexts, config.initialLayer]
    : config.extraTexts;
  for (const layer of styledLayers) {
    const key = fontKey(layer.fontFamily, layer.bold, layer.italic);
    if (!layerFonts[key]) {
      const variantPath = path.join(
        root,
        'public',
        fontAssetPath(layer.fontFamily, layer.bold, layer.italic).replace(
          /^\//,
          '',
        ),
      );
      const variantBytes = new Uint8Array(fs.readFileSync(variantPath));
      layerFonts[key] = variantBytes;
      layerMetrics[key] = metricsFromBytes(variantBytes);
    }
  }
  layerMetrics[
    fontKey(config.template.family, config.template.bold, config.template.italic)
  ] = metrics;
  const prepared = prepareDocument(config, { metrics, layerMetrics });
  const layerImages = config.extraImages.map((layer) => ({
    bytes: dataUrlBytes(layer.dataUrl),
    mimeType: layer.mimeType,
  }));
  const bytes = await createCardPdf({
    document: prepared,
    image:
      config.cardBackground.kind === 'image'
        ? { bytes: imageBytes, mimeType: 'image/png' }
        : null,
    fontBytes,
    layerFonts,
    layerImages,
  });
  return { prepared, bytes };
}

function dataUrlBytes(dataUrl: string): Uint8Array {
  return new Uint8Array(Buffer.from(dataUrl.split(',')[1], 'base64'));
}

/** Solid-colour PNG used to check decorative image placement. */
function solidPng(hex: string, size = 16): Uint8Array {
  const canvas = createCanvas(size, size);
  const context = canvas.getContext('2d');
  context.fillStyle = hex;
  context.fillRect(0, 0, size, size);
  return new Uint8Array(canvas.toBuffer('image/png'));
}

/** Left half magenta, right half cyan: reveals horizontal mirrors. */
function twoTonePng(size = 32): Uint8Array {
  const canvas = createCanvas(size, size);
  const context = canvas.getContext('2d');
  context.fillStyle = '#ff00ff';
  context.fillRect(0, 0, size / 2, size);
  context.fillStyle = '#00ffff';
  context.fillRect(size / 2, 0, size / 2, size);
  return new Uint8Array(canvas.toBuffer('image/png'));
}

/** Top half magenta, bottom half cyan: reveals vertical mirrors. */
function twoToneVerticalPng(size = 32): Uint8Array {
  const canvas = createCanvas(size, size);
  const context = canvas.getContext('2d');
  context.fillStyle = '#ff00ff';
  context.fillRect(0, 0, size, size / 2);
  context.fillStyle = '#00ffff';
  context.fillRect(0, size / 2, size, size / 2);
  return new Uint8Array(canvas.toBuffer('image/png'));
}

function pixelAt(pixels: Pixels, xMm: number, yMm: number): [number, number, number] {
  const pxPerMm = pixels.scale * MM_TO_PT;
  const x = Math.floor(xMm * pxPerMm);
  const y = Math.floor(yMm * pxPerMm);
  const index = (y * pixels.width + x) * 4;
  return [pixels.data[index], pixels.data[index + 1], pixels.data[index + 2]];
}

function expectMagenta(rgb: [number, number, number]) {
  expect(rgb[0]).toBeGreaterThan(200);
  expect(rgb[1]).toBeLessThan(60);
  expect(rgb[2]).toBeGreaterThan(200);
}

function expectCyan(rgb: [number, number, number]) {
  expect(rgb[0]).toBeLessThan(60);
  expect(rgb[1]).toBeGreaterThan(200);
  expect(rgb[2]).toBeGreaterThan(200);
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

  it('applies the background image opacity in the exported PDF', async () => {
    const build = (imageOpacity: number) =>
      buildPdf(
        makeConfig((current) => {
          magenta(current);
          current.card = { widthMm: 60, heightMm: 60 };
          current.namesText = 'Ana';
          current.cardBackground = { kind: 'image', colorHex: '#ffffff', imageOpacity };
        }),
      );

    const opaque = await build(1);
    const faded = await build(0.5);
    const hidden = await build(0);
    const card = opaque.prepared.pages[0][0];

    const meanGreen = async (bytes: Uint8Array) => {
      const pixels = await renderPage(await openPdf(bytes), 1, 3);
      const pxPerMm = pixels.scale * MM_TO_PT;
      let total = 0;
      let count = 0;
      for (let yMm = card.rect.y + 2; yMm < card.rect.y + card.rect.height - 2; yMm += 1) {
        for (let xMm = card.rect.x + 2; xMm < card.rect.x + card.rect.width - 2; xMm += 1) {
          const x = Math.floor(xMm * pxPerMm);
          const y = Math.floor(yMm * pxPerMm);
          total += pixels.data[(y * pixels.width + x) * 4 + 1];
          count += 1;
        }
      }
      return total / count;
    };

    const solidGreen = await meanGreen(opaque.bytes);
    const fadedGreen = await meanGreen(faded.bytes);
    const hiddenGreen = await meanGreen(hidden.bytes);

    // Lowering the opacity lets more of the white card through, so the average
    // green channel rises monotonically until the image is fully hidden.
    expect(fadedGreen).toBeGreaterThan(solidGreen);
    expect(hiddenGreen).toBeGreaterThan(fadedGreen);
    expect(hiddenGreen).toBeGreaterThan(250);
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

  it('draws inherited text and image layers in every card at their millimetres', async () => {
    const magentaPng = solidPng('#ff00ff');
    const config = makeConfig((current) => {
      magenta(current);
      current.card = { widthMm: 60, heightMm: 60 };
      current.namesText = 'Ana';
      current.template.fontSizePt = 10;
      current.template.xMm = 30;
      current.template.yMm = 50;
      current.extraTexts = [
        {
          id: 'text-1',
          text: 'Hola',
          fontFamily: 'inter',
          fontSizePt: 14,
          color: '#ff00ff',
          bold: false,
          italic: false,
          rotationDeg: 0,
          xMm: 5,
          yMm: 12,
          opacity: 1,
        },
      ];
      current.extraImages = [
        {
          id: 'image-1',
          dataUrl: `data:image/png;base64,${Buffer.from(magentaPng).toString('base64')}`,
          mimeType: 'image/png',
          xMm: 30,
          yMm: 30,
          widthMm: 10,
          heightMm: 10,
          rotationDeg: 0,
          flipX: false,
          flipY: false,
          opacity: 1,
        },
      ];
    });
    const { prepared, bytes } = await buildPdfWithLayers(config);
    expect(prepared.canExport).toBe(true);
    expect(prepared.pages[0][0].extraTexts).toHaveLength(1);
    expect(prepared.pages[0][0].extraImages).toHaveLength(1);

    const pdf = await openPdf(bytes);
    const pixels = await renderPage(pdf, 1, 6);
    const card = prepared.pages[0][0];

    const textBox = inkBox(pixels, {
      x: card.rect.x,
      y: card.rect.y,
      width: card.rect.width,
      height: 25,
    });
    expect(textBox).not.toBeNull();
    expect(textBox!.leftMm).toBeGreaterThanOrEqual(card.rect.x + 5 - 0.6);
    expect(textBox!.topMm).toBeGreaterThan(card.rect.y + 7);
    expect(textBox!.topMm).toBeLessThan(card.rect.y + 12);
    expect(textBox!.bottomMm).toBeGreaterThan(card.rect.y + 12 - 0.6);

    const imageBox = inkBox(pixels, {
      x: card.rect.x + 30,
      y: card.rect.y + 30,
      width: 10,
      height: 10,
    });
    expect(imageBox).not.toBeNull();
    expect(imageBox!.leftMm).toBeCloseTo(card.rect.x + 30, 0);
    expect(imageBox!.rightMm).toBeCloseTo(card.rect.x + 40, 0);
    expect(imageBox!.topMm).toBeCloseTo(card.rect.y + 30, 0);
    expect(imageBox!.bottomMm).toBeCloseTo(card.rect.y + 40, 0);
  });

  it('draws the optional initial layer separately from the name', async () => {
    const config = makeConfig((current) => {
      magenta(current);
      current.cardBackground = { kind: 'color', colorHex: '#ffffff', imageOpacity: 1 };
      current.card = { widthMm: 60, heightMm: 60 };
      current.namesText = 'Ana';
      current.template.fontSizePt = 10;
      current.template.xMm = 30;
      current.template.yMm = 52;
      current.showInitial = true;
      current.initialLayer = {
        id: 'initial',
        text: '',
        fontFamily: 'inter',
        fontSizePt: 24,
        color: '#ff00ff',
        bold: false,
        italic: false,
        rotationDeg: 0,
        xMm: 26,
        yMm: 20,
        opacity: 1,
      };
      current.extraImages = [];
    });
    const { prepared, bytes } = await buildPdfWithLayers(config);
    expect(prepared.canExport).toBe(true);
    expect(prepared.pages[0][0].name).toBe('Ana');
    expect(prepared.pages[0][0].initial).toBe('A');

    const pdf = await openPdf(bytes);
    const pixels = await renderPage(pdf, 1, 6);
    const card = prepared.pages[0][0];

    const initialBox = inkBox(pixels, {
      x: card.rect.x + 20,
      y: card.rect.y + 8,
      width: 20,
      height: 16,
    });
    expect(initialBox).not.toBeNull();
    expect(initialBox!.topMm).toBeGreaterThan(card.rect.y + 8);
    expect(initialBox!.bottomMm).toBeLessThan(card.rect.y + 24);

    const nameBox = inkBox(pixels, {
      x: card.rect.x,
      y: card.rect.y + 40,
      width: 60,
      height: 20,
    });
    expect(nameBox).not.toBeNull();
  });

  it('centres the initial layer ink of different letters on every card', async () => {
    const config = makeConfig((current) => {
      current.image = null;
      current.cardBackground = { kind: 'color', colorHex: '#ffffff', imageOpacity: 1 };
      current.card = { widthMm: 60, heightMm: 60 };
      current.namesText = 'Carla\nJulia\nInés';
      current.showName = false;
      current.showInitial = true;
      current.initialLayer = {
        id: 'initial',
        text: '',
        fontFamily: 'inter',
        fontSizePt: 30,
        color: '#ff00ff',
        bold: false,
        italic: false,
        rotationDeg: 0,
        xMm: 2,
        yMm: 3,
        opacity: 1,
        centerX: true,
        centerY: true,
      };
      current.extraTexts = [];
      current.extraImages = [];
    });
    const { prepared, bytes } = await buildPdfWithLayers(config);
    expect(prepared.canExport).toBe(true);
    expect(prepared.pages[0].map((card) => card.initial)).toEqual([
      'C',
      'J',
      'I',
    ]);

    const pdf = await openPdf(bytes);
    const pixels = await renderPage(pdf, 1, 6);
    for (const card of prepared.pages[0]) {
      expect(card.initialPosition).not.toBeNull();
      const box = inkBox(pixels, card.rect);
      expect(box, `initial ${card.initial} should be painted`).not.toBeNull();
      const centerX = (box!.leftMm + box!.rightMm) / 2;
      const centerY = (box!.topMm + box!.bottomMm) / 2;
      expect(centerX).toBeCloseTo(card.rect.x + card.rect.width / 2, 0);
      expect(centerY).toBeCloseTo(card.rect.y + card.rect.height / 2, 0);
      expect(Math.abs(centerX - (card.rect.x + card.rect.width / 2))).toBeLessThan(
        0.5,
      );
      expect(Math.abs(centerY - (card.rect.y + card.rect.height / 2))).toBeLessThan(
        0.5,
      );
    }
  });

  it('centres extra text and image layers that have persistent flags in the PDF', async () => {
    const magentaPng = solidPng('#ff00ff');
    const imageConfig = makeConfig((current) => {
      current.image = null;
      current.cardBackground = { kind: 'color', colorHex: '#ffffff', imageOpacity: 1 };
      current.card = { widthMm: 60, heightMm: 60 };
      current.namesText = 'Ana';
      current.showName = false;
      current.extraTexts = [];
      current.extraImages = [
        {
          id: 'image-1',
          dataUrl: `data:image/png;base64,${Buffer.from(magentaPng).toString('base64')}`,
          mimeType: 'image/png',
          xMm: 2,
          yMm: 3,
          widthMm: 10,
          heightMm: 10,
          rotationDeg: 0,
          flipX: false,
          flipY: false,
          opacity: 1,
          centerX: true,
          centerY: true,
        },
      ];
    });
    const imagePdf = await buildPdfWithLayers(imageConfig);
    expect(imagePdf.prepared.layerPositions['image-1']).toEqual({
      xMm: 25,
      yMm: 25,
    });
    const imageDoc = await openPdf(imagePdf.bytes);
    const imagePixels = await renderPage(imageDoc, 1, 6);
    const imageCard = imagePdf.prepared.pages[0][0];
    const imageBox = inkBox(imagePixels, imageCard.rect);
    expect(imageBox).not.toBeNull();
    expect((imageBox!.leftMm + imageBox!.rightMm) / 2).toBeCloseTo(
      imageCard.rect.x + 30,
      0,
    );
    expect((imageBox!.topMm + imageBox!.bottomMm) / 2).toBeCloseTo(
      imageCard.rect.y + 30,
      0,
    );

    const textConfig = makeConfig((current) => {
      current.image = null;
      current.cardBackground = { kind: 'color', colorHex: '#ffffff', imageOpacity: 1 };
      current.card = { widthMm: 60, heightMm: 60 };
      current.namesText = 'Ana';
      current.showName = false;
      current.extraImages = [];
      current.extraTexts = [
        {
          id: 'text-1',
          text: 'Hola',
          fontFamily: 'inter',
          fontSizePt: 18,
          color: '#ff00ff',
          bold: false,
          italic: false,
          rotationDeg: 0,
          xMm: 2,
          yMm: 3,
          opacity: 1,
          centerX: true,
          centerY: true,
        },
      ];
    });
    const textPdf = await buildPdfWithLayers(textConfig);
    const textPosition = textPdf.prepared.layerPositions['text-1'];
    const textCard = textPdf.prepared.pages[0][0];
    const textDoc = await openPdf(textPdf.bytes);
    const textPixels = await renderPage(textDoc, 1, 6);
    const textBox = inkBox(textPixels, textCard.rect);
    expect(textBox).not.toBeNull();
    expect((textBox!.leftMm + textBox!.rightMm) / 2).toBeCloseTo(
      textCard.rect.x + 30,
      0,
    );
    expect((textBox!.topMm + textBox!.bottomMm) / 2).toBeCloseTo(
      textCard.rect.y + 30,
      0,
    );
    // The raw coordinates are far from the centre, so the rendered centre
    // proves the PDF uses the resolved layer position.
    expect(textPosition.xMm).not.toBeCloseTo(2, 0);
    expect(textPosition.yMm).not.toBeCloseTo(3, 0);
  });

  it('omits the initial layer when Mostrar Inicial de nombre is disabled but keeps its settings', async () => {
    const config = makeConfig((current) => {
      magenta(current);
      current.image = null;
      current.cardBackground = { kind: 'color', colorHex: '#ffffff', imageOpacity: 1 };
      current.card = { widthMm: 60, heightMm: 60 };
      current.namesText = 'Ana';
      current.template.fontSizePt = 10;
      current.template.xMm = 30;
      current.template.yMm = 52;
      current.showInitial = false;
      current.initialLayer = {
        id: 'initial',
        text: '',
        fontFamily: 'inter',
        fontSizePt: 24,
        color: '#ff0000',
        bold: false,
        italic: false,
        rotationDeg: 0,
        xMm: 26,
        yMm: 20,
        opacity: 1,
      };
      current.extraImages = [];
    });
    const { prepared, bytes } = await buildPdfWithLayers(config);
    expect(prepared.canExport).toBe(true);
    expect(prepared.pages[0][0].initial).toBeNull();
    expect(config.initialLayer).toMatchObject({
      fontSizePt: 24,
      color: '#ff0000',
      xMm: 26,
      yMm: 20,
    });
    const pdf = await openPdf(bytes);
    const pixels = await renderPage(pdf, 1, 6);
    const card = prepared.pages[0][0];
    const initialBox = inkBox(pixels, {
      x: card.rect.x + 20,
      y: card.rect.y + 8,
      width: 20,
      height: 16,
    });
    // Only the card's white background is in that area: no magenta initial
    // was painted even though the layer is still stored.
    expect(initialBox).toBeNull();
  });

  it('omits the name when Mostrar nombre is disabled', async () => {
    const config = makeConfig((current) => {
      magenta(current);
      current.image = null;
      current.cardBackground = { kind: 'color', colorHex: '#ffffff', imageOpacity: 1 };
      current.card = { widthMm: 60, heightMm: 60 };
      current.namesText = 'Ana';
      current.template.fontSizePt = 24;
      current.template.xMm = 20;
      current.template.yMm = 36;
      current.showName = false;
      current.extraTexts = [];
      current.extraImages = [];
    });
    const { prepared, bytes } = await buildPdfWithLayers(config);
    expect(prepared.canExport).toBe(true);
    const pdf = await openPdf(bytes);
    const pixels = await renderPage(pdf, 1, 6);
    const card = prepared.pages[0][0];
    expect(
      inkBox(pixels, {
        x: card.rect.x,
        y: card.rect.y,
        width: card.rect.width,
        height: card.rect.height,
      }),
    ).toBeNull();
  });

  it('paints elements in the configured stacking order', async () => {
    const cyanPng = solidPng('#00ffff');
    const makeOrderedConfig = (imageOnTop: boolean) =>
      makeConfig((current) => {
        magenta(current);
        current.image = null;
        current.cardBackground = { kind: 'color', colorHex: '#ffffff', imageOpacity: 1 };
        current.card = { widthMm: 60, heightMm: 60 };
        current.namesText = 'Ana';
        current.template.fontSizePt = 24;
        current.template.xMm = 20;
        current.template.yMm = 36;
        current.extraTexts = [];
        current.extraImages = [
          {
            id: 'image-1',
            dataUrl: `data:image/png;base64,${Buffer.from(cyanPng).toString('base64')}`,
            mimeType: 'image/png',
            xMm: 15,
            yMm: 24,
            widthMm: 32,
            heightMm: 24,
            rotationDeg: 0,
            flipX: false,
            flipY: false,
            opacity: 1,
          },
        ];
        current.elementOrder = imageOnTop
          ? [NAME_ELEMENT_ID, 'image-1']
          : ['image-1', NAME_ELEMENT_ID];
      });

    const behind = await buildPdfWithLayers(makeOrderedConfig(false));
    const behindCard = behind.prepared.pages[0][0];
    const behindBox = inkBox(await renderPage(await openPdf(behind.bytes), 1, 6), {
      x: behindCard.rect.x + 15,
      y: behindCard.rect.y + 24,
      width: 32,
      height: 24,
    });
    expect(behindBox).not.toBeNull();

    const onTop = await buildPdfWithLayers(makeOrderedConfig(true));
    const onTopCard = onTop.prepared.pages[0][0];
    const onTopBox = inkBox(await renderPage(await openPdf(onTop.bytes), 1, 6), {
      x: onTopCard.rect.x + 15,
      y: onTopCard.rect.y + 24,
      width: 32,
      height: 24,
    });
    expect(onTopBox).toBeNull();
  });

  it('draws the Times New Roman bold italic cut', async () => {
    const timesPath = path.join(
      root,
      'public',
      fontAssetPath('times-new-roman', true, true).replace(/^\//, ''),
    );
    const timesBytes = new Uint8Array(fs.readFileSync(timesPath));
    const config = makeConfig((current) => {
      magenta(current);
      current.image = null;
      current.cardBackground = { kind: 'color', colorHex: '#ffffff', imageOpacity: 1 };
      current.card = { widthMm: 60, heightMm: 60 };
      current.namesText = 'Ana';
      current.template.family = 'times-new-roman';
      current.template.bold = true;
      current.template.italic = true;
      current.template.fontSizePt = 24;
      current.template.xMm = 20;
      current.template.yMm = 36;
      current.extraTexts = [];
      current.extraImages = [];
    });
    const prepared = prepareDocument(config, { metrics });
    expect(prepared.canExport).toBe(true);
    const bytes = await createCardPdf({
      document: prepared,
      image: null,
      fontBytes: timesBytes,
    });
    const card = prepared.pages[0][0];
    const box = inkBox(await renderPage(await openPdf(bytes), 1, 6), {
      x: card.rect.x,
      y: card.rect.y,
      width: card.rect.width,
      height: card.rect.height,
    });
    expect(box).not.toBeNull();
  });

  it('rotates a decorative image around its centre', async () => {
    const magentaPng = solidPng('#ff00ff');
    const config = makeConfig((current) => {
      magenta(current);
      current.card = { widthMm: 60, heightMm: 60 };
      current.namesText = 'Ana';
      current.template.fontSizePt = 8;
      current.template.xMm = 30;
      current.template.yMm = 55;
      current.extraImages = [
        {
          id: 'image-1',
          dataUrl: `data:image/png;base64,${Buffer.from(magentaPng).toString('base64')}`,
          mimeType: 'image/png',
          xMm: 30,
          yMm: 30,
          widthMm: 10,
          heightMm: 10,
          rotationDeg: 45,
          flipX: false,
          flipY: false,
          opacity: 1,
        },
      ];
    });
    const { prepared, bytes } = await buildPdfWithLayers(config);
    const pdf = await openPdf(bytes);
    const pixels = await renderPage(pdf, 1, 6);
    const card = prepared.pages[0][0];

    const box = inkBox(pixels, {
      x: card.rect.x + 25,
      y: card.rect.y + 25,
      width: 20,
      height: 20,
    });
    expect(box).not.toBeNull();
    const halfDiagonal = (10 * Math.SQRT2) / 2;
    expect(box!.leftMm).toBeCloseTo(card.rect.x + 35 - halfDiagonal, 0);
    expect(box!.rightMm).toBeCloseTo(card.rect.x + 35 + halfDiagonal, 0);
    expect(box!.topMm).toBeCloseTo(card.rect.y + 35 - halfDiagonal, 0);
    expect(box!.bottomMm).toBeCloseTo(card.rect.y + 35 + halfDiagonal, 0);
  });

  it('mirrors a decorative image horizontally and vertically', async () => {
    const horizontal = twoTonePng();
    const vertical = twoToneVerticalPng();

    function configFor(flipX: boolean, flipY: boolean, dataUrl: string): AppConfig {
      return makeConfig((current) => {
        current.card = { widthMm: 60, heightMm: 60 };
        current.namesText = 'Ana';
        current.template.fontSizePt = 6;
        current.template.xMm = 30;
        current.template.yMm = 58;
        current.extraImages = [
          {
            id: 'image-1',
            dataUrl,
            mimeType: 'image/png',
            xMm: 20,
            yMm: 20,
            widthMm: 20,
            heightMm: 20,
            rotationDeg: 0,
            flipX,
            flipY,
            opacity: 1,
          },
        ];
      });
    }

    // Horizontal mirror: the magenta half moves from left to right.
    const plain = await buildPdfWithLayers(
      configFor(false, false, `data:image/png;base64,${Buffer.from(horizontal).toString('base64')}`),
    );
    const plainPixels = await renderPage(await openPdf(plain.bytes), 1, 6);
    const card = plain.prepared.pages[0][0];
    expectMagenta(pixelAt(plainPixels, card.rect.x + 25, card.rect.y + 30));
    expectCyan(pixelAt(plainPixels, card.rect.x + 35, card.rect.y + 30));

    const flipped = await buildPdfWithLayers(
      configFor(true, false, `data:image/png;base64,${Buffer.from(horizontal).toString('base64')}`),
    );
    const flippedPixels = await renderPage(await openPdf(flipped.bytes), 1, 6);
    expectCyan(pixelAt(flippedPixels, card.rect.x + 25, card.rect.y + 30));
    expectMagenta(pixelAt(flippedPixels, card.rect.x + 35, card.rect.y + 30));

    // The box itself must not move when mirroring: the magenta half simply
    // swaps sides, so its ink now spans the right half of the same box.
    const box = inkBox(flippedPixels, {
      x: card.rect.x + 18,
      y: card.rect.y + 18,
      width: 24,
      height: 24,
    });
    expect(box).not.toBeNull();
    expect(box!.leftMm).toBeCloseTo(card.rect.x + 30, 0);
    expect(box!.rightMm).toBeCloseTo(card.rect.x + 40, 0);

    // Vertical mirror: the magenta half moves from top to bottom.
    const upright = await buildPdfWithLayers(
      configFor(false, false, `data:image/png;base64,${Buffer.from(vertical).toString('base64')}`),
    );
    const uprightPixels = await renderPage(await openPdf(upright.bytes), 1, 6);
    expectMagenta(pixelAt(uprightPixels, card.rect.x + 30, card.rect.y + 25));
    expectCyan(pixelAt(uprightPixels, card.rect.x + 30, card.rect.y + 35));

    const upsideDown = await buildPdfWithLayers(
      configFor(false, true, `data:image/png;base64,${Buffer.from(vertical).toString('base64')}`),
    );
    const upsideDownPixels = await renderPage(await openPdf(upsideDown.bytes), 1, 6);
    expectCyan(pixelAt(upsideDownPixels, card.rect.x + 30, card.rect.y + 25));
    expectMagenta(pixelAt(upsideDownPixels, card.rect.x + 30, card.rect.y + 35));
  });

  it('clips an image layer that hangs outside the card', async () => {
    const magentaPng = solidPng('#ff00ff');
    const config = makeConfig((current) => {
      current.image = null;
      current.cardBackground = { kind: 'color', colorHex: '#ffffff', imageOpacity: 1 };
      current.card = { widthMm: 60, heightMm: 60 };
      current.namesText = 'Ana';
      current.template.fontSizePt = 6;
      current.template.xMm = 30;
      current.template.yMm = 58;
      current.extraImages = [
        {
          id: 'image-1',
          dataUrl: `data:image/png;base64,${Buffer.from(magentaPng).toString('base64')}`,
          mimeType: 'image/png',
          xMm: -15,
          yMm: 20,
          widthMm: 20,
          heightMm: 20,
          rotationDeg: 0,
          flipX: false,
          flipY: false,
          opacity: 1,
        },
      ];
    });
    const { prepared, bytes } = await buildPdfWithLayers(config);
    expect(prepared.canExport).toBe(true);
    const pixels = await renderPage(await openPdf(bytes), 1, 6);
    const card = prepared.pages[0][0];

    // Only the 5 mm that overlap the card are painted.
    expectMagenta(pixelAt(pixels, card.rect.x + 2.5, card.rect.y + 30));
    const outside = pixelAt(pixels, card.rect.x + 8, card.rect.y + 30);
    expect(outside[0]).toBeGreaterThan(240);
    expect(outside[1]).toBeGreaterThan(240);
    expect(outside[2]).toBeGreaterThan(240);
  });

  it('applies the opacity of an image layer', async () => {
    const magentaPng = solidPng('#ff00ff');
    const config = makeConfig((current) => {
      current.image = null;
      current.cardBackground = { kind: 'color', colorHex: '#ffffff', imageOpacity: 1 };
      current.card = { widthMm: 60, heightMm: 60 };
      current.namesText = 'Ana';
      current.template.fontSizePt = 6;
      current.template.xMm = 30;
      current.template.yMm = 58;
      current.extraImages = [
        {
          id: 'image-1',
          dataUrl: `data:image/png;base64,${Buffer.from(magentaPng).toString('base64')}`,
          mimeType: 'image/png',
          xMm: 20,
          yMm: 20,
          widthMm: 20,
          heightMm: 20,
          rotationDeg: 0,
          flipX: false,
          flipY: false,
          opacity: 0.5,
        },
      ];
    });
    const { prepared, bytes } = await buildPdfWithLayers(config);
    const pixels = await renderPage(await openPdf(bytes), 1, 6);
    const card = prepared.pages[0][0];

    // Magenta at 50 % over white blends to roughly (255, 128, 255).
    const blended = pixelAt(pixels, card.rect.x + 30, card.rect.y + 30);
    expect(blended[0]).toBeGreaterThan(240);
    expect(blended[1]).toBeGreaterThan(100);
    expect(blended[1]).toBeLessThan(160);
    expect(blended[2]).toBeGreaterThan(240);
  });

  it('paints a solid card background without requiring an image', async () => {
    const config = createDefaultConfig();
    config.image = null;
    config.cardBackground = { kind: 'color', colorHex: '#00ff00', imageOpacity: 1 };
    config.namesText = 'Ana';
    config.card = { widthMm: 60, heightMm: 60 };
    config.template.color = '#ff00ff';
    config.template.fontSizePt = 20;
    config.template.xMm = 30;
    config.template.yMm = 40;

    const prepared = prepareDocument(config, { metrics });
    expect(prepared.canExport).toBe(true);
    const bytes = await createCardPdf({
      document: prepared,
      image: null,
      fontBytes,
    });

    const pdf = await openPdf(bytes);
    const page = await pdf.getPage(1);
    const viewport = page.getViewport({ scale: 1 });
    expect(viewport.width / MM_TO_PT).toBeCloseTo(210, 2);
    expect(viewport.height / MM_TO_PT).toBeCloseTo(297, 2);

    const pixels = await renderPage(pdf, 1, 4);
    const card = prepared.pages[0][0];
    const pxPerMm = pixels.scale * MM_TO_PT;
    const x = Math.floor((card.rect.x + 5) * pxPerMm);
    const y = Math.floor((card.rect.y + 5) * pxPerMm);
    const index = (y * pixels.width + x) * 4;
    expect(pixels.data[index]).toBeLessThan(40);
    expect(pixels.data[index + 1]).toBeGreaterThan(215);
    expect(pixels.data[index + 2]).toBeLessThan(40);

    expect(inkBox(pixels, card.rect)).not.toBeNull();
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
