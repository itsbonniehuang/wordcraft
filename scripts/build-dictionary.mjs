// Builds WORDCRAFT's word data from SCOWL (wordlist-english) and WordNet 3.0 (wordnet-db).
// Run: npm run build:dict
// Output:
//   public/data/words.txt   word \t level(1-5) \t forms \t base
//   public/data/learn.json  hand-written simple meanings (WORDCRAFT core list)
//   public/data/glosses.json WordNet first-sense definitions for common lemmas
//   public/data/meta.json   counts and source info
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1')), '..');
const outDir = path.join(root, 'public', 'data');
fs.mkdirSync(outDir, { recursive: true });

// ---------- SCOWL ----------
const scowlLevels = [10, 20, 35, 40, 50, 55, 60, 70];
const scowl = new Map(); // word -> scowl size
for (const lv of scowlLevels) {
  const arr = require(`wordlist-english/english-words-${lv}.json`);
  for (const w of arr) {
    if (!/^[a-z]+$/.test(w)) continue; // drops proper nouns (capitals), apostrophes, hyphens, digits
    if (w.length < 2 || w.length > 19) continue;
    if (!scowl.has(w)) scowl.set(w, lv);
  }
}

// ---------- WordNet ----------
const wnDir = path.join(root, 'node_modules', 'wordnet-db', 'dict');
const POS = { noun: 'n', verb: 'v', adj: 'a', adv: 'r' };
const lemmaPos = new Map(); // lemma -> {n:senseCount, v:.., a:.., r:.., offsets:{n:[..]}}
for (const [name, p] of Object.entries(POS)) {
  const lines = fs.readFileSync(path.join(wnDir, `index.${name}`), 'utf8').split('\n');
  for (const line of lines) {
    if (!line || line.startsWith(' ')) continue;
    const parts = line.trim().split(' ');
    const lemma = parts[0];
    if (!/^[a-z]+$/.test(lemma)) continue;
    const synsetCnt = parseInt(parts[2], 10);
    const pCnt = parseInt(parts[3], 10);
    const offsets = parts.slice(4 + pCnt + 2, 4 + pCnt + 2 + synsetCnt);
    const e = lemmaPos.get(lemma) || { counts: {}, offsets: {} };
    e.counts[p] = synsetCnt;
    e.offsets[p] = offsets;
    lemmaPos.set(lemma, e);
  }
}
const isLemma = (w, p) => { const e = lemmaPos.get(w); return !!(e && (p ? e.counts[p] : true)); };

function readGloss(p, offset) {
  const file = { n: 'noun', v: 'verb', a: 'adj', r: 'adv' }[p];
  const fd = dataFds[file];
  const buf = Buffer.alloc(4000);
  const n = fs.readSync(fd, buf, 0, 4000, parseInt(offset, 10));
  const line = buf.slice(0, n).toString('utf8').split('\n')[0];
  const g = line.split(' | ')[1] || '';
  const def = g.split(';').filter((s) => !s.trim().startsWith('"'))[0]?.trim() || '';
  return def;
}
const dataFds = {};
for (const f of ['noun', 'verb', 'adj', 'adv']) dataFds[f] = fs.openSync(path.join(wnDir, `data.${f}`), 'r');

