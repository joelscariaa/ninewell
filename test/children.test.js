import test from 'node:test';
import assert from 'node:assert/strict';
import { DAY_MS } from '../public/world.js';
import { newWorld, step, heed, YEAR_MS } from '../src/sim.js';

const seeded = (n = 1) => () => ((n = (n * 1103515245 + 12345) % 2147483648) / 2147483648);
const T0 = Date.UTC(2026, 0, 1);

test('children never court, however fond everyone is', () => {
  const s = newWorld(T0), { elsie, tobias } = s.people;
  for (const p of [elsie, tobias]) Object.assign(p, { wed: p === elsie ? 'tobias' : 'elsie', since: -99, home: 0 });
  heed(s, elsie, 'child', 'tobias', T0); assert.ok(!elsie.due && !tobias.due, 'one wish is not enough');
  heed(s, tobias, 'child', 'elsie', T0);
  let t = T0; const rnd = seeded(3);
  while (!Object.values(s.people).some(p => p.bornAt) && t < T0 + 8 * DAY_MS) { step(s, t, rnd); s.homes.fill(100); t += 5000; }
  const kid = Object.values(s.people).find(p => p.bornAt); assert.ok(kid, 'a child was born');
  for (const until = t + 17 * YEAR_MS; t < until; t += 20000) {
    for (const p of Object.values(s.people)) if (p !== kid) p.bonds[kid.id] = kid.bonds[p.id] = 10;
    step(s, t, rnd); assert.ok(!kid.love && !kid.wed);
  }
});

test('a generation is counted from the founders, one after the later parent', async () => {
  const { generation, enroll } = await import('../src/people.js');
  enroll({ id: 'gen-a', name: 'Gen-a', parents: ['agnes', 'bruno'] }); enroll({ id: 'gen-b', name: 'Gen-b', parents: ['clara', 'gen-a'] });
  assert.deepEqual(['agnes', 'gen-a', 'gen-b', 'a stranger'].map(generation), [1, 2, 3, 1]);
});
