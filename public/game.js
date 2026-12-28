import { W, H, SITES, PLOTS, OAK, WELL, FIRE, PLACES, isSea, blocked, canStep, findPath, posAt, clock } from './world.js';
import * as art from './art.js';
import { soundscape, wantSound, setSound } from './sound.js';

const $ = id => document.getElementById(id);
const cv = $('map'), g = cv.getContext('2d');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const T = art.T, PIX = '"Jersey 20", monospace';
let S = null, skew = 0, ws, myId = null, typed = null, myName = null, me = null, route = [], picked = null, target = null, cam = null, creator = false, retry = 1000;
const keys = new Set();
let waiting = null, heardAt = 0, seek = null, soughtAt = 0, partner = null, wanted = null, heldAt = 0; // partner: whoever you are speaking with. wanted: whoever to walk to once you are in.
// seek: whoever you are walking to, wherever they go
const meet = /^#talk=([a-z]+)$/.exec(location.hash)?.[1], page = { '#letters': 'post', '#history': 'days' }[location.hash]; // the phone app opens the village on somebody, or on a page
const now = () => Date.now() + skew;
const person = id => S?.people.find(p => p.id === id);
const el = (tag, text, cls) => { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; };
let hush = 0, greeted = false;
const tell = (text, stay) => { // one message at a time, always in the same place; it leaves by itself unless something is still going on
  $('notice').firstChild.textContent = text; $('notice').hidden = !text; clearTimeout(hush);
  if (text && !stay) hush = setTimeout(() => tell(''), 8000);
};

/* ---------- connection ---------- */
function connect() {
  ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
  ws.onopen = () => {
    retry = 1000; tell(page === 'post' && !typed ? 'A letter waits for the Creator. Enter with your name to read it.' : '', true);
    if (!typed && page !== 'post' && !greeted) { greeted = true; tell(matchMedia('(pointer: coarse)').matches ? 'Drag to look around the village. Pinch to come closer.' : 'Drag to look around the village. Scroll to come closer.'); }
    if (typed) ws.send(JSON.stringify({ t: 'enter', name: typed })); // back after a dropped line
  };
  ws.onmessage = e => on(JSON.parse(e.data));
  ws.onclose = () => {
    setEntered(null);
    tell('Lost sight of the village. Reconnecting…', true);
    setTimeout(connect, retry); retry = Math.min(retry * 2, 60000);
  };
}
function on(m) {
  if (m.t === 'state') {
    skew = m.now - Date.now(); S = m; if (early) { early(); early = null; }
    const mine = m.players.find(p => p.id === myId);
    if (mine && !me) me = { x: mine.x, y: mine.y };
    if (me && wanted) { const to = wanted; wanted = null; goTalk(to); } // you have just come in to speak with somebody
    drawPeopleList(); drawCard(); drawMade();
    for (const b of document.querySelectorAll('[data-sky]')) b.setAttribute('aria-pressed', b.dataset.sky === m.sky);
  } else if (m.t === 'history') { $('news').replaceChildren(); m.log.forEach(addLog); readShelf(m.log); readDays(); }
  else if (m.t === 'log') { addLog(m.e); if (m.e.kind === 'art' || m.e.kind === 'read') readShelf(); if (KEPT.includes(m.e.kind)) readDays(); }
  else if (m.t === 'letters') drawPost(m.letters);
  else if (m.t === 'moved') { const p = S?.players.find(p => p.id === m.id); if (p) { p.x = m.x; p.y = m.y; } }
  else if (m.t === 'welcome') { creator = !!m.creator; myName = m.name; setEntered(m.id); $('gifts').hidden = document.querySelector('[data-open=post]').hidden = !creator; tell(`${matchMedia('(pointer: coarse)').matches ? 'Tap the ground' : 'Use the arrow keys, or click the ground,'} to walk. A boat waits at the pier.`); cv.focus(); if (person(meet)) { if (innerWidth > 760) pick(meet); wanted ||= meet; } if (page === 'post' && creator) show('post'); }
  else if (m.t === 'denied') { typed = null; showLow(); tell(m.why); }
  else if (m.t === 'silent') { waiting = null; tell(m.why); }
}
function setEntered(id) {
  myId = id; if (!id) { me = seek = partner = null; route = []; waiting = null; }
  $('said').hidden = true; showLow();
}

/* ---------- panels ---------- */
const nameOf = id => person(id)?.name || id;
function addLog(e) {
  if (e.kind === 'talk' || e.kind === 'visitor') addLine(e);
  const box = $('news'), stick = box.scrollHeight - box.scrollTop - box.clientHeight < 60;
  const row = el('p', '', `entry ${e.kind}`);
  if (e.kind === 'talk' || e.kind === 'thought' || e.kind === 'visitor') {
    const who = cap(e.who);
    row.append(el('b', e.kind === 'thought' ? `${who} thinks: ` : `${who} to ${cap(e.to)}: `));
  }
  row.append(e.text); box.append(row);
  while (box.children.length > 120) box.firstChild.remove();
  if (stick) box.scrollTop = box.scrollHeight;
}

