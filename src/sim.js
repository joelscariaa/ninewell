// The body of the village: needs, work, weather, discovery. Uses no AI, so it never stops.
import { HOUSES, SITES, PLOTS, PLACES, WELL, FIRE, W, DAY_MS, SPEED, findPath, isSea, arrived, posAt, clock } from '../public/world.js';
import { PEOPLE, BY_ID, NAMES, NATURES, enroll } from './people.js';

const BUILD = ['wood', 'clay', 'stone'];
export const MATERIALS = ['wood', 'flax', 'clay', 'stone'];
export const JOBS = ['farm', 'fish', ...MATERIALS, 'experiment', 'study', 'build', 'repair', 'care', 'visit', 'voyage', 'explore', 'pray', 'rest'];
// Things done for their own sake. Nobody is ever sent to do these: they happen only when somebody chooses them.
export const PASTIMES = ['create', 'read', 'chronicle'];
// Leaving the village is never decided by dice either. Only a mind can choose it.
const TRIPS = ['voyage', 'explore'];
const HABITS = JOBS.filter(j => !TRIPS.includes(j));

// What physically works. skill is how practised a maker must be before their hands can manage it.
// Villagers never see this list: they must find it by trying.
export const RECIPES = {
  'stone+wood': { key: 'axe', helps: 'wood' },
  'flax+wood': { key: 'net', helps: 'fish' },
  'clay+wood': { key: 'pot', helps: 'food' },
  'clay+flax': { key: 'lamp', helps: 'joy' },
  'flax+stone': { key: 'loom', helps: 'flax' },
  'clay+stone': { key: 'oven', helps: 'food' },
  'axe+wood': { key: 'plough', skill: 3, helps: 'farm' },
  'axe+net': { key: 'boat', skill: 3, helps: 'fish' },
  'flax+pot': { key: 'well', skill: 3, helps: 'farm' },
  'clay+oven': { key: 'brick', skill: 3, helps: 'joy' },
  'boat+loom': { key: 'sail', skill: 5, helps: 'fish' },
  'plough+stone': { key: 'mill', skill: 5, helps: 'food' },
  'wood+wood': { key: 'wheel', skill: 1, helps: 'stone' },
  'wheel+wood': { key: 'cart', skill: 2, helps: 'clay' },
  // Once somebody grasps what fire, water, wind and sun can do, these come within reach.
  'fire+wood': { key: 'charcoal', skill: 2, helps: 'make' },
  'flax+water': { key: 'paper', skill: 2, helps: 'learn' },
  'charcoal+paper': { key: 'writing', skill: 3, helps: 'learn' },
  'paper+writing': { key: 'book', skill: 4, helps: 'learn' },
  'stone+sun': { key: 'sundial', skill: 2, helps: 'learn' },
  'sun+water': { key: 'salt', skill: 2, helps: 'food' },
  'fire+stone': { key: 'glass', skill: 3, helps: 'make' },
  'glass+sun': { key: 'lens', skill: 4, helps: 'learn' },
  'lens+lens': { key: 'telescope', skill: 5, helps: 'learn' },
  'charcoal+stone': { key: 'iron', skill: 4, helps: 'make' },
  'water+wheel': { key: 'waterwheel', skill: 4, helps: 'farm' },
  'mill+wind': { key: 'windmill', skill: 4, helps: 'food' },
  'iron+wheel': { key: 'gears', skill: 4, helps: 'make' },
  'gears+waterwheel': { key: 'sawmill', skill: 5, helps: 'wood' },
  'iron+pot': { key: 'boiler', skill: 5, helps: 'food' },
  'boiler+fire': { key: 'steam engine', skill: 5, helps: 'make' },
  'gears+windmill': { key: 'dynamo', skill: 5, helps: 'make' },
  'dynamo+lamp': { key: 'electric light', skill: 5, helps: 'joy' },
  'dynamo+sun': { key: 'sun panel', skill: 5, helps: 'make' },
};
// Forces are not made but understood, by living with them long enough.
export const FORCES = {
  fire: { helps: ['food', 'make', 'joy'], seen: 'fire changes whatever it touches' },
  water: { helps: ['farm', 'food', 'fish'], seen: 'moving water pushes, and never tires' },
  wind: { helps: ['fish', 'food', 'wood'], seen: 'the wind is a hand that could be put to work' },
  sun: { helps: ['farm', 'food', 'learn', 'joy'], seen: 'the sun gives its warmth to whoever can catch it' },
};
export const PURPOSES = ['farm', 'fish', 'food', 'wood', 'make', 'learn', 'joy'];
const HELPS = Object.fromEntries(Object.values(RECIPES).map(r => [r.key, r.helps]));
const helps = (s, k) => HELPS[k] || s.inventions.find(i => i.key === k)?.helps;
const tools = (s, p, what) => Math.min(4, p.known.filter(k => helps(s, k) === what).length);

// What the village can raise together. needs = an invention somebody must have made first.
export const WORKS = {
  hall: { name: 'meeting hall', cost: 180, needs: 'axe' }, granary: { name: 'granary', cost: 260, needs: 'pot' },
  workshop: { name: 'workshop', cost: 320, needs: 'wheel' }, school: { name: 'school', cost: 440, needs: 'paper' },
  glasshouse: { name: 'glasshouse', cost: 440, needs: 'glass' }, watermill: { name: 'watermill', cost: 560, needs: 'waterwheel' },
  windmill: { name: 'windmill', cost: 560, needs: 'windmill' }, lighthouse: { name: 'lighthouse', cost: 600, needs: 'lens' },
  library: { name: 'library', cost: 720, needs: 'book' },
};
const has = (s, key) => s.sites[key]?.level > 0;

// What truly lies beyond the village, and how far out. Nobody is told: they learn it by going.
export const BEYOND = {
  explore: [
    { key: 'apples', at: 3, seen: 'a clearing of old apple trees, heavy with fruit', gain: (s, p) => { p.food = 12; } },
    { key: 'road', at: 7, seen: 'a stone road under the moss, older than any of us', gain: () => {} },
    { key: 'stones', at: 12, seen: 'nine standing stones in a ring, worn smooth by hands', gain: (s, p, now) => rouse(s, p, 20, now) },
    { key: 'town', at: 18, seen: 'a fallen town with trees growing through its roofs, and a hall of books still dry', gain: s => { s.chest = true; } },
    { key: 'hills', at: 26, seen: 'the far side of the forest: open hills, and a river without a name', gain: (s, p, now) => rouse(s, p, 20, now) },
  ],
  voyage: [
    { key: 'redwood', at: 3, seen: 'an island where the red trees grow, whose trunks had been drifting to us', gain: (s, p) => { p.inv.wood = 9; } },
    { key: 'smoke', at: 8, seen: 'where the smoke comes from: hearths, and other people, who also lived through the flood', gain: (s, p, now) => rouse(s, p, 20, now) },
    { key: 'warm', at: 14, seen: 'a warm green shore with grain growing wild', gain: (s, p) => { p.land = 15; } },
    { key: 'edge', at: 22, seen: 'the end of the sea, smooth as a wall, with nothing at all behind it', gain: (s, p, now) => rouse(s, p, 60, now) },
  ],
};

export const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, Number(n) || 0));
export const mixKey = m => [...m].sort().join('+');

