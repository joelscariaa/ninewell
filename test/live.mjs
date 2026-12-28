// Run beside `npm run dev:offline`: plays two visitors against the local village. Optional argument: port.
import assert from 'node:assert/strict';
import { posAt } from '../public/world.js';
const open = () => new Promise((ok, no) => {
  const ws = new WebSocket(`ws://localhost:${process.argv[2] || 8787}/ws`), got = [];
  ws.onmessage = e => got.push(JSON.parse(e.data)); ws.onopen = () => ok({ ws, got, send: m => ws.send(JSON.stringify(m)) }); ws.onerror = () => no(new Error('cannot connect'));
  ws.onclose = e => got.push({ t: 'closed', code: e.code });
});
const until = async (f, what, ms = 20000) => { for (const end = Date.now() + ms; Date.now() < end;) { const r = f(); if (r) return r; await new Promise(r => setTimeout(r, 50)); } throw new Error('timed out: ' + what); };

const watcher = await open(), me = await open(), other = await open(), rude = await open();
rude.send({ t: 'say', to: 'clara', text: 'hi' });
await until(() => rude.got.find(m => m.t === 'closed'), 'nobody speaks before entering');
me.send({ t: 'enter', name: 'Clara' });
await until(() => me.got.find(m => m.t === 'denied'), 'villager names are taken');
me.send({ t: 'enter', name: ' Joel  Scaria ' });
await until(() => me.got.find(m => m.t === 'denied' && /taken/.test(m.why)), 'the Creator\'s name needs the key');
me.send({ t: 'enter', name: ' Offline Creator Key ' }); other.send({ t: 'enter', name: 'Zoë' });
await until(() => me.got.find(m => m.t === 'welcome') && other.got.find(m => m.t === 'welcome'), 'both enter with only a name');
const state = () => watcher.got.findLast(m => m.t === 'state');
await until(() => state()?.players.length === 2, 'both visitors are visible');
const name = state().players.map(p => p.name).find(n => n !== 'Zoë');
assert.equal(name, 'Joel Scaria');
assert.equal(me.got.find(m => m.t === 'welcome').creator, true); assert.ok(!other.got.find(m => m.t === 'welcome').creator);
assert.ok(!/"creator"|creator key/i.test(JSON.stringify([watcher.got, other.got.filter(m => m.t !== 'welcome')])), 'nobody is told who the Creator is, or the key');
for (const m of [{ t: 'reveal' }, { t: 'give', kind: 'food', to: 'clara' }]) { const n = other.got.length; other.send(m); await until(() => other.got.slice(n).find(q => q.t === 'silent' && /Only the Creator/.test(q.why)), `${m.t} is refused`); }

const talkTo = async (who, id, text) => {
  const q = state().people.find(q => q.id === id), [x, y] = posAt(q, Date.now()), from = watcher.got.length;
  who.send({ t: 'move', x: Math.round(x), y: Math.round(y) }); who.send({ t: 'say', to: id, text });
  return until(() => watcher.got.slice(from).find(m => m.t === 'log' && m.e.kind === 'talk' && m.e.who === id && [name, 'Zoë'].includes(m.e.to)), `${id} answers`);
};
const [a, b] = state().people;
const both = await Promise.all([talkTo(me, a.id, 'How are you?'), talkTo(other, b.id, 'What do you want most?')]);
assert.deepEqual(both.map(m => m.e.to), [name, 'Zoë'], 'each visitor gets their own answer');
me.send({ t: 'reveal' });
await until(() => state().people.some(q => q.faces.includes('joel scaria')), 'they know my face');
await until(() => watcher.got.some(m => m.t === 'log' && m.e.kind === 'talk' && m.e.who === a.id && m.e.at > watcher.got.find(x => x.t === 'log' && /revealed/.test(x.e.text)).e.at), 'they react to the reveal');
const act = id => state().people.find(q => q.id === id);
me.send({ t: 'move', x: Math.round(act(b.id).x), y: Math.round(act(b.id).y) }); me.send({ t: 'give', kind: 'water', to: b.id });
await until(() => act(b.id).thirst < 5 && watcher.got.some(m => m.t === 'log' && /gave/.test(m.e.text)), 'water is given');
await new Promise(r => setTimeout(r, 1500));
await talkTo(other, b.id, 'follow me');
other.send({ t: 'move', x: 24, y: 20 });
await until(() => act(b.id).act === 'follow' && Math.hypot(act(b.id).x - 24, act(b.id).y - 20) < 4, 'they follow');
other.send({ t: 'sky', kind: 'snow' });
const before = watcher.got.length;
await until(() => state().sky === 'snow', 'it snows');
assert.ok(!watcher.got.slice(before - 3).some(m => m.t === 'log' && /snow/.test(m.e.text) && /joel|zoë/i.test(JSON.stringify(m.e))), 'the snow has no name on it');
me.send({ t: 'sky', kind: 'sun' });
await until(() => me.got.find(m => m.t === 'silent' && /only just turned/.test(m.why)), 'the sky rests between changes');
me.send({ t: 'move', x: 40, y: 20 }); await until(() => state().players.some(q => q.name === name && q.x === 40), 'the Creator steps away'); // out of the way, or the villager would wait for the Creator too
await talkTo(other, b.id, 'go fishing');
const [bx, by] = [act(b.id).x, act(b.id).y];
await new Promise(r => setTimeout(r, 12000));
assert.ok(act(b.id).talking && !act(b.id).path && act(b.id).x === bx && act(b.id).y === by, 'they stay for as long as somebody is speaking with them');
other.send({ t: 'move', x: 40, y: 20 });
await until(() => act(b.id).act === 'fish', 'they go and fish when asked');
const line = await until(() => watcher.got.find(m => m.t === 'log' && m.e.kind === 'talk' && state().people.some(p => p.id === m.e.to)), 'the villagers gossip afterwards', 50000);
me.ws.close();
await until(() => state().players.length === 1, 'a visitor leaves');
console.log('live check passed;', line.e.who, 'gossiped to', line.e.to); process.exit(0);