// Talk: who said what to whom, kept together as whole conversations, the newest at the bottom.
const gather = (box, draw) => { const stick = box.scrollHeight - box.scrollTop - box.clientHeight < 80; draw(); if (stick) box.scrollTop = box.scrollHeight; };
let group = null;
function addLine(e, when) {
  const pair = [e.who, e.to].sort().join('|');
  if (group?.pair !== pair || e.at - group.at > 180000) {
    const box = el('section', '', 'chat'), head = el('header'), c = S ? clock(S.born, e.at) : null;
    for (const id of [e.who, e.to]) if (person(id)) { const f = el('canvas'); face(f, person(id), 1.5); head.append(f); }
    const title = el('div'); title.append(el('b', `${cap(nameOf(e.who))} and ${cap(nameOf(e.to))}`), el('span', `Day ${e.day}${c ? `, ${String(Math.floor(c.hour)).padStart(2, '0')}:00` : ''}`));
    head.append(title); box.append(head); $('talk').append(box);
    group = { pair, box, first: e.who };
    while ($('talk').children.length > 60) $('talk').firstChild.remove();
  }
  group.at = e.at;
  const row = el('p', '', e.who === group.first ? 'line' : 'line other'), who = el('b', `${cap(nameOf(e.who))}: `);
  row.append(who, e.text);
  gather($('talk'), () => group.box.append(row));
}
// The village shelf: finished works, books read, and conversations older than the short log.
let works = [], shown = 'made', early = null;
async function readShelf(log) {
  try {
    const r = await (await fetch('shelf')).json(); works = r.works; drawWorks();
    if (!log) return;
    early = () => {
      $('talk').replaceChildren(); group = null;
      const old = r.talks.flatMap(t => t.lines.map(([who, text], i) => ({ at: t.at + i, day: t.day, who, to: who === t.a ? t.b : t.a, text })));
      const both = e => person(e.who) && person(e.to), kept = new Set(old.map(e => e.who + e.text));
      [...old, ...log.filter(e => (e.kind === 'talk' || e.kind === 'visitor') && !(both(e) && kept.has(e.who + e.text)))].sort((a, b) => a.at - b.at).forEach(e => addLine(e));
      if (!$('talk').children.length) $('talk').append(el('p', 'Nobody has spoken yet. They talk when they meet.', 'empty'));
      $('talk').scrollTop = $('talk').scrollHeight;
    };
    if (S) { early(); early = null; }
  } catch { /* the shelf is an extra: the village goes on without it */ }
}
const MADE = { poem: 'Poem', song: 'Song', story: 'Story', painting: 'Painting', essay: 'Thoughts' };
function drawWorks() {
  const box = $('works'), pick = el('div', '', 'pick'), read = shown === 'read', list = works.filter(w => (w.kind === 'read') === read);
  for (const [k, t] of [['made', 'Made'], ['read', 'Read']]) { const b = el('button', t); b.setAttribute('aria-pressed', shown === k); b.onclick = () => { shown = k; drawWorks(); $('works').scrollTop = 0; $('works').querySelector('.pick [aria-pressed=true]').focus(); }; pick.append(b); }
  const out = list.map(w => {
    const a = el('article', '', `work ${w.kind}`);
    if (w.things) { const p = art.painting(w), f = el('div', '', 'canvas'); p.setAttribute('role', 'img'); p.setAttribute('aria-label', w.text); f.append(p); a.append(f); }
    a.append(el('h4', w.title), el('p', `${read ? 'Read' : MADE[w.kind]} by ${cap(nameOf(w.by))}, day ${w.day}`, 'by'), el('p', w.text, 'text'));
    if (w.thought) a.append(el('p', `\u201c${w.thought}\u201d`, 'text'));
    if (w.url?.startsWith('https://en.wikipedia.org/')) { const l = el('a', 'Open this book (Wikipedia)'); l.href = w.url; l.target = '_blank'; l.rel = 'noopener'; a.append(l); }
    return a;
  });
  if (!out.length) out.push(el('p', read ? 'No books yet. A chest of them may come out of the sea on a long voyage, or the village may build a school or a library.' : 'Nothing yet. Poems, songs, stories and paintings appear here when somebody feels like making one.', 'empty'));
  box.replaceChildren(pick, ...out);
}
// The chronicle: every day that mattered, with the page somebody chose to write about it.
const KEPT = ['life', 'turn', 'birth', 'death', 'wedding', 'built', 'invention', 'awake', 'found', 'storm', 'art'];
let daysDue = 0;
function readDays() { clearTimeout(daysDue); daysDue = setTimeout(async () => { try { drawDays(await (await fetch('chronicle')).json()); } catch { /* it is read again with the next event */ } }, 300); }
let book = { days: [], history: [] }, leaf = 'history';
function drawDays(got) {
  if (got) book = got;
  const { days, history } = book, pick = el('div', '', 'pick');
  for (const [k, t] of [['history', 'History book'], ['days', 'Day by day']]) { const b = el('button', t); b.setAttribute('aria-pressed', leaf === k); b.onclick = () => { leaf = k; drawDays(); $('days').scrollTop = 0; $('days').querySelector('.pick [aria-pressed=true]').focus(); }; pick.append(b); }
  const was = $('days').scrollTop, show = out => { $('days').replaceChildren(pick, ...out); $('days').scrollTop = was; };
  if (leaf === 'history') { // from the first day on, a chapter for every twenty days
    const chapters = new Map(); for (const h of history) { const n = Math.floor((h.day - 1) / 20); chapters.set(n, [...chapters.get(n) || [], h]); }
    return show([...chapters].sort((a, b) => a[0] - b[0]).map(([n, list]) => { const a = el('article', '', 'day'), ul = el('ul'); for (const h of list) { const li = el('li', '', h.kind); li.append(el('b', `Day ${h.day}. `), h.text); ul.append(li); } a.append(el('h4', `Days ${n * 20 + 1} to ${n * 20 + 20}`), ul); return a; }));
  }
  const out = days.map(d => {
    const a = el('article', '', 'day'), ul = el('ul'); a.append(el('h3', `Day ${d.day}`));
    if (d.title) a.append(el('h4', d.title), el('p', d.text, 'text'), el('p', `Written by ${cap(nameOf(d.by))}`, 'by'));
    for (const f of d.facts) ul.append(el('li', f)); if (d.facts.length) a.append(ul); return a;
  });
  show(out.length ? out : [el('p', 'Nothing has been set down yet.', 'empty')]);
}
// Letters left under the oak. Only the Creator is sent them, and an answer comes to the writer as a dream.
function drawPost(letters) {
  const open = letters.filter(l => !l.reply).length, key = document.querySelector('[data-open=post]'); if (open) key.dataset.count = open; else delete key.dataset.count; key.title = open ? `${open} unanswered` : '';
  const typing = document.activeElement?.closest?.('.letter form'), kept = typing && [typing.dataset.id, typing.firstChild.value];
  $('post').replaceChildren(...letters.map(l => {
    const a = el('article', '', 'letter'); a.append(el('b', `${l.name}, day ${l.day}`), el('p', l.text));
    if (l.reply) a.append(el('p', `Your answer, in a dream: \u201c${l.reply}\u201d`, 'reply'));
    else if (person(l.by) || !S) {
      const f = el('form'), i = el('input'), b = el('button', 'Send'); f.dataset.id = l.id; i.maxLength = 140; i.placeholder = 'Answer in a dream'; i.setAttribute('aria-label', `Answer ${l.name} in a dream`);
      f.append(i, b); f.onsubmit = e => { e.preventDefault(); if (i.value.trim()) ws.send(JSON.stringify({ t: 'dream', id: l.id, text: i.value })); }; a.append(f);
    }
    return a;
  }));
  if (!letters.length) $('post').append(el('p', 'No letters yet. A villager may leave one under the great oak, if they have something to say to you.', 'empty'));
  if (kept) { const i = $('post').querySelector(`form[data-id="${kept[0]}"] input`); if (i) { i.value = kept[1]; i.focus(); } }
}
const cap = s => s ? s[0].toUpperCase() + s.slice(1) : '';

