// Extracts the outline of अ from Rozha One into src/world/glyph-a.json (run once: node scripts/extract-glyph.mjs).
// The in-game hero island extrudes this shape, same as the logo pipeline.
import opentype from 'opentype.js';
import { readFileSync, writeFileSync } from 'node:fs';

const buf = readFileSync('node_modules/@fontsource/rozha-one/files/rozha-one-devanagari-400-normal.woff');
const font = opentype.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
const glyph = font.charToGlyph('अ');
const path = glyph.getPath(0, 0, 1000);
const box = path.getBoundingBox();
const cx = (box.x1 + box.x2) / 2;
const cy = (box.y1 + box.y2) / 2;
const r = (v) => Math.round(v * 10) / 10;
// Centre on the origin; keep y pointing down as in the font's screen coordinates.
const commands = path.commands.map((c) => {
  const o = { t: c.type };
  if ('x' in c) { o.x = r(c.x - cx); o.y = r(c.y - cy); }
  if ('x1' in c) { o.x1 = r(c.x1 - cx); o.y1 = r(c.y1 - cy); }
  if ('x2' in c) { o.x2 = r(c.x2 - cx); o.y2 = r(c.y2 - cy); }
  return o;
});
writeFileSync('src/world/glyph-a.json', JSON.stringify({ width: r(box.x2 - box.x1), height: r(box.y2 - box.y1), commands }));
console.log('glyph', glyph.name, 'commands', commands.length, 'size', r(box.x2 - box.x1), 'x', r(box.y2 - box.y1));
