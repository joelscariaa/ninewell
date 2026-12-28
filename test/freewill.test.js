import test from 'node:test';
import assert from 'node:assert/strict';
import { DAY_MS } from '../public/world.js';
import { newWorld, step, heed, heartOf, propose, mayCourt, ageOf, note, openly } from '../src/sim.js';
import { reflect, suits, compose, gossip, speak, answer } from '../src/minds.js';

const seeded = (n = 1) => () => ((n = (n * 1103515245 + 12345) % 2147483648) / 2147483648);
const T0 = Date.UTC(2026, 0, 1);
const run = (s, from, days, rnd = seeded(3), each = () => {}, by = 5000) => { let t = from; for (; t < from + days * DAY_MS; t += by) { step(s, t, rnd); each(t); } return t; };

test('love, quarrels and journeys never happen by dice, however fond people are', () => {
  const s = newWorld(T0); s.inventions.push({ key: 'boat', name: 'boat' });
  for (const p of Object.values(s.people)) for (const o of Object.keys(s.people)) p.bonds[o] = 10;
  run(s, T0, 25, seeded(3), () => { for (const p of Object.values(s.people)) assert.ok(!p.love && !p.wed && !p.feuds.length && !['explore', 'voyage'].includes(p.act?.do)); });
});

test('a day goes the way its owner decided', () => {
  const s = newWorld(T0), p = s.people.bruno, count = {};
  Object.assign(p, { plan: { do: 'pray' }, later: 'stone', evening: 'rest' });
  run(s, T0, 1, seeded(4), () => { if (p.act) count[p.act.do] = (count[p.act.do] || 0) + 1; });
  const top = Object.entries(count).filter(([k]) => k !== 'sleep').sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k]) => k);
  assert.ok(top.includes('pray') && top.includes('stone'), JSON.stringify(count));
});

test('it takes two to court, marry and have a child, and one to leave', () => {
  const s = newWorld(T0), { elsie, tobias, agnes } = s.people;
  heed(s, elsie, 'marry', 'tobias', T0); assert.ok(!elsie.hope, 'courting comes first');
  for (const what of ['court', 'marry', 'child']) { heed(s, elsie, what, 'tobias', T0); assert.equal(tobias.asked.do, what); heed(s, tobias, what, 'elsie', T0); }
  assert.ok(elsie.wed === 'tobias' && tobias.wed === 'elsie' && (elsie.due || tobias.due));
  heed(s, tobias, 'part', 'elsie', T0); assert.ok(!elsie.wed && !tobias.wed && !elsie.due && !tobias.due);
  assert.ok(!mayCourt(elsie, agnes, T0), 'forty years apart');
});

test('a quarrel is one person\'s choice and keeps them apart until forgiven', () => {
  const s = newWorld(T0), { bruno, matteo } = s.people;
  heed(s, bruno, 'feud', 'matteo', T0); assert.ok(bruno.feuds.includes('matteo') && bruno.bonds.matteo <= -6 && !heartOf(s, bruno, T0).feud.includes('matteo'));
  heed(s, bruno, 'forgive', 'matteo', T0); assert.ok(!bruno.feuds.length && bruno.bonds.matteo > 0);
});

test('the village decides by voting, and can say no', () => {
  for (const yes of [true, false]) {
    const s = newWorld(T0), { rosalind } = s.people;
    propose(s, rosalind, 'elder', 'Clara', T0); assert.equal(s.matter.who, 'clara');
    for (const k of ['agnes', 'henrik', 'elsie']) s.matter.votes[k] = yes;
    run(s, T0, 4); assert.equal(s.elder, yes ? 'clara' : undefined); assert.equal(s.matter, null);
  }
  const s = newWorld(T0); propose(s, s.people.agnes, 'elder', 'Nobody', T0); assert.ok(!s.matter);
});