// ---------- irregular forms (hand list of common English irregulars) ----------
const irregularPast = `arose:arise awoke:awake awoken:awake was:be were:be been:be bore:bear borne:bear beat:beat beaten:beat became:become began:begin begun:begin bent:bend bet:bet bit:bite bitten:bite bled:bleed blew:blow blown:blow broke:break broken:break bred:breed brought:bring built:build burnt:burn bought:buy caught:catch chose:choose chosen:choose came:come cost:cost crept:creep cut:cut dealt:deal dug:dig did:do done:do drew:draw drawn:draw dreamt:dream drank:drink drunk:drink drove:drive driven:drive ate:eat eaten:eat fell:fall fallen:fall fed:feed felt:feel fought:fight found:find fled:flee flung:fling flew:fly flown:fly forbade:forbid forgot:forget forgotten:forget forgave:forgive forgiven:forgive froze:freeze frozen:freeze got:get gotten:get gave:give given:give went:go gone:go ground:grind grew:grow grown:grow hung:hang had:have heard:hear hid:hide hidden:hide hit:hit held:hold hurt:hurt kept:keep knelt:kneel knew:know known:know laid:lay led:lead leant:lean leapt:leap learnt:learn left:leave lent:lend let:let lay:lie lain:lie lit:light lost:lose made:make meant:mean met:meet paid:pay put:put quit:quit read:read rode:ride ridden:ride rang:ring rung:ring rose:rise risen:rise ran:run said:say saw:see seen:see sought:seek sold:sell sent:send set:set shook:shake shaken:shake shone:shine shot:shoot showed:show shown:show shrank:shrink shrunk:shrink shut:shut sang:sing sung:sing sank:sink sunk:sink sat:sit slept:sleep slid:slide slung:sling spoke:speak spoken:speak sped:speed spent:spend spun:spin spat:spit split:split spread:spread sprang:spring sprung:spring stood:stand stole:steal stolen:steal stuck:stick stung:sting stank:stink struck:strike strove:strive swore:swear sworn:swear swept:sweep swam:swim swum:swim swung:swing took:take taken:take taught:teach tore:tear torn:tear told:tell thought:think threw:throw thrown:throw understood:understand woke:wake woken:wake wore:wear worn:wear wove:weave woven:weave wept:weep won:win wound:wind withdrew:withdraw wrote:write written:write`;
const irregularPlural = `men:man women:woman children:child feet:foot teeth:tooth geese:goose mice:mouse lice:louse oxen:ox people:person dice:die criteria:criterion phenomena:phenomenon cacti:cactus fungi:fungus nuclei:nucleus radii:radius stimuli:stimulus syllabi:syllabus alumni:alumnus analyses:analysis crises:crisis theses:thesis bases:basis data:datum media:medium`;
const irrComp = `better:good best:good worse:bad worst:bad farther:far farthest:far further:far furthest:far elder:old eldest:old`;
const parsePairs = (s) => new Map(s.split(/\s+/).filter(Boolean).map((x) => x.split(':')));
const irrPast = parsePairs(irregularPast);
const irrPl = parsePairs(irregularPlural);
const irrCmp = parsePairs(irrComp);

// Common words WordNet does not list (function words). Treated as base forms.
const functionWords = new Set(`the and of to in is it you he she we they me my your his her our their at on for with by from up out no not but or so if do does did be am are was were has have had this that these those what who whom whose which how why when where all any some one two three four five six seven eight nine ten there here very too an as us him them its oh hi ok yes into onto over under about after before than then off down each every few many much more most other such only own same both either neither nor yet while whether because although though since until unless upon via per mine yours hers ours theirs myself yourself himself herself itself ourselves themselves something nothing anything everything someone anyone everyone nobody somebody anybody everybody shall should would could might must may can will hello bye wow ah ha hey okay along among around against within without across behind below beneath beside besides between beyond during except inside outside through toward towards`.split(' '));
const a1Function = new Set(`the and of to in is it you he she we they me my your his her our their at on for with by from up out no not but or so if do does did be am are was were has have had this that these those what who how why when where all some one two three four five six seven eight nine ten there here very too an as us him them its oh hi yes into over under about after before than then off down can will`.split(' '));

// ---------- core (hand-written simple meanings) ----------
const coreRaw = fs.readFileSync(path.join(root, 'scripts', 'data', 'core-words.tsv'), 'utf8').split(/\r?\n/);
const core = Object.create(null);
const levelCode = { A1: 1, A2: 2, B1: 3 };
for (const line of coreRaw) {
  if (!line || line.startsWith('#')) continue;
  const [word, level, pos, meaning, example, tags] = line.split('\t');
  if (!core[word]) core[word] = { level, pos, meaning, example, tags: (tags || '').split(' ').filter(Boolean), senses: [] };
  else core[word].senses.push({ pos, meaning, example });
}
for (const w of Object.keys(core)) if (!scowl.has(w)) scowl.set(w, 10);

