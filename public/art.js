// Every picture in the village, set pixel by pixel. One tile is 16 pixels, light falls from the upper left,
// and shadows lean towards violet while lights lean towards gold.
import { W, H, HOUSES, OAK, WELL, PLACES, PIER_END, tileKind, isForest, treeAt, hash } from './world.js';
export const T = 16;
const RAMP = {
  leaf: ['#1d3a38', '#285a3f', '#3e7c41', '#66a048', '#a3c558'], pine: ['#162e36', '#1f453d', '#2d6048', '#437d50', '#6f9f5b'],
  gold: ['#6a3530', '#a2562d', '#cf8733', '#ebb545', '#f9df7c'], rose: ['#6b3455', '#a55072', '#d5809a', '#f0afb9', '#fcdcd8'],
  rust: ['#4f2a33', '#81402f', '#ac5c33', '#cd8140', '#e6ad5d'], stone: ['#3d3d50', '#5d6072', '#888b95', '#b2b4b2', '#dcdbcc'],
  tile: ['#59243a', '#8a3438', '#b4513c', '#d67b4b', '#f0ab68'], thatch: ['#573b34', '#85602f', '#b0873d', '#d3ae56', '#eed58c'],
  slate: ['#2b3052', '#404e70', '#5c7490', '#849fae', '#b8cdc8'], wall: ['#86706f', '#b7a596', '#ddd0b4', '#f3ead0', '#fff8e0'],
  wood: ['#3a2431', '#5d3a36', '#85583f', '#af7e50', '#d4aa70'], grass: ['#5a8a44', '#6b9a47', '#7fab4c', '#94bc54', '#b4cf69'],
  path: ['#8a6d50', '#a88a5e', '#c2a771', '#d8c28c', '#e8d8a8'], sea: ['#2a4164', '#33567a', '#437391', '#5f97a8', '#93c1bf'], soil: ['#452c33', '#5f3e36', '#7b533c', '#98704a', '#b58d5c'],
};
const INK = '#2b1b2b';
const rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
const hex = a => '#' + a.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const mix = (a, b, f) => { const p = rgb(a), q = rgb(b); return hex(p.map((v, i) => v + (q[i] - v) * f)); };
const dark = (c, f = .35) => mix(c, '#2a1c4a', f), light = (c, f = .3) => mix(c, '#fff0b0', f);

function make(w, h, draw, outline = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true });
  draw(g);
  if (outline) { // a coloured outline, darker than whatever it touches, never plain black
    const im = g.getImageData(0, 0, w, h), d = im.data, src = d.slice(), a = (x, y) => x >= 0 && y >= 0 && x < w && y < h && src[(y * w + x) * 4 + 3] > 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!a(x, y)) for (const [i, j] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) if (a(x + i, y + j)) {
      const n = ((y + j) * w + x + i) * 4, o = (y * w + x) * 4;
      d[o] = src[n] * .28 + 18; d[o + 1] = src[n + 1] * .24 + 12; d[o + 2] = src[n + 2] * .3 + 24; d[o + 3] = 255; break;
    }
    g.putImageData(im, 0, 0);
  }
  return c;
}
const box = (g, c, x, y, w = 1, h = 1) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
function line(g, c, x, y, x2, y2) {
  const n = Math.max(Math.abs(x2 - x), Math.abs(y2 - y), 1);
  for (let i = 0; i <= n; i++) box(g, c, Math.round(x + (x2 - x) * i / n), Math.round(y + (y2 - y) * i / n));
}
const r01 = (x, y) => hash(x, y) % 1000 / 1000;
function smooth(x, y) { const i = Math.floor(x), j = Math.floor(y), f = x - i, e = y - j, s = v => v * v * (3 - 2 * v), l = (a, b, t) => a + (b - a) * t; return l(l(r01(i, j), r01(i + 1, j), s(f)), l(r01(i, j + 1), r01(i + 1, j + 1), s(f)), s(e)); }

/* ---------- plants and stones ---------- */
function leaves(g, blobs, ramp, seed) {
  for (const [cx, cy, r] of blobs) for (let y = -r - 1; y <= r + 1; y++) for (let x = -r - 1; x <= r + 1; x++) {
    const n = r01(cx + x + seed, cy + y), lump = r01((cx + x + seed) >> 1, (cy + y) >> 1);
    if (Math.hypot(x, y) + (n - .5) * 1.4 > r) continue;
    const v = (-x * .45 - y * .8) / r + (lump - .5) * .9;
    box(g, ramp[v > .72 ? 4 : v > .22 ? 3 : v > -.3 ? 2 : v > -.75 ? 1 : 0], cx + x, cy + y);
  }
}
const trunk = (g, x, y, w, h) => { box(g, RAMP.wood[1], x, y, w, h); box(g, RAMP.wood[2], x, y, Math.ceil(w / 2), h); box(g, RAMP.wood[3], x, y, 1, h); box(g, RAMP.wood[1], x - 1, y + h - 2, w + 2, 2); };
const round = (ramp, seed, fruit) => make(30, 36, g => {
  trunk(g, 13, 24, 4, 10);
  leaves(g, [[15, 19, 8], [8, 17, 6], [22, 17, 6], [15, 10, 8], [10, 12, 5], [20, 11, 5]], ramp, seed);
  if (fruit) for (const [x, y] of [[8, 16], [14, 8], [21, 13], [12, 20], [19, 21], [24, 18]]) { box(g, fruit, x, y, 2, 2); box(g, light(fruit, .5), x, y); }
});
const spruce = seed => make(26, 40, g => {
  trunk(g, 11, 33, 4, 6);
  for (let k = 0; k < 4; k++) for (let y = 0; y < 12; y++) { // four skirts of needles
    const top = 23 - k * 7 + y, half = Math.min(11 - k * 2, 1 + y * (.95 - k * .1)) - (y % 3 === 2 ? 0 : 1);
    for (let x = -Math.floor(half); x <= half; x++) { const v = -x / 9 + (y < 4 ? .4 : -.25) + (r01(x + seed, top) - .5) * .8; box(g, RAMP.pine[v > .6 ? 4 : v > .15 ? 3 : v > -.35 ? 2 : v > -.8 ? 1 : 0], 13 + x, top); }
  }
});
export const TREES = [round(RAMP.leaf, 1), round(RAMP.leaf, 40), round(RAMP.pine, 7), spruce(3), spruce(21), round(RAMP.gold, 11), round(RAMP.rust, 17), round(RAMP.leaf, 23, '#d6453f'), round(RAMP.rose, 31)];
const kind = (x, y) => { // the forest is dark and mixed, with autumn gold in drifts; orchards stand in the open
  const h = r01(x + 90, y), drift = smooth(x / 5, y / 5);
  if (!isForest(x, y)) return h < .3 ? 0 : h < .5 ? 7 : h < .64 ? 5 : h < .76 ? 8 : h < .9 ? 3 : 1;
  return drift > .66 ? (h < .55 ? 5 : h < .85 ? 6 : 3) : h < .3 ? 2 : h < .55 ? 3 : h < .75 ? 4 : h < .92 ? 1 : 0;
};
export const FOREST = [];
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (isForest(x, y) || treeAt.has(y * W + x)) {
  const wild = isForest(x, y), c = TREES[kind(x, y)];
  FOREST.push({ x: x * T + 8 + (wild ? Math.floor(r01(x, y + 50) * 9) - 4 : 0), y: y * T + 14 + (wild ? Math.floor(r01(x + 50, y) * 7) - 3 : 0), c });
}
const rock = (w, h, seed) => make(w + 2, h + 2, g => leaves(g, [[Math.floor(w / 2) + 1, Math.floor(h / 2) + 2, Math.floor(h / 2)], [Math.floor(w * .72), Math.floor(h * .66) + 1, Math.floor(h / 3)]], RAMP.stone, seed));
export const oak = make(84, 92, g => {
  for (let y = 52; y < 90; y++) { const w = 7 + Math.max(0, y - 76) * .9 + Math.max(0, 62 - y) * .5; for (let x = -Math.floor(w); x <= w; x++) { const v = -x / w + (r01((x + 40) >> 1, y >> 3) - .5) * .9; box(g, RAMP.wood[v > .5 ? 4 : v > 0 ? 3 : v > -.5 ? 2 : 1], 42 + x, y); } }
  leaves(g, [[42, 50, 17], [20, 47, 15], [64, 47, 15], [11, 37, 10], [73, 37, 10], [28, 30, 16], [56, 30, 16], [42, 20, 17], [30, 14, 10], [54, 15, 10]], RAMP.leaf, 5);
  for (const [x, y] of [[24, 60], [58, 58], [34, 62]]) { line(g, '#b4513c', x, y, x, y + 5); box(g, '#f0ab68', x, y + 5); } // wish ribbons
});