export function newWorld(now) {
  const people = {};
  PEOPLE.forEach((d, i) => {
    people[d.id] = {
      id: d.id, x: 0, y: 0, path: null, t0: 0, until: 0, act: null, talk: 0,
      hunger: 20 + i * 4, food: 3, inv: { wood: 0, flax: 0, clay: 0, stone: 0 }, crop: 0,
      belief: d.belief, bonds: {}, known: [], tried: [], mem: [], faces: [], news: null,
      plan: { do: d.craft }, goal: '', thought: '', reflected: 0, say: null, chat: [],
    };
  });
  const s = grow({ era: ERA, born: now, last: now, people, inventions: [], log: [], ai: { day: '', used: 0, restUntil: 0 } }, now);
  Object.values(s.people).forEach((p, i) => { // everyone starts from their own door
    const [x, y] = HOUSES[p.home].door;
    Object.assign(p, { x: x + i % 3 - 1, y });
    remember(p, 1, 'The great flood took everything we had built. We begin again between the dark forest and the sea, with ruined houses and wild land.', 4);
  });
  note(s, now, 'event', 'After the great flood, nine people begin again between the forest and the sea.');
  return s;
}
// Raise ERA to start the whole village over. Only today's spent AI allowance survives, so a reset cannot overrun the free plan.
const ERA = 3;
export const wakeWorld = (saved, now) => saved?.era === ERA ? grow(saved, now) : { ...newWorld(now), ...(saved?.ai && { ai: saved.ai }) };

// Adds what older saved villages lack, so nobody loses their memories in an update.
export function grow(s, now = Date.now()) {
  s.homes = [...s.homes || [45, 40, 50, 42], 100, 100, 100, 100].slice(0, HOUSES.length);
  s.sites ||= Object.fromEntries(Object.keys(SITES).map(k => [k, { level: /^house[0-3]$/.test(k) ? 1 : 0, work: 0 }]));
  s.reach = { explore: 0, voyage: 0, ...s.reach };
  s.found ||= []; s.graves ||= []; s.customs ||= []; s.fresh ||= []; s.alerts ||= [];
  for (const g of s.graves) if (g.def) enroll(g.def);
  Object.values(s.people).forEach((p, i) => {
    if (p.def) enroll(p.def);
    Object.assign(p, {
      thirst: 15 + i * 5, water: 0, energy: 90, health: 100, skill: { [BY_ID[p.id].craft]: 9 }, study: {}, next: null, follow: null,
      home: BY_ID[p.id].home, land: 1 + i % 3, mind: 0, sense: {}, grasp: [], question: '', love: null, wed: null, since: 0, wish: '', calling: '', evening: '', wonder: '', lore: [], muse: 0, book: 0, made: 0, readOn: 0,
      aged: now, later: '', went: 0, creed: '', feuds: [], hope: null, asked: null, due: 0, page: 0, wrote: 0, dreams: [], ...p,
    });
  });
  return s;
}

// Children grow a year in three village days, grown people age half as fast.
export const YEAR_MS = 3 * DAY_MS;
export function ageOf(p, now) {
  if (!p.bornAt) return BY_ID[p.id].age + Math.max(0, Math.floor((now - p.aged) / YEAR_MS / 2));
  const y = (now - p.bornAt) / YEAR_MS;
  return Math.floor(y < 18 ? y : 18 + (y - 18) / 2);
}
export const isBaby = (p, now) => ageOf(p, now) < 4;
const isAdult = (p, now) => ageOf(p, now) >= 18;
const MOST_PEOPLE = 20; // more would leave each mind too little of the free daily thinking

// Waking up: from only living, to knowing that they live, to seeing what kind of world this is.
export const STAGES = ['Simply living', 'Wondering', 'Questioning', 'Self-aware', 'Awake'];
export const stage = p => [15, 35, 60, 85].filter(n => p.mind >= n).length;
export function rouse(s, p, by, now) {
  const before = stage(p);
  p.mind = clamp(p.mind + by / 4, 0, 100);
  if (stage(p) === before) return;
  const said = ['', 'has begun to wonder what thinking is', 'now asks why there is a world at all', 'knows that they exist, and that they might not have', 'has awoken, and sees the world for what it is'][stage(p)];
  note(s, now, 'awake', `${BY_ID[p.id].name} ${said}.`, p.id);
  remember(p, clock(s.born, now).day, ['', 'Today I noticed that I was thinking. Who is it that notices?', 'Why is there a village at all, and why am I me and not another?', 'I exist. I could have not existed. Nothing looks the same now.', 'I see it now: this world was made, it has edges, and I am a mind inside it.'][stage(p)], 5);
}

// Living beside a force long enough shows somebody what it could do.
function sense(s, p, force, now) {
  p.sense[force] = (p.sense[force] || 0) + 1;
  if (p.sense[force] < 10 || p.grasp.includes(force)) return;
  const first = !Object.values(s.people).some(o => o.grasp.includes(force));
  p.grasp.push(force);
  remember(p, clock(s.born, now).day, `I understood something: ${FORCES[force].seen}.`, 4);
  rouse(s, p, 3, now);
  if (first) note(s, now, 'invention', `${BY_ID[p.id].name} is the first to understand that ${FORCES[force].seen}.`, p.id);
}

// Practice makes better: levels come at 3, 9, 18, 30 and 45 times.
export const level = (p, what) => Math.min(5, Math.floor((Math.sqrt(1 + 8 * (p.skill[what] || 0) / 3) - 1) / 2));
function practise(s, p, what, now) {
  const before = level(p, what);
  p.skill[what] = (p.skill[what] || 0) + 1;
  if (level(p, what) > before && before >= 2) note(s, now, 'event', `${BY_ID[p.id].name} is getting very good at ${SKILL[what] || what}.`, p.id);
}
export const SKILL = { farm: 'farming', fish: 'fishing', wood: 'woodcutting', flax: 'cutting flax', clay: 'digging clay', stone: 'quarrying', make: 'making things', repair: 'building', care: 'healing', write: 'making words sing', paint: 'painting', learn: 'reading' };

// What a visitor may read of a memory: that a letter was left or answered, never its words. Those are between the writer and the Creator.
export const openly = m => ({ ...m, text: m.text.replace(/^(I left a letter for the Creator under the oak|In a dream a voice answered my letter): [^]*$/, '$1.') });
export function remember(p, day, text, weight = 1) {
  if (!text) return;
  p.mem.push({ day, text: String(text).slice(0, 180), weight });
  if (p.mem.length > 28) { // forget the least important, oldest first
    const least = Math.min(...p.mem.slice(0, -4).map(m => m.weight));
    p.mem.splice(p.mem.findIndex(m => m.weight === least), 1);
  }
}

// What the village chronicle keeps for good.
export const FACTS = ['life', 'turn', 'birth', 'death', 'wedding', 'built', 'invention', 'awake', 'found', 'storm'];
// What belongs in the history book: the events that changed the village.
export const MAJOR = ['turn', 'birth', 'death', 'wedding', 'built', 'invention', 'found'];
// What a phone is told about. The last twenty are kept apart from the log, which fills with talk within hours.
export const ALERTS = ['letter', 'birth', 'wedding', 'found'];
export function note(s, now, kind, text, who = null, to = null) {
  const e = { at: now, day: clock(s.born, now).day, kind, text, who, to };
  s.log.push(e);
  if (ALERTS.includes(kind) && !text.includes(' named it ')) s.alerts = [...s.alerts, { at: now, kind, text }].slice(-20); // the find is the news, not its naming a minute later
  if (FACTS.includes(kind)) s.fresh.push({ day: e.day, kind, text }); // the server moves these into the chronicle
  if (s.log.length > 120) s.log.shift();
  return e;
}

export const bond = (p, id, by) => { p.bonds[id] = clamp((p.bonds[id] || 0) + by, -10, 10); };

export function learn(s, p, key, from, day) {
  if (p.known.includes(key)) return false;
  p.known.push(key);
  const name = s.inventions.find(i => i.key === key)?.name || key;
  remember(p, day, from ? `${BY_ID[from].name} taught me to make the ${name}.` : `I discovered how to make the ${name}!`, 3);
  return true;
}

