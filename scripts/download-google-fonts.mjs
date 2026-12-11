/**
 * Downloads the Google Fonts families used by the app as TTF files so the PDF
 * export can embed them and the browser can self-host them offline.
 *
 *   node scripts/download-google-fonts.mjs
 *
 * The families and weights mirror the Google Fonts <link> in index.html.
 */
import fs from 'node:fs';
import path from 'node:path';

const FAMILIES = [
  'Anton SC',
  'Bowlby One',
  'Bowlby One SC',
  'Cherry Bomb One',
  'Chicle',
  'Fruktur:ital@0;1',
  'Kavoon',
  'Knewave',
  'Londrina Solid:wght@100;300;400;900',
  'Luckiest Guy',
  'Rubik Spray Paint',
  'Staatliches',
  'Fredoka:wght@400;600',
  'Inter:wght@400;500;600;700',
  'Montserrat:wght@700;800',
  'Pacifico',
];

const UA = 'Mozilla/4.0';
const outDir = path.join(process.cwd(), 'public', 'fonts', 'google');
fs.mkdirSync(outDir, { recursive: true });

const cssUrl = `https://fonts.googleapis.com/css2?${FAMILIES.map(
  (family) => `family=${family.replace(/ /g, '+')}`,
).join('&')}&display=swap`;

const response = await fetch(cssUrl, { headers: { 'User-Agent': UA } });
if (!response.ok) {
  throw new Error(`Google Fonts CSS request failed: ${response.status}`);
}
const css = await response.text();

const blocks = css.split('@font-face').slice(1);
const entries = [];
for (const block of blocks) {
  const family = block.match(/font-family:\s*'([^']+)'/)?.[1];
  const style = block.match(/font-style:\s*([^;]+);/)?.[1]?.trim();
  const weight = block.match(/font-weight:\s*([^;]+);/)?.[1]?.trim();
  const url = block.match(/url\((https:[^)]+)\)/)?.[1];
  if (!family || !url) continue;
  const slug = `${family.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${weight}-${style}`;
  entries.push({ family, style, weight, url, file: `${slug}.ttf` });
}

for (const entry of entries) {
  const response = await fetch(entry.url, { headers: { 'User-Agent': UA } });
  if (!response.ok) {
    throw new Error(`Failed to download ${entry.url}: ${response.status}`);
  }
  const bytes = new Uint8Array(await response.arrayBuffer());
  fs.writeFileSync(path.join(outDir, entry.file), bytes);
  console.log(`${entry.file} · ${bytes.byteLength} bytes · ${entry.family} ${entry.weight} ${entry.style}`);
}

console.log(`\n${entries.length} font files written to public/fonts/google`);

// The CSS API cut of Kavoon has glyph metrics that pdf-lib cannot draw. The
// google/fonts repository copy is the same design and embeds correctly.
const kavoonUrl =
  'https://raw.githubusercontent.com/google/fonts/main/ofl/kavoon/Kavoon-Regular.ttf';
const kavoonResponse = await fetch(kavoonUrl);
if (!kavoonResponse.ok) {
  throw new Error(`Failed to download Kavoon: ${kavoonResponse.status}`);
}
const kavoonBytes = new Uint8Array(await kavoonResponse.arrayBuffer());
fs.writeFileSync(path.join(outDir, 'kavoon-400-normal.ttf'), kavoonBytes);
console.log(
  `kavoon-400-normal.ttf · ${kavoonBytes.byteLength} bytes · Kavoon 400 normal (google/fonts)`,
);