// A villager's head and shoulders, cut from the same figure that walks the map.
function face(c, p, scale) {
  const child = p.age < 14, w = 22, h = 20;
  c.width = w; c.height = h; c.style.width = `${w * scale}px`; c.style.height = `${h * scale}px`;
  c.getContext('2d').drawImage(art.figure(p, 0, child), 2, child ? 6 : 0, w, h, 0, 0, w, h);
}
function drawPeopleList() {
  const box = $('people');
  for (const b of [...box.children]) if (!person(b.dataset.id)) b.remove();
  for (const p of S.people) if (!box.querySelector(`[data-id="${p.id}"]`)) {
    const b = el('button'), c = el('canvas'); b.dataset.id = p.id; b.onclick = () => pick(p.id);
    face(c, p, 2); const words = el('span', p.name); words.append(el('small', `Generation ${p.gen}`)); b.append(c, words); box.append(b);
  }
  for (const b of box.children) b.setAttribute('aria-pressed', picked === b.dataset.id);
}
function pick(id) { show(id ? 'card' : null, id); }
const DOING = { farm: 'Working the land', fish: 'Fishing', wood: 'Chopping wood', flax: 'Cutting flax', clay: 'Digging clay', stone: 'Breaking stone', experiment: 'Trying out an idea', study: 'Learning', teach: 'Teaching', repair: 'Mending the house', care: 'Nursing', visit: 'Visiting', pray: 'Praying', rest: 'Resting', sleep: 'Asleep', eat: 'Eating', drink: 'Drinking', gather: 'By the fire', follow: 'Following', build: 'Building', voyage: 'Sailing far out', explore: 'Gone into the forest', mourn: 'Mourning', chronicle: 'Writing the chronicle', play: 'Playing', create: 'Making something', read: 'Reading', baby: 'In the cradle' };
const EVENING = { company: 'by the fire', rest: 'quietly at home', create: 'making something', read: 'reading', chronicle: 'writing the chronicle' };
const doing = p => p.act === 'farm' ? (p.land < 6 ? 'Clearing wild land' : p.crop < 15 ? 'Sowing' : p.crop < 80 ? 'Tending the crop' : 'Harvesting') : p.act === 'fish' && p.boat ? 'Fishing by boat' : DOING[p.act] || 'Looking around';
const SKILL = { farm: 'farming', fish: 'fishing', wood: 'woodcutting', flax: 'flax', clay: 'clay', stone: 'stone', make: 'inventing', repair: 'building', care: 'healing', write: 'words', paint: 'painting', learn: 'reading' };
const level = xp => Math.min(5, Math.floor((Math.sqrt(1 + 8 * xp / 3) - 1) / 2));
const BAR = { Food: '#cf8733', Water: '#5f97a8', Energy: '#ebb545', Health: '#c94a45', House: '#b2b4b2', Faith: '#f9df7c', Mind: '#a78bd0' };
function bars(rows) {
  const dl = el('dl');
  for (const [name, v] of rows) { const m = el('meter'); Object.assign(m, { min: 0, max: 100, low: 30, high: 55, optimum: 100, value: v }); m.setAttribute('aria-label', name); m.style.setProperty('--bar', BAR[name]); const dd = el('dd'); dd.append(m); dl.append(el('dt', name), dd, el('dd', String(Math.round(v)))); }
  return dl;
}
// Walk to somebody, wherever they go, and stop to speak with them.
function goTalk(id) {
  const p = person(id); if (!p) return;
  if (!me) { wanted = id; setLow(true); tell(`Enter first, and you will walk to ${p.name}.`); return $('name').focus(); }
  seek = partner = id; soughtAt = 0; if (narrow()) pick(null); setLow(true);
  tell(p.act === 'explore' && !p.path ? `${p.name} is somewhere in the forest. Wait for them at the end of the lane.` : `Walking to ${p.name}…`, true);
}
const hold = id => { partner = id; heldAt = Date.now(); if (ws.readyState === 1) ws.send(JSON.stringify({ t: 'with', to: id })); }; // they stop, and wait for you
let cardWas = '';
function drawCard() {
  const p = person(picked), c = $('card');
  if (!p) { cardWas = ''; if (open === 'card') show(null); return; } // they are gone from the village
  const inv = k => S.inventions.find(i => i.key === k)?.name || k;
  const home = S.homes[p.home], five = n => Math.round(n / 5) * 5;
  const view = JSON.stringify([p.id, p.act, p.boat, five(home), five(p.hunger), five(p.thirst), five(p.energy), five(p.health), five(p.mind), p.skill, p.study, p.inv, p.talking, five(p.belief), p.goal, p.thought, p.question, p.calling, p.lore, works.length, p.stage, !!me, p.creed, p.feuds, p.plan, S.elder, p.known, p.mem, p.faces, p.food, p.love, p.wed, p.age, p.land]);
  if (view === cardWas) return; // rebuilding would steal focus and re-announce
  cardWas = view;
  const plate = el('div', '', 'plate'), pic = el('canvas'), who = el('div', '', 'who'), words = el('div');
  face(pic, p, 4);
  const kids = S.people.filter(o => o.parents?.includes(p.id)).map(o => o.name);
  $('win-title').textContent = p.name;
  words.append(el('p', `${p.age < 4 ? 'A baby' : `Aged ${p.age}`}, generation ${p.gen}. ${p.talking ? 'Talking' : doing(p)}.`), el('p', p.waking, 'waking'));
  who.append(pic, words);
  if (p.age >= 4) { const go = el('button', '', 'main goto'); go.dataset.icon = 'talk'; go.append(el('span', 'Talk')); picture(go); go.setAttribute('aria-label', `Walk to ${p.name} and talk`); go.onclick = () => goTalk(p.id); who.append(go); }
  plate.append(who, bars([['Food', 100 - p.hunger], ['Water', 100 - p.thirst], ['Energy', p.energy], ['Health', p.health], ['House', home], ['Faith', p.belief], ['Mind', p.mind]]));
  c.replaceChildren(plate);
  if (p.question) c.append(el('p', `\u201c${p.question}\u201d`, 'question'));
  const ties = [S.elder === p.id && 'The village elder', p.wed && `Married to ${nameOf(p.wed)}`, p.love && `Courting ${nameOf(p.love)}`, p.parents && `Child of ${p.parents.map(nameOf).join(' and ')}`, kids.length && `Children: ${kids.join(', ')}`, p.feuds.length && `Has fallen out with ${p.feuds.map(nameOf).join(' and ')}`].filter(Boolean);
  if (ties.length) c.append(el('p', ties.join('. ')));
  c.append(el('p', `Stores: ${p.food} meals${Object.entries(p.inv).filter(([, n]) => n).map(([k, n]) => `, ${n} ${k}`).join('')}`));
  const skills = Object.entries(p.skill).filter(([k]) => !['rest', 'pray', 'visit', 'study'].includes(k)).filter(([, xp]) => level(xp)).sort((a, b) => b[1] - a[1]);
  if (skills.length) c.append(el('p', `Skills: ${skills.map(([k, xp]) => `${SKILL[k] || k} ${level(xp)}`).join(', ')} (of 5)`));
  const lessons = Object.entries(p.study).filter(([k]) => !p.known.includes(k));
  if (lessons.length) c.append(el('p', `Learning: ${lessons.map(([k, n]) => `${inv(k)}, ${n} of 6 lessons`).join('; ')}`));
  if (p.faces.length) c.append(el('p', `Has seen proof that the Creator is ${p.faces.map(f => f.replace(/(^|[ -])\p{L}/gu, l => l.toUpperCase())).join(', ')}`));
  if (p.calling) c.append(el('p', `Drawn to: ${p.calling}`));
  const mine = works.filter(w => w.by === p.id && w.kind !== 'read');
  if (mine.length) c.append(el('p', `Made: ${mine.slice(0, 4).map(w => `\u201c${w.title}\u201d`).join(', ')}`));
  if (p.lore.length) c.append(el('p', `Has read about: ${p.lore.join(', ')}`));
  if (p.creed) c.append(el('p', `Says of themself: ${p.creed}`));
  if (p.plan) c.append(el('p', `Decided for now: ${DOING[p.plan[0]]?.toLowerCase()} in the mornings, ${DOING[p.plan[1]]?.toLowerCase()} in the afternoons${p.plan[2] ? `, evenings ${EVENING[p.plan[2]]}` : ''}`));
  if (p.goal) c.append(el('p', `Wants: ${p.goal}`));
  if (p.thought) c.append(el('p', `Last night's thought: ${p.thought}`));
  if (p.grasp.length) c.append(el('p', `Understands: ${p.grasp.join(', ')}`));
  if (p.known.length) c.append(el('p', `Can make: ${p.known.map(inv).join(', ')}`));
  if (p.mem.length) { c.append(el('h3', 'Remembers')); const ul = el('ul'); [...p.mem].reverse().forEach(m => ul.append(el('li', m.text))); c.append(ul); }
}
function drawMade() {
  const box = $('made'), was = box.scrollTop, add = (title, ...rows) => rows.length && out.push(el('h3', title), ...rows.map(r => typeof r === 'string' ? el('p', r, 'entry') : r)), out = [];
  if (S.project) { const m = el('meter'); Object.assign(m, { min: 0, max: 1, value: S.project.done }); m.style.setProperty('--bar', '#cf8733'); m.setAttribute('aria-label', 'Work done'); add('Now building', cap(S.project.name), m); }
  add('Raised together', ...Object.entries(S.works).filter(([k]) => S.sites[k].level).map(([, n]) => cap(n)));
  const homes = [1, 2, 3].map(l => Object.entries(S.sites).filter(([k, v]) => k.startsWith('house') && v.level === l).length);
  if (S.matter) add('Being decided', `${nameOf(S.matter.by)} asks for ${S.matter.what}. ${S.matter.yes} for, ${S.matter.no} against so far.`);
  if (S.elder) add('Elder', nameOf(S.elder));
  add('Customs they agreed on', ...S.customs.map(k => `${cap(k.text)} (${cap(nameOf(k.by))}, day ${k.day})`));
  add('Found beyond the village', ...S.found.map(f => `${f.name ? `${f.name}: ` : ''}${f.seen}. ${cap(nameOf(f.by))}, day ${f.day}${f.tale ? `. \u201c${f.tale}\u201d` : ''}`));
  add('Resting south of the lane', ...S.graves.map(q => `${q.name}, aged ${q.age}, day ${q.day}${q.words ? `. Last thought: \u201c${q.words}\u201d` : ''}`));
  add('Homes', [[homes[0], 'flood-broken'], [homes[1], 'timber'], [homes[2], 'stone']].filter(([n]) => n).map(([n, t]) => `${n} ${t}`).join(', '));
  add('Families', ...S.people.filter(p => p.wed && p.id < p.wed || p.love && p.id < p.love).map(p => `${p.name} and ${nameOf(p.wed || p.love)}, ${p.wed ? 'married' : 'courting'}`), ...S.people.filter(p => p.parents).map(p => `${p.name}, aged ${p.age}, child of ${p.parents.map(nameOf).join(' and ')}`));
  add('Forces understood', ...['fire', 'water', 'wind', 'sun'].filter(f => S.people.some(p => p.grasp.includes(f))).map(cap));
  add('Awakening', ...S.people.filter(p => p.stage).sort((a, b) => b.stage - a.stage).map(p => `${p.name}: ${p.waking.toLowerCase()}`));
  add('Inventions', ...S.inventions.map(i => `${cap(i.name)}${i.name.toLowerCase() !== i.key ? ` (${i.key})` : ''}, by ${nameOf(i.by)}, day ${i.day}${i.own ? '. Their own idea' : ''}`));
  if (!S.inventions.length) add('Inventions', 'None yet. They learn by trying things together.');
  box.replaceChildren(...out); box.scrollTop = was;
}
for (const t of ['talk', 'news']) $(`tab-${t}`).onclick = () => { for (const o of ['talk', 'news']) { $(o).hidden = o !== t; $(`tab-${o}`).setAttribute('aria-pressed', o === t); } $(t).scrollTop = $(t).scrollHeight; };
drawWorks();