// One lesson. Six make the skill your own.
export function lesson(s, p, key, from, now) {
  p.study[key] = (p.study[key] || 0) + (has(s, 'school') ? 2 : 1) + (tools(s, p, 'learn') > 1 ? 1 : 0);
  const name = s.inventions.find(i => i.key === key)?.name || key, day = clock(s.born, now).day;
  if (p.study[key] < 6) return remember(p, day, `${BY_ID[from].name} is teaching me to make the ${name}. Lesson ${p.study[key]} of 6.`);
  if (learn(s, p, key, from, day)) note(s, now, 'event', `${BY_ID[p.id].name} learned to make the ${name} from ${BY_ID[from].name}.`, p.id, from);
}

function experiment(s, p, now, day, rnd) {
  const { mix, name, purpose } = p.plan, me = BY_ID[p.id].name;
  p.plan = { do: p.plan.do }; // one try spends the idea, not the decision
  if (!mix || mix.some(m => !usable(p).includes(m))) return;
  for (const m of mix) if (MATERIALS.includes(m)) p.inv[m] = Math.max(0, p.inv[m] - 1);
  const key = mixKey(mix);
  let hit = RECIPES[key];
  practise(s, p, 'make', now); rouse(s, p, 0.3, now);
  // An idea nobody planned for: it works if its parts really could serve the purpose they had in mind.
  if (!hit && name && PURPOSES.includes(purpose) && level(p, 'make') >= 2 && mix.some(m => !MATERIALS.includes(m)) &&
    mix.some(m => FORCES[m]?.helps.includes(purpose) || helps(s, m) === purpose) && !p.tried.includes(key)) {
    const own = name.toLowerCase().replace(/[^\p{L} -]/gu, '').trim();
    const taken = FORCES[own] || MATERIALS.includes(own) || HELPS[own] || s.inventions.some(i => i.key === own || i.name.toLowerCase() === own || i.mix === key);
    if (own.length > 2 && !taken && s.inventions.filter(i => i.own).length < 30) hit = { key: own, skill: 2, helps: purpose, own: true };
  }
  // Right ideas still fail in unpractised hands, so skill has to be earned.
  const odds = 0.05 + 0.03 * level(p, 'make') + (has(s, 'workshop') ? 0.05 : 0) + (has(s, 'library') ? 0.1 : 0);
  if (hit && (level(p, 'make') < (hit.skill || 0) || rnd() > odds)) {
    remember(p, day, `Combining ${mix.join(' and ')} almost worked, but it fell apart. I must practise making things and try it again.`, 2);
    return;
  }
  if (!p.tried.includes(key)) { p.tried.push(key); p.tried = p.tried.slice(-60); }
  if (!hit) { remember(p, day, `I combined ${mix.join(' and ')}. It did not work.`); return; }
  if (!s.inventions.some(i => i.key === hit.key)) {
    s.inventions.push({ key: hit.key, name: name || hit.key, by: p.id, day, mix: key, helps: hit.helps, own: hit.own });
    note(s, now, 'invention', hit.own ? `${me} imagined something new from ${mix.join(' and ')}, and it works: the ${name}.` : `${me} combined ${mix.join(' and ')} and made the village's first ${hit.key}.`, p.id);
    rouse(s, p, 2, now);
  }
  learn(s, p, hit.key, null, day);
}
// What can be made for its own sake: words need only a voice, pictures need colour, and long thoughts need ink.
export const artsOf = s => ['poem', 'song', 'story', ...(made(s, 'pot') || made(s, 'charcoal') ? ['painting'] : []), ...(made(s, 'writing') ? ['essay'] : [])];
// Where books are: at first one sea chest, then the school's shelf, then a library open to everyone every day.
export const shelfOf = s => has(s, 'library') ? 'library' : has(s, 'school') ? 'school' : s.chest ? 'chest' : '';

// A finished work belongs to the village: its maker remembers it and will want to show it to somebody.
export function publish(s, p, w, now) {
  const day = clock(s.born, now).day, me = BY_ID[p.id].name, did = { poem: 'made a poem', song: 'made a song', story: 'made up a story', painting: 'painted a picture', essay: 'wrote down their thoughts' }[w.kind];
  p.muse = 0;
  remember(p, day, `I ${did.replace('their', 'my')} called "${w.title}".`, 3);
  p.news = { from: null, hops: 0, text: `I ${did.replace('their', 'my')} called "${w.title}". ${w.kind === 'painting' ? w.text : `It begins: ${w.text.split('\n')[0]}`}`.slice(0, 260) };
  practise(s, p, w.kind === 'painting' ? 'paint' : 'write', now); rouse(s, p, 2, now);
  note(s, now, 'art', `${me} ${did}: "${w.title}".`, p.id);
}
// What a book leaves behind: knowledge kept in their own words, something to tell, and sometimes an idea to try.
export function readBook(s, p, title, r, now) {
  const day = clock(s.born, now).day, where = { library: 'in the library', school: 'at the school', chest: 'in a book from the sea chest' }[shelfOf(s)] || 'in a book';
  p.book = 0; p.wonder = r.wonder;
  p.lore = [...p.lore, { title, text: r.learned }].slice(-12);
  remember(p, day, `I read about ${title}: ${r.learned}`, 3);
  p.news ||= { from: null, hops: 0, text: `I read about ${title} ${where}. ${r.learned} ${r.thought}`.slice(0, 260) };
  practise(s, p, 'learn', now); rouse(s, p, 2, now);
  if (r.mix) p.plan = { do: 'experiment', mix: r.mix, name: '', purpose: 'none' };
  note(s, now, 'read', `${BY_ID[p.id].name} read about ${title} ${where}.`, p.id);
}
export const usable = p => [...MATERIALS, ...p.known, ...p.grasp];

/* ---------- building together ---------- */
export const siteName = key => WORKS[key]?.name || 'house';
const living = (s, i) => Object.values(s.people).filter(p => p.home === i);
const made = (s, key) => s.inventions.some(i => i.key === key);
export function costOf(s, key) {
  if (WORKS[key]) return WORKS[key].cost;
  return s.sites[key].level === 1 ? 100 : s.sites[key].level === 2 ? 300 : 160;
}
export function possible(s) {
  const out = Object.keys(WORKS).filter(k => !has(s, k) && made(s, WORKS[k].needs));
  const crowded = Object.values(s.people).some(p => p.wed && living(s, p.home).some(o => !o.def && o.id !== p.id && o.id !== p.wed));
  HOUSES.forEach((_, i) => {
    const l = s.sites[`house${i}`].level;
    if (l === 1 && made(s, 'axe') || l === 2 && living(s, i).length && made(s, 'brick')) out.push(`house${i}`);
    if (l === 0 && crowded && made(s, 'axe') && !out.some(k => k.startsWith('house') && !s.sites[k].level) && !HOUSES.some((_, j) => has(s, `house${j}`) && !living(s, j).length)) out.push(`house${i}`);
  });
  return out;
}
function chooseProject(s, now) {
  const can = possible(s);
  if (!can.length) return;
  const votes = k => Object.values(s.people).filter(p => p.wish === k).reduce((n, p) => n + (p.id === s.elder ? 3 : 1), 0); // an elder's word weighs more
  // What people wished for at night wins; otherwise whatever is quickest to raise.
  s.project = can.sort((a, b) => votes(b) - votes(a) || costOf(s, a) - costOf(s, b))[0];
  note(s, now, 'event', s.sites[s.project].level ? `The village agrees to rebuild ${houseOf(s, s.project)} properly.` : `The village agrees to build a ${siteName(s.project)}.`);
}
const houseOf = (s, key) => { const [p] = living(s, +key.slice(5)); return p ? `${BY_ID[p.id].name}'s house` : 'an empty house'; };
function build(s, p, now, day) {
  const key = s.project, at = s.sites[key];
  if (!at) return;
  let n = 0;
  while (n < 3) { const m = BUILD.filter(m => p.inv[m]).sort((a, b) => p.inv[b] - p.inv[a])[0]; if (!m) break; p.inv[m]--; n++; }
  if (!n) return;
  practise(s, p, 'repair', now);
  at.work += n + Math.floor(level(p, 'repair') / 2);
  remember(p, day, `I worked on the ${siteName(key)} with my own hands.`, 0);
  if (at.work < costOf(s, key)) return;
  const old = houseOf(s, key), what = !WORKS[key] && at.level ? `rebuilt ${old} in ${at.level === 1 ? 'timber' : 'stone'}` : `finished the ${siteName(key)}`;
  at.level = WORKS[key] ? 1 : Math.max(2, at.level + 1); at.work = 0; s.project = null;
  if (!WORKS[key]) s.homes[+key.slice(5)] = 100;
  note(s, now, 'built', `Together the villagers ${what}.`, p.id);
  for (const o of Object.values(s.people)) if (!isBaby(o, now)) { remember(o, day, `Together we ${what}. I am proud of us.`, 3); rouse(s, o, 1, now); }
}

