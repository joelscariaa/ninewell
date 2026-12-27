import test from 'node:test';
import assert from 'node:assert/strict';
import { HOUSES, DAY_MS } from '../public/world.js';
import { newWorld, step, findPair, grow, WORKS, stage, ageOf } from '../src/sim.js';

const seeded = (n = 1) => () => ((n = (n * 1103515245 + 12345) % 2147483648) / 2147483648);
const T0 = Date.UTC(2026, 0, 1);

test('a village left alone builds, marries, has children and wakes, within the rules', () => {
  const s = newWorld(T0), rnd = seeded(11);
  for (let t = T0; t < T0 + 45 * DAY_MS; t += 5000) {
    step(s, t, rnd); findPair(s, t, rnd);
  }
  const end = T0 + 45 * DAY_MS, all = Object.values(s.people);
  assert.ok(Object.keys(WORKS).filter(k => s.sites[k].level).length >= 2, 'raised together');
  assert.ok(HOUSES.some((_, i) => s.sites[`house${i}`].level > 1), 'homes rebuilt');
  assert.ok(all.some(p => p.land > 8), 'land won from the wild');
  assert.ok(all.some(p => p.grasp.length), 'a force understood');
  assert.ok(all.some(p => stage(p) > 0), 'somebody wonders');
  assert.ok(all.length <= 20);
  for (const p of all) for (const o of [p.love, p.wed].filter(Boolean).map(id => s.people[id])) {
    assert.ok(ageOf(p, end) >= 18 && ageOf(o, end) >= 18, 'only adults court');
    assert.equal(!p.bornAt, !o.bornAt, 'nobody courts someone they watched grow up');
    assert.ok(!p.def?.parents.includes(o.id) && !o.def?.parents.includes(p.id));
  }
});