/* ---------- buildings ---------- */
function roof(g, x, y, w, h, ramp, inset = 6) {
  for (let j = 0; j < h; j++) { const l = Math.round(inset * (1 - j / (h - 1))), row = j >> 2; for (let i = l; i < w - l; i++) {
    let v = j < 2 ? 4 : j % 4 === 3 ? 1 : (i + (row % 2) * 3) % 6 === 0 ? 2 : r01((i + (row % 2) * 3) / 6 | 0, row + w) > .72 ? 4 : 3;
    if (i > w * .7 && v > 1) v--; if (j > h - 2) v = 0; box(g, ramp[v], x + i, y + j);
  } }
}
function straw(g, x, y, w, h, inset = 5) {
  for (let j = 0; j < h; j++) { const l = Math.round(inset * (1 - j / (h - 1))); for (let i = l; i < w - l; i++) { let v = 2 + (r01(i >> 1, (j >> 3) + w) > .5) + (j < 3) - (j % 8 > 5) - (i > w * .72); box(g, RAMP.thatch[Math.max(0, Math.min(4, v))], x + i, y + j + (j === h - 1 && r01(i, 3) > .5 ? 1 : 0)); } }
}
const windowAt = (g, x, y, lit) => { box(g, RAMP.wood[0], x, y, 9, 9); box(g, lit ? '#ffd76a' : '#5c7490', x + 1, y + 1, 7, 7); box(g, lit ? '#fff2b8' : '#93b7bd', x + 1, y + 1, 3, 3); box(g, RAMP.wood[1], x + 4, y + 1, 1, 7); box(g, RAMP.wood[1], x + 1, y + 4, 7, 1); };
const door = (g, x, y, h, c = '#8a3438') => { box(g, RAMP.wood[0], x - 1, y - 1, 12, h + 1); box(g, c, x, y, 10, h); box(g, light(c), x, y, 1, h); box(g, dark(c), x + 4, y, 1, h); box(g, dark(c), x + 8, y, 2, h); box(g, '#ebb545', x + 7, y + (h >> 1)); };
function walls(g, x, y, w, h, style) {
  const R = style === 'stone' ? RAMP.stone : style === 'plank' ? RAMP.wood : RAMP.wall;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    let v = i > w * .75 ? 2 : 3;
    if (style === 'stone') { const r = j >> 2; if (j % 4 === 3 || (i + (r % 2) * 4) % 8 === 0) v = 1; else if (r01(((i + (r % 2) * 4) / 8) | 0, r + 9) > .7) v--; }
    else if (style === 'plank') v = i % 5 === 4 ? 1 : v - (r01(i / 5 | 0, 4) > .6);
    else if (r01(i >> 1, j >> 1) > .94) v--;
    if (j < 3) v = Math.max(0, v - 2); // shade under the eaves
    box(g, R[v], x + i, y + j);
  }
  if (style === 'timber') { const b = RAMP.wood[1], l = RAMP.wood[2]; for (const i of [0, 17, w - 19, w - 2]) { box(g, b, x + i, y, 2, h); box(g, l, x + i, y, 1, h); } box(g, b, x, y + h - 3, w, 2); line(g, b, x + 2, y + h - 4, x + 9, y + 3); line(g, b, x + w - 3, y + h - 4, x + w - 10, y + 3); }
  if (style !== 'plank') for (let i = 0; i < w; i += 5) { box(g, RAMP.stone[1 + (i % 2)], x + i, y + h - 2, 5, 2); box(g, RAMP.stone[3], x + i, y + h - 2, 3, 1); }
}
const chimney = (g, x, y, h) => { box(g, RAMP.stone[2], x, y, 7, h); box(g, RAMP.stone[3], x, y, 3, h); box(g, RAMP.stone[1], x + 5, y, 2, h); box(g, RAMP.stone[4], x - 1, y, 9, 2); };
const flowers = (g, x, y) => { box(g, RAMP.wood[1], x, y, 11, 2); for (let i = 0; i < 5; i++) { box(g, RAMP.leaf[2], x + i * 2, y - 1, 2, 1); box(g, ['#e2607a', '#f7dc74', '#fcdcd8'][i % 3], x + 1 + i * 2, y - 2); } };