// ---------- derive forms ----------
function stems(w) {
  const out = []; // [stem, formType, pos]
  const push = (s, t, p) => { if (s && s.length >= 2 && s !== w) out.push([s, t, p]); };
  if (irrPast.has(w)) push(irrPast.get(w), 'd', 'v');
  if (irrPl.has(w)) push(irrPl.get(w), 'p', 'n');
  if (irrCmp.has(w)) push(irrCmp.get(w), 'c', 'a');
  // plural / 3rd person -s
  if (w.endsWith('ies')) { push(w.slice(0, -3) + 'y', 'p', 'n'); push(w.slice(0, -3) + 'y', 'v', 'v'); }
  if (w.endsWith('ves')) { push(w.slice(0, -3) + 'f', 'p', 'n'); push(w.slice(0, -3) + 'fe', 'p', 'n'); }
  if (w.endsWith('es')) { push(w.slice(0, -2), 'p', 'n'); push(w.slice(0, -2), 'v', 'v'); }
  if (w.endsWith('s') && !w.endsWith('ss')) { push(w.slice(0, -1), 'p', 'n'); push(w.slice(0, -1), 'v', 'v'); }
  // -ing
  if (w.endsWith('ing')) {
    const b = w.slice(0, -3);
    push(b, 'v', 'v'); push(b + 'e', 'v', 'v');
    if (b.length > 2 && b.at(-1) === b.at(-2)) push(b.slice(0, -1), 'v', 'v');
    if (b.endsWith('y')) push(b.slice(0, -1) + 'ie', 'v', 'v');
  }
  // -ed
  if (w.endsWith('ed')) {
    const b = w.slice(0, -2);
    push(b, 'd', 'v'); push(w.slice(0, -1), 'd', 'v');
    if (b.endsWith('i')) push(b.slice(0, -1) + 'y', 'd', 'v');
    if (b.length > 2 && b.at(-1) === b.at(-2)) push(b.slice(0, -1), 'd', 'v');
  }
  // -er / -est
  for (const suf of ['er', 'est']) {
    if (w.endsWith(suf)) {
      const b = w.slice(0, -suf.length);
      push(b, 'c', 'a'); push(b + 'e', 'c', 'a');
      if (b.endsWith('i')) push(b.slice(0, -1) + 'y', 'c', 'a');
      if (b.length > 2 && b.at(-1) === b.at(-2)) push(b.slice(0, -1), 'c', 'a');
    }
  }
  return out;
}

function scowlToLevel(sz) {
  if (sz <= 10) return 2;
  if (sz <= 20) return 3;
  if (sz <= 40) return 4;
  return 5;
}

const lines = [];
const glosses = {};
let dropped = 0;
const formCounts = { b: 0, p: 0, v: 0, d: 0, c: 0 };
const levelCounts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
const words = [...scowl.keys()].sort();
for (const w of words) {
  const sz = scowl.get(w);
  const lemma = isLemma(w) || functionWords.has(w) || !!core[w];
  let forms = new Set();
  let base = '';
  for (const [s, t, p] of stems(w)) {
    if (isLemma(s, p) || (core[s] && (core[s].pos === { n: 'noun', v: 'verb', a: 'adjective' }[p]))) {
      if (!scowl.has(s) && !isLemma(s)) continue;
      forms.add(t);
      if (!base) base = s;
    }
  }
  if (lemma) forms.add('b');
  if (forms.size === 0) {
    // Not in WordNet and not an inflection we can explain.
    if (!/[aeiouy]/.test(w)) { dropped++; continue; } // likely abbreviation (e.g. "mph")
    forms.add('b');
  }
  let level = scowlToLevel(sz);
  if (core[w]) level = levelCode[core[w].level];
  else if (base && core[base]) level = Math.max(levelCode[core[base].level], 1);
  else if (a1Function.has(w)) level = 1;
  for (const f of forms) formCounts[f]++;
  levelCounts[level]++;
  lines.push(`${w}\t${level}\t${[...forms].sort().join('')}\t${base}`);

  // WordNet gloss for common lemmas (not for words with hand-written meanings)
  if (!core[w] && isLemma(w) && sz <= 40) {
    const e = lemmaPos.get(w);
    let bestP = null;
    for (const p of ['n', 'v', 'a', 'r']) if (e.counts[p] && (!bestP || e.counts[p] > e.counts[bestP])) bestP = p;
    if (bestP) {
      const g = readGloss(bestP, e.offsets[bestP][0]);
      if (g) glosses[w] = [{ n: 'noun', v: 'verb', a: 'adjective', r: 'adverb' }[bestP], g];
    }
  }
}

fs.writeFileSync(path.join(outDir, 'words.txt'), lines.join('\n') + '\n');
fs.writeFileSync(path.join(outDir, 'learn.json'), JSON.stringify(core));
fs.writeFileSync(path.join(outDir, 'glosses.json'), JSON.stringify(glosses));
const meta = {
  version: '1.0.0',
  built: new Date().toISOString().slice(0, 10),
  totalWords: lines.length,
  dropped,
  levelCounts,
  formCounts,
  coreMeanings: Object.keys(core).length,
  wordnetGlosses: Object.keys(glosses).length,
  sources: [
    'SCOWL (Spell Checker Oriented Word Lists) by Kevin Atkinson, via npm wordlist-english 1.2.1, sizes 10-70',
    'WordNet 3.0, Princeton University, via npm wordnet-db 3.1.14',
    'WORDCRAFT core meanings (written for this game)',
  ],
};
fs.writeFileSync(path.join(outDir, 'meta.json'), JSON.stringify(meta, null, 2));
console.log(meta);