test('a mind can use every new freedom, and nonsense is refused', async () => {
  const s = newWorld(T0), p = s.people.elsie; let asked;
  const mind = out => ({ AI: { run: async (_m, r) => { asked = r; return { response: { thought: 't', job: 'explore', ...out } }; } } });
  let r = await reflect(mind({ afternoon: 'voyage', evening: 'company', heart: 'court', heart_who: 'Tobias', propose: 'custom', propose_words: 'Leave a lamp lit for the late', letter: 'Are you there?', who_i_am: 'A sailor.' }), s, T0, { day: 1, hour: 22, sky: 'sun' }, p);
  assert.deepEqual([r.plan.do, r.later, r.evening, r.heart, r.propose.kind, r.letter, r.creed, r.vote], ['explore', 'voyage', 'company', { do: 'court', who: 'tobias' }, 'custom', 'Are you there?', 'A sailor.', null]);
  r = await reflect(mind({ heart: 'marry', heart_who: 'Tobias', vote: 'yes' }), s, T0, { day: 1, hour: 22, sky: 'sun' }, p); assert.equal(r.heart, null); assert.equal(r.vote, null);
  assert.ok(!/lets nobody through and/.test(asked.messages[0].content));
  assert.equal(await compose(mind({ kind: 'poem', title: 'The Eye', text: 'x' }), s, T0, { day: 1, hour: 20, sky: 'sun' }, p, [{ kind: 'poem', title: 'the eye' }], []), null, 'no title twice');
});

test('the shelves suit the village until it has engines', () => {
  assert.ok(suits({ title: 'Bee', extract: 'Bees are winged insects that make honey.' }));
  for (const [t, x] of [['Deepwater Horizon oil spill', 'It began on 20 April 2010.'], ['Tide (band)', 'A rock band.']]) { assert.ok(!suits({ title: t, extract: x })); assert.ok(suits({ title: t, extract: x }, true)); }
});

test('a phone hears of letters, births, weddings and finds, once each, however much is said in between', () => {
  const s = newWorld(T0); note(s, T0 + 1, 'letter', 'Elsie left a letter under the great oak.'); note(s, T0 + 2, 'found', 'Elsie has found an island.'); note(s, T0 + 3, 'found', 'Elsie named it Red Isle: "x"');
  for (let i = 0; i < 300; i++) note(s, T0 + 9, 'talk', 'chatter');
  assert.deepEqual(s.alerts.map(a => a.kind), ['letter', 'found']);
  for (let i = 0; i < 30; i++) note(s, T0 + 10 + i, 'birth', 'b'); assert.equal(s.alerts.length, 20);
});

test('visitors see that a letter was left or answered, never its words', () => {
  for (const text of ['I left a letter for the Creator under the oak: "my secret\nand more"', 'In a dream a voice answered my letter: "my secret']) assert.ok(!/secret|more/.test(openly({ day: 1, text }).text));
  assert.equal(openly({ day: 1, text: 'Tobias said: "good morning"' }).text, 'Tobias said: "good morning"');
});

test('the words of a letter stay out of gossip, talk and works, and are remembered only alone at night', async () => {
  const s = newWorld(T0), p = s.people.elsie, c = { day: 1, hour: 20, sky: 'sun' }; let asked = '';
  const env = { AI: { run: async (_m, r) => { asked = JSON.stringify(r); return { response: {} }; } } };
  p.mem.push({ day: 1, weight: 3, text: 'I left a letter for the Creator under the oak: "I pity Tobias"' }, { day: 1, weight: 5, text: 'In a dream a voice answered my letter: "Pity Tobias less"' }); p.news = null;
  for (let i = 0; i < 40; i++) assert.ok(!/pity/i.test(gossip(p, s.people.clara, () => i / 60) || ''));
  const quiet = async f => { asked = ''; await f(); assert.ok(asked.includes('letter')); assert.ok(!/pity/i.test(asked)); };
  await quiet(() => speak(env, s, T0, c, p, s.people.clara, [], null)); await quiet(() => answer(env, s, T0, c, p, 'Ann', 'What did you write?')); await quiet(() => compose(env, s, T0, c, p, [], []));
  await reflect(env, s, T0, c, p); assert.ok(/I pity Tobias/.test(asked) && /Pity Tobias less/.test(asked));
});
