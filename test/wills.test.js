import test from 'node:test';
import assert from 'node:assert/strict';
import { DAY_MS } from '../public/world.js';
import { newWorld, step, heed, heartOf, propose, ageOf, JOBS } from '../src/sim.js';

const seeded = (n = 1) => () => ((n = (n * 1103515245 + 12345) % 2147483648) / 2147483648);
const T0 = Date.UTC(2026, 0, 1);
const run = (s, from, days, rnd = seeded(3), each = () => {}, by = 5000) => { let t = from; for (; t < from + days * DAY_MS; t += by) { step(s, t, rnd); each(t); } return t; };

test('a village of strong wills lasts 200 days without breaking or starving', () => {
  const s = newWorld(T0), rnd = seeded(12), pick = l => l[Math.floor(rnd() * l.length)]; let hungry = 0, n = 0, most = 0;
  run(s, T0, 200, rnd, t => {
    for (const p of Object.values(s.people)) { n++; if (p.hunger >= 100) hungry++; assert.ok(p.food >= 0 && Number.isFinite(p.health)); }
    most = Math.max(most, Object.keys(s.people).length);
    if ((t - T0) % (DAY_MS / 10)) return;
    const p = pick(Object.values(s.people)); if (ageOf(p, t) < 12) return;
    Object.assign(p, { plan: { do: pick(JOBS) }, later: pick(JOBS), evening: pick(['company', 'rest', 'create', 'read', 'chronicle']) }); p.muse = p.book = p.page = 0; s.fresh = [];
    const h = heartOf(s, p, t), k = pick(['court', 'marry', 'child', 'child', 'forgive', 'feud']); if (p.asked) heed(s, p, p.asked.do, p.asked.who, t); else if (h[k]) heed(s, p, k, pick(h[k]), t);
    if (s.matter) s.matter.votes[p.id] = rnd() < .7; else propose(s, p, pick(['feast', 'elder', 'custom']), pick(['Clara', 'Nobody goes out in a storm']), t);
    for (const q of Object.values(s.people)) for (const id of [q.love, q.wed].filter(Boolean)) assert.ok(s.people[id] && ageOf(q, t) >= 18);
  }, 60000);
  assert.ok(Object.keys(s.people).length >= 5 && most <= 20, `${Object.keys(s.people).length} left, ${most} at most`); assert.ok(hungry / n < .08, `hungry ${hungry / n}`); assert.ok(JSON.stringify(s).length < 1_000_000);
});
