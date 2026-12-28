import test from 'node:test';
import assert from 'node:assert/strict';
import { DAY_MS } from '../public/world.js';
import { newWorld, step, ageOf, grow } from '../src/sim.js';

const seeded = (n = 1) => () => ((n = (n * 1103515245 + 12345) % 2147483648) / 2147483648);
const T0 = Date.UTC(2026, 0, 1);
const run = (s, from, days, rnd = seeded(3), each = () => {}, by = 5000) => { let t = from; for (; t < from + days * DAY_MS; t += by) { step(s, t, rnd); each(t); } return t; };

test('only the very old die, they are mourned, and an old save does not age anybody at once', () => {
  const s = newWorld(T0); for (const p of Object.values(s.people)) { delete p.aged; delete p.feuds; } delete s.graves; delete s.reach;
  const later = T0 + 72 * DAY_MS; s.last = later; grow(s, later);
  assert.equal(ageOf(s.people.agnes, later), 61); s.people.bruno.bonds.agnes = 5; s.people.agnes.aged -= 20 * 6 * DAY_MS;
  let mourned = false; const end = run(s, later, 90, seeded(9), () => { if (s.people.bruno.act?.do === 'mourn') mourned = true; }, 30000);
  const g = s.graves.find(g => g.id === 'agnes'); assert.ok(g && g.age >= 70, JSON.stringify(s.graves)); assert.ok(mourned);
  assert.ok(s.graves.every(g => g.age >= 70)); assert.ok(ageOf(s.people.elsie, end) === 37);
});