// Homes climb from flood-broken hovel to timber cottage to stone house. The anchor is the bottom left of the lot.
const home = (level, lit, hue) => make(70, 62, g => {
  const x = 3, w = 64, wy = 37;
  if (level > 1) chimney(g, 50, level > 2 ? 2 : 6, 22);
  walls(g, x + 3, wy, w - 6, 23, level === 1 ? 'plank' : level === 2 ? 'timber' : 'stone');
  if (level === 1) { // boards over holes, a sagging roof, moss
    straw(g, x, 16, w, 23); door(g, x + 17, wy + 7, 16, '#5d3a36'); box(g, INK, x + 42, wy + 6, 10, 9); line(g, RAMP.wood[3], x + 40, wy + 7, x + 53, wy + 13); line(g, RAMP.wood[4], x + 40, wy + 13, x + 53, wy + 8);
    for (const [a, b, q, r] of [[12, 22, 9, 6], [38, 27, 12, 5], [50, 19, 6, 4]]) { box(g, INK, x + a, b, q, r); box(g, INK, x + a + 2, b - 1, q - 3, r + 2); line(g, RAMP.wood[2], x + a + 1, b + 2, x + a + q - 1, b + 3); }
    for (const [a, b] of [[6, 33], [28, 20], [30, 34], [56, 32]]) { box(g, RAMP.leaf[2], x + a, b, 4, 2); box(g, RAMP.leaf[3], x + a, b, 2, 1); }
    return;
  }
  if (level === 2) straw(g, x - 1, 13, w + 2, 26); else roof(g, x - 1, 13, w + 2, 26, hue % 3 === 1 ? RAMP.slate : RAMP.tile);
  door(g, x + 17, wy + 7, 16, ['#8a3438', '#404e70', '#3e7c41', '#a2562d'][hue % 4]);
  windowAt(g, x + 6, wy + 6, lit); windowAt(g, x + 34, wy + 6, lit); windowAt(g, x + 48, wy + 6, lit);
  if (level > 2) { flowers(g, x + 33, wy + 17); flowers(g, x + 47, wy + 17); box(g, RAMP.wood[0], x + 27, 20, 11, 11); roof(g, x + 25, 15, 15, 7, RAMP.tile, 6); windowAt(g, x + 28, 22, lit); }
});
const tower = (g, x, y, w, h, R = RAMP.wall) => { for (let j = 0; j < h; j++) { const s = Math.round((1 - j / h) * 3); for (let i = s; i < w - s; i++) { const f = (i - s) / (w - 2 * s); box(g, R[(f < .2 ? 4 : f < .55 ? 3 : f < .8 ? 2 : 1) - (r01(i >> 2, j >> 2) > .85)], x + i, y + j); } } };
const PUBLIC = {
  hall: lit => make(70, 70, g => { chimney(g, 9, 8, 20); walls(g, 6, 42, 58, 26, 'timber'); roof(g, 2, 14, 66, 30, RAMP.tile, 9); door(g, 24, 52, 16); door(g, 34, 52, 16); windowAt(g, 10, 49, lit); windowAt(g, 51, 49, lit); for (const x of [21, 46]) { box(g, '#ebb545', x, 44, 5, 2); box(g, '#404e70', x, 46, 5, 9); box(g, '#5c7490', x, 46, 2, 9); box(g, '#404e70', x + 1, 55, 3, 1); } box(g, RAMP.wood[1], 35, 3, 1, 12); box(g, '#ebb545', 36, 4, 8, 4); box(g, '#cf8733', 36, 7, 8, 1); }),
  workshop: lit => make(70, 62, g => { chimney(g, 8, 2, 26); walls(g, 6, 36, 58, 24, 'plank'); roof(g, 2, 14, 66, 24, RAMP.slate); box(g, INK, 32, 42, 26, 18); box(g, lit ? '#cf8733' : '#5d3a36', 45, 47, 10, 12); box(g, lit ? '#f9df7c' : '#81402f', 48, 51, 4, 8); box(g, RAMP.stone[2], 34, 52, 9, 3); box(g, RAMP.stone[3], 34, 52, 6, 1); box(g, RAMP.stone[1], 36, 55, 4, 5); door(g, 17, 44, 16, '#a2562d'); }),
  school: lit => make(70, 76, g => { box(g, RAMP.wall[3], 29, 9, 13, 16); box(g, RAMP.wall[1], 38, 9, 4, 16); box(g, INK, 32, 12, 7, 9); box(g, '#ebb545', 33, 14, 5, 5); box(g, '#f9df7c', 33, 14, 2, 3); box(g, '#cf8733', 32, 18, 7, 1); for (let j = 0; j < 8; j++) box(g, RAMP.slate[j > 6 ? 1 : 3], 35 - j, 2 + j, j * 2 + 1, 1); walls(g, 6, 48, 58, 26, 'timber'); roof(g, 2, 22, 66, 28, RAMP.slate, 9); door(g, 17, 58, 16, '#404e70'); windowAt(g, 33, 55, lit); windowAt(g, 48, 55, lit); }),
  library: lit => make(70, 78, g => { walls(g, 5, 44, 60, 32, 'stone'); roof(g, 2, 14, 66, 32, RAMP.slate, 16); for (const x of [3, 59]) { tower(g, x, 30, 8, 46, RAMP.stone); for (let j = 0; j < 12; j++) box(g, RAMP.tile[j > 10 ? 1 : 3], x + 4 - (j >> 2) - 1, 18 + j, (j >> 2) * 2 + 2, 1); } leaves(g, [[43, 57, 7]], RAMP.stone, 2); leaves(g, [[43, 57, 5]], lit ? RAMP.gold : RAMP.sea, 8); line(g, INK, 43, 52, 43, 62); line(g, INK, 38, 57, 48, 57); door(g, 17, 59, 17, '#8a3438'); box(g, '#f3ead0', 31, 4, 4, 9); box(g, '#ddd0b4', 36, 4, 4, 9); box(g, '#8a3438', 30, 12, 11, 2); }),
  granary: () => make(70, 64, g => { for (const x of [8, 24, 42, 58]) { box(g, RAMP.stone[2], x, 56, 5, 6); box(g, RAMP.stone[4], x - 1, 56, 7, 1); } walls(g, 5, 33, 60, 23, 'plank'); straw(g, 1, 8, 68, 27, 12); door(g, 18, 41, 15, '#5d3a36'); box(g, INK, 38, 39, 18, 11); for (let i = 0; i < 16; i++) box(g, RAMP.thatch[3 + (i % 2)], 39 + i, 44 - (i % 3), 1, 6 + (i % 3)); }),
  glasshouse: lit => make(54, 54, g => { for (let j = 0; j < 45; j++) { const s = j < 18 ? Math.round((18 - j) * .8) : 0; for (let i = s; i < 46 - s; i++) { const bar = i % 9 === 0 || j % 9 === 8 || i === s || i === 45 - s; box(g, bar ? RAMP.wall[3] : lit ? '#ebd56a' : (i + j) % 13 < 4 ? '#c5e2d2' : '#7fb3ad', 4 + i, 7 + j); } } for (let i = 0; i < 9; i++) leaves(g, [[8 + i * 5, 47, 3]], i % 3 ? RAMP.leaf : RAMP.rose, i); box(g, RAMP.stone[2], 3, 50, 48, 3); door(g, 18, 37, 15, '#3e7c41'); }),
  watermill: lit => make(70, 62, g => { chimney(g, 8, 4, 20); walls(g, 6, 36, 40, 24, 'stone'); roof(g, 2, 13, 47, 25, RAMP.thatch); door(g, 17, 44, 16, '#a2562d'); windowAt(g, 32, 43, lit); }),
  windmill: lit => make(54, 84, g => { tower(g, 11, 30, 32, 52); roof(g, 12, 17, 30, 14, RAMP.tile, 11); windowAt(g, 23, 44, lit); door(g, 20, 66, 16, '#a2562d'); for (let i = 0; i < 30; i += 5) box(g, RAMP.stone[2 + (i % 2)], 12 + i, 80, 5, 2); }),
  lighthouse: lit => make(38, 88, g => { tower(g, 7, 26, 24, 60); for (const y of [38, 60]) for (let j = 0; j < 9; j++) { const s = Math.round((1 - (y + j - 26) / 60) * 3); for (let i = s; i < 24 - s; i++) box(g, RAMP.tile[i < 8 ? 3 : i < 17 ? 2 : 1], 7 + i, y + j); } box(g, RAMP.wood[1], 7, 24, 24, 3); box(g, lit ? '#fff2b8' : '#93b7bd', 12, 13, 14, 11); box(g, lit ? '#ffd76a' : '#5c7490', 19, 13, 7, 11); box(g, RAMP.wood[0], 12, 13, 1, 11); box(g, RAMP.wood[0], 18, 13, 1, 11); box(g, RAMP.wood[0], 25, 13, 1, 11); for (let j = 0; j < 9; j++) box(g, RAMP.tile[j > 7 ? 1 : 3], 19 - j, 4 + j, j * 2 + 1, 1); door(g, 14, 71, 14, '#404e70'); }),
};
const kept = new Map(), once = (key, f) => { if (!kept.has(key)) kept.set(key, f()); return kept.get(key); };
export const building = (key, level, lit) => once(`${key}${level}${lit}`, () => key.startsWith('house') ? home(level, lit, +key.slice(5)) : PUBLIC[key](lit));
export const scaffold = w => once(`scaffold${w}`, () => make(w, 50, g => { for (let x = 3; x < w - 3; x += Math.floor((w - 8) / 3)) { box(g, RAMP.wood[3], x, 2, 2, 46); box(g, RAMP.wood[1], x + 1, 2, 1, 46); } for (const y of [14, 32]) { box(g, RAMP.wood[4], 1, y, w - 2, 2); box(g, RAMP.wood[2], 1, y + 2, w - 2, 1); } }));
export const sails = f => once(`sails${f}`, () => make(66, 66, g => { for (let q = 0; q < 4; q++) { const a = (q / 4 + f / 32) * Math.PI * 2, [c, s] = [Math.cos(a), Math.sin(a)]; for (let r = 7; r < 30; r++) for (let k = 0; k < 8; k++) box(g, k === 0 || r % 6 === 0 ? RAMP.wood[2] : RAMP.wall[k > 5 ? 2 : 3], Math.round(33 + c * r - s * k), Math.round(33 + s * r + c * k)); line(g, RAMP.wood[1], 33, 33, Math.round(33 + c * 30), Math.round(33 + s * 30)); } box(g, RAMP.wood[1], 31, 31, 5, 5); }));
export const wheel = f => once(`wheel${f}`, () => make(34, 34, g => { for (let a = 0; a < 96; a++) { const t = a / 96 * Math.PI * 2; for (const r of [13, 14]) box(g, RAMP.wood[a % 12 < 6 ? 3 : 2], Math.round(16 + Math.cos(t) * r), Math.round(16 + Math.sin(t) * r)); } for (let q = 0; q < 8; q++) { const t = (q / 8 + f / 32) * Math.PI * 2; line(g, RAMP.wood[2], 16, 16, Math.round(16 + Math.cos(t) * 13), Math.round(16 + Math.sin(t) * 13)); box(g, RAMP.wood[4], Math.round(15 + Math.cos(t) * 14), Math.round(15 + Math.sin(t) * 14), 3, 3); } }));