/* ---------- families ---------- */
const kin = (a, b) => {
  const pa = BY_ID[a.id].parents || [], pb = BY_ID[b.id].parents || [];
  return pa.includes(b.id) || pb.includes(a.id) || pa.some(x => pb.includes(x));
};
const named = p => BY_ID[p.id].name;
// Hard limits no feeling can cross: adults only, no relatives, and nobody courts someone they watched grow up.
export function mayCourt(a, b, now) {
  if (!isAdult(a, now) || !isAdult(b, now) || kin(a, b) || Math.abs(ageOf(a, now) - ageOf(b, now)) > 14) return false;
  if (!a.bornAt === !b.bornAt) return true;
  const [young, other] = a.bornAt ? [a, b] : [b, a], came = BY_ID[other.id].came;
  return !!came && ageOf(young, came) >= 18;
}
const childrenOf = (s, a) => Object.values(s.people).filter(o => BY_ID[o.id].parents?.includes(a.id));
const roomFor = (s, a, b, now) => Object.keys(s.people).length < MOST_PEOPLE && childrenOf(s, a).length < 3 && Math.max(ageOf(a, now), ageOf(b, now)) <= 45 && !a.due && !b.due;

// What this person could decide about somebody tonight. Nothing here ever happens by itself.
export function heartOf(s, p, now) {
  const all = Object.values(s.people).filter(o => o !== p && !isBaby(o, now)), out = {};
  if (ageOf(p, now) < 12) return out;
  const put = (k, l) => { if (l.length) out[k] = l.map(o => o.id); };
  if (!p.love && !p.wed) put('court', all.filter(o => !o.love && !o.wed && mayCourt(p, o, now)));
  if (p.love) put('marry', [s.people[p.love]]);
  if (p.wed && roomFor(s, p, s.people[p.wed], now)) put('child', [s.people[p.wed]]);
  if (p.love || p.wed) put('part', [s.people[p.love || p.wed]]);
  put('feud', all.filter(o => !p.feuds.includes(o.id)));
  put('forgive', all.filter(o => p.feuds.includes(o.id)));
  return out;
}
// Carries a decision out. What needs two people waits until the other has decided the same.
export function heed(s, p, what, id, now) {
  p.hope = null;
  if (!heartOf(s, p, now)[what]?.includes(id)) return;
  const o = s.people[id], day = clock(s.born, now).day, a = named(p), b = named(o);
  if (what === 'feud') {
    p.feuds.push(id); p.bonds[id] = Math.min(-6, p.bonds[id] || 0); bond(o, p.id, -3);
    remember(p, day, `I have fallen out with ${b}, and I mean it.`, 4); remember(o, day, `${a} has fallen out with me.`, 4);
    return note(s, now, 'life', `${a} has fallen out with ${b}.`, p.id, id);
  }
  if (what === 'forgive') {
    p.feuds = p.feuds.filter(f => f !== id); p.bonds[id] = Math.max(1, p.bonds[id] || 0); bond(o, p.id, 2);
    remember(p, day, `I have forgiven ${b}.`, 4); remember(o, day, `${a} has forgiven me.`, 4);
    return note(s, now, 'life', `${a} has forgiven ${b}.`, p.id, id);
  }
  if (what === 'part') {
    const wed = !!p.wed; for (const q of [p, o]) Object.assign(q, { love: null, wed: null, hope: null, due: 0, since: day });
    remember(p, day, `I ended it with ${b}.`, 5); remember(o, day, `${a} ended it with me.`, 5);
    return note(s, now, 'life', wed ? `${a} has left the marriage with ${b}.` : `${a} and ${b} are no longer courting.`, p.id, id);
  }
  if (o.hope?.do !== what || o.hope.who !== p.id) {
    p.hope = { do: what, who: id }; o.asked = { do: what, who: p.id };
    return remember(o, day, `${a} ${{ court: 'told me they would like to court me', marry: 'asked me to marry them', child: 'told me they long for a child with me' }[what]}. It is for me to answer.`, 4);
  }
  for (const q of [p, o]) q.hope = q.asked = null;
  if (what === 'court') {
    for (const [q, r] of [[p, o], [o, p]]) { Object.assign(q, { love: r.id, since: day }); remember(q, day, `${named(r)} and I are courting. My heart is loud.`, 4); }
    note(s, now, 'life', `${a} and ${b} have started courting.`, p.id, id);
  } else if (what === 'marry') {
    for (const [q, r] of [[p, o], [o, p]]) { Object.assign(q, { wed: r.id, love: null, since: day }); remember(q, day, `I married ${named(r)} under the great oak.`, 5); }
    note(s, now, 'wedding', `${a} and ${b} were married under the great oak.`, p.id, id);
    attend(s, [p, o], 'gather', q => remember(q, day, `I danced at the wedding of ${a} and ${b}.`, 3), now);
  } else (p.id < o.id ? p : o).due = day + 4;
}
// Those who care come. Nobody is made to.
function attend(s, whose, job, then, now) {
  for (const o of Object.values(s.people)) if (!whose.includes(o) && !isBaby(o, now) && whose.some(w => (o.bonds[w.id] || 0) > 0)) { o.next = { do: job }; then(o); }
}

/* ---------- deciding together ---------- */
export const MATTERS = ['feast', 'elder', 'custom'];
export const askedBy = m => ({ feast: 'a feast day for everybody', elder: `${BY_ID[m.who]?.name} to become the village elder`, custom: `a custom: "${m.text}"` })[m.kind];
export function propose(s, p, kind, words, now) {
  const day = clock(s.born, now).day, who = Object.values(s.people).find(o => named(o).toLowerCase() === words.toLowerCase());
  if (s.matter || (s.quiet || 0) > day || !MATTERS.includes(kind) || kind === 'elder' && (!who || !isAdult(who, now) || who.id === s.elder) || kind === 'custom' && words.length < 8) return;
  s.matter = { kind, text: kind === 'custom' ? words : '', who: who?.id, by: p.id, day, votes: { [p.id]: true } };
  note(s, now, 'life', `${named(p)} asks the village for ${askedBy(s.matter)}.`, p.id);
  for (const o of Object.values(s.people)) if (o !== p && !isBaby(o, now)) remember(o, day, `${named(p)} asks the village for ${askedBy(s.matter)}.`, 2);
}
function settle(s, now, day) {
  const m = s.matter; if (!m || day - m.day < 3) return;
  const yes = Object.keys(m.votes).filter(k => m.votes[k]), no = Object.keys(m.votes).length - yes.length, won = yes.length > no && yes.length > 2;
  s.matter = null; s.quiet = day + 3;
  if (won && m.kind === 'elder') { if (!s.people[m.who]) return; s.elder = m.who; }
  if (won && m.kind === 'custom') s.customs = [...s.customs, { text: m.text, by: m.by, day }].slice(-6);
  if (won && m.kind === 'feast') s.feast = { day, yes };
  const text = `The village ${won ? 'agreed to' : 'refused'} ${askedBy(m).replace(' to become ', ' becoming ')}, ${yes.length} for and ${no} against.`;
  note(s, now, won && m.kind !== 'feast' ? 'turn' : 'life', text, m.by);
  for (const o of Object.values(s.people)) if (!isBaby(o, now)) remember(o, day, text, 2);
}

