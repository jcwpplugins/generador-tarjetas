/**
 * Generates the committed multi-page example without a browser.
 *
 *   npm run sample
 *
 * It uses the same document preparation, font metrics and PDF renderer as the
 * web app, so the sample is a faithful representation of the export.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createDefaultConfig } from '../src/domain/defaults';
import { prepareDocument } from '../src/domain/document';
import { fontAssetPath } from '../src/domain/typography';
import type { BackgroundImage } from '../src/domain/types';
import { metricsFromBytes } from '../src/fonts/metrics';
import { createCardPdf } from '../src/pdf/createPdf';

const root = process.cwd();
const outputPath = path.join(root, 'examples', 'tarjetas_personalizadas.pdf');
const config = createDefaultConfig();
const fontPath = path.join(
  root,
  'public',
  fontAssetPath(
    config.template.family,
    config.template.bold,
    config.template.italic,
  ).replace(/^\//, ''),
);
const imagePath = path.join(root, 'public', 'sample-background.png');

const fontBytes = new Uint8Array(fs.readFileSync(fontPath));
const imageBytes = new Uint8Array(fs.readFileSync(imagePath));
const metrics = metricsFromBytes(fontBytes);

const image: BackgroundImage = {
  dataUrl: `data:image/png;base64,${Buffer.from(imageBytes).toString('base64')}`,
  mimeType: 'image/png',
  widthPx: 1200,
  heightPx: 1200,
  fileName: 'diseno-ejemplo.png',
  sizeBytes: imageBytes.byteLength,
};

config.image = image;

const prepared = prepareDocument(config, { metrics });
if (!prepared.canExport) {
  const message = prepared.issues
    .filter((issue) => issue.severity === 'error')
    .map((issue) => issue.message)
    .join('\n');
  throw new Error(`The sample document is not exportable:\n${message}`);
}

const bytes = await createCardPdf({
  document: prepared,
  image: { bytes: imageBytes, mimeType: 'image/png' },
  fontBytes,
});

fs.mkdirSync(path.dirname(outputPath), { recursive: true });
fs.writeFileSync(outputPath, bytes);

console.log(
  `Created ${path.relative(root, outputPath)} · ${prepared.summary.nameCount} names · ${prepared.pages.length} A4 pages · ${bytes.byteLength} bytes`,
);