/* ---------- small things ---------- */
export const well = make(28, 36, g => { walls(g, 6, 21, 16, 13, 'stone'); box(g, RAMP.stone[3], 5, 20, 18, 3); box(g, '#2a4164', 8, 21, 12, 3); box(g, RAMP.wood[2], 6, 8, 2, 14); box(g, RAMP.wood[1], 20, 8, 2, 14); box(g, RAMP.wood[3], 8, 12, 12, 1); box(g, RAMP.wall[1], 14, 12, 1, 6); box(g, RAMP.wood[3], 12, 16, 5, 4); roof(g, 2, 2, 24, 8, RAMP.tile, 7); });
export const boat = make(38, 18, g => { for (let y = 0; y < 9; y++) { const s = Math.round(y * y / 11); for (let x = s; x < 34 - s; x++) box(g, RAMP.wood[y < 1 ? 4 : y < 3 ? 3 : y < 6 ? 2 : 1], 2 + x, 4 + y); } box(g, RAMP.wood[0], 6, 5, 26, 2); box(g, RAMP.wood[4], 33, 2, 3, 3); });
export const sail = make(26, 34, g => { box(g, RAMP.wood[2], 12, 1, 2, 32); for (let y = 0; y < 20; y++) for (let x = 0; x < 3 + y * .55; x++) box(g, y % 7 === 6 ? RAMP.tile[2] : RAMP.wall[x < 4 ? 4 : 3], 15 + x, 4 + y); for (let y = 0; y < 14; y++) for (let x = 0; x < 2 + y * .5; x++) box(g, RAMP.wall[2], 10 - x, 9 + y); });
export const hen = make(12, 11, g => { box(g, '#f3ead0', 2, 4, 7, 5); box(g, '#fff8e0', 2, 4, 4, 2); box(g, '#ddd0b4', 1, 3, 2, 3); box(g, '#f3ead0', 7, 2, 3, 4); box(g, '#d6453f', 7, 1, 2, 1); box(g, '#ebb545', 10, 4); box(g, INK, 8, 3); box(g, '#cf8733', 4, 9); box(g, '#cf8733', 7, 9); });
export const sheep = make(20, 16, g => { leaves(g, [[7, 7, 5], [11, 7, 5]], RAMP.wall, 3); box(g, '#5d3a36', 15, 5, 4, 5); box(g, '#3a2431', 17, 6); for (const x of [5, 8, 11, 14]) box(g, '#3a2431', x, 12, 2, 3); });
export const ROCKS = [rock(20, 16, 1), rock(14, 11, 5), rock(26, 20, 9)];
export const logs = make(26, 16, g => { for (const [x, y] of [[2, 8], [9, 8], [16, 8], [5, 2], [12, 2]]) { leaves(g, [[x + 3, y + 3, 3]], RAMP.wood, x); box(g, RAMP.wood[4], x + 2, y + 2, 3, 3); box(g, RAMP.wood[2], x + 3, y + 3); } });
export const grave = make(12, 14, g => { box(g, RAMP.stone[1], 2, 11, 9, 2); box(g, RAMP.stone[2], 3, 3, 7, 9); box(g, RAMP.stone[3], 3, 3, 4, 9); box(g, RAMP.stone[4], 4, 2, 5, 1); box(g, RAMP.stone[1], 6, 5, 1, 5); box(g, RAMP.stone[1], 5, 6, 3, 1); box(g, RAMP.leaf[2], 2, 11, 2, 2); });
export const stakes = (w, h) => once(`stakes${w}${h}`, () => make(w, h, g => { for (const [x, y] of [[1, 5], [w - 4, 5], [1, h - 9], [w - 4, h - 9]]) { box(g, RAMP.wood[3], x, y, 2, 7); box(g, RAMP.tile[3], x + 2, y, 3 - (x > 9) * 2, 2); } for (let x = 5; x < w - 5; x += 4) { box(g, RAMP.wall[2], x, 7, 2, 1); box(g, RAMP.wall[2], x, h - 7, 2, 1); } }));
export const flames = f => once(`flames${f}`, () => make(18, 24, g => { for (const [x, y, x2] of [[2, 20, 15], [15, 20, 2]]) { line(g, RAMP.wood[2], x, y, x2, y - 3); line(g, RAMP.wood[1], x, y + 1, x2, y - 2); } for (let y = 0; y < 15; y++) { const h = y / 14, w = Math.sin(h * 2.6) * 5; for (let x = -Math.ceil(w); x <= w; x++) { const n = Math.abs(x) / 5 + (1 - h) * .7 + (r01(x + f * 9, y) - .5) * .4; if (n < 1) box(g, n < .35 ? '#fff2b8' : n < .6 ? '#f9df7c' : n < .8 ? '#eb8f35' : '#c94a35', 9 + x + Math.round(Math.sin(f * 2 + y / 3)), 4 + y); } } }, false));
export const embers = make(18, 10, g => { for (const [x, y] of [[2, 4], [5, 6], [9, 7], [13, 6], [15, 4]]) box(g, RAMP.stone[2], x - 1, y, 3, 2); line(g, RAMP.wood[1], 4, 3, 13, 5); line(g, RAMP.wood[2], 13, 3, 4, 5); });
export const shadow = r => once(`shadow${r}`, () => make(r * 2, r, g => { for (let y = 0; y < r; y++) { const w = Math.round(Math.sqrt(1 - ((y - r / 2 + .5) / (r / 2)) ** 2) * r); box(g, '#2a1c4a4d', r - w, y, w * 2, 1); } }, false));