/* One window holds every page, and one box at the bottom holds entering, talking and powers. On a phone only one of the two is open. */
const TITLES = { folk: 'People', gossip: 'Gossip', works: 'Works', days: 'History', made: 'The village', post: 'Letters to you', card: '' };
const narrow = () => innerWidth <= 760;
let open = null, from = null, low = true;
function show(name, id = null) {
  const was = open; from = name === 'card' ? (was === 'card' ? from : was) : null; open = name; picked = name === 'card' ? id : null; if (picked) sky = null; // look at whoever was chosen
  $('win').hidden = !name; $('back').hidden = !from;
  for (const k of Object.keys(TITLES)) $(k).hidden = k !== name;
  for (const b of document.querySelectorAll('[data-open]')) b.setAttribute('aria-pressed', b.dataset.open === (from || name));
  if (name) $('win-title').textContent = TITLES[name];
  if (name && narrow()) { low = false; showLow(); }
  if (name === 'gossip') for (const k of ['talk', 'news']) $(k).scrollTop = $(k).scrollHeight;
  if (name === 'card') { cardWas = ''; $('card').scrollTop = 0; }
  if (S) { drawPeopleList(); if (name === 'card') drawCard(); }
}
function showLow() {
  $('enter').hidden = !low || !!typed; $('speak').hidden = !low || !myId; // no name is asked for again after a dropped line
  const key = $('key-low'); key.setAttribute('aria-pressed', low); key.lastChild.textContent = typed ? 'Talk' : 'Enter';
}
const setLow = on => { low = on; if (on && narrow() && open) show(null); showLow(); };
for (const b of document.querySelectorAll('[data-open]')) b.onclick = () => show(open === b.dataset.open ? null : b.dataset.open);
$('key-low').onclick = () => setLow(!low);
$('back').onclick = () => show(from);
$('shut-win').onclick = () => { const key = document.querySelector(`[data-open="${from || open}"]`); show(null); (key || cv).focus({ focusVisible: false }); };
for (const b of document.querySelectorAll('.shut-low')) b.onclick = () => { setLow(false); $('key-low').focus({ focusVisible: false }); };
$('said').lastElementChild.onclick = () => { $('said').hidden = true; };
$('notice').lastElementChild.onclick = () => tell('');
addEventListener('keydown', e => { if (e.key !== 'Escape') return; if (open) $('shut-win').click(); else if (low && myId) { setLow(false); cv.focus(); } });
matchMedia('(max-width: 760px)').onchange = () => { if (narrow() && open && low) setLow(false); };
showLow();
if (page === 'days') show('days');

/* ---------- walking among them ---------- */
$('name').value = localStorage.getItem('name') || '';
$('enter').onsubmit = e => {
  e.preventDefault(); const name = $('name').value.trim();
  if (ws.readyState !== 1) return tell('The village is not connected yet. Try again in a moment.');
  localStorage.setItem('name', name); typed = name; follow(); ws.send(JSON.stringify({ t: 'enter', name }));
};
$('speak').onsubmit = e => {
  e.preventDefault(); const text = $('words').value.trim();
  if (!text || !target || ws.readyState !== 1) return;
  partner = target; ws.send(JSON.stringify({ t: 'say', to: target, text })); $('words').value = ''; tell(`${nameOf(target)} is thinking…`, true);
  heardAt = person(target)?.say?.at || 0; waiting = target;
};
let sure = 0;
$('reveal').onclick = () => { // asks twice, because nobody can unsee it
  const label = $('reveal').lastChild;
  if (Date.now() < sure) { sure = 0; label.textContent = 'Reveal'; return ws.send(JSON.stringify({ t: 'reveal' })); }
  sure = Date.now() + 5000; tell('Press again to reveal yourself as the Creator to everyone close by. This cannot be undone.'); label.textContent = 'Sure?'; setTimeout(() => { label.textContent = 'Reveal'; }, 5000);
};
const picture = b => { const c = art.icon(b.dataset.icon); c.className = 'icon'; c.style.width = `${c.width * 2}px`; b.querySelector('canvas')?.remove(); b.prepend(c); };
document.querySelectorAll('[data-icon]').forEach(picture);
const showSound = () => { $('sound').dataset.icon = wantSound() ? 'sound' : 'mute'; $('sound').setAttribute('aria-pressed', wantSound()); picture($('sound')); };
$('sound').onclick = () => { setSound(!wantSound()); showSound(); }; showSound();

for (const b of document.querySelectorAll('[data-give]')) b.onclick = () => {
  if (!target || ws.readyState !== 1) return;
  heardAt = person(target)?.say?.at || 0; waiting = target; tell('');
  ws.send(JSON.stringify({ t: 'give', kind: b.dataset.give, to: target }));
};

for (const b of document.querySelectorAll('[data-sky]')) b.onclick = () => { tell(''); if (ws.readyState === 1) ws.send(JSON.stringify({ t: 'sky', kind: b.dataset.sky })); };

