// @vitest-environment node
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { createCanvas } from '@napi-rs/canvas';
import { createDefaultConfig } from '../../src/domain/defaults';
import { prepareDocument } from '../../src/domain/document';
import { fontAssetPath } from '../../src/domain/typography';
import { metricsFromBytes } from '../../src/fonts/metrics';
import { createCardPdf } from '../../src/pdf/createPdf';
import { FONT_FAMILIES } from '../../src/domain/types';

const root = process.cwd();
const imageBytes = new Uint8Array(
  fs.readFileSync(path.join(root, 'public', 'sample-background.png')),
);

describe('bundled font rendering', () => {
  it('renders visible vector text for every font family', async () => {
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');

    for (const family of FONT_FAMILIES) {
      const config = createDefaultConfig();
      config.namesText = 'María';
      config.template.family = family;
      config.template.bold = false;
      config.template.italic = false;
      config.template.fontSizePt = 30;
      config.template.autoFit = false;
      config.template.color = '#ff00ff';
      config.template.xMm = 50;
      config.template.yMm = 50;
      config.template.maxWidthMm = 90;
      config.image = {
        dataUrl: `data:image/png;base64,${Buffer.from(imageBytes).toString('base64')}`,
        mimeType: 'image/png',
        widthPx: 1200,
        heightPx: 1200,
        fileName: 'sample-background.png',
        sizeBytes: imageBytes.byteLength,
      };

      const fontPath = path.join(
        root,
        'public',
        fontAssetPath(family, false, false).replace(/^\//, ''),
      );
      const fontBytes = new Uint8Array(fs.readFileSync(fontPath));
      const metrics = metricsFromBytes(fontBytes);
      const prepared = prepareDocument(config, { metrics });
      expect(prepared.canExport, family).toBe(true);

      const bytes = await createCardPdf({
        document: prepared,
        image: { bytes: imageBytes, mimeType: 'image/png' },
        fontBytes,
      }).catch((error: unknown) => {
        throw new Error(
          `${family}: ${error instanceof Error ? error.message : String(error)}`,
        );
      });

      const pdf = await pdfjs.getDocument({
        data: bytes,
        useSystemFonts: true,
        disableFontFace: true,
      }).promise;
      const page = await pdf.getPage(1);
      const viewport = page.getViewport({ scale: 2 });
      const canvas = createCanvas(viewport.width, viewport.height);
      const context = canvas.getContext('2d');
      await page.render({
        canvas: null,
        canvasContext: context as never,
        viewport,
      }).promise;
      const data = context.getImageData(0, 0, canvas.width, canvas.height).data;

      let magenta = 0;
      for (let index = 0; index < data.length; index += 4) {
        const r = data[index];
        const g = data[index + 1];
        const b = data[index + 2];
        if (r > 170 && b > 170 && g < 130) magenta += 1;
      }
      expect(magenta, `${family} should paint its name`).toBeGreaterThan(80);
    }
  }, 60_000);
});