// One field: wild meadow, then tilled strip by strip, then sown, green and finally gold.
export const field = (land, crop) => { const till = Math.min(12, land), c = Math.floor(crop / 17); return once(`field${till},${c}`, () => make(64, 48, g => {
  for (let k = 0; k < 12; k++) {
    const x = (k % 4) * 16, y = Math.floor(k / 4) * 16;
    if (k >= till) { if (k % 3 === 0) g.drawImage(ROCKS[1], x, y + 3); else { leaves(g, [[x + 8, y + 9, 4]], RAMP.leaf, k); if (k % 2) box(g, '#e2607a', x + 7, y + 6); } continue; }
    for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) box(g, RAMP.soil[(j % 8 < 2 ? 3 : j % 8 < 5 ? 2 : 1) - (r01(x + i, y + j) > .88)], x + i, y + j);
    if (c) for (const j of [6, 14]) for (let i = 2; i < 16; i += 4) { const h = 1 + c * 1.6 | 0, R = c > 3 ? RAMP.gold : RAMP.leaf; box(g, R[2], x + i, y + j - h, 1, h); box(g, R[3], x + i + 1, y + j - h + 1, 1, Math.max(1, h - 2)); if (c > 2) box(g, R[4], x + i, y + j - h - 1, 2, 2); }
  }
}, false)); };

/* ---------- people ---------- */
// Big heads, heavy brows, small sturdy bodies. They face right; the game mirrors them.
export function figure(p, step = 0, child = false) {
  const L = p.look;
  return once(`p${p.id}${p.color}${L.hair}${step}${child}`, () => make(26, 32, g => {
    const S = L.skin, sh = dark(S, .22), H1 = L.hair, H0 = dark(H1, .35), H2 = light(H1, .28), C = p.color, C0 = dark(C), C2 = light(C, .22), trim = L.trim;
    const y = child ? 9 : 4, by = y + 13, bh = child ? 4 : 7, fy = by + bh, a = step === 1 ? 1 : 0, b = step === 2 ? 1 : 0;
    const long = L.dress || L.hat === 'braids';
    if (long && !['kerchief', 'hood', 'bun'].includes(L.hat)) { box(g, H0, 4, y + 5, 5, 13); box(g, H1, 5, y + 5, 2, 12); }
    // legs, then body
    if (L.dress) { for (let j = 0; j < bh + 2; j++) { const w = 4 + (j >> 1); box(g, C, 13 - w, by + j, w * 2, 1); box(g, C2, 13 - w, by + j, 2, 1); box(g, C0, 11 + w, by + j, 2, 1); } box(g, trim, 11, by + 2, 5, bh - 1); box(g, dark(trim, .2), 15, by + 2, 1, bh - 1); box(g, '#3a2431', 9 + a, fy + 2, 3, 1); box(g, '#3a2431', 14 - b, fy + 2, 3, 1); }
    else { box(g, dark(trim, .2), 9, fy, 3, 3 - a); box(g, dark(trim, .4), 14, fy, 3, 3 - b); box(g, '#3a2431', 9, fy + 2 - a, 4, 2); box(g, '#3a2431', 14, fy + 2 - b, 4, 2); box(g, C, 8, by, 10, bh); box(g, C2, 8, by, 2, bh); box(g, C0, 15, by, 3, bh); box(g, C0, 8, by + bh - 1, 10, 1); box(g, '#f3ead0', 12, by, 4, 2); box(g, '#5d3a36', 8, by + bh - 2, 10, 1); box(g, '#ebb545', 13, by + bh - 2); }
    box(g, C, 6, by + 1 + a, 2, bh - 3); box(g, C0, 18, by + 1 + b, 2, bh - 3); box(g, S, 6, by + bh - 2 + a, 2, 2); box(g, sh, 18, by + bh - 2 + b, 2, 2);
    // head: 14 wide, a jaw, an ear, and a nose that sticks out
    box(g, S, 6, y + 2, 14, 10); box(g, S, 7, y + 1, 12, 12); box(g, sh, 7, y + 12, 12, 1); box(g, sh, 6, y + 9, 3, 3); box(g, S, 20, y + 7, 1, 2); box(g, sh, 18, y + 8, 2, 1);
    box(g, H1, 6, y, 13, 4); box(g, H1, 5, y + 1, 5, 8); box(g, H2, 8, y, 7, 1); box(g, H2, 7, y + 1, 3, 1); box(g, H0, 5, y + 7, 4, 2); box(g, H0, 10, y + 3, 9, 1); box(g, H1, 18, y + 3, 2, 2);
    box(g, S, 9, y + 6, 2, 3); box(g, sh, 10, y + 7, 1, 1);
    box(g, H0, 12, y + 5, 3, 1); box(g, H0, 17, y + 5, 3, 1); // brows
    for (const x of [13, 17]) { box(g, '#fff8e0', x, y + 6, 2, 2); box(g, INK, x + 1, y + 6, 1, 2); }
    if (L.beard) { box(g, H1, 9, y + 9, 10, 4); box(g, H0, 9, y + 12, 10, 2); box(g, H2, 12, y + 9, 5, 1); box(g, dark(S, .5), 14, y + 10, 4, 1); }
    else { box(g, mix(S, '#a53a4a', .5), 14, y + 10, 3, 1); if (L.dress || child) box(g, mix(S, '#e2607a', .4), 11, y + 9, 2, 1); }
    // hats
    const K = trim, K0 = dark(K, .28), K2 = light(K, .35);
    if (L.hat === 'kerchief') { box(g, K, 5, y - 1, 14, 5); box(g, K2, 7, y - 1, 8, 1); box(g, K, 4, y + 2, 5, 11); box(g, K0, 4, y + 9, 4, 4); box(g, K0, 9, y + 3, 10, 1); }
    else if (L.hat === 'hood') { box(g, K, 4, y - 2, 15, 6); box(g, K2, 6, y - 2, 9, 1); box(g, K, 3, y + 1, 6, 14); box(g, K0, 3, y + 10, 5, 5); box(g, K0, 9, y + 3, 11, 1); box(g, K, 18, y, 2, 4); box(g, K2, 8, y + 3, 1, 10); box(g, K2, 9, y + 3, 10, 1); }
    else if (L.hat === 'cap') { box(g, K, 5, y - 2, 14, 4); box(g, K2, 7, y - 2, 7, 1); box(g, K0, 5, y + 2, 17, 2); }
    else if (L.hat === 'straw') { box(g, K, 7, y - 3, 11, 5); box(g, K2, 8, y - 3, 6, 2); box(g, '#8a3438', 7, y + 1, 11, 1); box(g, K, 2, y + 2, 22, 2); box(g, K2, 3, y + 2, 11, 1); box(g, K0, 3, y + 4, 20, 1); }
    else if (L.hat === 'feather') { box(g, '#4a2a45', 7, y - 3, 11, 5); box(g, '#7a4767', 8, y - 3, 6, 1); box(g, '#ebb545', 7, y + 1, 11, 1); box(g, '#4a2a45', 3, y + 2, 20, 2); line(g, '#f3ead0', 7, y, 3, y - 4); line(g, '#ddd0b4', 7, y + 1, 2, y - 3); }
    else if (L.hat === 'bun') { box(g, H1, 3, y - 1, 5, 5); box(g, H2, 4, y - 1, 2, 1); box(g, H0, 4, y + 3, 4, 1); }
    else if (L.hat === 'braids') { for (let j = 0; j < 12; j++) box(g, j % 3 === 2 ? H0 : H1, 5 + (j % 2), y + 7 + j, 3, 1); box(g, '#d6453f', 5, y + 18, 4, 1); }
  }));
}
export const TRAVELLER = { id: '', color: '#e8dcc0', look: { dress: true, hair: '#4a352a', hat: 'hood', trim: '#6d4c94', skin: '#e9bd98' } };

