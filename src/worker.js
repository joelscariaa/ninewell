import { DurableObject } from 'cloudflare:workers';
import { DAY_MS, clock, posAt, blocked, isSea, arrived, findPath, W, H } from '../public/world.js';
import { wakeWorld, step, findPair, remember, note, bond, lesson, give, climate, setSky, rouse, stage, ageOf, isBaby, siteName, costOf, publish, readBook, PASTIMES, WORKS, STAGES, FACTS, MAJOR, heed, propose, askedBy, clamp, dist, openly } from './sim.js';
import { PEOPLE, BY_ID, BY_NAME, generation } from './people.js';
import { budget, speak, answer, plainAnswer, knows, gossip, reflect, compose, openBook, study, recount, christen, DOING, CREATOR_LIMIT } from './minds.js';

const TICK = 5000;
const SKY_REST = 30000; // shared by all visitors, so the sky cannot be made to flicker
// The name everyone sees. Only typing the CREATOR_KEY secret gives it, so nobody else can enter under it.
const CREATOR = 'Joel Scaria';
const wait = ms => new Promise(r => setTimeout(r, ms));

export class World extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      this.s = wakeWorld(await ctx.storage.get('ninewell'), Date.now());
      const kept = await ctx.storage.get('culture'); // works and conversations outlast the short log, and belong to this village only
      this.culture = kept?.born === this.s.born ? kept : { born: this.s.born, next: 1, works: [], talks: [] };
      const pages = await ctx.storage.get('chronicle'), post = await ctx.storage.get('letters');
      this.pages = pages?.born === this.s.born ? pages : this.oldDays();
      this.post = post?.born === this.s.born ? post : { born: this.s.born, next: 1, letters: [] };
      await this.save(); // a reset must not be undone by a restart
      for (const p of Object.values(this.s.people)) p.talk = 0; // a restart ends any conversation
      this.s.ai.restUntil = 0;
      this.listening = new Set(); this.kept = new Map();
    });
  }

  // Each visitor lives on their own socket, so they vanish when it closes and survive hibernation.
  players(except) {
    return this.ctx.getWebSockets().filter(w => w !== except).map(w => w.deserializeAttachment()).filter(a => a?.name).map(({ creator, gaveAt, ...a }) => a);
  }
  save() { return this.ctx.storage.put('ninewell', this.s); }
  keep() { // shortcut: one stored value, so only the latest 300 works and 60 conversations; give each its own row to keep more
    this.culture.works = this.culture.works.slice(-300); this.culture.talks = this.culture.talks.slice(-60);
    return this.ctx.storage.put('culture', this.culture);
  }

  // A village older than its books starts them with what it still knows about its own past.
  oldDays() {
    const s = this.s, name = id => BY_ID[id]?.name || id, all = Object.values(s.people), today = clock(s.born, s.last).day, was = ['invention', 'birth', 'wedding'];
    const firsts = [...new Map(this.culture.works.toReversed().map(w => [w.kind, w])).values()], raised = Object.keys(WORKS).filter(k => s.sites[k].level && !s.log.some(e => e.kind === 'built' && e.text.includes(siteName(k)))).map(siteName);
    const facts = [
      { day: 1, kind: 'turn', text: 'After the great flood, nine people began again between the forest and the sea.' },
      ...s.inventions.map(i => ({ day: i.day, kind: 'invention', text: `${name(i.by)} made the village's first ${i.name}.` })),
      ...all.filter(p => p.bornAt).map(p => ({ day: clock(s.born, p.bornAt).day, kind: 'birth', text: `${name(p.id)} joined the family of ${BY_ID[p.id].parents.map(name).join(' and ')}.` })),
      ...all.filter(p => p.wed && p.id < p.wed).map(p => ({ day: p.since, kind: 'wedding', text: `${name(p.id)} and ${name(p.wed)} were married under the great oak.` })),
      ...firsts.map(w => ({ day: w.day, kind: 'turn', text: w.kind === 'read' ? `${name(w.by)} read about ${w.title}, the oldest reading anyone remembers.` : `${name(w.by)} made "${w.title}", the oldest ${w.kind} the village still has.` })),
      ...(raised.length ? [{ day: today, kind: 'built', text: `By the day this book was begun, the village had raised together: ${raised.join(', ')}.` }] : []),
      ...s.log.filter(e => FACTS.includes(e.kind) && !was.includes(e.kind)),
    ].sort((a, b) => a.day - b.day);
    const pages = { born: s.born, days: [], told: 0, history: [] };
    s.fresh = []; for (const f of facts) this.enter(pages, f);
    return pages;
  }
  enter(pages, { day, kind, text }) {
    if (MAJOR.includes(kind)) { pages.history.push({ day, kind, text }); pages.history = pages.history.slice(-4000); }
    let d = pages.days.find(d => d.day === day);
    if (!d) { pages.days.push(d = { day, facts: [] }); pages.days = pages.days.slice(-400); } // shortcut: one stored value, so the oldest days fall away after 400; give each its own row to keep more
    if (d.facts.length < 25 && !d.facts.includes(text)) d.facts.push(text);
    return d;
  }
  async record() {
    if (!this.s.fresh.length) return;
    for (const f of this.s.fresh.splice(0)) this.enter(this.pages, f);
    await this.ctx.storage.put('chronicle', this.pages);
  }

  async wake() {
    if (await this.ctx.storage.getAlarm() === null) await this.ctx.storage.setAlarm(Date.now() + 100);
  }

  async alarm() {
    // Book the next tick first, so an error below can never stop the world.
    await this.ctx.storage.setAlarm(Date.now() + TICK);
    try {
      const now = Date.now(), seen = this.s.log.at(-1);
      this.lead(now); this.stay(now);
      const c = step(this.s, now);
      this.sendLog(seen);
      await this.record();
      this.send(this.view());
      if (!this.busy && budget(this.s, now).village) this.ctx.waitUntil(this.mindWork(now, c));
      this.ticks = (this.ticks || 0) + 1;
      if (this.ticks % 6 === 0) await this.save();
    } catch (e) { console.error('tick failed:', e.stack); }
  }

  async mindWork(now, c) {
    this.busy = true;
    try {
      const sleeper = c.hour >= 21 && Object.values(this.s.people).find(p => !isBaby(p, now) && p.reflected < c.day - (Object.keys(this.s.people).length > 12 && !p.asked)); // a full village dreams every other night, or at once when somebody waits for an answer
      if (sleeper) return await this.dream(sleeper, now, c);
      const finder = Object.values(this.s.people).find(p => p.found && !this.listening.has(p.id));
      if (finder) return await this.name(finder, now, c);
      const maker = now > (this.nextMake || 0) && Object.values(this.s.people).find(p => (p.muse || p.book || p.page) && !this.listening.has(p.id));
      if (maker) { this.nextMake = now + 90000; return await (maker.muse ? this.make(maker, now, c) : maker.book ? this.read(maker, now, c) : this.write(maker, now, c)); }
      if (now < (this.nextTalk || 0)) return;
      const pair = findPair(this.s, now);
      if (pair) await this.converse(...pair, c);
    } catch (e) { console.error('mind work failed:', e.stack); }
    finally { this.busy = false; }
  }

  async dream(p, now, c) {
    const r = await reflect(this.env, this.s, now, c, p);
    if (!r) return;
    p.reflected = c.day;
    p.thought = r.thought; p.goal = r.goal; p.plan = r.plan; p.wish = r.wish; p.question = r.question || p.question;
    p.calling = r.calling || p.calling; p.evening = r.evening; p.wonder = r.wonder || p.wonder;
    p.later = r.later; p.creed = r.creed || p.creed; p.asked = p.hope = null;
    if (this.s.people[p.id] !== p) return;
    const before = this.s.log.at(-1);
    if (r.heart) heed(this.s, p, r.heart.do, r.heart.who, now);
    if (r.vote !== null && this.s.matter) this.s.matter.votes[p.id] = r.vote;
    if (r.propose) propose(this.s, p, r.propose.kind, r.propose.words, now);
    this.sendLog(before);
    if (r.letter) await this.leave(p, r.letter, c);
    p.belief = clamp(p.belief + r.belief, 0, 100);
    remember(p, c.day, r.lasting, 3);
    if (r.thought) this.log('thought', r.thought, p.id);
    const seen = this.s.log.at(-1);
    rouse(this.s, p, 1.5, now);
    this.sendLog(seen);
    await this.save();
  }

  // Words left under the oak. Only the Creator reads them.
  async leave(p, text, c) {
    p.wrote = c.day;
    this.post.letters.push({ id: this.post.next++, by: p.id, name: BY_ID[p.id].name, day: c.day, at: Date.now(), text });
    this.post.letters = this.post.letters.slice(-200);
    remember(p, c.day, `I left a letter for the Creator under the oak: "${text}"`, 3);
    this.log('letter', `${BY_ID[p.id].name} left a letter under the great oak.`, p.id);
    await this.ctx.storage.put('letters', this.post);
    this.showLetters();
  }
  showLetters(only) {
    for (const w of only ? [only] : this.ctx.getWebSockets()) if (w.deserializeAttachment()?.creator) this.send({ t: 'letters', letters: this.post.letters.slice(-60).reverse() }, w);
  }
  async dreamOf(ws, m) {
    const l = this.post.letters.find(l => l.id === m.id), text = String(m.text ?? '').replace(/\s+/g, ' ').trim().slice(0, 140), p = l && this.s.people[l.by];
    if (!text || !l || l.reply) return;
    if (!p) return this.send({ t: 'silent', why: `${l.name} is no longer living.` }, ws);
    l.reply = text; p.dreams = [...p.dreams, text].slice(-3);
    await this.ctx.storage.put('letters', this.post); await this.save();
    this.send({ t: 'silent', why: `${l.name} will dream of it tonight.` }, ws); this.showLetters();
  }
  async name(p, now, c) {
    const place = this.s.found.find(f => f.key === p.found && !f.name), r = place && await christen(this.env, this.s, now, c, p, place);
    if (!place || r || (p.lost = (p.lost || 0) + 1) > 2) p.found = null;
    if (!r) return;
    Object.assign(place, r); p.lost = 0;
    p.news = { from: null, hops: 0, text: `I named the place I found ${r.name}. ${r.tale}`.slice(0, 260) };
    remember(p, c.day, `I named the place I found ${r.name}.`, 5);
    this.log('found', `${BY_ID[p.id].name} named it ${r.name}: "${r.tale}"`, p.id);
    await this.save();
  }
  async write(p, now, c) {
    await this.record();
    const days = this.pages.days, facts = days.filter(d => d.day > this.pages.told).flatMap(d => d.facts.map(text => ({ day: d.day, text }))).slice(-14);
    if (!facts.length) { p.page = 0; return; }
    const r = await recount(this.env, this.s, now, c, p, facts, days.findLast(d => d.title));
    if (!r) { p.page--; return; }
    p.page = 0; this.pages.told = c.day;
    let d = days.find(d => d.day === c.day); if (!d) days.push(d = { day: c.day, facts: [] });
    Object.assign(d, r, { by: p.id });
    await this.ctx.storage.put('chronicle', this.pages);
    remember(p, c.day, `I wrote a page of the chronicle, "${r.title}".`, 3);
    this.log('art', `${BY_ID[p.id].name} wrote a page of the village chronicle: "${r.title}".`, p.id);
    await this.save();
  }

  // A finished evening's work, or a page read, joins the village shelf.
  async shelve(p, work, tell) {
    const seen = this.s.log.at(-1), now = Date.now();
    this.culture.works.push({ id: this.culture.next++, by: p.id, day: clock(this.s.born, now).day, at: now, ...work });
    tell(now); this.sendLog(seen);
    await this.keep(); await this.save();
  }
  async make(p, now, c) {
    const works = this.culture.works.filter(w => w.kind !== 'read');
    const w = await compose(this.env, this.s, now, c, p, works.filter(w => w.by === p.id).slice(-12), works.filter(w => w.by !== p.id).slice(-3));
    if (w) await this.shelve(p, w, at => publish(this.s, p, w, at)); else p.muse--; // after three failures the moment has passed
  }
  async read(p, now, c) {
    let book;
    try { book = await openBook(p.wonder || p.calling || 'village life', p.lore.map(l => l.title), this.s.inventions.some(i => ['steam engine', 'dynamo'].includes(i.key))); } catch (e) { console.error('no book:', e.message); }
    const r = book && await study(this.env, this.s, now, c, p, book);
    if (r) await this.shelve(p, { kind: 'read', title: book.title, text: r.learned, thought: r.thought, url: book.url }, at => readBook(this.s, p, book.title, r, at));
    else if (!--p.book || !book) { p.book = 0; p.wonder = ''; }
  }

  async converse(a, b, c) {
    const lines = [], rumour = gossip(a, b), news = a.news;
    let me = a, other = b;
    const talk = { at: Date.now(), day: c.day, hour: Math.floor(c.hour), a: a.id, b: b.id, lines: [] };
    for (let i = 0; i < 4; i++) {
      // The lock outlasts one slow reply, and expires by itself if this run dies.
      a.talk = b.talk = Date.now() + 45000;
      const r = await speak(this.env, this.s, Date.now(), c, me, other, lines, rumour);
      if (!r) break;
      lines.push({ who: BY_ID[me.id].name, say: r.say });
      this.voice(me, r, other.id);
      if (!talk.lines.length) this.culture.talks.push(talk);
      talk.lines.push([me.id, r.say]);
      this.log('talk', r.say, me.id, other.id);
      remember(me, c.day, r.remember);
      if (i === 0 && rumour) {
        remember(b, c.day, `${BY_ID[a.id].name} told me: ${r.say}`, 2);
        a.news = null;
        // News passes through at most three mouths, changing a little each time.
        if (news && news.hops < 2) b.news = { from: a.id, hops: news.hops + 1, text: `${BY_ID[a.id].name} told me: ${r.say}` };
      }
      this.send(this.view());
      await wait(3500 + r.say.length * 25);
      if (this.listening.has(a.id) || this.listening.has(b.id)) break; // a visitor interrupted
      [me, other] = [other, me];
    }
    if (lines.length > 1) {
      for (const [t, l] of [[a, b], [b, a]]) {
        const k = t.known.find(k => !l.known.includes(k));
        if (k && (t.bonds[l.id] || 0) >= 0) lesson(this.s, l, k, t.id, Date.now());
      }
    }
    for (const p of [a, b]) if (!this.listening.has(p.id)) p.talk = 0;
    this.nextTalk = Date.now() + 60000;
    if (talk.lines.length) await this.keep();
    await this.save();
  }

  voice(p, r, toId) {
    p.say = { text: r.say, at: Date.now() };
    p.belief = clamp(p.belief + r.belief, 0, 100);
    if (toId) {
      bond(p, toId, r.feeling);
      if (r.action && r.action !== 'follow') p.next = { do: r.action, who: r.action === 'visit' ? undefined : toId };
    }
  }

  log(...a) { this.send({ t: 'log', e: note(this.s, Date.now(), ...a) }); }
  sendLog(seen) {
    const at = this.s.log.lastIndexOf(seen);
    for (const e of this.s.log.slice(at + 1)) this.send({ t: 'log', e });
  }

  send(msg, only) {
    const text = JSON.stringify(msg);
    for (const w of only ? [only] : this.ctx.getWebSockets()) try { w.send(text); } catch { /* closing */ }
  }

  view() {
    const now = Date.now(), s = this.s;
    return {
      t: 'state', now, born: s.born, players: this.players(), homes: s.homes, sites: s.sites, project: s.project && { key: s.project, name: siteName(s.project), done: Math.min(1, s.sites[s.project].work / costOf(s, s.project)) }, works: Object.fromEntries(Object.entries(WORKS).map(([k, w]) => [k, w.name])), sky: climate(s, now).sky, inventions: s.inventions, elder: s.elder, customs: s.customs, matter: s.matter && { by: s.matter.by, what: askedBy(s.matter), yes: Object.values(s.matter.votes).filter(Boolean).length, no: Object.values(s.matter.votes).filter(v => !v).length }, graves: s.graves.map(({ def, ...g }) => g), found: s.found, awake: budget(s, now).village,
      people: Object.values(s.people).map(p => ({
        id: p.id, name: BY_ID[p.id].name, color: BY_ID[p.id].color, look: BY_ID[p.id].look, home: p.home, plot: BY_ID[p.id].plot ?? PEOPLE.indexOf(BY_ID[p.id]), parents: BY_ID[p.id].parents, gen: generation(p.id),
        age: ageOf(p, now), love: p.love, wed: p.wed, land: p.land, stage: stage(p), mind: p.mind, waking: STAGES[stage(p)], question: p.question, calling: p.calling, lore: p.lore.map(l => l.title), creed: p.creed, feuds: p.feuds, plan: p.later && [p.plan.do, p.later, p.evening], grasp: p.grasp,
        x: p.x, y: p.y, path: p.path, t0: p.t0, act: p.act?.do, boat: p.act?.boat, thirst: p.thirst, energy: p.energy, health: p.health, skill: p.skill, study: p.study, inv: p.inv, talking: p.talk > now, crop: p.crop, food: p.food,
        hunger: p.hunger, belief: p.belief, goal: p.goal, thought: p.thought, known: p.known, say: p.say,
        faces: p.faces, mem: p.mem.slice(-5).map(openly),
      })),
    };
  }

  // A small public summary, for home screen widgets.
  now() {
    const now = Date.now(), s = this.s, c = climate(s, now), last = k => this.culture.works.findLast(k), talk = this.culture.talks.at(-1), name = id => BY_ID[id]?.name || id;
    const work = last(w => w.kind !== 'read'), read = last(w => w.kind === 'read'), news = s.log.findLast(e => !['talk', 'visitor', 'thought'].includes(e.kind));
    return {
      day: c.day, hour: Math.floor(c.hour), minute: Math.floor(c.hour % 1 * 60), night: c.night, sky: c.sky, born: s.born, dayMs: DAY_MS, people: Object.keys(s.people).length,
      doing: Object.values(s.people).filter(p => !isBaby(p, now)).map(p => ({ name: name(p.id), act: p.talk > now ? 'talk' : p.act?.do || 'idle', doing: p.talk > now ? 'talking' : DOING[p.act?.do]?.replace('my ', 'their ').replace('our ', 'their ') || 'looking around', color: BY_ID[p.id].color })),
      building: s.project ? { name: siteName(s.project), done: Math.min(1, s.sites[s.project].work / costOf(s, s.project)) } : null,
      alerts: s.alerts, news: news && { text: news.text, at: news.at }, talk: talk && { at: talk.at, lines: talk.lines.slice(-2).map(([id, say]) => ({ who: name(id), say })) },
      work: work && { by: name(work.by), kind: work.kind, title: work.title, text: work.text, at: work.at }, read: read && { by: name(read.by), title: read.title, text: read.text, at: read.at },
    };
  }

  async fetch(req) {
    const path = new URL(req.url).pathname, json = v => Response.json(v, { headers: { 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' } });
    if (path !== '/ws') { await this.wake(); return json(path === '/chronicle' ? { days: this.pages.days.toReversed(), history: this.pages.history } : path === '/now' ? this.now() : { works: this.culture.works.slice(-80).reverse(), talks: this.culture.talks.slice(-40).reverse() }); }
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('Expected a WebSocket', { status: 426 });
    await this.wake();
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({});
    this.send({ t: 'history', log: this.s.log }, server);
    this.send(this.view(), server);
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws, raw) {
    const me = ws.deserializeAttachment() || {};
    let m;
    try { m = JSON.parse(typeof raw === 'string' && raw.length < 2000 ? raw : ''); } catch { return ws.close(1008, 'Bad message'); }
    if (m?.t === 'enter' && !me.name) {
      const key = this.env.CREATOR_KEY?.trim().toLowerCase(), creator = !!key && String(m.name ?? '').trim().toLowerCase() === key;
      const name = creator ? CREATOR : String(m.name ?? '').replace(/[^\p{L}\p{M}\p{N} '-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 20);
      if (!name) return this.send({ t: 'denied', why: 'Type a name to enter.' }, ws);
      if (BY_NAME[name.toLowerCase()]) return this.send({ t: 'denied', why: `${name} already lives here. Choose another name.` }, ws);
      if (!creator && name.toLowerCase() === CREATOR.toLowerCase()) return this.send({ t: 'denied', why: 'That name is taken. Choose another name.' }, ws);
      const p = { id: crypto.randomUUID(), name, x: 24, y: 20, creator };
      ws.serializeAttachment(p);
      this.send({ t: 'welcome', id: p.id, name, creator }, ws);
      this.showLetters(ws);
      return this.send(this.view());
    }
    if (!me.name) return ws.close(1008, 'Enter first');
    if (m?.t === 'move') {
      const x = clamp(m.x, 0, W - 1), y = clamp(m.y, 0, H - 1);
      if (blocked(Math.round(x), Math.round(y)) && !isSea(Math.round(x), Math.round(y))) return;
      ws.serializeAttachment({ ...me, x, y });
      this.send({ t: 'moved', id: me.id, x, y });
      if (this.lead(Date.now())) this.send(this.view());
    } else if (m?.t === 'with') { // somebody stops in front of a villager, or begins to type
      const p = this.near(me, 5).find(p => p.id === m.to); if (!p || me.with === p.id || this.weary(p.id, Date.now())) return;
      ws.serializeAttachment({ ...me, with: p.id }); this.stay(Date.now()); this.send(this.view());
    } else if (m?.t === 'say') await this.hear(ws, me, m);
    else if (['give', 'reveal', 'dream'].includes(m?.t) && !me.creator) this.send({ t: 'silent', why: 'Only the Creator can do that.' }, ws);
    else if (m?.t === 'give') await this.give(ws, me, m);
    else if (m?.t === 'sky') await this.weather(ws, m);
    else if (m?.t === 'dream') await this.dreamOf(ws, m);
    else if (m?.t === 'reveal') await this.reveal(ws, me);
  }

  near(me, range) {
    const now = Date.now();
    return Object.values(this.s.people).filter(p => !isBaby(p, now) && (p.act?.do !== 'explore' || !arrived(p, now)) && dist(posAt(p, now), [me.x, me.y]) <= range);
  }

  async hear(ws, me, m) {
    const text = String(m.text ?? '').replace(/\s+/g, ' ').trim().replace(/^\(+/, '').slice(0, 300);
    const p = text && this.reach(ws, me, m.to);
    if (!p) return;
    ws.serializeAttachment({ ...ws.deserializeAttachment(), say: { text, at: Date.now() }, with: p.id }); this.kept.delete(p.id);
    this.log('visitor', text, me.name, p.id);
    await this.respond(ws, me, p, text);
  }

  // The villager a visitor means, if they are close and not already answering somebody.
  reach(ws, me, id) {
    const p = this.near(me, 5).find(p => p.id === id);
    const why = !p ? 'They have walked away. Move closer and try again.'
      : this.listening.has(p.id) ? `${BY_ID[p.id].name} is still answering. Wait a moment and try again.` : '';
    if (why) this.send({ t: 'silent', why }, ws);
    return why ? null : p;
  }

  async give(ws, me, m) {
    const p = this.reach(ws, me, m.to), now = Date.now(), wait = Math.ceil(((me.gaveAt || 0) + 8000 - now) / 1000);
    if (!p) return;
    if (wait > 0) return this.send({ t: 'silent', why: `Your power returns in ${wait} seconds.` }, ws);
    const seen = this.s.log.at(-1), what = give(this.s, p, m.kind, me.name, now);
    if (!what) return;
    ws.serializeAttachment({ ...me, gaveAt: now, with: p.id }); this.kept.delete(p.id);
    if (knows(p, me.name)) p.belief = clamp(p.belief + 4, 0, 100);
    this.sendLog(seen);
    // A gift is only a miracle to those who already know who is giving it.
    await this.respond(ws, me, p, knows(p, me.name) ? `(${me.name} raises a hand and gives you, out of thin air, ${what}.)` : `(${me.name} kindly gives you ${what}.)`, 'gift');
  }

  // The sky changes and nobody can tell why: no name, no light, no witness.
  async weather(ws, m) {
    const now = Date.now(), wait = Math.ceil(((this.skyAt || 0) + SKY_REST - now) / 1000);
    if (wait > 0) return this.send({ t: 'silent', why: `The sky has only just turned. Try again in ${wait} seconds.` }, ws);
    if (!setSky(this.s, m.kind, now)) return;
    this.skyAt = now;
    this.send({ t: 'silent', why: 'The sky obeys. Nobody can tell it was you.' }, ws);
    this.send(this.view());
    await this.save();
  }

  // One villager stops, or wakes, faces the visitor and answers. kind is set when something was done, not said.
  async respond(ws, me, p, text, kind) {
    const now = Date.now(), fail = why => this.send({ t: 'silent', why }, ws);
    this.listening.add(p.id);
    try {
      const c = climate(this.s, now), job = kind || p.act?.do;
      [p.x, p.y] = arrived(p, now) ? posAt(p, now) : posAt(p, now).map(Math.round);
      p.path = null; p.until = 0; p.talk = now + 60000;
      this.send(this.view());

      const able = budget(this.s, now).creator;
      let r = able && await answer(this.env, this.s, now, c, p, me.name, text);
      p.act = null; // whatever they were doing is over
      const thought = !!r;
      if (!r) {
        r = plainAnswer(p, me.name, job);
        fail(!able && this.s.ai.used >= CREATOR_LIMIT || this.s.ai.spent
          ? 'Today\'s free AI thinking is used up, so that was a simple reply. It refills at midnight UTC.'
          : 'The villagers\' AI could not be reached, so that was a simple reply. Try again in a few seconds.');
      }
      p.chat.push({ with: me.name, text }, { with: me.name, me: true, text: r.say });
      p.chat = p.chat.slice(-12);
      this.voice(p, r);
      this.log('talk', r.say, p.id, me.name);
      const who = knows(p, me.name) ? `${me.name}, the Creator,` : `a traveller called ${me.name}`;
      if (!kind) remember(p, c.day, `${who} said to me: ${text}`, 2);
      if (thought) {
        remember(p, c.day, r.remember, 2);
        rouse(this.s, p, 1, Date.now());
        p.news ||= { from: null, hops: 0, text: kind ? `${who} did this in front of me: ${text}` : `${who} came to me and said: "${text}". I answered: "${r.say}"` };
        this.nextTalk = 0;
      }
      if (!kind) for (const o of this.near(me, 5)) if (o !== p && o.act?.do !== 'sleep')
        remember(o, c.day, `I overheard ${me.name} say to ${BY_ID[p.id].name}: ${text}`);

      // Talk turns into action: a promise made here is carried out, not just spoken.
      const then = r.action;
      if (then === 'follow') { p.follow = { id: me.id, until: Date.now() + 180000 }; p.act = { do: 'follow' }; }
      else if (then) {
        p.follow = null; p.next = { do: then };
        if (!['visit', 'rest', ...PASTIMES].includes(then)) p.plan = { do: then };
      }
      p.talk = Date.now() + (then ? 4000 : 20000); // otherwise stay a moment in case there is more
      this.lead(Date.now()); this.stay(Date.now());
      this.send(this.view());
      await this.save();
    } finally { this.listening.delete(p.id); }
  }

  // Whoever is being spoken to stays, until the visitor walks away, leaves, or five minutes pass without a word: nobody starves on their feet.
  // The silence is counted for the villager, whoever stands there, and only words or a gift end it. After it they have two minutes to themselves.
  weary(id, now) { const k = this.kept.get(id); if (k && now - k.last > 120000) this.kept.delete(id); else return !!k && now - k.since > 300000; return false; }
  stay(now) {
    for (const w of this.ctx.getWebSockets()) {
      const v = w.deserializeAttachment(); if (!v?.with) continue;
      const p = this.s.people[v.with];
      if (!p || this.weary(v.with, now) || dist(posAt(p, now), [v.x, v.y]) > 5) { w.serializeAttachment({ ...v, with: null }); continue; }
      if (p.follow || p.act?.do === 'sleep') continue;
      if (p.path) { [p.x, p.y] = arrived(p, now) ? posAt(p, now) : posAt(p, now).map(Math.round); p.path = null; }
      p.talk = Math.max(p.talk, now + 9000); // renewed with every beat
      this.kept.set(p.id, { since: this.kept.get(p.id)?.since ?? now, last: now });
    }
  }

  // Keeps followers at the heels of the visitor they agreed to walk with.
  lead(now) {
    let moved = false;
    for (const p of Object.values(this.s.people)) {
      if (!p.follow || this.listening.has(p.id)) continue;
      const to = p.follow.until > now && this.players().find(q => q.id === p.follow.id);
      if (!to) { p.follow = null; p.act = null; p.until = 0; continue; }
      const at = posAt(p, now);
      if (dist(at, [to.x, to.y]) < 2 || now - p.t0 < 900) continue;
      const path = findPath(at, [to.x, to.y]);
      if (!path || path.length < 3) continue;
      p.path = path.slice(0, -1); p.t0 = now; [p.x, p.y] = p.path.at(-1); p.act = { do: 'follow' };
      moved = true;
    }
    return moved;
  }

  async reveal(ws, me) {
    const day = clock(this.s.born, Date.now()).day;
    const close = this.near(me, 6).filter(p => p.act?.do !== 'sleep'), saw = close.filter(p => !knows(p, me.name));
    if (!saw.length) return this.send({ t: 'silent', why: close.length ? 'Everyone here already knows you are the Creator.' : 'Nobody awake is close enough to see.' }, ws);
    for (const p of saw) {
      p.faces = [...p.faces, me.name.toLowerCase()].slice(-20);
      p.belief = clamp(p.belief + 40, 0, 100);
      rouse(this.s, p, 40, Date.now());
      const text = `${me.name} revealed themself as the Creator before my eyes, in a light I cannot explain.`;
      remember(p, day, text, 5);
      p.news = { from: null, hops: 0, text };
    }
    this.nextTalk = 0;
    ws.serializeAttachment({ ...me, glow: Date.now() });
    this.log('event', `${me.name} revealed themself as the Creator to ${saw.map(p => BY_ID[p.id].name).join(', ')}.`);
    this.send(this.view());
    await this.save();
    // Up to three answer aloud; in a crowd the rest keep it for their gossip.
    const near = p => dist(posAt(p, Date.now()), [me.x, me.y]);
    const first = saw.filter(p => !this.listening.has(p.id)).sort((a, b) => near(a) - near(b)).slice(0, 3);
    await Promise.all(first.map(p => this.respond(ws, me, p, `(${me.name} shines with impossible light, every sound in the village stops, and you know beyond doubt: this is the Creator.)`, 'reveal')));
  }

  webSocketClose(ws) {
    const was = ws.deserializeAttachment()?.name;
    ws.close();
    if (was) this.send({ ...this.view(), players: this.players(ws) });
  }
  webSocketError(ws) { this.webSocketClose(ws); }
}

export default {
  fetch(req, env) {
    if (['/ws', '/now', '/shelf', '/chronicle'].includes(new URL(req.url).pathname)) return env.WORLD.getByName('village').fetch(req);
    return new Response('Not found', { status: 404 });
  },
  scheduled(_event, env) { return env.WORLD.getByName('village').wake(); },
};