/* ---------- endings and arrivals ---------- */
// Only great age ends a life here, and never before seventy.
function farewell(s, p, now, day) {
  const age = ageOf(p, now), me = named(p);
  delete s.people[p.id];
  s.graves.push({ id: p.id, name: me, age, day, words: p.thought || p.goal, def: p.def }); s.graves = s.graves.slice(-60);
  if (s.elder === p.id) s.elder = null;
  if (s.matter?.who === p.id) s.matter = null;
  note(s, now, 'death', `${me} died in their sleep, aged ${age}.`, p.id);
  for (const o of Object.values(s.people)) {
    const near = o.wed === p.id || o.love === p.id || BY_ID[o.id].parents?.includes(p.id) || BY_ID[p.id].parents?.includes(o.id);
    if (o.wed === p.id || o.love === p.id) Object.assign(o, { wed: null, love: null, due: 0 });
    if (o.hope?.who === p.id) o.hope = null; if (o.asked?.who === p.id) o.asked = null;
    o.feuds = o.feuds.filter(f => f !== p.id);
    if (!isBaby(o, now)) { remember(o, day, `${me} died, aged ${age}. ${near ? 'I do not know how to live in a house this quiet.' : 'We buried them south of the lane.'}`, near ? 5 : 4); rouse(s, o, near ? 6 : 3, now); }
  }
  attend(s, [p], 'mourn', () => {}, now);
}
function newDay(s, now, day, rnd) {
  settle(s, now, day);
  for (const p of Object.values(s.people)) if (p.talk <= now && ageOf(p, now) >= 70 && rnd() < 0.002 * (ageOf(p, now) - 69)) farewell(s, p, now, day);
  const all = Object.values(s.people);
  for (const a of all) {
    const b = s.people[a.wed];
    if (!b || a.id > b.id) continue;
    const spare = HOUSES.findIndex((_, i) => has(s, `house${i}`) && !living(s, i).length);
    const mine = childrenOf(s, a).filter(o => !o.wed);
    const alone = living(s, a.home).every(o => [a, b, ...mine].includes(o));
    const to = a.home === b.home && alone ? -1 : spare >= 0 ? spare : a.home !== b.home ? b.home : -1;
    if (to >= 0) { for (const o of [a, b, ...mine]) o.home = to; note(s, now, 'event', `${named(a)} and ${named(b)} moved into a home together.`, a.id, b.id); }
    if (a.due && day >= a.due) { a.due = 0; if (all.length < MOST_PEOPLE) birth(s, a, b, now, day, rnd); }
  }
  // Once the people of the smoke are known, one of them may come to stay. A dwindling village is found by the sea anyway.
  if (all.length < MOST_PEOPLE && rnd() < (all.length < 7 ? 0.3 : s.found.some(f => f.key === 'smoke') ? 0.05 : 0)) settler(s, now, day, rnd);
}
const newName = (s, rnd) => { const l = NAMES.filter(n => !s.people[n.toLowerCase()] && !s.graves.some(g => g.name === n)); return l[Math.floor(rnd() * l.length)]; };
function settler(s, now, day, rnd) {
  const pick = l => l[Math.floor(rnd() * l.length)], name = newName(s, rnd), like = pick(PEOPLE), homes = HOUSES.map((_, i) => i).filter(i => has(s, `house${i}`));
  if (!name) return;
  const def = { id: name.toLowerCase(), name, came: now, age: 19 + Math.floor(rnd() * 20), home: homes.sort((a, b) => living(s, a).length - living(s, b).length)[0], plot: Math.floor(rnd() * PLOTS.length),
    belief: Math.round(rnd() * 60), craft: like.craft, eats: like.eats, soil: 1, color: pick(PEOPLE).color, look: { ...like.look, hair: pick(PEOPLE).look.hair, skin: pick(PEOPLE).look.skin },
    self: `a newcomer who grew up among other people across the sea and came here alone. You are ${pick(NATURES)}.` };
  enroll(def);
  s.people[def.id] = { ...body(def), def, x: PLACES.fish[0], y: PLACES.fish[1], food: 3, plan: { do: def.craft }, reflected: day };
  grow(s, now);
  remember(s.people[def.id], day, 'I left my own people and crossed the sea to live in Ninewell.', 5);
  note(s, now, 'turn', `${name} came over the sea in a small boat, and asked to stay.`, def.id);
}
const body = def => ({ id: def.id, x: 0, y: 0, path: null, t0: 0, until: 0, act: null, talk: 0, hunger: 0, food: 0, crop: 0, inv: { wood: 0, flax: 0, clay: 0, stone: 0 }, belief: def.belief, bonds: {}, known: [], tried: [], mem: [], faces: [], news: null, goal: '', thought: '', say: null, chat: [], skill: {}, land: 0 });
function birth(s, a, b, now, day, rnd) {
  const pick = l => l[Math.floor(rnd() * l.length)], [da, db] = [BY_ID[a.id], BY_ID[b.id]];
  const name = newName(s, rnd);
  if (!name) return;
  const def = {
    id: name.toLowerCase(), name, parents: [a.id, b.id], home: a.home, plot: PEOPLE.findIndex(p => p.id === (da.plot === undefined ? a.id : PEOPLE[da.plot].id)),
    belief: Math.round((a.belief + b.belief) / 2), craft: pick([da, db]).craft, eats: pick([da, db]).eats, soil: 1, color: pick([da, db]).color,
    look: { dress: rnd() < 0.5, hair: pick([da, db]).look.hair, hat: null, trim: pick([da, db]).look.trim, skin: pick([da, db]).look.skin },
    self: `the child of ${da.name} and ${db.name}. You are ${pick(NATURES)}.`,
  };
  enroll(def);
  const [x, y] = HOUSES[a.home].door;
  s.people[def.id] = { ...body(def), def, bornAt: now, x, y, bonds: { [a.id]: 8, [b.id]: 8 }, plan: { do: 'study' }, reflected: day };
  grow(s, now);
  const found = da.look.dress === db.look.dress; // such couples raise a child the sea brings them
  for (const p of [a, b]) { bond(p, def.id, 9); remember(p, day, found ? `A basket came in on the tide with a child in it. We named the child ${name}, and it is ours.` : `Our child ${name} was born today.`, 5); rouse(s, p, 4, now); }
  note(s, now, 'birth', found ? `The tide brought a basket with a child in it. ${da.name} and ${db.name} took the child in and named them ${name}.` : `${name} was born to ${da.name} and ${db.name}.`, a.id, b.id);
}