// What they hold while they work, in two moments: raised, then struck.
export const tool = (job, f) => once(`tool${job}${f}`, () => make(26, 30, g => {
  const m = RAMP.stone[3], m0 = RAMP.stone[2], w = RAMP.wood[3];
  if (['farm', 'wood', 'flax', 'clay', 'stone', 'repair', 'build'].includes(job)) {
    const [x, y, hx, hy] = f ? [4, 18, 18, 24] : [5, 20, 10, 5];
    line(g, w, x, y, hx, hy); line(g, RAMP.wood[2], x + 1, y, hx + 1, hy);
    if (job === 'farm') box(g, m, hx, hy, f ? 3 : 6, f ? 4 : 2);
    else if (job === 'wood') { box(g, m, hx - 1, hy - 2, 6, 5); box(g, '#dcdbcc', hx + 4, hy - 2, 1, 5); }
    else if (job === 'flax') { line(g, m, hx, hy, hx + 6, hy - 1); line(g, m, hx + 6, hy, hx + 5, hy + 4); }
    else if (['repair', 'build'].includes(job)) box(g, m0, hx - 3, hy - 2, 8, 4);
    else { line(g, m, hx - 5, hy + 2, hx, hy - 1); line(g, m, hx, hy - 1, hx + 6, hy + 2); }
    if (f) for (const [a, b] of [[21, 17], [24, 20], [16, 18]]) box(g, { farm: '#7b533c', wood: '#d4aa70', flax: '#a3c558', clay: '#cd8140', stone: '#dcdbcc', repair: '#d4aa70', build: '#d4aa70' }[job], a, b, 2, 2);
  } else if (job === 'fish') { line(g, w, 3, 20, 20, 5); line(g, '#dcdbcc', 20, 5, 21, 22 + f); box(g, '#d6453f', 20, 22 + f, 3, 2); box(g, '#fff8e0', 20, 24 + f, 3, 1); }
  else if (job === 'create') { box(g, '#f3ead0', 4, 15, 9, 10); for (const y of [17, 19, 21]) box(g, '#b7a596', 5, y, y === 21 ? 3 : 6, 1); line(g, '#fff8e0', 10 + f * 2, 20, 16 + f * 2, 11); box(g, '#5f97a8', 15 + f * 2, 10, 2, 4); }
  else if (['study', 'teach', 'read'].includes(job)) { box(g, '#8a3438', 4, 17, 13, 8); box(g, '#f3ead0', 5, 16, 5, 8); box(g, '#fff8e0', 11, 16 - f, 5, 8); for (const y of [18, 20, 22]) box(g, '#b7a596', 6, y, 3, 1); }
  else if (job === 'eat') { box(g, '#cf8733', 6, 17 - f, 7, 4); box(g, '#f9df7c', 7, 17 - f, 4, 1); }
  else if (job === 'drink') { box(g, '#85583f', 7, 14 - f, 5, 6); box(g, '#93c1bf', 7, 14 - f, 5, 1); }
  else if (job === 'care') { box(g, '#f3ead0', 5, 17, 9, 6); box(g, '#d6453f', 9, 18, 2, 4); box(g, '#d6453f', 8, 19, 4, 2); }
  else if (job === 'experiment') { box(g, '#849fae', 6, 17, 6, 6); box(g, '#b8cdc8', 6, 17, 2, 6); for (const [x, y, c] of [[7, 12, '#ebb545'], [10, 8, '#e2607a'], [6, 5, '#93c1bf'], [11, 3, '#a3c558']]) box(g, c, x + f, y - f * 2, 2, 2); }
  else if (job === 'play') { leaves(g, [[10, f ? 9 : 19, 3]], RAMP.tile, 2); }
}));

