// eats = how they would rather feed themselves. home = the house they start in, an index in HOUSES. Each founder's plot is the one at their own index in PLOTS.
export const PEOPLE = [
  { id: 'agnes', age: 61, name: 'Agnes', home: 0, belief: 90, craft: 'pray', eats: 'farm', soil: 0.8, color: '#5b6d9c',
    look: { dress: true, hair: '#d9d6cf', hat: 'kerchief', trim: '#f3ecd9', skin: '#f0c9a8' },
    self: 'the eldest. You believe the Creator is kind and thank them daily. You are warm, bossy, and hurt when others mock your faith.' },
  { id: 'henrik', age: 38, name: 'Henrik', home: 0, belief: 72, craft: 'fish', eats: 'fish', soil: 0.7, color: '#2f6f86',
    look: { hair: '#c98d3f', hat: 'cap', trim: '#24384a', beard: true, skin: '#e8b48c' },
    self: 'a fisherman. You believe in the Creator and are angry at them, because a flood took the boat you built yourself and nobody stopped it. You still go out almost every day in the village’s old rowing boat, which leaks and is not the same. You are blunt and loyal.' },
  { id: 'elsie', age: 22, name: 'Elsie', home: 0, belief: 60, craft: 'flax', eats: 'fish', soil: 1.0, color: '#d0607f',
    look: { dress: true, hair: '#b5532a', hat: 'braids', trim: '#f3ecd9', skin: '#f6d3b8' },
    self: 'the youngest adult. You ask endless questions and want to know why you were made and what is beyond the water. You are playful and fearless.' },
  { id: 'isolde', age: 29, name: 'Isolde', home: 1, belief: 15, craft: 'experiment', eats: 'farm', soil: 0.9, color: '#6d4c94',
    look: { dress: true, hair: '#2a2024', hat: 'bun', trim: '#8a6a44', skin: '#efc6a4' },
    self: 'an inventor. You accept only what you can test, so you want proof of the Creator. You are quick, dry, and happiest combining materials.' },
  { id: 'matteo', age: 34, name: 'Matteo', home: 1, belief: 45, craft: 'clay', eats: 'fish', soil: 1.3, color: '#a3313f',
    look: { hair: '#2b1d17', hat: 'feather', trim: '#d9a62e', beard: true, skin: '#d59e74' },
    self: 'a trader. You see every matter as a bargain, even with the Creator. You are charming, generous when watched, and always counting.' },
  { id: 'tobias', age: 31, name: 'Tobias', home: 2, belief: 55, craft: 'farm', eats: 'farm', soil: 1.2, color: '#6f8245',
    look: { hair: '#8a5a2e', hat: 'straw', trim: '#d8b65c', skin: '#e3ad84' },
    self: 'a farmer. You say little and worry much about food and rain. You wonder if the Creator watches the crops. You notice what others miss.' },
  { id: 'rosalind', age: 27, name: 'Rosalind', home: 2, belief: 65, craft: 'visit', eats: 'farm', soil: 0.8, color: '#cf7a32',
    look: { dress: true, hair: '#e0b45a', hat: 'hood', trim: '#7d2f3d', skin: '#f3cdb0' },
    self: 'a storyteller. You collect gossip and improve it a little in the retelling. You are building a grand legend about the Creator.' },
  { id: 'bruno', age: 36, name: 'Bruno', home: 3, belief: 10, craft: 'wood', eats: 'fish', soil: 1.0, color: '#7a5a3c',
    look: { hair: '#3a2a20', hat: null, trim: '#4a3326', beard: true, skin: '#dba27a' },
    self: 'a carpenter. You think the world was always here and made itself. You are stubborn, funny, and kind with your hands rather than your words.' },
  { id: 'clara', age: 30, name: 'Clara', home: 3, belief: 50, craft: 'rest', eats: 'farm', soil: 0.9, color: '#4f9080',
    look: { dress: true, hair: '#6b4328', hat: 'kerchief', trim: '#ffffff', skin: '#efc3a0' },
    self: 'a healer. You suspect the Creator is lonely, and you would rather comfort them than worship them. You are gentle and ask what people really feel.' },
];
export const BY_ID = Object.fromEntries(PEOPLE.map(p => [p.id, p]));
export const BY_NAME = Object.fromEntries(PEOPLE.map(p => [p.name.toLowerCase(), p.id]));
// Children are born with names from here, and join the two lists above when a saved village loads.
export const NAMES = ['Greta', 'Otto', 'Liesel', 'Emil', 'Marta', 'Anselm', 'Beatrix', 'Luka', 'Ingrid', 'Felix', 'Odette', 'Rufus', 'Hilde', 'Jonas', 'Sofia', 'Klaus',
  'Alma', 'Bastian', 'Cosima', 'Dietrich', 'Edda', 'Florian', 'Gisela', 'Hugo', 'Ida', 'Jakob', 'Katrin', 'Leopold', 'Mina', 'Nikolas', 'Ottilie', 'Pascal', 'Renata', 'Silvan', 'Thea', 'Ulrich', 'Viola', 'Wendel', 'Adela', 'Benno', 'Dorothea', 'Konrad', 'Lenz', 'Magda', 'Rosa', 'Veit'];
export const NATURES = ['curious and full of questions', 'quiet, watchful and gentle', 'loud, brave and always climbing things', 'dreamy, and fond of the sea', 'stubborn, funny and fair', 'careful with their hands and proud of it'];
// The founders, and whoever came from elsewhere, are the first generation; a child is one after the later of their parents.
export const generation = id => { const up = BY_ID[id]?.parents; return up ? 1 + Math.max(...up.map(generation)) : 1; };
export const enroll = d => { BY_ID[d.id] = d; BY_NAME[d.name.toLowerCase()] = d.id; };