$('words').oninput = () => { if (target && me && (partner !== target || Date.now() - heldAt > 60000)) hold(target); }; // they notice you as soon as you begin

const DIR = { ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0] };
addEventListener('keydown', e => {
  if (/INPUT|BUTTON/.test(e.target.tagName) || e.ctrlKey || e.metaKey) return;
  if (e.key === '+' || e.key === '=') zoomBy(1.5); if (e.key === '-') zoomBy(1 / 1.5);
  if (DIR[e.code]) { keys.add(e.code); route = []; if (seek) tell(''); seek = null; e.preventDefault(); }
  if (e.code === 'Enter' && target) { setLow(true); $('words').focus(); e.preventDefault(); }
});
addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', () => keys.clear());
$('words').onkeydown = e => { if (e.key === 'Escape') { cv.focus(); e.stopPropagation(); } }; // first out of the words, then out of the box

/* ---------- watching from the sky ---------- */
// Drag to look anywhere, scroll or pinch to come nearer. With no hand on it, the view goes back to following somebody.
let sky = null, zoom = null; // sky: the middle of a view moved by hand, in village dots. zoom: enlarged so many times, or as usual
const middle = () => [cam.x + (lo.width - cam.side) / 2, cam.y + lo.height / 2];
const closest = 6, usual = () => innerWidth > 760 && (me || picked) ? 3 : 2;
function zoomBy(f, px, py) {
  if (!cam) return;
  const dpr = devicePixelRatio || 1, least = cam.least / dpr, was = zoom ?? usual(), next = Math.max(least, Math.min(closest, was * f)), K = enlarge(next * dpr, cam.least);
  if (!me && !picked || sky) { // the spot under the hand stays under the hand
    const [mx, my] = sky || middle(), sx = px === undefined ? 0 : px * dpr - (cv.width - cam.side * cam.K) / 2, sy = py === undefined ? 0 : py * dpr - cv.height / 2;
    sky = [mx + sx / cam.K - sx / K, my + sy / cam.K - sy / K];
  }
  zoom = next;
}
const enlarge = (k, least) => Math.max(least, k < 1.6 ? k : Math.round(k)); // whole dots, but for the widest view
const follow = () => { sky = zoom = null; };
$('nearer').onclick = () => zoomBy(1.5); $('farther').onclick = () => zoomBy(1 / 1.5); $('follow').onclick = () => { follow(); cv.focus(); };
cv.addEventListener('wheel', e => { e.preventDefault(); zoomBy(Math.exp(-Math.max(-150, Math.min(150, e.deltaMode ? e.deltaY * 33 : e.deltaY)) * (e.ctrlKey ? .01 : .002)), e.clientX, e.clientY); }, { passive: false });

const hands = new Map(); let dragged = false;
cv.onpointerdown = e => { if (e.button) return; if (!hands.size) dragged = false; hands.set(e.pointerId, [e.clientX, e.clientY, e.clientX, e.clientY]); try { cv.setPointerCapture(e.pointerId); } catch { /* the hand is already gone */ } };
cv.onpointermove = e => {
  const h = hands.get(e.pointerId); if (!h || !cam) return;
  const spread = () => { const [a, b] = [...hands.values()]; return b ? [Math.hypot(a[0] - b[0], a[1] - b[1]), (a[0] + b[0]) / 2, (a[1] + b[1]) / 2] : null; }, before = spread();
  if (!dragged && !before && Math.hypot(e.clientX - h[2], e.clientY - h[3]) < 8) return; // a shaky tap is still a tap
  const dx = e.clientX - h[0], dy = e.clientY - h[1], k = (devicePixelRatio || 1) / cam.K / hands.size; h[0] = e.clientX; h[1] = e.clientY; dragged = true; cv.classList.add('held');
  const [x, y] = sky || middle(); sky = [x - dx * k, y - dy * k];
  const after = spread(); if (before && before[0] > 20) zoomBy(after[0] / before[0], after[1], after[2]);
};
const letGo = e => { const h = hands.get(e.pointerId); hands.delete(e.pointerId); if (!hands.size) cv.classList.remove('held'); if (h && e.type === 'pointerup' && !dragged) tap(e); };
cv.onpointerup = cv.onpointercancel = letGo;
function tap(e) {
  if (!S || !cam) return;
  const at = cv.width / cv.clientWidth, x = (e.clientX * at / cam.K + cam.x) / T - .5, y = (e.clientY * at / cam.K + cam.y) / T - .5;
  const hit = S.people.map(p => [p, posAt(p, now())]).find(([p, [a, b]]) => !HIDDEN.includes(p.act) && Math.hypot(a - x, b - .5 - y) < 1);
  if (hit) pick(hit[0].id);
  if (seek) tell(''); seek = null; if (me) sky = null;
  if (me) route = (findPath([me.x, me.y], [x, y]) || []).slice(1);
}

const HIDDEN = ['sleep', 'baby', 'explore'];
let sentAt = 0, sent = '';
function walk(dt) {
  if (!me) return;
  if (seek) {
    const to = person(seek), [tx, ty] = to ? posAt(to, now()) : [], far = to && Math.hypot(tx - me.x, ty - me.y), away = to?.act === 'explore' && !to.path;
    if (!to) { seek = null; route = []; tell(''); }
    else if (!away && (far < 1.8 && far > .9 && Math.abs(ty - me.y) < .5 || far < 4 && soughtAt && !route.length)) { // at their side, or as near as the ground allows
      seek = null; route = []; hold(to.id); if (Math.abs(tx - me.x) > .01) facing.set(myId, tx - me.x);
      tell(to.act === 'sleep' ? `${to.name} is asleep. Speak to wake them.` : `${to.name} stops and turns to you.`);
      if (!matchMedia('(pointer: coarse)').matches) $('words').focus();
    } else if (performance.now() - soughtAt > 700) { soughtAt = performance.now(); const near = me.x < tx ? -1.5 : 1.5, from = [me.x, me.y]; route = ([near, -near].map(d => [Math.round(tx + d), Math.round(ty)]).filter(q => !blocked(...q) && !isSea(...q)).map(q => findPath(from, q)).find(Boolean) || findPath(from, [tx, ty]) || []).slice(1); }
  }
  let dx = 0, dy = 0;
  for (const k of keys) { dx += DIR[k][0]; dy += DIR[k][1]; }
  if (!dx && !dy && route.length) {
    dx = route[0][0] - me.x; dy = route[0][1] - me.y;
    if (Math.hypot(dx, dy) < .12) { route.shift(); dx = dy = 0; }
  }
  const len = Math.hypot(dx, dy);
  if (len) {
    if (!hands.size) sky = null; // once you walk, the view comes back to you
    const s = Math.min(4 * dt, route.length ? len : 9) / len, at = [Math.round(me.x), Math.round(me.y)], free = (x, y) => { const to = [Math.round(x), Math.round(y)]; return `${to}` === `${at}` || canStep(...at, ...to) && to[0] >= 0 && to[1] >= 0 && to[0] < W && to[1] < H; };
    if (free(me.x + dx * s, me.y)) me.x += dx * s;
    if (free(me.x, me.y + dy * s)) me.y += dy * s;
  }
  const at = `${me.x.toFixed(2)},${me.y.toFixed(2)}`;
  if (at !== sent && performance.now() - sentAt > 250 && ws.readyState === 1) {
    sent = at; sentAt = performance.now(); ws.send(JSON.stringify({ t: 'move', x: +me.x.toFixed(2), y: +me.y.toFixed(2) }));
  }
  let best = 4; const was = target; target = null; let kept = null;
  for (const p of S.people) { // sleepers can be woken from their door
    const [x, y] = posAt(p, now()), d = Math.hypot(x - me.x, y - me.y);
    if (d < best && p.age >= 4 && (p.act !== 'explore' || p.path)) { best = d; target = p.id; }
    if (p.id === partner && !seek) { if (d < 5 && (p.act !== 'explore' || p.path)) kept = p.id; else partner = null; } // a passer-by does not come between you
  }
  target = kept || target;
  const T0 = person(target), label = !T0 ? 'Walk up to someone to talk'
    : `${kept ? 'Talking with' : 'Talk to'} ${T0.name}${T0.act === 'sleep' ? ', who is asleep' : ''}${T0.faces.includes(myName.toLowerCase()) ? ', who knows you are the Creator' : ''}`;
  if (label !== $('to').textContent) $('to').textContent = label;
  if (target !== was) for (const b of $('speak').querySelectorAll('input, #send, #reveal, [data-give]')) b.disabled = !target;
  if (waiting && (person(waiting)?.say?.at || 0) > heardAt) { const p = person(waiting); waiting = null; tell(''); answer(p); }
}
// Their answer, spoken to you: a face, a name, and words that arrive as they are said.
let typing = 0, answered = 0;
function answer(p) {
  if (!low) return; // with the box away, their words float over their head instead
  answered = p.say.at; // the box shows it, so no bubble as well
  const text = p.say.text, out = $('said').querySelector('p'); $('said').hidden = false; face($('said').querySelector('canvas'), p, 4); $('said').querySelector('b').textContent = p.name;
  clearInterval(typing); let n = calm.matches ? text.length : 0; out.textContent = text.slice(0, n);
  typing = setInterval(() => { out.textContent = text.slice(0, n += 2); if (n >= text.length) clearInterval(typing); }, 30);
}