/* ---------- paintings: a villager's scene, set down in broad strokes ---------- */
const SKY = { dawn: ['#6b3455', '#a55072', '#d5809a', '#f0ab68', '#f9df7c'], day: ['#437391', '#5f97a8', '#93c1bf', '#b8cdc8', '#f3ead0'], dusk: ['#2b3052', '#6b3455', '#b4513c', '#d67b4b', '#ebb545'], night: ['#1a1644', '#2b3052', '#2a4164', '#404e70', '#437391'], storm: ['#2b3052', '#3d3d50', '#5d6072', '#5c7490', '#849fae'] };
const LAND = { meadow: 'grass', sea: 'sea', sand: 'path', forest: 'pine', snow: 'slate' };
const orb = (r, a, b) => make(r * 2 + 3, r * 2 + 3, g => { for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (Math.hypot(x, y) < r + .3) box(g, x + y < -r * .5 ? b : a, x + r + 1, y + r + 1); }, false);
const PAINTED = {
  sun: () => orb(9, '#ebb545', '#fff2b8'), moon: () => orb(8, '#ddd0b4', '#fff8e0'), light: () => make(31, 31, g => { for (let i = 0; i < 12; i++) line(g, '#f9df7c', 15, 15, Math.round(15 + Math.cos(i * .5236) * 14), Math.round(15 + Math.sin(i * .5236) * 14)); leaves(g, [[15, 15, 6]], RAMP.wall, 1); }, false),
  star: () => make(7, 7, g => { box(g, '#fff2b8', 3, 0, 1, 7); box(g, '#fff2b8', 0, 3, 7, 1); box(g, '#fff8e0', 2, 2, 3, 3); }, false),
  cloud: () => make(36, 16, g => leaves(g, [[9, 9, 5], [17, 7, 6], [26, 9, 5]], RAMP.wall, 4), false), bird: () => make(13, 7, g => { line(g, INK, 0, 1, 4, 0); line(g, INK, 4, 0, 6, 4); line(g, INK, 6, 4, 8, 0); line(g, INK, 8, 0, 12, 1); }, false),
  tree: () => TREES[0], pine: () => TREES[3], oak: () => TREES[5], house: () => building('house1', 2, true), boat: () => boat, well: () => well, person: () => figure(TRAVELLER), child: () => figure({ ...TRAVELLER, id: 'kid', color: '#cf7a32', look: { hair: '#6b4328', trim: '#4a3326', skin: '#efc3a0' } }, 0, true), fire: () => flames(1),
  flower: () => make(11, 16, g => { box(g, RAMP.leaf[3], 5, 7, 1, 8); box(g, RAMP.leaf[2], 6, 11, 3, 1); leaves(g, [[5, 5, 3]], RAMP.tile, 2); box(g, '#f9df7c', 5, 5, 1, 1); }),
  hill: () => make(80, 30, g => { for (let x = 0; x < 80; x++) { const h = Math.round(Math.sin(x / 80 * Math.PI) * 27); box(g, RAMP.leaf[x < 34 ? 3 : 2], x, 30 - h, 1, h); box(g, RAMP.leaf[4], x, 30 - h, 1, 1); } }, false),
  fish: () => make(20, 11, g => { for (let x = 0; x < 13; x++) { const h = Math.round(Math.sin((x + 1) / 14 * Math.PI) * 4); box(g, RAMP.sea[3], x + 1, 5 - h, 1, h * 2 + 1); box(g, RAMP.sea[4], x + 1, 5 - h, 1, 1); } for (let i = 0; i < 4; i++) box(g, RAMP.sea[2], 14 + i, 5 - i, 1, i * 2 + 1); box(g, INK, 4, 4); }),
  eye: () => make(35, 19, g => { for (let x = 0; x < 33; x++) { const h = Math.round(Math.sin(x / 32 * Math.PI) * 8); box(g, '#fff8e0', x + 1, 9 - h, 1, h * 2 + 1); } leaves(g, [[17, 9, 6]], RAMP.sea, 3); box(g, INK, 15, 7, 5, 5); box(g, '#fff8e0', 15, 7, 2, 2); }),
  hand: () => make(22, 26, g => { box(g, '#efc3a0', 5, 12, 12, 11); for (const [x, y] of [[5, 4], [8, 1], [11, 2], [14, 5]]) box(g, '#efc3a0', x, y, 2, 12); line(g, '#efc3a0', 17, 17, 20, 12); line(g, '#efc3a0', 17, 18, 20, 13); box(g, '#dba27a', 14, 13, 3, 10); }),
};
export const painting = w => make(136, 88, g => {
  const sky = SKY[w.sky] || SKY.day, land = RAMP[LAND[w.land]], end = land ? 54 : 88, seed = w.id * 13;
  for (let y = 0; y < 88; y += 2) for (let x = 0; x < 136; x += 4) { // short flat strokes, no two rows alike
    const n = r01(x + seed, y) - .5, on = y >= end + Math.round(n * 3);
    box(g, on ? land[Math.max(0, Math.min(4, Math.floor(3.4 - (y - end) / 12 + n * 2)))] : sky[Math.max(0, Math.min(4, Math.floor(y / end * 5 + n * 1.6)))], x + (y % 4), y, 4, 2);
    if (y % 4) box(g, on ? land[2] : sky[Math.min(4, Math.floor(y / end * 5))], 0, y, 2, 2);
  }
  g.imageSmoothingEnabled = false;
  const far = t => t.what === 'hill' ? -100 : t.y;
  for (const t of [...w.things].sort((a, b) => far(a) - far(b))) {
    const c = PAINTED[t.what]?.(); if (!c) continue;
    const k = (t.big ? 1.25 : .8) * Math.min(1, 46 / c.height), W2 = Math.round(c.width * k), H2 = Math.round(c.height * k);
    g.drawImage(c, Math.round(t.x * 1.36 - W2 / 2), Math.round(Math.min(88 - H2 + 2, t.y * .88 - H2 / 2)), W2, H2);
  }
}, false);

