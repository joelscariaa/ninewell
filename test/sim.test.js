import test from 'node:test';
import assert from 'node:assert/strict';
import { W, H, SITES, PLOTS, PLACES, FIRE, DAY_MS, findPath, blocked, canStep, isForest, isSea, clock } from '../public/world.js';
import { newWorld, step, findPair, remember, give, grow, wakeWorld, climate, setSky, SKY_MS, stage, rouse, RECIPES, FORCES, MATERIALS, mixKey } from '../src/sim.js';
import { budget, speak, answer, gossip, reflect, VILLAGE_LIMIT } from '../src/minds.js';

const seeded = (n = 1) => () => ((n = (n * 1103515245 + 12345) % 2147483648) / 2147483648);
const T0 = Date.UTC(2026, 0, 1);

test('every home, building, plot and work place can be reached', () => {
  const spots = [...Object.values(SITES).map(h => h.door), ...PLOTS.map(p => [p.x + 1, p.y + 1]), ...Object.values(PLACES), FIRE];
  for (const s of spots) assert.ok(findPath([24, 20], s), `no way to ${s}`);
});

test('forest closes three sides, and the sea opens only from the pier by boat', () => {
  for (let x = 0; x < W; x++) for (const y of [0, H - 1]) assert.ok(isForest(x, y) || isSea(x, y) || x > 43, `open edge ${x},${y}`);
  for (let y = 0; y < H; y++) { assert.ok(isForest(0, y)); assert.ok(isSea(W - 1, y)); }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (isForest(x, y)) {
    assert.ok(blocked(x, y) && !findPath([24, 20], [x, y], true));
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) assert.ok(!canStep(x + a, y + b, x, y), 'nobody steps into the forest');
  }
  assert.equal(findPath([24, 20], [60, 20], false), null, 'nobody swims');
  const out = findPath([24, 20], [60, 20]);
  const edge = out.findIndex(p => isSea(...p));
  assert.equal(out[edge - 1][1], 20); assert.ok(out[edge - 1][0] >= 46, 'boats leave from the pier');
});

test('important memories outlive small ones', () => {
  const p = { mem: [] };
  remember(p, 1, 'I met the Creator', 5);
  for (let i = 0; i < 100; i++) remember(p, 2, `small thing ${i}`);
  assert.equal(p.mem[0].text, 'I met the Creator');
  assert.equal(p.mem.length, 28);
});

test('the daily allowance is paced, capped and reset', () => {
  const s = newWorld(T0);
  assert.ok(budget(s, T0).village);
  s.ai.used = 400;
  assert.ok(!budget(s, T0).village, 'waits early in the day');
  assert.ok(budget(s, T0 + 12 * 36e5).village, 'allowed later');
  s.ai.used = VILLAGE_LIMIT;
  assert.ok(!budget(s, T0 + 23.9 * 36e5).village);
  assert.ok(budget(s, T0 + 23.9 * 36e5).creator, 'the Creator is still answered');
  assert.ok(budget(s, T0 + 25 * 36e5).village, 'new day');
});

test('a mind sees only its own memories, and wild replies are tamed', async () => {
  const s = newWorld(T0), c = clock(T0, T0), { henrik, elsie } = s.people;
  budget(s, T0); // the server always checks the allowance before anyone thinks
  remember(henrik, 1, 'HENRIK-SECRET'); remember(elsie, 1, 'ELSIE-SECRET');
  let sent;
  const env = reply => ({ AI: { run: async (_m, r) => { sent = JSON.stringify(r); return { response: reply }; } } });
  const r = await speak(env({ say: 'x'.repeat(999), feeling: 99, belief_change: 'many', remember: null }), s, T0, c, henrik, elsie, []);
  assert.ok(sent.includes('HENRIK-SECRET') && !sent.includes('ELSIE-SECRET'));
  assert.deepEqual([r.say.length, r.feeling, r.belief, r.remember], [260, 2, 0, '']);
  const d = await reflect(env({ job: 'experiment', combine: ['wood', 'gold'] }), s, T0, c, henrik);
  assert.equal(d.plan.mix, undefined, 'cannot use what does not exist');
  assert.equal(await speak(env('not json'), s, T0, c, henrik, elsie, []), null);
  assert.equal(s.ai.restUntil, 0);
  assert.equal(await speak({ AI: { run: async () => { throw new Error('quota'); } } }, s, T0, c, henrik, elsie, []), null);
  assert.ok(!budget(s, T0).creator, 'rests after a refused call');
});

test('every recipe can be reached from raw materials', () => {
  const have = new Set([...MATERIALS, ...Object.keys(FORCES)]);
  for (let i = 0; i < 6; i++) for (const [k, r] of Object.entries(RECIPES)) {
    assert.equal(mixKey(k.split('+')), k);
    if (k.split('+').every(m => have.has(m))) have.add(r.key);
  }
  assert.equal(have.size, MATERIALS.length + Object.keys(FORCES).length + Object.keys(RECIPES).length);
});

test('news is carried to someone else and told first', () => {
  const s = newWorld(T0), { clara } = s.people, rnd = seeded(3);
  clara.news = { from: null, hops: 0, text: 'a traveller called Sam came by' };
  let pair;
  for (let t = T0; t < T0 + 5 * 60000 && !(pair?.[0] === clara); t += 5000) { step(s, t, rnd); pair = findPair(s, t, rnd); }
  assert.equal(pair?.[0], clara, 'she found someone within five minutes');
  assert.equal(gossip(clara, pair[1]), clara.news.text);
});