/* ---------- drawing ---------- */
// The world is drawn small, one dot per pixel, then enlarged by a whole number. Only words are drawn at full size.
const lo = document.createElement('canvas'), l = lo.getContext('2d'), veil = document.createElement('canvas'), v = veil.getContext('2d');
const ground = art.paintGround();
const shows = say => say && now() - say.at < 5000 + say.text.length * 45;
const darkness = h => h < 5 || h >= 21 ? .66 : h < 7 ? .66 * (7 - h) / 2 : h > 18 ? .66 * (h - 18) / 3 : 0;
const rnd = (x, y) => (((x * 73856093) ^ (y * 19349663)) >>> 0) % 1000 / 1000;
const facing = new Map();
const pool = (q, x, y, R) => { for (let j = -Math.round(R * .8); j <= R * .8; j++) { const w = Math.floor(Math.sqrt(Math.max(0, R * R - (j / .8) ** 2)) / 2) * 2; q.fillRect(Math.round(x) - cam.x - w, Math.round(y) + j - cam.y, w * 2, 1); } }; // a round pool of light
const put = (c, x, y, flip) => { x = Math.round(x) - cam.x; y = Math.round(y) - cam.y; if (x > lo.width || y > lo.height || x + c.width < 0 || y + c.height < 0) return; if (!flip) return l.drawImage(c, x, y); l.save(); l.translate(x + c.width, y); l.scale(-1, 1); l.drawImage(c, 0, 0); l.restore(); };

function drawBody(p, x, y, moving, t, act) { // x, y is where the feet are
  const still = calm.matches, afloat = isSea(Math.round((x - 8) / T), Math.round((y - 14) / T)), flip = facing.get(p.id) < 0, child = p.age < 14;
  if (afloat) {
    const bob = still ? 0 : Math.round(Math.sin(t / 600 + x / 9));
    if (act === 'voyage') put(art.sail, x - 13, y - 36 + bob);
    put(art.figure(p, 0, child), x - 13, y - 31 + bob, flip); put(art.boat, x - 19, y - 12 + bob, flip);
    l.fillStyle = '#dcebe0'; for (const i of [-17, 12]) l.fillRect(Math.round(x + i) - cam.x + (Math.floor(t / 400) % 2), Math.round(y + 3) - cam.y, 7, 1);
  } else {
    put(art.shadow(8), x - 8, y - 4);
    put(art.figure(p, moving && !still ? 1 + Math.floor(t / 160) % 2 : 0, child), x - 13, y - 28, flip);
  }
  if (!moving && act) put(art.tool(act, still ? 0 : Math.floor(t / 420) % 2), flip ? x - 25 : x - 1, y - 27, flip);
}
const JOBS_SEEN = ['farm', 'wood', 'flax', 'clay', 'stone', 'repair', 'build', 'fish', 'study', 'teach', 'eat', 'drink', 'care', 'experiment', 'play', 'create', 'read'];