/* ---------- icons for the interface ---------- */
const ICONS = {
  food: ['  bbbbb  ', ' bhhbbbb ', 'bhbdbdbbb', 'bbbdbdbdb', 'bbbbbbbbb', ' ddddddd '], water: ['    w    ', '   www   ', '  wwwww  ', ' whwwwww ', ' whwwwww ', '  wwwww  '],
  shelter: ['    r    ', '  rrrrr  ', ' rrrrrrr ', 'rrrrrrrrr', ' phhpddp ', ' phhpddp '], reveal: ['    y    ', ' y  y  y ', '  yhhhy  ', 'yyhkkhyyy', '  yhhhy  ', ' y  y  y ', '    y    '],
  sun: ['    y    ', ' y  y  y ', '  yyhyy  ', 'yyyhhyyyy', '  yyyyy  ', ' y  y  y ', '    y    '], rain: ['   ggg   ', ' ggchggg ', 'ggggggggg', ' w  w  w ', 'w  w  w  '],
  storm: ['  ggggg  ', ' ggggggg ', 'ggggggggg', '   yy    ', '  yyyy   ', '    y    ', '   y     '], snow: ['    c    ', ' c  c  c ', '  c c c  ', 'ccccccccc', '  c c c  ', ' c  c  c ', '    c    '],
  talk: ['ppppppppp', 'ppppppppp', 'ppkpkpkpp', 'ppppppppp', 'ppppppppp', '  pp     ', '  p      '], folk: ['  bbb    ', '  bhb yy ', '  bbb yyy', ' rrrrr y ', 'rrrrrwww ', 'rrrrrwwww', 'rrrrrwwww'],
  gossip: ['yyyyyy   ', 'ykykyy   ', 'yyyyyy   ', ' y pppppp', '   ppkpkp', '   pppppp', '      p  '], works: ['      pp ', '     ppp ', '    pppc ', '   pppc  ', '   ppc   ', '  kc     ', ' k       '],
  days: ['rrrr rrrr', 'rpppkpppr', 'rpggkggpr', 'rpppkpppr', 'rpggkggpr', 'rpppkpppr', 'rrrrkrrrr'], made: ['    r    ', '   rrr   ', '  rrrrr  ', ' rrrrrrr ', '  ppppp  ', '  phdpp  ', '  ppdpp  '],
  post: ['ppppppppp', 'pkpppppkp', 'ppkpppkpp', 'pppkrkppp', 'pppprpppp', 'ppppppppp'], sound: ['   p     ', '  pp  y  ', 'pppp   y ', 'pppp y y ', 'pppp   y ', '  pp  y  ', '   p     '], mute: ['   p     ', '  pp     ', 'pppp r r ', 'pppp  r  ', 'pppp r r ', '  pp     ', '   p     '],
};
const INKS = { b: '#cf8733', h: '#fff2b8', d: '#81402f', w: '#437391', r: '#b4513c', p: '#ddd0b4', y: '#ebb545', k: INK, g: '#5d6072', c: '#7fa8bd' };
export const icon = name => make(11, ICONS[name].length + 2, g => ICONS[name].forEach((row, y) => [...row].forEach((c, x) => c !== ' ' && box(g, INKS[c], x + 1, y + 1))));

/* ---------- the ground, painted once ---------- */
export function paintGround() {
  const w = W * T, h = H * T, c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'), im = g.createImageData(w, h), d = im.data, R = Object.fromEntries(Object.entries(RAMP).map(([k, v]) => [k, v.map(rgb)]));
  const shoreTile = y => { let x = 40; while (!['sea', 'pier'].includes(tileKind(x, y)) || tileKind(x, y) === 'pier' && x < 48) x++; return x; };
  const shore = Array.from({ length: H + 2 }, (_, y) => shoreTile(Math.min(H - 1, y)));
  for (let y = 0; y < h; y++) {
    const f = y / T - .5, j = Math.max(0, Math.floor(f)), edge = shore[j] + (shore[j + 1] - shore[j]) * Math.max(0, f - j);
    for (let x = 0; x < w; x++) {
      const n = smooth(x / 6, y / 6), big = smooth(x / 34 + 9, y / 26), grain = r01(x, y);
      const out = x / T - edge + (n - .5) * .7; // tiles past the waterline
      let v;
      if (out > 0) { const deep = out + (big - .5) * 3; v = out < .13 ? R.wall[4] : out < .3 ? R.sea[4] : deep < 1.6 ? R.sea[3] : deep < 4.5 ? R.sea[2] : deep < 9 ? R.sea[1] : R.sea[0]; if (out > .3 && grain > .997) v = R.sea[3]; }
      else if (out > -2 + (n - .5) * .8) v = R.path[out > -.22 ? 2 : grain > .97 ? 2 : n > .6 ? 4 : 3];
      else {
        const k = tileKind(Math.max(0, Math.min(W - 1, Math.floor((x + (n - .5) * 9) / T))), Math.max(0, Math.min(H - 1, Math.floor((y + (smooth(x / 6 + 40, y / 6) - .5) * 9) / T))));
        if (k === 'path') v = R.path[grain > .985 ? 4 : grain < .02 ? 0 : n > .62 ? 3 : n < .3 ? 1 : 2];
        else if (k === 'forest') v = R.pine[n > .5 ? 1 : 0];
        else { const q = big * .7 + n * .3; v = R.grass[q < .33 ? 0 : q < .5 ? 1 : q < .68 ? 2 : 3]; }
      }
      const o = (y * w + x) * 4; d[o] = v[0]; d[o + 1] = v[1]; d[o + 2] = v[2]; d[o + 3] = 255;
    }
  }
  g.putImageData(im, 0, 0);
  for (let i = 0; i < 5200; i++) { // tufts, flowers and pebbles in small clumps
    const x = hash(i, 1) % (47 * T), y = hash(i, 2) % h, k = tileKind(x >> 4, y >> 4), r = r01(i, 3), patch = smooth(x / 40 + 5, y / 40);
    if (k === 'path' && r < .25) { box(g, RAMP.path[0], x, y + 1, 2, 1); box(g, RAMP.path[4], x, y, 2, 1); }
    if (k !== 'grass') continue;
    if (r < .62) { box(g, RAMP.grass[0], x, y, 1, 2); box(g, RAMP.grass[4], x + 1, y - 1, 1, 2); box(g, RAMP.grass[0], x + 2, y, 1, 2); }
    else if (patch > .56) { box(g, ['#fff8e0', '#e2607a', '#f9df7c', '#8f7bc4'][hash(x >> 6, y >> 6) % 4], x, y, 2, 2); box(g, RAMP.leaf[2], x, y + 2, 1, 2); }
  }
  const py = PLACES.fish[1] * T;
  for (let x = 46 * T; x < (PIER_END + 1) * T; x++) { const e = x % 5 === 4; box(g, RAMP.wood[e ? 1 : 3], x, py + 1, 1, 13); box(g, RAMP.wood[e ? 1 : 4], x, py + 1, 1, 1); box(g, RAMP.wood[0], x, py + 14, 1, 2); }
  for (let x = 48 * T; x <= PIER_END * T + 12; x += 14) for (const y of [-2, 11]) { box(g, RAMP.wood[1], x, py + y, 3, 7); box(g, RAMP.wood[4], x, py + y, 3, 1); }
  const [cx, cy] = PLACES.clay; leaves(g, [[cx * T + 2, cy * T + 8, 15], [cx * T + 16, cy * T + 10, 12]], RAMP.soil, 6); leaves(g, [[cx * T + 6, cy * T + 9, 8]], RAMP.rust, 6);
  const [fx, fy] = PLACES.flax; for (let i = 0; i < 70; i++) { const x = fx * T - 34 + hash(i, 5) % 80, y = fy * T - 14 + hash(i, 6) % 40; box(g, RAMP.leaf[3], x, y, 1, 5); box(g, ['#8fa9e0', '#b9c8f0'][i % 2], x - 1, y - 2, 3, 2); }
  return c;
}