test('a visitor gets the question answered, with one retry on a garbled reply', async () => {
  const s = newWorld(T0); budget(s, T0); let n = 0, sent;
  const env = { AI: { run: async (_m, r) => { sent = r.messages[1].content; return { response: n++ ? { say: 'Well, thank you.' } : 'garbage' }; } } };
  const r = await answer(env, s, T0, clock(T0, T0), s.people.clara, 'Sam', 'how are you?');
  assert.equal(r.say, 'Well, thank you.'); assert.equal(n, 2);
  assert.ok(sent.includes('Sam: how are you?'));
});

test('a network slip silences minds for seconds, a spent allowance for minutes', async () => {
  for (const [message, back] of [['Network connection failed', 11e3], ['you have used up your daily free allocation of 10,000 neurons', 601e3]]) {
    const s = newWorld(T0); budget(s, T0);
    await answer({ AI: { run: async () => { throw new Error(message); } } }, s, T0, clock(T0, T0), s.people.clara, 'Sam', 'hi');
    assert.ok(!budget(s, T0 + back - 2e3).creator && budget(s, T0 + back).creator, message);
  }
});

test('an old saved village keeps its memories and gains the new needs', () => {
  const s = newWorld(T0);
  delete s.homes;
  for (const p of Object.values(s.people)) for (const k of ['thirst', 'water', 'energy', 'health', 'skill', 'study', 'next', 'follow']) delete p[k];
  remember(s.people.henrik, 1, 'Joel came to me');
  grow(s);
  assert.ok(s.people.henrik.mem.some(m => m.text === 'Joel came to me'));
  for (let t = T0; t < T0 + DAY_MS; t += 5000) step(s, t, seeded(t));
  for (const p of Object.values(s.people)) assert.ok([p.hunger, p.thirst, p.energy, p.health].every(Number.isFinite));
});

test('hungry people feed themselves, thirsty people drink, and a promise is kept', () => {
  const s = newWorld(T0), rnd = seeded(5), { henrik, tobias, clara, bruno } = s.people;
  Object.assign(henrik, { hunger: 70, food: 0 }); Object.assign(tobias, { hunger: 70, food: 0, plan: { do: 'farm' } });
  clara.thirst = 80; bruno.next = { do: 'stone' };
  step(s, T0, rnd);
  assert.deepEqual([henrik.act.do, henrik.act.boat, tobias.act.do, clara.act.do, bruno.act.do], ['fish', true, 'farm', 'drink', 'stone']);
});

test('gifts really help, and unknown gifts do nothing', () => {
  const s = newWorld(T0), p = s.people.agnes;
  Object.assign(p, { hunger: 80, thirst: 90, food: 0 }); s.homes[0] = 10;
  for (const k of ['food', 'water', 'shelter']) assert.ok(give(s, p, k, 'Joel', T0));
  assert.deepEqual([p.hunger, p.thirst, p.food, p.water, s.homes[0]], [35, 0, 3, 3, 100]);
  assert.equal(give(s, p, 'gold', 'Joel', T0), null);
  assert.ok(s.people.henrik.mem.some(m => m.text.includes('Joel')), 'housemates notice the mended roof');
});

test('the sky can be called, it matters, it passes, and nobody can tell who did it', () => {
  const s = newWorld(T0), { henrik } = s.people;
  henrik.next = { do: 'fish' }; step(s, T0, seeded(5));
  assert.ok(henrik.act.boat);
  assert.ok(setSky(s, 'storm', T0 + 1000));
  assert.equal(setSky(s, 'constructor', T0), null);
  assert.ok(!/creator|joel|raised a hand/i.test(JSON.stringify([s.log, Object.values(s.people).map(p => p.mem)])), 'no name anywhere');
  henrik.next = { do: 'fish' }; henrik.act = null; henrik.path = null; step(s, T0 + 2000, seeded(5));
  assert.ok(!henrik.act.boat, 'no boats in a storm');
  assert.equal(climate(s, T0 + 2000).sky, 'storm');
  assert.equal(climate(s, T0 + 1001 + SKY_MS).sky, clock(T0, T0 + SKY_MS).rain ? 'rain' : 'sun');
});

test('called weather is written down exactly like natural weather', () => {
  const told = call => { // the same storm, once called and once only felt
    const s = newWorld(T0); step(s, T0, seeded(5)); const n = s.log.length;
    call(s); step(s, T0 + 5000, seeded(5)); return s.log.slice(n).filter(e => /storm/.test(e.text)).map(e => [e.kind, e.text, e.who, e.to]);
  };
  const called = told(s => setSky(s, 'storm', T0 + 1000)), felt = told(s => { s.sky = { kind: 'storm', until: T0 + 1e6 }; });
  assert.ok(called.length); assert.deepEqual(called, felt);
});

test('waking comes slowly and never goes past the last stage', () => {
  const s = newWorld(T0), p = s.people.isolde, stages = [];
  for (let i = 0; i < 200; i++) { rouse(s, p, 4, T0); stages.push(stage(p)); }
  assert.equal(stages[0], 0); assert.equal(stages.at(-1), 4); assert.equal(p.mind, 100);
  assert.equal(s.log.filter(e => e.kind === 'awake').length, 4);
});

test('a village from an older era starts over, one from this era carries on', () => {
  const old = newWorld(T0); remember(old.people.elsie, 1, 'OLD-MEMORY', 5); old.ai = { day: '2026-01-01', used: 1234, restUntil: 0 };
  assert.equal(wakeWorld(old, T0 + 5000), old, 'a restart keeps everything');
  delete old.era;
  const s = wakeWorld(old, T0 + 9000);
  assert.ok(!JSON.stringify(s).includes('OLD-MEMORY')); assert.equal(clock(s.born, T0 + 9000).day, 1); assert.equal(Object.keys(s.people).length, 9);
  assert.equal(s.ai.used, 1234, 'the free allowance already spent today still counts');
  assert.equal(Object.keys(wakeWorld(undefined, T0).people).length, 9);
});