function wrap(text, max) {
  const lines = [''];
  for (const w of text.split(' ')) { const a = lines.at(-1); if (a && g.measureText(`${a} ${w}`).width > max) lines.push(w); else lines[lines.length - 1] = a ? `${a} ${w}` : w; }
  return lines;
}
function bubble(x, y, text, u, size, room) { // u is one enlarged pixel
  g.font = `${size}px ${PIX}`; g.textAlign = 'left'; g.textBaseline = 'middle';
  const lines = wrap(text, size * 15), lh = Math.round(size * 1.15), w = Math.ceil((Math.max(...lines.map(a => g.measureText(a).width)) + size * 1.1) / u) * u, h = Math.ceil((lines.length * lh + size * .8) / u) * u;
  const left = Math.max(u * 2, Math.min(room - w - u * 2, Math.round((x - w / 2) / u) * u)), top = Math.max(u * 2, Math.round((y - h) / u) * u), q = (c, a, b, i, j) => { g.fillStyle = c; g.fillRect(a, b, i, j); };
  q('#2b1b2b', left - u, top, w + u * 2, h); q('#2b1b2b', left, top - u, w, h + u * 2);
  q('#f3ead0', left, top, w, h); q('#fff8e0', left, top, w, u); q('#cdb997', left, top + h - u, w, u);
  for (let i = 0; i < 3; i++) { q('#2b1b2b', x - u * (3 - i), top + h + u * i, u * (6 - 2 * i), u); if (i < 2) q('#f3ead0', x - u * (2 - i), top + h + u * (i - 1) + u * (i ? 0 : 0), u * (4 - 2 * i), u * 1); }
  g.fillStyle = '#2b1b2b'; lines.forEach((a, i) => g.fillText(a, left + size * .55, top + size * .45 + lh * (i + .5)));
}
function label(text, x, y, size, color) {
  g.font = `${size}px ${PIX}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#2b1b2b'; const o = Math.max(1, Math.round(size / 8)); for (const [a, b] of [[-o, 0], [o, 0], [0, -o], [0, o], [o, o], [-o, o], [0, o * 2]]) g.fillText(text, x + a, y + b);
  g.fillStyle = color; g.fillText(text, x, y);
}

let last = performance.now(), look = null;
function frame(t) {
  requestAnimationFrame(frame);
  const dt = Math.min(.1, (t - last) / 1000); last = t;
  const dpr = devicePixelRatio || 1, vw = innerWidth, vh = innerHeight, cw = Math.round(vw * dpr), ch = Math.round(vh * dpr);
  if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; }
  if (!S) return;
  walk(dt);
  if (!me && keys.size && cam) { const [x, y] = sky || middle(), far = 420 * dt * dpr / cam.K; let dx = 0, dy = 0; for (const k of keys) { dx += DIR[k][0]; dy += DIR[k][1]; } sky = [x + dx * far, y + dy * far]; }
  const n = now(), c = clock(S.born, n), storm = S.sky === 'storm', dark = Math.max(darkness(c.hour), storm ? .36 : S.sky === 'rain' ? .12 : 0);
  $('time').textContent = `Day ${c.day}, ${String(Math.floor(c.hour)).padStart(2, '0')}:${String(Math.floor(c.hour % 1 * 60)).padStart(2, '0')}${{ sun: c.hour < 6.5 || c.hour > 19 ? ', clear' : ', sunny', rain: ', raining', storm: ', thunderstorm', snow: ', snowing' }[S.sky]}${S.awake ? '' : '. Voices are resting'}`;

  // You, or whoever you picked, or for a passer-by whoever is speaking.
  const wide = $('win').offsetWidth, cover = vw > 760 && wide ? (wide + 12) * dpr : 0, least = Math.max((cw - cover) / (W * T), ch / (H * T)); // no farther than the edges of the map
  const K = enlarge((zoom ?? usual()) * dpr, least), side = cover / K, sheet = vw <= 760 && (wide || $('speak').offsetWidth);
  const talker = S.people.filter(p => shows(p.say)).sort((a, b) => b.say.at - a.say.at)[0], f = person(picked);
  const at = me ? [me.x, me.y] : f ? posAt(f, n) : talker ? posAt(talker, n) : [23, 19];
  if (!look || calm.matches) look = [...at]; else { const e = Math.min(1, dt * (me ? 7 : 1.6)); look[0] += (at[0] - look[0]) * e; look[1] += (at[1] - look[1]) * e; }
  const lw = Math.ceil(cw / K), lh = Math.ceil(ch / K), hold = (size, view, p) => size <= view ? Math.round((size - view) / 2) : Math.round(Math.max(0, Math.min(size - view, p)));
  if (lo.width !== lw || lo.height !== lh) { lo.width = veil.width = lw; lo.height = veil.height = lh; }
  if (sky) { const within = (p, size, view) => size <= view ? size / 2 : Math.max(view / 2, Math.min(size - view / 2, p)); sky = [within(sky[0], W * T, lw - side), within(sky[1], H * T, lh)]; look = [(sky[0] - 8) / T, sky[1] / T]; }
  const high = sky ? .5 : sheet ? .29 : me ? .36 : .5; if (cam && !sky && cam.high !== high) look[1] += (high - cam.high) * lh / T; // the view glides from one to the other
  cam = { K, side, least, high, x: hold(W * T, lw - side, look[0] * T + 8 - (lw - side) / 2), y: hold(H * T, lh, look[1] * T - lh * high) };
  $('follow').hidden = !sky && zoom === null;
  const snow = S.sky === 'snow', evening = c.hour >= 17.5 || c.hour < 6, still = calm.matches, tick = still ? 0 : t;

  l.fillStyle = '#2a4164'; l.fillRect(0, 0, lw, lh);
  l.drawImage(ground, -cam.x, -cam.y);
  for (let i = 0; i < 150; i++) { // light on the water
    const x = 49 * T + Math.floor(rnd(i, 3) * 15 * T), y = Math.floor(rnd(i, 5) * H * T), p = (tick / 900 + rnd(i, 9) * 6) % 6;
    if (p < 2 && isSea(x >> 4, y >> 4)) { l.fillStyle = p < 1 ? '#93c1bf' : '#5f97a8'; l.fillRect(x - cam.x + (p < 1 ? 1 : 0), y - cam.y, p < 1 ? 4 : 7, 1); }
  }
  PLOTS.forEach((q, i) => { const p = S.people.find(p => p.plot === i); put(art.field(p?.land || 0, p?.crop || 0), q.x * T, q.y * T); });
  if (snow) { l.fillStyle = '#e8eef8a6'; l.fillRect(0, 0, 47 * T - cam.x, lh); }

  const things = [], add = (y, draw) => things.push([y, draw]);
  for (const q of art.FOREST) if (q.x > cam.x - 20 && q.x < cam.x + lw + 20 && q.y > cam.y && q.y < cam.y + lh + 44) add(q.y, () => { put(q.c, q.x - (q.c.width >> 1), q.y - q.c.height + 2); });
  const lit = [], glow = (x, y, r) => lit.push([x, y, r]);
  for (const [key, r] of Object.entries(SITES)) {
    const st = S.sites[key], i = key.startsWith('house') ? +key.slice(5) : -1, here = i < 0 || S.people.some(p => p.home === i), warm = evening && here && (c.hour < 23 && c.hour > 6 || key === 'lighthouse');
    const x = r.x * T, y = (r.y + r.h) * T, raising = S.project?.key === key;
    if (!st.level && !raising) continue;
    add(y - 2, () => {
      if (st.level) {
        const b = art.building(key, i < 0 ? 1 : st.level, warm);
        l.fillStyle = '#2a1c4a4d'; l.fillRect(x - cam.x + 2, y - cam.y - 2, r.w * T + 4, 5); l.fillRect(x - cam.x + r.w * T - 2, y - cam.y - 18, 7, 16); put(b, x - 3, y - b.height + 2);
        if (key === 'windmill') put(art.sails(Math.floor(tick / (storm ? 50 : 130)) % 8), x + r.w * 8 - 33, y - 84);
        if (key === 'watermill') put(art.wheel(Math.floor(tick / 160) % 4), x + 30, y - 32);
        if (i >= 0 && here && st.level > 1 && !storm) for (let k = 0; k < 4; k++) { const a = (tick / 1400 + k) % 4; l.fillStyle = a < 2 ? '#dcdbccaa' : '#dcdbcc55'; l.fillRect(Math.round(x + 48 + Math.sin(a * 2) * 2 + a * 2) - cam.x, Math.round(y - 58 - a * 7) - cam.y, 3 + (a | 0), 3); }
      }
      if (raising) {
        if (!st.level) { put(art.stakes(r.w * T, r.h * T), x, y - r.h * T); const b = art.building(key, i < 0 ? 1 : 2, false), up = Math.floor(b.height * S.project.done); if (up > 2) l.drawImage(b, 0, b.height - up, b.width, up, x - 3 - cam.x, y + 2 - up - cam.y, b.width, up); }
        put(art.scaffold(r.w * T + 6), x - 3, y - 48); put(art.logs, x - 14, y - 6);
      }
    });
    if (warm && st.level) glow(x + r.w * 8, key === 'lighthouse' ? y - 66 : y - 10, key === 'lighthouse' ? 90 : 34);
  }
  add((OAK.y + 1) * T, () => { put(art.shadow(36), OAK.x * T + 16 - 36, (OAK.y + 1) * T - 20); put(art.oak, OAK.x * T + 16 - 42, (OAK.y + 1) * T - 88); });
  add((WELL.y + 1) * T, () => put(art.well, WELL.x * T - 6, (WELL.y + 1) * T - 34));
  const [fx, fy] = [FIRE[0] * T + 16, (FIRE[1] + 1) * T];
  add(fy - 4, () => { put(art.embers, fx - 9, fy - 9); if (evening && !storm) put(art.flames(Math.floor(tick / 130) % 4), fx - 9, fy - 25); });
  if (evening && !storm) glow(fx, fy - 10, 64);
  S.graves.slice(-14).forEach((_, i) => { const x = (PLACES.graves[0] - 3 + i % 7) * T, y = (PLACES.graves[1] - 1 + Math.floor(i / 7) * 2) * T; add(y + 13, () => put(art.grave, x + 2, y)); });
  const [sx, sy] = PLACES.stone; for (const [a, b, k] of [[-22, 4, 0], [14, -4, 2], [2, 14, 1]]) add(sy * T + b + 14, () => put(art.ROCKS[k], sx * T + a, sy * T + b));
  add(PLACES.wood[1] * T + 6, () => put(art.logs, PLACES.wood[0] * T + 14, PLACES.wood[1] * T - 8));
  if (!c.night) for (let i = 0; i < 9; i++) { // hens by the doors, sheep on the south meadow
    const bird = i < 5, bx = bird ? [11, 19, 36, 30, 12][i] : 14 + i * 3, by = bird ? [11, 11, 11, 31, 31][i] : 32, s = tick / 5200 + i * 2.4, x = bx * T + Math.round(Math.sin(s) * 14 + Math.sin(s * 2.7) * 5), y = by * T + Math.round(Math.cos(s * .8) * 5);
    add(y + 9, () => put(bird ? art.hen : art.sheep, x, y - (bird && Math.floor(tick / 300 + i) % 5 === 0 ? 1 : 0), Math.cos(s) + Math.cos(s * 2.7) < 0));
  }

  const words = [];
  const stand = (p, x, y, moving, act) => { const X = x * T + 8, Y = y * T + 14; add(Y, () => drawBody(p, X, Y, moving, t, act)); if (dark > .3) glow(X, Y - 12, 24); return [X, Y - (p.age < 14 ? 26 : 32)]; };
  for (const p of S.people) {
    const [x, y] = posAt(p, n), moving = p.path && (n - p.t0) / 1000 * 1.6 < p.path.length - 1;
    if (HIDDEN.includes(p.act) && !moving) continue;
    if (moving) { const [nx] = posAt(p, n + 250); if (Math.abs(nx - x) > .02) facing.set(p.id, nx - x); }
    else if (p.talking || shows(p.say)) { const o = me && Math.hypot(me.x - x, me.y - y) < 5 ? me : S.people.find(o => o !== p && Math.hypot(o.x - x, o.y - y) < 4.5); if (o && o.x !== x) facing.set(p.id, o.x - x); }
    const [X, Y] = stand(p, x, y, moving, !p.talking && JOBS_SEEN.includes(p.act) ? p.act : p.act === 'voyage' ? 'voyage' : null);
    words.push({ X, Y, name: p.name, say: waiting === p.id ? '. . .' : shows(p.say) && p.say.at !== answered ? p.say.text : '', act: S.players.some(q => q.with === p.id) && p.talking && !moving ? 'Listening' : p.talking || moving ? '' : doing(p), me: target === p.id });
  }
  for (const q of S.players) {
    const mine = q.id === myId && me, [x, y] = mine ? [me.x, me.y] : [q.x, q.y], was = q.px ?? x; if (Math.abs(x - was) > .01) { facing.set(q.id, x - was); q.moved = t; } q.px = x;
    if (q.glow && n - q.glow < 12000) glow(x * T + 8, y * T, 80), add(y * T + 13, () => { l.fillStyle = '#fff2b8'; for (let i = 0; i < 24; i++) { const a = i / 24 * 6.283 + tick / 2600, r = 20 + (i % 3) * 7 + (tick / 90 + i * 5) % 9; l.fillRect(Math.round(x * T + 8 + Math.cos(a) * r) - cam.x, Math.round(y * T - 2 + Math.sin(a) * r * .8) - cam.y, 2, 2); } });
    const [X, Y] = stand({ ...art.TRAVELLER, id: q.id, age: 30 }, x, y, t - (q.moved || -999) < 200, null);
    words.push({ X, Y, name: q.name, say: shows(q.say) ? q.say.text : '', act: '', you: true });
  }
  things.sort((a, b) => a[0] - b[0]); for (const [, draw] of things) draw();

  if (snow || S.sky !== 'sun') for (let i = 0; i < (snow ? 200 : storm ? 260 : 130); i++) {
    const s = 1 + rnd(i, 7), x = Math.floor((rnd(i, 3) * lw + (snow ? Math.sin(tick / 900 + i) * 6 : -tick * (storm ? .12 : .03)) % lw + lw) % lw), y = Math.floor((rnd(i, 5) * lh + tick * (snow ? .018 * s : storm ? .5 : .3)) % lh);
    l.fillStyle = snow ? '#fff8f0' : i % 2 ? '#b8cdc8' : '#849fae'; if (snow) l.fillRect(x, y, s > 1.6 ? 2 : 1, s > 1.6 ? 2 : 1); else { l.fillRect(x, y, 1, 3); l.fillRect(x - 1, y + 3, 1, 3); }
  }
  if (dark > 0) { // night falls in flat steps, and lamps cut round holes in it
    v.globalCompositeOperation = 'source-over'; v.clearRect(0, 0, lw, lh); v.fillStyle = `rgba(26,22,68,${dark})`; v.fillRect(0, 0, lw, lh); v.globalCompositeOperation = 'destination-out';
    for (const [x, y, r] of lit) for (const q of [1, .72, .45]) { v.fillStyle = '#0006'; pool(v, x, y, r * q); }
    l.drawImage(veil, 0, 0);
    l.fillStyle = '#ffb04a1c'; for (const [x, y, r] of lit) pool(l, x, y, r * .6);
  }
  const beat = Math.floor(t / 9000), age = t % 9000; // a bolt now and then, never a full-screen flash
  if (storm && age < 260 && !still) { l.fillStyle = '#fff2b8'; let x = Math.floor((.15 + rnd(beat, 11) * .6) * (lw - side)); for (let y = 0; y < lh * .5; y += 2) { if (y % 10 === 0) x += Math.floor((rnd(beat, y) - .5) * 14); l.fillRect(x, y, 2, 2); } }

  g.imageSmoothingEnabled = false; g.drawImage(lo, 0, 0, lw * K, lh * K);
  const small = Math.round(20 * dpr), sx2 = q => (q - cam.x) * K, sy2 = q => (q - cam.y) * K, room = cw - side * K;
  const acts = [], placed = []; // names step up a line rather than print over each other
  for (const q of words.sort((a, b) => b.Y - a.Y)) if (!q.say) {
    const w = (q.name.length * .42 + 1) * small / K; let up = 0;
    while (placed.some(o => Math.abs(o.x - q.X) < (o.w + w) / 2 && Math.abs(o.y - q.Y + up) < small / K)) up += small / K;
    q.Y -= up; placed.push({ x: q.X, y: q.Y, w });
    label(q.name, sx2(q.X), sy2(q.Y) - small * .2, small, q.you ? '#f9df7c' : q.me ? '#ffd0c0' : '#fff8e0'); if (q.act && K / dpr > 2.4 && !acts.some(o => Math.abs(o.X - q.X) < 34 && Math.abs(o.Y - q.Y) < 9) && acts.push({ X: q.X, Y: q.Y + up })) label(q.act, sx2(q.X), sy2(q.Y + up + 38), Math.round(20 * dpr), '#ebd59a'); }
  soundscape({ c, sky: S.sky, x: look[0], people: S.people.filter(p => !p.path && !p.talking && Math.hypot(p.x - look[0], p.y - look[1]) < 14), fire: evening && !storm ? Math.hypot(FIRE[0] - look[0], FIRE[1] - look[1]) : 99 });
  for (const q of words) if (q.say) bubble(sx2(q.X), sy2(q.Y) - 4 * K, q.say, K, Math.round(20 * dpr), room);
}
document.fonts?.load(`16px ${PIX}`);
connect(); requestAnimationFrame(frame);
