// The map and clock, shared by the server and the browser so both agree.
export const W = 64, H = 40, SPEED = 1.6; // tiles per second
export const DAY_MS = 2 * 60 * 60 * 1000; // one village day lasts two real hours

const site = (x, y, w = 4, h = 3) => ({ x, y, w, h, door: [x + 1, y + h] });
// The first four stand in ruins on day one. The others stay empty ground until a family needs them.
export const HOUSES = [[9, 7], [35, 7], [9, 27], [35, 27], [17, 7], [27, 7], [17, 27], [27, 27]].map(a => site(...a));
export const SITES = {
  hall: site(28, 16), workshop: site(34, 16), windmill: site(12, 16, 3), glasshouse: site(8, 16, 3), watermill: site(41, 16, 3),
  school: site(17, 12), library: site(17, 23), granary: site(37, 23), lighthouse: site(43, 23, 2),
  ...Object.fromEntries(HOUSES.map((h, i) => [`house${i}`, h])),
};
export const PLOTS = [[8, 12], [13, 12], [27, 12], [32, 12], [37, 12], [8, 23], [13, 23], [27, 23], [32, 23]]
  .map(([x, y]) => ({ x, y, w: 4, h: 3 }));
export const OAK = { x: 18, y: 17, w: 2, h: 1 };
export const WELL = { x: 25, y: 17, w: 1, h: 1 };
export const FIRE = [22, 17];
export const PLACES = { wood: [7, 21], flax: [24, 6], clay: [44, 13], stone: [25, 32], fish: [48, 20], graves: [13, 32], explore: [6, 20] }; // explore: where the lane runs into the trees

const inside = (r, x, y, pad = 0) => x >= r.x - pad && x < r.x + r.w + pad && y >= r.y - pad && y < r.y + r.h + pad;
export const hash = (x, y) => { let n = Math.imul(x + 7, 374761393) ^ Math.imul(y + 3, 668265263); n = Math.imul(n ^ (n >>> 13), 1274126177); return (n ^ (n >>> 16)) >>> 0; };
const wob = v => Math.round((Math.sin(v * .9) + Math.sin(v * .37 + 1)) * .75); // an uneven edge, -2 to 2

export const PIER_END = 50;
const isPier = (x, y) => y === 20 && x >= 46 && x <= PIER_END;
export const isSea = (x, y) => x >= 48 + wob(y) && x < W && y >= 0 && y < H && !isPier(x, y);
const isSand = (x, y) => x >= 46 + wob(y) && !isSea(x, y);
export const isForest = (x, y) => !isSea(x, y) && !isSand(x, y) && (y < 4 + wob(x) || y >= 35 + wob(x) || x < 5 + wob(y));
const isPath = (x, y) => (y >= 19 && y <= 20 && x >= 7 && x < 48) || (x >= 22 && x <= 23 && y >= 10 && y <= 31) ||
  ((y === 10 || y === 30) && x >= 10 && x <= 37);

const TREES = [];
export const treeAt = new Set(); // single trees in the open; the forest itself is isForest
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  if (isForest(x, y) || isSea(x, y) || isSand(x, y) || isPath(x, y) || isPier(x, y)) continue;
  if ([...Object.values(SITES), ...PLOTS].some(r => inside(r, x, y, 1)) || inside(OAK, x, y, 3) || inside(WELL, x, y, 2)) continue;
  if (Object.values(PLACES).some(p => Math.abs(p[0] - x) + Math.abs(p[1] - y) < 4)) continue;
  if (isPath(x, y - 1) || isPath(x, y - 2)) continue; // nothing tall in front of the lanes
  if (hash(x, y) % 100 < 16) { TREES.push([x, y]); treeAt.add(y * W + x); }
}
const solid = new Set(treeAt);
for (const r of [...Object.values(SITES), OAK, WELL])
  for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) solid.add(y * W + x);

// The forest is off the map: villagers who choose to enter it walk out of sight at the end of the lane. The sea is open to anyone in a boat, and boats leave from the pier.
export const blocked = (x, y) => x < 0 || y < 0 || x >= W || y >= H || isSea(x, y) || isForest(x, y) || solid.has(y * W + x);
export const canStep = (ax, ay, bx, by) => {
  const a = isSea(ax, ay), b = isSea(bx, by);
  if (a !== b) return isPier(ax, ay) || isPier(bx, by);
  return b || !blocked(bx, by);
};
export const tileKind = (x, y) => isPier(x, y) ? 'pier' : isSea(x, y) ? 'sea' : isForest(x, y) ? 'forest' : isSand(x, y) ? 'sand' : isPath(x, y) ? 'path' : 'grass';

export function findPath(from, to, sail = isSea(...from.map(Math.round)) || isSea(...to.map(Math.round))) {
  const s = from.map(Math.round), g = to.map(Math.round);
  if (blocked(...g) && !(sail && isSea(...g))) return null;
  const start = s[1] * W + s[0], goal = g[1] * W + g[0], came = new Map([[start, -1]]), q = [start];
  for (let i = 0; i < q.length && !came.has(goal); i++) {
    const x = q[i] % W, y = (q[i] - x) / W;
    for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
      const n = ny * W + nx;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H || came.has(n)) continue;
      if (sail ? canStep(x, y, nx, ny) : !blocked(nx, ny)) { came.set(n, q[i]); q.push(n); }
    }
  }
  if (!came.has(goal)) return null;
  const path = [];
  for (let n = goal; n !== -1; n = came.get(n)) path.push([n % W, Math.floor(n / W)]);
  return path.reverse();
}

export const arrived = (p, now) => !p.path || (now - p.t0) / 1000 * SPEED >= p.path.length - 1;

export function posAt(p, now) {
  if (!p.path) return [p.x, p.y];
  if (arrived(p, now)) return p.path.at(-1);
  const d = Math.max(0, (now - p.t0) / 1000 * SPEED), i = Math.floor(d), f = d - i;
  const [a, b] = [p.path[i], p.path[i + 1]];
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
}

const oldHash = (x, y) => ((x * 73856093) ^ (y * 19349663)) >>> 0; // keeps the weather already lived through
export function clock(born, now) {
  const t = (now - born) / DAY_MS + 0.27; // the first day begins just after dawn
  const day = Math.floor(t), hour = (t - day) * 24;
  return { day: day + 1, hour, night: hour < 6 || hour >= 21, rain: oldHash(day + 7, 3) % 5 < 2 };
}
