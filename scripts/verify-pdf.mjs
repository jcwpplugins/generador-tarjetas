import fs from 'node:fs';
import path from 'node:path';
import { createCanvas } from '@napi-rs/canvas';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';

const input = process.argv[2] ?? 'examples/tarjetas_personalizadas.pdf';
const outputDir = process.argv[3] ?? 'examples/render';
fs.mkdirSync(outputDir, { recursive: true });

const data = new Uint8Array(fs.readFileSync(input));
const loadingTask = pdfjs.getDocument({
  data,
  useSystemFonts: true,
  disableFontFace: true,
});
const pdf = await loadingTask.promise;
console.log(`pages=${pdf.numPages}`);

const report = [];
for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
  const page = await pdf.getPage(pageNumber);
  const viewport = page.getViewport({ scale: 1 });
  const text = await page.getTextContent();
  const items = text.items.map((item) => ({
    text: item.str,
    x: Number(item.transform[4].toFixed(2)),
    y: Number(item.transform[5].toFixed(2)),
    width: Number(item.width.toFixed(2)),
    height: Number(item.height.toFixed(2)),
  }));
  console.log(
    `page ${pageNumber}: ${(viewport.width / 72 * 25.4).toFixed(2)} x ${(viewport.height / 72 * 25.4).toFixed(2)} mm`,
  );
  console.log(items.filter((item) => item.text.trim()).map((item) => item.text).join(' | '));

  const renderViewport = page.getViewport({ scale: 1.6 });
  const canvas = createCanvas(renderViewport.width, renderViewport.height);
  const context = canvas.getContext('2d');
  await page.render({ canvasContext: context, viewport: renderViewport }).promise;
  const file = path.join(outputDir, `page-${pageNumber}.png`);
  fs.writeFileSync(file, canvas.toBuffer('image/png'));
  report.push({ pageNumber, items });
}

fs.writeFileSync(
  path.join(outputDir, 'text-report.json'),
  JSON.stringify(report, null, 2),
);
console.log(`rendered to ${outputDir}`);