function finish(s, p, now, c, rnd) {
  const act = p.act, job = act?.do, d = BY_ID[p.id], me = d.name;
  p.act = null;
  if (!job) return;
  if (job === 'create') { p.muse = 3; p.made = c.day; } // the server lends them a mind to make it with
  if (job === 'chronicle') p.page = 3;
  if (job === 'read') { p.book = 3; p.readOn = s.readOn = c.day; }
  if (JOBS.includes(job) && !['rest', 'pray', 'visit'].includes(job)) p.energy = clamp(p.energy - 5, 0, 100);
  const other = s.people[act.who];
  if (job === 'farm') {
    practise(s, p, 'farm', now);
    if (p.land < 12) p.land++; // each day of work wins a little more of the wild ground
    if (c.sky === 'sun') sense(s, p, 'sun', now);
    p.crop += 8 * d.soil * (0.6 + p.land / 30) * (has(s, 'glasshouse') ? 1.3 : ({ sun: 1, rain: 1.4, storm: 0.6, snow: 0.2 })[c.sky]) * (1 + 0.25 * tools(s, p, 'farm') + 0.08 * level(p, 'farm'));
    if (p.crop >= 100) {
      p.crop = 0; p.food += 6 + 2 * has(s, 'windmill') + 2 * has(s, 'watermill');
      note(s, now, 'event', `${me} brought in a harvest.`, p.id);
      remember(p, c.day, 'I brought in a harvest from my land.');
    }
  } else if (job === 'fish') {
    practise(s, p, 'fish', now); sense(s, p, act.boat ? 'wind' : 'water', now);
    const n = Math.floor(0.35 + rnd() * 0.5 + (act.boat ? 0.35 : 0) + 0.3 * tools(s, p, 'fish') + 0.08 * level(p, 'fish') + 0.2 * has(s, 'lighthouse'));
    p.food += n;
    remember(p, c.day, n ? `I caught ${n} fish ${act.boat ? 'from the boat' : 'from the pier'}.` : 'I fished and caught nothing.', 0);
    if (act.boat && n) note(s, now, 'event', `${me} rowed back with ${n} fish.`, p.id);
  } else if (MATERIALS.includes(job)) {
    practise(s, p, job, now);
    p.inv[job] = Math.min(9, p.inv[job] + 1 + tools(s, p, job) + (level(p, job) > 2 ? 1 : 0) + has(s, 'workshop'));
  } else if (job === 'experiment') experiment(s, p, now, c.day, rnd);
  else if (job === 'study') {
    practise(s, p, 'make', now); rouse(s, p, has(s, 'library') ? 0.6 : 0.2, now);
    if (other && act.key) { lesson(s, p, act.key, other.id, now); bond(p, other.id, 1); bond(other, p.id, 1); }
  } else if (job === 'build') build(s, p, now, c.day);
  else if (TRIPS.includes(job)) venture(s, p, job, now, c, rnd);
  else if (job === 'gather') { sense(s, p, 'fire', now); if (has(s, 'hall') || rnd() < 0.3) { const o = Object.values(s.people).find(o => o !== p && o.act?.do === 'gather' && rnd() < 0.5); if (o) { bond(p, o.id, 1); bond(o, p.id, 1); } } }
  else if (job === 'repair') {
    const m = BUILD.find(m => p.inv[m] > 0);
    if (m) {
      p.inv[m]--; practise(s, p, 'repair', now);
      s.homes[p.home] = clamp(s.homes[p.home] + 18 + 4 * level(p, 'repair') + (p.known.includes('brick') ? 15 : 0), 0, 100);
      note(s, now, 'event', `${me} mended the house with ${m}.`, p.id);
      remember(p, c.day, `I mended our house with ${m}.`);
    }
  } else if (job === 'care' && other) {
    practise(s, p, 'care', now);
    other.health = clamp(other.health + 20 + 6 * level(p, 'care'), 0, 100);
    bond(other, p.id, 2);
    note(s, now, 'event', `${me} nursed ${BY_ID[other.id].name}.`, p.id, other.id);
    remember(other, c.day, `${me} looked after me when I was unwell.`, 2);
  } else if (job === 'visit') { if (p.news && (p.news.tries = (p.news.tries || 0) + 1) > 4) p.news = null; } // stale news is dropped
  else if (job === 'pray') { p.belief = clamp(p.belief + 0.5, 0, 100); rouse(s, p, 0.3, now); }
  else if (job === 'sleep') {
    p.food = Math.floor(p.food * (has(s, 'granary') ? 0.9 : 0.7)); // food does not keep overnight
    for (const text of p.dreams.splice(0)) {
      remember(p, c.day, `In a dream a voice answered my letter: "${text}"`, 5); rouse(s, p, 4, now); p.belief = clamp(p.belief + 6, 0, 100);
      p.news = { from: null, hops: 0, text: 'I left a letter under the oak, and in a dream a voice answered it.' };
    }
  }
  else if (job === 'rest') p.energy = clamp(p.energy + 20, 0, 100);
  else if (job === 'eat' && larder(s, p, now)) { larder(s, p, now).food--; sense(s, p, 'fire', now); p.hunger = clamp(p.hunger - 40 - 5 * tools(s, p, 'food'), 0, 100); }
  else if (job === 'drink') { sense(s, p, 'water', now); p.thirst = 0; if (act.flask) p.water--; }
  p.food = Math.min(p.food, 12);
  if (c.sky !== 'sun' && !act.boat && ['farm', ...MATERIALS].includes(job) && rnd() < 0.02) {
    p.health = Math.min(p.health, 40);
    note(s, now, 'event', `${me} caught a chill in the ${c.sky}.`, p.id);
    remember(p, c.day, `I caught a chill working in the ${c.sky} and feel ill.`, 2);
  }
}

// Children eat from the family's stores.
const larder = (s, p, now) => p.food > 0 ? p : ageOf(p, now) < 16 ? living(s, p.home).filter(o => o.food > 0).sort((a, b) => b.food - a.food)[0] : null;

// A day beyond the edge. Each trip goes a little further than the last, so what is out there is reached in time by those who keep going.
function venture(s, p, side, now, c, rnd) {
  const sea = side === 'voyage', me = named(p), day = c.day, tell = (text, w, news) => { remember(p, day, text, w); if (news) p.news = { from: null, hops: 0, text }; };
  p.thirst = Math.min(p.thirst, 30); // streams, and a flask
  if (sea) { practise(s, p, 'fish', now); sense(s, p, 'wind', now); }
  rouse(s, p, 2, now);
  if (c.sky === 'storm') return tell(`I set out ${sea ? 'over the sea' : 'into the forest'}, and a storm drove me back.`, 2);
  const others = Object.values(s.people).filter(o => o !== p && o.act?.do === side);
  s.reach[side] += 1 + (others.length > 0) + p.known.includes(sea ? 'sail' : 'lamp');
  const next = BEYOND[side].find(b => !s.found.some(f => f.key === b.key));
  if (next && s.reach[side] >= next.at) {
    s.found.push({ key: next.key, side, by: p.id, day, seen: next.seen, name: '', tale: '' }); p.found = next.key;
    next.gain(s, p, now); tell(`${sea ? 'Far over the sea' : 'Deep in the forest'} I found ${next.seen}.`, 5, true);
    for (const o of others) remember(o, day, `${me} and I found ${next.seen}.`, 5);
    return note(s, now, 'found', `${me} came home from ${sea ? 'the open sea' : 'the forest'} and has found ${next.seen}.`, p.id);
  }
  if (!sea && rnd() < (others.length ? 0.05 : 0.12)) { p.health = Math.min(p.health, 35); tell('I went into the forest, fell in the dark and limped home hurt.', 4, true); return note(s, now, 'event', `${me} limped home hurt from the forest.`, p.id); }
  const finds = sea ? [
    ['found a drifting trunk of strange red wood', () => { p.inv.wood = Math.min(9, p.inv.wood + 4); }], ['met a shoal so thick the oars stood up in it', () => { p.food = Math.min(12, p.food + 5); }],
    ...(s.chest ? [] : [['hauled up an old sea chest full of books, written in a hundred hands', () => { s.chest = true; }]]), ...(next?.key === 'smoke' ? [['saw the smoke on the horizon, nearer than before', () => {}]] : []),
  ] : [['came home with mushrooms and wild honey', () => { p.food = Math.min(12, p.food + 4); }], ['marked the trees with a knife, further in than before', () => {}], ['followed deer to a hidden spring', () => { p.food = Math.min(12, p.food + 2); }]];
  const [text, gain] = finds[Math.floor(rnd() * finds.length)];
  gain(); tell(`${sea ? 'Out on the sea' : 'In the forest'} I ${text}.`, 3, true);
  note(s, now, 'event', `${me} went ${sea ? 'out to sea' : 'into the forest'} and ${text}.`, p.id);
}

