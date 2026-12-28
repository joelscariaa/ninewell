// Local stand-in for the AI, so the village can be run and tested without an account.
import { DAY_MS } from '../public/world.js';
import worker, { World as Real } from '../src/worker.js';
const LINES = ['The water was higher this morning.', 'Do you think the Creator hears us?', 'I tried something new with the clay today.', 'Someone new was walking by the oak.'];
const reply = out => ({ choices: [{ message: { content: JSON.stringify(out) } }], usage: { prompt_tokens: 700, completion_tokens: 80 } });
const AI = {
  async run(_model, req) {
    await new Promise(r => setTimeout(r, 300));
    const line = '[scripted] ' + LINES[Math.floor(Math.random() * LINES.length)];
    const has = k => k in req.response_format.json_schema.schema.properties;
    if (has('things')) return reply(Math.random() < 0.5
      ? { kind: 'painting', title: 'The sea at night', text: '[scripted] I painted the boat before the flood.', sky: 'night', land: 'sea', things: [{ what: 'moon', x: 75, y: 18, big: true }, { what: 'boat', x: 40, y: 62, big: true }, { what: 'star', x: 20, y: 12, big: false }] }
      : { kind: 'poem', title: 'River words', text: '[scripted] The river took the door,\nand left the key.' });
    if (has('learned')) return reply({ learned: '[scripted] The moon pulls the sea.', thought: 'So that is who moves it.', wonder: 'the moon', combine: [] });
    if (has('tale')) return reply({ name: 'Lantern Isle', tale: '[scripted] I stood there until the light went.' });
    if (has('title')) return reply({ title: 'The days we had', text: '[scripted] We built, we quarrelled, we buried and we danced.' });
    const who = n => /Open to you: .*/.exec(req.messages[1].content)?.[0].match(new RegExp(`${n}[^(]*\\(([^,)]+)`))?.[1], heart = ['marry', 'child', 'court'].find(who);
    const out = req.response_format.json_schema.schema.properties.say
      ? { say: line, feeling: 1, belief_change: 1, remember: line, action: /: follow me\nAnswer/.test(req.messages[1].content) ? 'follow' : /: go fishing\nAnswer/.test(req.messages[1].content) ? 'fish' : 'none' }
      : { thought: line, belief_change: 1, lasting_memory: line, goal: 'Make something nobody has seen', job: 'experiment', visit: '', purpose: 'make', question: 'Who watches the watchers?', wish_to_build: 'hall', calling: 'making songs', evening: Math.random() < 0.6 ? 'create' : 'read', wonder: 'tides', combine: ['wood', 'stone'], name_for_it: 'river-tooth', afternoon: Math.random() < 0.5 ? 'explore' : 'voyage', who_i_am: '[scripted] Somebody new.', heart: heart || 'none', heart_who: heart ? who(heart) : '', vote: 'yes', propose: 'feast', propose_words: '', letter: '[scripted] Are you lonely up there?' };
    return reply(out);
  },
};
export class World extends Real {
  constructor(ctx, env) {
    super(ctx, { ...env, AI, CREATOR_KEY: 'offline creator key' });
    // A new local village opens in the evening, when people gather and talk. LATE:1 opens it at nightfall with a past behind it.
    ctx.blockConcurrencyWhile(async () => { if (env.LATE && Date.now() - this.s.born < 5000) {
      const s = this.s, p = s.people; s.born -= DAY_MS * 6.6; for (const k of ['culture', 'pages', 'post']) this[k].born = s.born;
      s.inventions.push({ key: 'boat', name: 'boat', by: 'bruno', day: 3 }); s.elder = 'clara'; s.customs.push({ text: 'Leave a lamp lit for the late', by: 'agnes', day: 4 }); s.reach = { explore: 6, voyage: 7 };
      s.found.push({ key: 'redwood', side: 'voyage', by: 'elsie', day: 5, seen: 'an island where the red trees grow', name: '', tale: '' }); p.elsie.found = 'redwood';
      for (let i = 0; i < 9; i++) s.graves.push({ id: `old${i}`, name: `Old ${i}`, age: 70 + i, day: 2, words: 'The sea was kind.' });
      p.matteo.feuds.push('bruno'); p.tobias.page = 3; for (const o of Object.values(p)) o.reflected = 0;
    } });
    ctx.blockConcurrencyWhile(async () => { if (Date.now() - this.s.born < 5000) { this.culture.born = this.s.born -= DAY_MS / 2; if (env.BOOKS) { this.s.chest = true; this.s.sites.library.level = 1; this.s.inventions.push({ key: 'pot', name: 'pot', by: 'matteo', day: 1 }); Object.assign(this.s.people.agnes, { muse: 3 }); Object.assign(this.s.people.elsie, { muse: 3 }); Object.assign(this.s.people.isolde, { book: 3, wonder: 'tides' }); } } });
  }
}
export default worker;
