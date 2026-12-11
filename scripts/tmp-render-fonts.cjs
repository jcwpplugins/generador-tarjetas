const fs = require('fs');
const path = require('path');
const { PDFDocument } = require('pdf-lib');
const fontkit = require('@pdf-lib/fontkit');
const pdfjs = require('pdfjs-dist/legacy/build/pdf.mjs');
const { createCanvas } = require('@napi-rs/canvas');

const dir = 'public/fonts/google';
const files = fs
  .readdirSync(dir)
  .filter((f) => f.endsWith('.ttf'))
  .sort();

(async () => {
  const rows = [];
  for (const f of files) {
    const bytes = fs.readFileSync(path.join(dir, f));
    const pdf = await PDFDocument.create();
    pdf.registerFontkit(fontkit);
    const font = await pdf.embedFont(bytes, { subset: false });
    const page = pdf.addPage([140, 60]);
    const size = 18;
    page.drawText('VALENTINA', { x: 10, y: 20, size, font });
    const saved = await pdf.save();

    const doc = await pdfjs.getDocument({ data: new Uint8Array(saved), useSystemFonts: true, disableFontFace: true }).promise;
    const p = await doc.getPage(1);
    const viewport = p.getViewport({ scale: 8 });
    const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await p.render({ canvasContext: ctx, viewport }).promise;
    const d = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    const W = canvas.width, H = canvas.height;
    let minX = W, maxX = 0, minY = H, maxY = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      if (d[i] < 160 && d[i + 1] < 160 && d[i + 2] < 160) {
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (y < minY) minY = y; if (y > maxY) maxY = y;
      }
    }
    const fk = fontkit.create(bytes);
    const expected = (size * fk.layout('VALENTINA').glyphs.reduce((s, g) => s + g.advanceWidth, 0)) / fk.unitsPerEm;
    const expectedPx = expected * 8;
    const actualPx = maxX - minX + 1;
    rows.push({ f, expectedPx: expectedPx.toFixed(1), actualPx: actualPx.toFixed(1), ratio: (actualPx / expectedPx).toFixed(3), hPx: maxY - minY + 1 });
  }
  console.table(rows);
})();