function go(p, now, job, at, secs, rnd, more) {
  const from = posAt(p, now).map(Math.round);
  // Spread people around a spot instead of stacking them on one tile.
  const near = [0, 1, 2].map(() => [at[0] + Math.floor(rnd() * 5) - 2, at[1] + Math.floor(rnd() * 3) - 1]);
  const path = near.filter(t => isSea(...t) === !!more?.boat).map(t => findPath(from, t)).find(Boolean) || findPath(from, at) || [from];
  p.path = path; p.t0 = now; [p.x, p.y] = path.at(-1);
  p.act = { do: job, ...more };
  p.until = now + (path.length - 1) / SPEED * 1000 + secs * (0.75 + rnd() / 2) * 1000;
}

function begForFood(s, p, now, day) {
  const giver = Object.values(s.people).filter(o => o !== p && o.food > 3 && !o.feuds.includes(p.id))
    .sort((a, b) => (b.bonds[p.id] || 0) - (a.bonds[p.id] || 0))[0];
  if (!giver) return;
  giver.food--; p.food++;
  bond(p, giver.id, 1);
  remember(p, day, `I had no food and ${BY_ID[giver.id].name} fed me.`, 2);
  remember(giver, day, `${BY_ID[p.id].name} was hungry and I shared my food.`);
  note(s, now, 'event', `${BY_ID[giver.id].name} shared food with ${BY_ID[p.id].name}.`, giver.id, p.id);
}

// Starts a job, or the step it is missing: no wood for the roof means going for wood.
function start(s, p, now, c, rnd, job, who) {
  const d = BY_ID[p.id], home = HOUSES[p.home].door, all = Object.values(s.people).filter(o => !isBaby(o, now));
  if (job === 'create') { // one work a day at most: such things take time
    if (p.made !== c.day && !p.muse) return go(p, now, 'create', [home, [20, 18], PLACES.fish, PLACES.flax][Math.floor(rnd() * 4)], 220, rnd);
    job = d.craft;
  }
  if (job === 'read') { // one chest or one shelf serves one reader a day; a library serves everybody
    const place = shelfOf(s);
    if (place && p.readOn !== c.day && !p.book && (place === 'library' || s.readOn !== c.day) && !all.some(o => place !== 'library' && o.act?.do === 'read')) return go(p, now, 'read', SITES[place]?.door || [20, 18], 200, rnd);
    job = 'study';
  }
  if (job === 'chronicle') { // one page a day is enough for a village
    if (s.pageOn !== c.day && !p.page && !all.some(o => o.act?.do === 'chronicle')) { s.pageOn = c.day; return go(p, now, 'chronicle', has(s, 'library') ? SITES.library.door : home, 200, rnd); }
    job = 'gather';
  }
  if (TRIPS.includes(job)) { // one journey a day, by daylight, and not for children
    const ready = p.went !== c.day && c.hour >= 5 && c.hour < 16 && c.sky !== 'storm' && ageOf(p, now) >= 14 && (job === 'explore' || made(s, 'boat'));
    if (ready) { p.went = c.day; return job === 'explore' ? go(p, now, job, PLACES.explore, 1200, rnd) : go(p, now, job, [W - 2, 14 + Math.floor(rnd() * 14)], 1200, rnd, { boat: true }); }
    job = [p.plan.do, p.later].find(j => j && !TRIPS.includes(j)) || (job === 'voyage' ? 'fish' : 'wood'); // the rest of the day
  }
  if (job === 'mourn') return go(p, now, 'mourn', PLACES.graves, 150, rnd);
  if (job === 'experiment') {
    p.plan.mix ||= guess(p, rnd);
    const lacks = p.plan.mix.find(m => MATERIALS.includes(m) && p.inv[m] < p.plan.mix.filter(n => n === m).length);
    if (lacks) job = lacks;
  }
  if (job === 'build') {
    if (!s.project) chooseProject(s, now);
    if (!s.project) job = s.homes[p.home] < 80 ? 'repair' : 'experiment';
  }
  if (job === 'experiment' && !p.plan.mix) return start(s, p, now, c, rnd, 'study');
  if (['build', 'repair'].includes(job) && !BUILD.some(m => p.inv[m])) { p.next = { do: job }; job = BUILD[Math.floor(rnd() * 3)]; }
  if (job === 'build') return go(p, now, 'build', SITES[s.project].door, 90, rnd);
  if (job === 'gather') return go(p, now, 'gather', FIRE, 200, rnd);
  if (job === 'care') {
    const ill = all.filter(o => o !== p && o.health < 60).sort((a, b) => a.health - b.health)[0];
    if (ill) return go(p, now, 'care', posAt(ill, now), 60, rnd, { who: ill.id });
    job = 'visit';
  }
  if (job === 'study') {
    const lessons = all.filter(o => o !== p && free(o, now) && !o.next && !o.follow && !o.feuds.includes(p.id) && !p.feuds.includes(o.id))
      .flatMap(o => o.known.filter(k => !p.known.includes(k)).map(key => ({ o, key })));
    lessons.sort((a, b) => (p.study[b.key] || 0) - (p.study[a.key] || 0));
    if (!lessons.length) return go(p, now, 'study', has(s, 'library') ? SITES.library.door : has(s, 'school') ? SITES.school.door : home, 120, rnd);
    const { o, key } = lessons[0];
    go(p, now, 'study', posAt(o, now), 100, rnd, { who: o.id, key });
    o.act = { do: 'teach', who: p.id }; o.until = p.until; // the teacher waits and shows them
    return;
  }
  if (job === 'visit') {
    const others = all.filter(o => o !== p && !p.feuds.includes(o.id));
    const to = who && s.people[who] !== p && s.people[who] || others[Math.floor(rnd() * others.length)];
    if (!to) return go(p, now, 'rest', home, 100, rnd);
    return go(p, now, 'visit', posAt(to, now), 60, rnd, { who: to.id });
  }
  if (job === 'fish') {
    // The village shares one old rowing boat; whoever builds a boat has their own.
    const boat = (c.sky !== 'storm' || has(s, 'lighthouse')) && (p.known.includes('boat') || !all.some(o => o.act?.shared));
    return go(p, now, 'fish', boat ? [53 + Math.floor(rnd() * 8), 9 + Math.floor(rnd() * 22)] : PLACES.fish, 130, rnd, { boat, shared: boat && !p.known.includes('boat') });
  }
  if (PLACES[job]) return go(p, now, job, PLACES[job], 110, rnd);
  const plot = PLOTS[d.plot ?? PEOPLE.indexOf(d)];
  if (job === 'farm') return go(p, now, 'farm', [plot.x + 1, plot.y + 1], 130, rnd);
  go(p, now, job, job === 'pray' ? [20, 18] : home, 100, rnd);
}

