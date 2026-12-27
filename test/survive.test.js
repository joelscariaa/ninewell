import test from 'node:test';
import assert from 'node:assert/strict';
import { DAY_MS, blocked, isSea, clock } from '../public/world.js';
import { newWorld, step, findPair } from '../src/sim.js';

const seeded = (n = 1) => () => ((n = (n * 1103515245 + 12345) % 2147483648) / 2147483648);
const T0 = Date.UTC(2026, 0, 1);

test('the village survives 20 days with no AI, and still discovers things', () => {
  const s = newWorld(T0), rnd = seeded(7);
  let met = 0, starving = 0, checks = 0;
  for (let t = T0; t < T0 + 20 * DAY_MS; t += 5000) {
    step(s, t, rnd);
    if (findPair(s, t, rnd)) met++;
    for (const p of Object.values(s.people)) {
      checks++; if (p.hunger >= 100) starving++;
      assert.ok((!blocked(p.x, p.y) || isSea(p.x, p.y)) && p.food >= 0 && Object.values(p.inv).every(n => n >= 0));
    }
  }
  assert.ok(met > 100, 'people meet');
  assert.ok(starving / checks < 0.05, `starving ${starving / checks}`);
  assert.ok(s.inventions.length > 0, 'something was invented');
  assert.ok(s.inventions.length < 16, 'but not everything at once');
  assert.equal(clock(s.born, T0 + 20 * DAY_MS).day, 21);
  assert.ok(JSON.stringify(s).length < 500_000);
});
