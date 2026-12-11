const fs = require('fs');
const path = require('path');
const { PDFDocument } = require('pdf-lib');
const fontkit = require('@pdf-lib/fontkit');
const pdfjs = require('pdfjs-dist/legacy/build/pdf.mjs');

(async () => {
  const dir = 'public/fonts/google';
  const files = [
    'anton-sc-400-normal.ttf',
    'staatliches-400-normal.ttf',
    'inter-400-normal.ttf',
    'bowlby-one-400-normal.ttf',
    'montserrat-700-normal.ttf',
  ];
  for (const f of files) {
    const bytes = fs.readFileSync(path.join(dir, f));
    const pdf = await PDFDocument.create();
    pdf.registerFontkit(fontkit);
    const font = await pdf.embedFont(bytes, { subset: false });
    const page = pdf.addPage([300, 120]);
    page.drawText('VALENTINA', { x: 20, y: 40, size: 18, font });
    const saved = await pdf.save();
    const doc = await pdfjs.getDocument({
      data: new Uint8Array(saved),
      useSystemFonts: true,
      disableFontFace: true,
    }).promise;
    const p = await doc.getPage(1);
    const tc = await p.getTextContent();
    const it = tc.items.find((i) => i.str.trim().length);
    const fk = fontkit.create(bytes);
    const expected =
      (18 * fk.layout('VALENTINA').glyphs.reduce((s, g) => s + g.advanceWidth, 0)) /
      fk.unitsPerEm;
    console.log(
      f.padEnd(34),
      'pdfjs width',
      it.width.toFixed(2),
      'expected',
      expected.toFixed(2),
      'str',
      JSON.stringify(it.str),
    );
  }
})();