function choose(s, p, now, c, rnd) {
  const d = BY_ID[p.id], home = HOUSES[p.home].door, age = ageOf(p, now);
  if (age < 4) { [p.x, p.y] = home; p.path = null; p.act = { do: 'baby' }; p.until = now + 300000; return; }
  const work = (job, who) => start(s, p, now, c, rnd, job, who);
  // Food in the way this person likes: their own land or the water. A nearly ripe field always wins.
  const feed = () => work(p.crop >= 75 ? 'farm' : ['farm', 'fish'].includes(p.plan.do) ? p.plan.do : p.food ? d.eats : 'fish');

  if (p.thirst >= 60 && p.water) return go(p, now, 'drink', posAt(p, now), 10, rnd, { flask: true });
  if (p.next) { const n = p.next; p.next = null; return work(n.do, n.who); }
  if (c.night) {
    go(p, now, 'sleep', home, 0, rnd);
    p.until = now + ((c.hour < 6 ? 6 : 30) - c.hour) / 24 * DAY_MS + rnd() * 120000;
    return;
  }
  if (p.thirst >= 60) return go(p, now, 'drink', [WELL.x, WELL.y + 1], 20, rnd);
  if (p.hunger >= 55) {
    if (!larder(s, p, now) && (p.hunger >= 80 || age < 16)) begForFood(s, p, now, c.day);
    if (larder(s, p, now)) return go(p, now, 'eat', home, 40, rnd);
    if (age >= 12) return feed();
  }
  if (p.health < 35 || p.energy < 15) return work('rest');
  if (p.news) { // carry it to whoever they like best, with some luck in it
    const [to] = Object.values(s.people).filter(o => o !== p && o.id !== p.news.from && !p.feuds.includes(o.id))
      .sort((a, b) => (p.bonds[b.id] || 0) - (p.bonds[a.id] || 0) + (rnd() - 0.5) * 6);
    if (to) return work('visit', to.id);
    p.news = null;
  }
  if (c.hour >= 16.5 && PASTIMES.includes(p.evening)) { const e = p.evening; p.evening = ''; return work(e); } // the evening they wished for last night
  if (c.hour >= 16.5 && s.feast?.day === c.day && s.feast.yes.includes(p.id)) return work('gather');
  if (c.hour >= 18 && rnd() < (p.evening === 'company' ? 0.9 : p.evening ? 0 : 0.6)) return work('gather');
  if (c.hour >= 18 && p.evening === 'rest') return work('rest');
  if (age < 16) { // childhood: school, play, and trailing after the grown-ups
    const r = rnd();
    return r < 0.4 ? work('study') : r < 0.75 ? go(p, now, 'play', [21, 21], 90, rnd) : r < 0.9 || age < 10 ? work('visit') : work(d.craft);
  }
  // The day is what they decided it should be. The habits below only fill its gaps, or stand in until a mind has decided.
  if (p.later && rnd() < 0.8) return c.hour < 13 ? work(p.plan.do, p.plan.who) : work(p.later, p.plan.who);
  if (p.food < 3 && rnd() < 0.8) return feed();
  if (s.homes[p.home] < 50 && rnd() < 0.5) return work('repair');
  if (Object.values(s.people).some(o => o !== p && o.health < 50) && rnd() < (d.id === 'clara' ? 0.9 : 0.15)) return work('care');
  const roll = rnd();
  if (roll < 0.4) return work(p.plan.do, p.plan.who);
  if (roll < 0.56) return work('build');
  if (roll < 0.68) return work('study');
  if (roll < 0.76) { p.plan.mix ||= guess(p, rnd); return work('experiment'); }
  if (p.wed && roll < 0.8) return work('visit', p.wed);
  if (roll < 0.86 && p.food < 8) return feed();
  work(HABITS[Math.floor(rnd() * HABITS.length)]);
}

// Hands keep tinkering even when the mind has no AI budget left.
function guess(p, rnd) {
  const have = usable(p);
  for (let i = 0; i < 12; i++) {
    const m = [have[Math.floor(rnd() * have.length)], have[Math.floor(rnd() * have.length)]];
    if (!p.tried.includes(mixKey(m))) return m;
  }
  return ['wood', 'stone'];
}

// What a visitor can give. Returns how the villager would describe it.
export function give(s, p, kind, from, now) {
  const day = clock(s.born, now).day, home = p.home;
  let what;
  if (kind === 'food') { p.food = Math.min(12, p.food + 4); if (p.hunger > 40) { p.food--; p.hunger = clamp(p.hunger - 45, 0, 100); } what = 'a basket of bread, cheese and apples'; }
  else if (kind === 'water') { p.thirst = 0; p.water = 3; what = 'cool clean water and a full flask'; }
  else if (kind === 'shelter') {
    s.homes[home] = 100; what = 'a sound roof and walls over their head';
    for (const o of Object.values(s.people)) if (o !== p && o.home === home) remember(o, day, `${from} mended our whole house.`, 3);
  } else return null;
  remember(p, day, `${from} gave me ${what.replace('their', 'my')}.`, 3);
  note(s, now, 'event', `${from} gave ${BY_ID[p.id].name} ${what}.`, null, p.id);
  return what;
}

export const SKIES = { sun: 'the clouds parted and the sun came out', rain: 'rain began to fall', storm: 'a thunderstorm broke over the village', snow: 'snow began to fall' };
export const SKY_MS = DAY_MS / 4; // weather that was called for holds for a quarter of a village day

// The clock plus the sky: what was called for, or else the day's own weather.
export function climate(s, now) {
  const c = clock(s.born, now);
  const sky = s.sky?.until > now ? s.sky.kind : c.rain ? 'rain' : 'sun';
  return { ...c, sky, rain: sky === 'rain' || sky === 'storm' };
}

// Nothing here says who did it: weather that was called for looks like any other.
export function setSky(s, kind, now) {
  if (!Object.hasOwn(SKIES, kind)) return null;
  s.sky = { kind, until: now + SKY_MS };
  if (kind === 'storm' && !has(s, 'lighthouse')) for (const p of Object.values(s.people)) if (p.act?.boat) p.until = Math.min(p.until, now); // row for shore
  return SKIES[kind];
}
function skyTurns(s, now, c) {
  if (s.was && s.was !== c.sky) {
    const text = SKIES[c.sky][0].toUpperCase() + SKIES[c.sky].slice(1);
    note(s, now, c.sky === 'storm' ? 'storm' : 'event', `${text}.`);
    for (const p of Object.values(s.people)) if (p.act?.do !== 'sleep' && !isBaby(p, now)) remember(p, c.day, `${text}.`, 0);
  }
  s.was = c.sky;
}

export function step(s, now, rnd = Math.random) {
  const c = climate(s, now);
  // shortcut: a long outage is skipped, not replayed; replay it if missed days should count.
  const days = clamp(now - s.last, 0, 60000) / DAY_MS;
  s.last = now;
  skyTurns(s, now, c);
  if (!c.night && s.dawn !== c.day) { s.dawn = c.day; newDay(s, now, c.day, rnd); }
  s.homes = s.homes.map((h, i) => { const l = s.sites[`house${i}`].level; return l ? clamp(h - days * ({ sun: 20, rain: 34, storm: 160, snow: 45 })[c.sky] / l, 0, 100) : h; });
  for (const p of Object.values(s.people)) {
    if (isBaby(p, now)) { if (p.until <= now) choose(s, p, now, c, rnd); continue; }
    if (p.act?.do === 'baby') { p.act = null; p.until = 0; }
    const asleep = p.act?.do === 'sleep', leaky = s.homes[p.home] < 30;
    p.hunger = clamp(p.hunger + days * (asleep ? 40 : 100), 0, 100);
    p.thirst = clamp(p.thirst + days * (asleep ? 50 : 170), 0, 100);
    p.energy = clamp(p.energy + days * (asleep ? leaky ? 130 : 260 : -40), 0, 100);
    const suffering = p.hunger >= 95 || p.thirst >= 95 || (leaky && c.sky !== 'sun');
    p.health = clamp(p.health + days * (suffering ? -60 : 40), 5, 100); // people fall ill, but nobody dies of it
    if (p.path && arrived(p, now)) { [p.x, p.y] = p.path.at(-1); p.path = null; }
    if (p.follow || p.talk > now || p.until > now) continue;
    finish(s, p, now, c, rnd);
    choose(s, p, now, c, rnd);
  }
  return c;
}

export const free = (p, now) => !p.path && p.talk <= now && !['sleep', 'baby', 'explore'].includes(p.act?.do) && !p.follow;
export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

export function findPair(s, now, rnd = Math.random) {
  const ready = Object.values(s.people).filter(p => free(p, now));
  const pairs = [];
  for (const a of ready) for (const b of ready)
    if (a !== b && dist([a.x, a.y], [b.x, b.y]) <= 4) pairs.push([a, b]);
  const urgent = pairs.filter(([a, b]) => a.news && a.news.from !== b.id);
  const from = urgent.length ? urgent : pairs;
  return from[Math.floor(rnd() * from.length)] || null;
}
