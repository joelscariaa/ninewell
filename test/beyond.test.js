import test from 'node:test';
import assert from 'node:assert/strict';
import { DAY_MS } from '../public/world.js';
import { newWorld, step, BEYOND } from '../src/sim.js';

const seeded = (n = 1) => () => ((n = (n * 1103515245 + 12345) % 2147483648) / 2147483648);
const T0 = Date.UTC(2026, 0, 1);
const run = (s, from, days, rnd = seeded(3), each = () => {}, by = 5000) => { let t = from; for (; t < from + days * DAY_MS; t += by) { step(s, t, rnd); each(t); } return t; };

test('those who keep going reach what is out there, in order, once a day at most', () => {
  for (const side of ['explore', 'voyage']) {
    const s = newWorld(T0), p = s.people.elsie; s.inventions.push({ key: 'boat', name: 'boat' }); let trips = 0, was;
    Object.assign(p, { plan: { do: side }, later: side });
    run(s, T0, 40, seeded(6), () => { if (p.act?.do === side && was !== side) trips++; was = p.act?.do; p.food = 9; p.water = 3; });
    const f = s.found.map(f => f.key);
    assert.ok(trips > 10 && trips <= 41, `${side} ${trips}`); assert.ok(f.length >= 2); assert.deepEqual(f, BEYOND[side].map(b => b.key).slice(0, f.length));
  }
});
