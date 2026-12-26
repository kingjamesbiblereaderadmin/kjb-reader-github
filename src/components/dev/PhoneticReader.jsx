import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { base44 } from "@/api/base44Client";

// ─── PhoneticReader ──────────────────────────────────────────────────────────
// A self-contained reader: text → IPA (on-device rules plus your manual
// overrides) → the device's own voice, with the word being spoken highlighted.
// No network calls, no storage, no credits, no packages beyond React: it works
// the same in a browser, in an offline shell and inside a native app build.
//
//   import PhoneticReader from "./PhoneticReader";
//
//   <PhoneticReader
//     text="He read the book."
//     rules={[{ word: "read", ipa: "rɛd", context: "read the book" }]}
//     accent="uk"
//     onWord={(segment) => console.log(segment.text)}
//   />
//
// Props
//   text     the passage to read. Optional [emotion] markers (warm, solemn,
//            tender, joyful, urgent, sad, stern, whisper) and [pause 400] change
//            the delivery from that point on.
//   rules    manual pronunciation overrides: { word, ipa, context? }. `word` is
//            the plain word, `ipa` is plain IPA (British RP), `context` is an
//            optional phrase that must appear in the passage for the rule to
//            apply — use it for sense-dependent readings (read, lead, bow).
//   accent   "uk" (default, British RP), "us" or "au".
//   rate     speaking rate, 0.5 – 1.8.
//   showIpa  show the IPA line under each word (default true).
//   onWord   called with each word's segment as it is spoken.
// ─────────────────────────────────────────────────────────────────────────────

const EMPTY_RULES = [];

// ── Splitting the passage into words and punctuation ────────────────────────
const SEGMENT = /[\p{L}\p{N}][\p{L}\p{N}'’\-]*|[^\p{L}\p{N}]+/gu;

function buildPlainSegments(text) {
  const parts = text.match(SEGMENT) || [];
  return parts.map((part) => ({
    text: part,
    word: /[\p{L}\p{N}]/u.test(part[0]),
    ipa: "",
  }));
}

function normaliseWord(text) {
  return text
    .toLowerCase()
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
}

// ── Voicing markers and profiles ────────────────────────────────────────────
const EMOTIONS = [
  { id: "neutral", rate: 1, pitch: 1, volume: 1 },
  { id: "warm", rate: 0.94, pitch: 0.96, volume: 1 },
  { id: "solemn", rate: 0.84, pitch: 0.85, volume: 1 },
  { id: "tender", rate: 0.9, pitch: 1.05, volume: 0.82 },
  { id: "joyful", rate: 1.1, pitch: 1.16, volume: 1 },
  { id: "urgent", rate: 1.18, pitch: 1.06, volume: 1 },
  { id: "sad", rate: 0.82, pitch: 0.8, volume: 0.94 },
  { id: "stern", rate: 0.95, pitch: 0.8, volume: 1.04 },
  { id: "whisper", rate: 0.9, pitch: 1, volume: 0.42 },
];

const EMOTION_MAP = Object.fromEntries(EMOTIONS.map((emotion) => [emotion.id, emotion]));

const MARKER = /\[(neutral|warm|solemn|tender|joyful|urgent|sad|stern|whisper|pause(?:\s*[: ]\s*\d+)?)\]/gi;

function parseScript(text) {
  const source = text || "";
  const segments = [];
  let emotion = "neutral";
  let cursor = 0;
  let match;
  MARKER.lastIndex = 0;

  while ((match = MARKER.exec(source))) {
    const chunk = source.slice(cursor, match.index);
    if (chunk) buildPlainSegments(chunk).forEach((segment) => segments.push({ ...segment, emotion }));

    const tag = match[1].toLowerCase();
    if (tag.startsWith("pause")) {
      const pause = Number(tag.split(/[\s:]+/)[1] || 500);
      segments.push({ text: `[pause ${pause}]`, word: false, marker: "pause", pause, emotion });
    } else {
      emotion = tag;
      segments.push({ text: `[${tag}]`, word: false, marker: tag, emotion: tag });
    }
    cursor = match.index + match[0].length;
  }

  const tail = source.slice(cursor);
  if (tail) buildPlainSegments(tail).forEach((segment) => segments.push({ ...segment, emotion }));
  if (!segments.length) buildPlainSegments(source).forEach((segment) => segments.push({ ...segment, emotion }));

  return segments;
}

// Consecutive words sharing an emotion, each run spoken on its own so the
// delivery can change mid-passage.
function groupRuns(segments) {
  const runs = [];
  let current = null;

  segments.forEach((segment, index) => {
    if (segment.marker) {
      if (segment.marker === "pause" && current) current.trailingPause = segment.pause;
      return;
    }
    const emotion = segment.emotion || "neutral";
    if (!current || current.emotion !== emotion) {
      current = { emotion, entries: [], trailingPause: 0 };
      runs.push(current);
    }
    current.entries.push({ index, segment });
  });

  return runs;
}

// ── English → IPA on the device (word table + letter-to-sound rules) ────────
const EXCEPTIONS = {
  a: "ə", an: "ən", the: "ðə", and: "ænd", of: "ɒv", to: "tuː", in: "ɪn", is: "ɪz", it: "ɪt",
  as: "æz", at: "æt", be: "biː", by: "baɪ", do: "duː", go: "ɡəʊ", he: "hiː", if: "ɪf", me: "miː",
  my: "maɪ", no: "nəʊ", not: "nɒt", on: "ɒn", or: "ɔː", so: "səʊ", up: "ʌp", us: "ʌs",
  we: "wiː", am: "æm", are: "ɑː", was: "wɒz", were: "wɜː", been: "biːn", has: "hæz", had: "hæd",
  have: "hæv", does: "dʌz", did: "dɪd", done: "dʌn", gone: "ɡɒn", can: "kæn", could: "kʊd",
  would: "wʊd", should: "ʃʊd", must: "mʌst", may: "meɪ", might: "maɪt", shall: "ʃæl", will: "wɪl",
  this: "ðɪs", that: "ðæt", these: "ðiːz", those: "ðəʊz", them: "ðɛm", then: "ðɛn", than: "ðæn",
  there: "ðeə", their: "ðeə", they: "ðeɪ", thou: "ðaʊ", thus: "ðʌs", though: "ðəʊ",
  she: "ʃiː", her: "hɜː", him: "hɪm", his: "hɪz", you: "juː", your: "jɔː", our: "ˈaʊə", hour: "ˈaʊə",
  one: "wʌn", two: "tuː", three: "θriː", four: "fɔː", five: "faɪv", six: "sɪks", seven: "ˈsɛvn",
  eight: "eɪt", nine: "naɪn", ten: "tɛn", eleven: "ɪˈlɛvn", twelve: "twɛlv", hundred: "ˈhʌndrəd",
  thousand: "ˈθaʊznd", first: "fɜːst", second: "ˈsɛkənd", third: "θɜːd", once: "wʌns", twice: "twaɪs",
  said: "sɛd", says: "sɛz", read: "riːd", reads: "riːdz", lead: "liːd", live: "lɪv", give: "ɡɪv",
  love: "lʌv", come: "kʌm", some: "sʌm", none: "nʌn", move: "muːv", prove: "pruːv",
  people: "ˈpiːpl", because: "bɪˈkɒz", again: "əˈɡɛn", any: "ˈɛni", many: "ˈmɛni", only: "ˈəʊnli",
  other: "ˈʌðə", another: "əˈnʌðə", mother: "ˈmʌðə", father: "ˈfɑːðə", brother: "ˈbrʌðə",
  sister: "ˈsɪstə", daughter: "ˈdɔːtə", woman: "ˈwʊmən", women: "ˈwɪmɪn", man: "mæn", men: "mɛn",
  child: "tʃaɪld", children: "ˈtʃɪldrən", friend: "frɛnd",
  who: "huː", whose: "huːz", what: "wɒt", when: "wɛn", where: "weə", why: "waɪ", which: "wɪtʃ",
  how: "haʊ", here: "hɪə", hear: "hɪə", heard: "hɜːd", heart: "hɑːt", great: "ɡreɪt", break: "breɪk",
  water: "ˈwɔːtə", work: "wɜːk", word: "wɜːd", world: "wɜːld", know: "nəʊ", knew: "njuː", known: "nəʊn",
  now: "naʊ", new: "njuː", news: "njuːz", time: "taɪm", life: "laɪf", night: "naɪt", light: "laɪt",
  right: "raɪt", sight: "saɪt", high: "haɪ", sign: "saɪn", half: "hɑːf", walk: "wɔːk", talk: "tɔːk",
  all: "ɔːl", call: "kɔːl", small: "smɔːl", ball: "bɔːl", put: "pʊt", pull: "pʊl", full: "fʊl",
  push: "pʊʃ", book: "bʊk", look: "lʊk", took: "tʊk", good: "ɡʊd", food: "fuːd", moon: "muːn",
  door: "dɔː", floor: "flɔː", poor: "pɔː", sure: "ʃɔː", please: "pliːz", bread: "brɛd", head: "hɛd",
  dead: "dɛd", death: "dɛθ", breath: "brɛθ", earth: "ɜːθ", learn: "lɜːn", earn: "ɜːn",
  search: "sɜːtʃ", church: "tʃɜːtʃ", bird: "bɜːd", girl: "ɡɜːl", turn: "tɜːn", hurt: "hɜːt",
  burn: "bɜːn", nurse: "nɜːs", journey: "ˈdʒɜːni", course: "kɔːs", court: "kɔːt", sword: "sɔːd",
  answer: "ˈɑːnsə", island: "ˈaɪlənd", listen: "ˈlɪsn", often: "ˈɒfn", castle: "ˈkɑːsl",
  science: "ˈsaɪəns", business: "ˈbɪznəs", busy: "ˈbɪzi", build: "bɪld", built: "bɪlt",
  sugar: "ˈʃʊɡə", ocean: "ˈəʊʃn", machine: "məˈʃiːn", police: "pəˈliːs", queue: "kjuː",
  beautiful: "ˈbjuːtɪfl", difficult: "ˈdɪfɪkəlt", interesting: "ˈɪntrəstɪŋ",
  comfortable: "ˈkʌmftəbl", restaurant: "ˈrɛstərɒnt", necessary: "ˈnɛsəsəri",
  government: "ˈɡʌvənmənt", definitely: "ˈdɛfɪnətli", separate: "ˈsɛpərət",
  temperature: "ˈtɛmprətʃə", england: "ˈɪŋɡlənd", english: "ˈɪŋɡlɪʃ", spanish: "ˈspænɪʃ",
  france: "frɑːns", spain: "speɪn", london: "ˈlʌndən", evening: "ˈiːvnɪŋ", until: "ʌnˈtɪl",
};

const DIGRAPHS = new Map([
  ["ough", "ɔː"], ["augh", "ɔː"], ["eigh", "eɪ"], ["igh", "aɪ"], ["tch", "tʃ"], ["dge", "dʒ"],
  ["sch", "sk"], ["air", "eə"], ["ear", "ɪə"], ["eer", "ɪə"], ["oor", "ɔː"], ["our", "aʊə"],
  ["ck", "k"], ["sh", "ʃ"], ["ch", "tʃ"], ["th", "θ"], ["ph", "f"], ["wh", "w"], ["qu", "kw"],
  ["ee", "iː"], ["ea", "iː"], ["oo", "uː"], ["ou", "aʊ"], ["oi", "ɔɪ"], ["oy", "ɔɪ"],
  ["ai", "eɪ"], ["ay", "eɪ"], ["ei", "eɪ"], ["ey", "eɪ"], ["au", "ɔː"], ["aw", "ɔː"],
  ["oa", "əʊ"], ["oe", "əʊ"], ["ue", "uː"], ["ew", "uː"], ["ie", "iː"],
]);

const SUFFIXES = [
  ["tion", "ʃən"], ["sion", "ʃən"], ["cian", "ʃən"], ["cious", "ʃəs"], ["tious", "ʃəs"],
  ["tial", "ʃəl"], ["cial", "ʃəl"], ["ture", "tʃə"], ["sure", "ʒə"],
];

const LONG_VOWEL = { a: "eɪ", e: "iː", i: "aɪ", o: "əʊ", u: "juː" };
const SHORT_VOWEL = { a: "æ", e: "ɛ", i: "ɪ", o: "ɒ", u: "ʌ", y: "ɪ" };
const VOWELS = "aeiouy";

const isVowelChar = (char) => !!char && VOWELS.includes(char);
const isConsonantChar = (char) => !!char && /[a-z]/.test(char) && !VOWELS.includes(char);

function consonantIpa(char, word, index) {
  const next = word[index + 1] || "";
  const prev = word[index - 1] || "";
  if (char === "c") return "eiy".includes(next) ? "s" : "k";
  if (char === "g") return "eiy".includes(next) ? "dʒ" : "ɡ";
  if (char === "s") return isVowelChar(prev) && isVowelChar(next) ? "z" : "s";
  if (char === "x") return "ks";
  if (char === "j") return "dʒ";
  if (char === "y") return "j";
  if (char === "q") return "k";
  return char;
}

function convert(word) {
  let out = "";
  let index = 0;
  const length = word.length;

  while (index < length) {
    const rest = word.slice(index);
    const char = word[index];

    if (rest === "mb" || rest === "mn") {
      out += "m";
      index = length;
      continue;
    }
    if (rest === "gn") {
      out += "n";
      index = length;
      continue;
    }

    const suffix = SUFFIXES.find(([grapheme]) => rest.startsWith(grapheme));
    if (suffix) {
      out += suffix[1];
      index += suffix[0].length;
      continue;
    }

    if (index === 0 && /^(kn|gn|pn)/.test(rest)) {
      index += 1;
      continue;
    }
    if (index === 0 && rest.startsWith("wr")) {
      index += 1;
      continue;
    }
    if (rest === "gh") {
      index = length;
      continue;
    }

    let digraph = null;
    for (let size = 4; size >= 2; size -= 1) {
      const chunk = word.slice(index, index + size);
      if (DIGRAPHS.has(chunk)) {
        digraph = [chunk, DIGRAPHS.get(chunk)];
        break;
      }
    }
    if (digraph) {
      out += digraph[1];
      index += digraph[0].length;
      continue;
    }

    if (rest.startsWith("ng")) {
      const after = word[index + 2];
      out += !after || !isVowelChar(after) ? "ŋ" : "ŋɡ";
      index += 2;
      continue;
    }

    if (isConsonantChar(char) && word[index + 1] === char && char !== "r") {
      out += consonantIpa(char, word, index);
      index += 2;
      continue;
    }

    if (
      isVowelChar(char) &&
      LONG_VOWEL[char] &&
      index + 2 === length - 1 &&
      isConsonantChar(word[index + 1]) &&
      word[index + 2] === "e" &&
      word[index + 1] !== "r"
    ) {
      out += LONG_VOWEL[char] + consonantIpa(word[index + 1], word, index + 1);
      index = length;
      continue;
    }

    if (char === "e" && index === length - 1 && index > 1 && !isVowelChar(word[index - 1])) {
      index += 1;
      continue;
    }

    if (isVowelChar(char)) {
      if (char === "y" && index === length - 1) {
        out += "i";
        index += 1;
        continue;
      }
      if (char === "y" && index === 0) {
        out += "j";
        index += 1;
        continue;
      }
      if (word[index + 1] === "r" && !isVowelChar(word[index + 2] || "")) {
        if (char === "a") {
          out += "ɑː";
          index += 2;
          continue;
        }
        if (char === "o") {
          out += "ɔː";
          index += 2;
          continue;
        }
        if ("eiuy".includes(char)) {
          out += "ɜː";
          index += 2;
          continue;
        }
      }
      out += SHORT_VOWEL[char] || "";
      index += 1;
      continue;
    }

    out += consonantIpa(char, word, index);
    index += 1;
  }

  return out;
}

function postProcess(ipa) {
  return ipa
    .replace(/r(?![aeiouɑɔɜəɛɪʊʌæɒ])/g, "")
    .replace(/ɡɡ/g, "ɡ")
    .replace(/jj/g, "j")
    .replace(/ːː/g, "ː");
}

function wordToIpa(raw) {
  const word = String(raw || "")
    .toLowerCase()
    .replace(/[’']/g, "'")
    .replace(/[^a-z']/g, "");
  if (!word) return "";
  const plain = word.replace(/'/g, "");
  if (EXCEPTIONS[plain]) return EXCEPTIONS[plain];
  return postProcess(convert(plain));
}

// ── IPA → a respelling the device voice reads with the right sounds ─────────
const SAY_VOWELS = [
  ["eɪ", "ay"], ["aɪ", "igh"], ["ɔɪ", "oy"], ["əʊ", "oh"], ["aʊ", "ow"],
  ["ɪə", "eer"], ["eə", "air"], ["ʊə", "oor"], ["iː", "ee"], ["uː", "oo"],
  ["ɑː", "ah"], ["ɔː", "aw"], ["ɜː", "ur"], ["ɪ", "ih"], ["ɛ", "eh"], ["e", "eh"],
  ["æ", "a"], ["ɒ", "o"], ["ɔ", "aw"], ["ɑ", "ah"], ["ʊ", "oo"], ["ʌ", "uh"],
  ["ə", "uh"], ["ɚ", "er"], ["ɝ", "er"], ["i", "ee"],
];

const SAY_CONSONANTS = [
  ["tʃ", "ch"], ["dʒ", "j"], ["b", "b"], ["d", "d"], ["f", "f"], ["ɡ", "g"], ["g", "g"],
  ["h", "h"], ["j", "y"], ["k", "k"], ["l", "l"], ["m", "m"], ["n", "n"], ["p", "p"],
  ["r", "r"], ["s", "s"], ["t", "t"], ["v", "v"], ["w", "w"], ["z", "z"], ["θ", "th"],
  ["ð", "th"], ["ʃ", "sh"], ["ʒ", "zh"], ["ŋ", "ng"], ["x", "kh"],
];

function tokenizeIpa(raw) {
  const units = [];
  let index = 0;

  while (index < raw.length) {
    const char = raw[index];
    if (char === "ˈ" || char === "ˌ") {
      units.push({ stress: true });
      index += 1;
      continue;
    }
    if (char === "ː" || char === "." || char === "‿") {
      index += 1;
      continue;
    }

    const pair = raw.slice(index, index + 2);
    const vowelPair = SAY_VOWELS.find(([symbol]) => symbol === pair);
    if (vowelPair) {
      units.push({ say: vowelPair[1], vowel: true });
      index += 2;
      continue;
    }
    const consonantPair = SAY_CONSONANTS.find(([symbol]) => symbol === pair);
    if (consonantPair) {
      units.push({ say: consonantPair[1] });
      index += 2;
      continue;
    }
    const vowel = SAY_VOWELS.find(([symbol]) => symbol === char);
    if (vowel) {
      units.push({ say: vowel[1], vowel: true });
      index += 1;
      continue;
    }
    const consonant = SAY_CONSONANTS.find(([symbol]) => symbol === char);
    if (consonant) {
      units.push({ say: consonant[1] });
      index += 1;
      continue;
    }
    units.push({ say: char });
    index += 1;
  }

  return units;
}

function ipaToSay(ipa) {
  const raw = String(ipa || "")
    .replace(/^[/[]+/, "")
    .replace(/[/\]]+$/, "")
    .replace(/[͜͡]/g, "")
    .replace(/ɹ/g, "r")
    .trim();
  if (!raw) return "";

  const units = tokenizeIpa(raw);
  const syllables = [];
  let current = "";
  let hasVowel = false;

  const flush = () => {
    if (current) syllables.push(current);
    current = "";
    hasVowel = false;
  };

  for (const unit of units) {
    if (unit.stress) {
      flush();
      continue;
    }
    if (unit.vowel && hasVowel) flush();
    // "igh" reads as /aɪ/ after a consonant (sigh, night); alone it needs "eye".
    const atWordStart = !current || /\s$/.test(current);
    current += unit.say === "igh" && atWordStart ? "eye" : unit.say;
    if (unit.vowel) hasVowel = true;
  }
  flush();

  // A phrase is joined whole (no syllable hyphens) so the voice reads each
  // word as one run instead of spelling it out syllable by syllable.
  return syllables.join(/\s/.test(raw) ? "" : "-") || raw;
}

// ── Applying the manual overrides ───────────────────────────────────────────
// A rule whose context phrase appears in the passage beats the plain word rule,
// which beats the on-device rule engine. Every word ends up with an `ipa`, and
// an overridden word also carries `say`, the respelling to hand the voice.
function transcribeSegments(segments, text, rules = []) {
  const index = new Map();
  for (const rule of rules) {
    const key = normaliseWord(rule?.word || "");
    const ipa = String(rule?.ipa || "").trim();
    if (!key || !ipa) continue;
    const entry = index.get(key) || { fallback: null, contextual: [] };
    const context = String(rule?.context || "").trim().toLowerCase();
    if (context) entry.contextual.push({ context, ipa });
    else if (!entry.fallback) entry.fallback = ipa;
    index.set(key, entry);
  }

  const lowerText = (text || "").toLowerCase();

  return segments.map((segment) => {
    if (!segment.word) return segment;
    const key = normaliseWord(segment.text);
    const rule = index.get(key);
    if (rule) {
      const contextual = rule.contextual.find((entry) => lowerText.includes(entry.context));
      const ipa = contextual?.ipa || rule.fallback;
      if (ipa) return { ...segment, ipa, override: true, say: ipaToSay(ipa) };
    }
    const ipa = wordToIpa(segment.text);
    return { ...segment, ipa, say: ipa ? ipaToSay(ipa) : "" };
  });
}

// Every word is spoken from its IPA as a respelling the voice reads with the
// right sounds — so the reading shown under a word (live → lɪv) is the one the
// voice says, not a guess at the printed spelling. A word with no IPA (a
// number, a symbol) is spoken as printed.
const spokenForm = (segment) =>
  segment?.word && segment?.say ? segment.say : segment?.text || "";

// ── Reading with the device voice, reporting the word being spoken ──────────
function useReaderSpeech({ accent = "uk", rate = 1 } = {}) {
  const [speaking, setSpeaking] = useState(false);
  const [activeSegment, setActiveSegment] = useState(null);
  const [activeEmotion, setActiveEmotion] = useState(null);
  const timers = useRef([]);
  const runToken = useRef(0);
  const supported = typeof window !== "undefined" && "speechSynthesis" in window;

  const clearTimers = () => {
    timers.current.forEach((timer) => clearTimeout(timer));
    timers.current = [];
  };

  const stop = useCallback(() => {
    runToken.current += 1;
    clearTimers();
    if (typeof window !== "undefined" && window.speechSynthesis) window.speechSynthesis.cancel();
    setSpeaking(false);
    setActiveSegment(null);
    setActiveEmotion(null);
  }, []);

  useEffect(() => stop, [stop]);

  const langFor = (value) =>
    value === "uk" ? "en-GB" : value === "au" ? "en-AU" : value === "us" ? "en-US" : "en-GB";

  const pickVoice = (lang) => {
    if (!supported) return null;
    const voices = window.speechSynthesis.getVoices();
    if (!voices.length) return null;
    const target = lang.toLowerCase();
    const exact = voices.filter((v) => v.lang.replace("_", "-").toLowerCase() === target);
    const same = exact.length ? exact : voices.filter((v) => v.lang.toLowerCase().startsWith(target.slice(0, 2)));
    const pool = same.length ? same : voices;
    // Prefer a British male system voice (Daniel, Arthur, Ryan, George…) for RP.
    if (target.startsWith("en-gb")) {
      const male = pool.find((v) => /daniel|arthur|oliver|george|ryan|thomas|alex|male/i.test(v.name));
      if (male) return male;
    }
    return pool[0] ?? null;
  };

  const speak = useCallback(
    (segments, options = {}) => {
      if (!supported || !segments?.length) return;
      const synth = window.speechSynthesis;
      const token = runToken.current + 1;
      runToken.current = token;
      clearTimers();
      synth.cancel();

      const runs = groupRuns(segments);
      if (!runs.length) return;

      const lang = options.lang || langFor(accent);
      const voice = pickVoice(lang);
      let runIndex = 0;

      const finish = () => {
        if (runToken.current !== token) return;
        clearTimers();
        setSpeaking(false);
        setActiveSegment(null);
        setActiveEmotion(null);
        options.onEnd?.();
      };

      setSpeaking(true);
      setActiveSegment(null);

      const speakRun = () => {
        if (runToken.current !== token) return;
        if (runIndex >= runs.length) {
          finish();
          return;
        }

        const run = runs[runIndex];
        const profile = EMOTION_MAP[run.emotion] || EMOTION_MAP.neutral;
        setActiveEmotion(run.emotion);

        let full = "";
        const words = [];
        run.entries.forEach(({ index, segment }) => {
          const start = full.length;
          full += spokenForm(segment);
          if (segment.word) words.push({ start, end: full.length, index });
        });

        const utterance = new SpeechSynthesisUtterance(full);
        utterance.lang = lang;
        utterance.rate = Math.max(0.5, Math.min(1.8, rate * profile.rate));
        utterance.pitch = Math.max(0.5, Math.min(1.6, profile.pitch));
        utterance.volume = Math.max(0.1, Math.min(1, profile.volume));
        if (voice) utterance.voice = voice;

        let sawBoundary = false;
        let fallback = null;

        const next = () => {
          if (runToken.current !== token) return;
          clearTimers();
          runIndex += 1;
          if (run.trailingPause) {
            const timer = setTimeout(speakRun, run.trailingPause);
            timers.current.push(timer);
          } else {
            speakRun();
          }
        };

        utterance.onboundary = (event) => {
          if (runToken.current !== token) return;
          if (event.name && event.name !== "word") return;
          sawBoundary = true;
          if (fallback) {
            clearTimeout(fallback);
            fallback = null;
          }
          const hit = words.find((word) => event.charIndex >= word.start && event.charIndex < word.end);
          if (hit) setActiveSegment(hit.index);
        };
        utterance.onend = next;
        utterance.onerror = next;

        synth.speak(utterance);

        const startFallback = () => {
          if (runToken.current !== token || sawBoundary) return;
          let i = 0;
          const step = () => {
            if (runToken.current !== token) return;
            if (i >= words.length) return;
            setActiveSegment(words[i].index);
            const length = segments[words[i].index].text.length;
            const ms = Math.max(160, (length * 62 + 150) / Math.max(0.5, rate * profile.rate));
            i += 1;
            fallback = setTimeout(step, ms);
            timers.current.push(fallback);
          };
          step();
        };
        const startTimer = setTimeout(startFallback, 900);
        timers.current.push(startTimer);
      };

      speakRun();
    },
    [accent, rate, supported],
  );

  const speakWord = useCallback(
    (segment) => {
      const text = typeof segment === "string" ? segment : spokenForm(segment);
      if (!supported || !text) return;
      const synth = window.speechSynthesis;
      runToken.current += 1;
      clearTimers();
      synth.cancel();
      setSpeaking(false);
      setActiveSegment(null);
      setActiveEmotion(null);
      const utterance = new SpeechSynthesisUtterance(text);
      const lang = langFor(accent);
      utterance.lang = lang;
      utterance.rate = Math.max(0.5, Math.min(1.2, rate));
      const voice = pickVoice(lang);
      if (voice) utterance.voice = voice;
      synth.speak(utterance);
    },
    [accent, rate, supported],
  );

  return { supported, speaking, activeSegment, activeEmotion, speak, speakWord, stop };
}

// ── The component ───────────────────────────────────────────────────────────
export default function PhoneticReader({
  text = "",
  rules = EMPTY_RULES,
  accent = "uk",
  rate = 1,
  showIpa = true,
  onWord,
  onChangeRule,
  className = "",
}) {
  // Click-to-edit: which word's IPA is being edited, and the text in the box.
  const [editIndex, setEditIndex] = useState(null);
  const [editValue, setEditValue] = useState("");
  // Paste any IPA to hear it spoken with real phonemes (Azure voice).
  const [ipaInput, setIpaInput] = useState("");
  const [ipaBusy, setIpaBusy] = useState(false);
  const ipaAudioRef = useRef(null);
  useEffect(() => () => { ipaAudioRef.current?.pause?.(); ipaAudioRef.current = null; }, []);
  useEffect(() => {
    setEditIndex(null);
  }, [text]);

  const commitEdit = (segment) => {
    const next = editValue.trim();
    if (next && next !== segment.ipa) onChangeRule?.(normaliseWord(segment.text), next);
    setEditIndex(null);
  };

  const segments = useMemo(() => {
    const value = String(text || "");
    if (!value.trim()) return [];
    return transcribeSegments(parseScript(value), value, rules);
  }, [text, rules]);

  const { supported, speaking, activeSegment, activeEmotion, speak, speakWord, stop } = useReaderSpeech({
    accent,
    rate,
  });

  // Speak the pasted IPA phoneme by phoneme through the app's speech service;
  // if that is unavailable, fall back to the device voice's respelling.
  const hearIpa = async () => {
    const ipa = ipaInput.trim();
    if (!ipa || ipaBusy) return;
    stop();
    ipaAudioRef.current?.pause?.();
    ipaAudioRef.current = null;
    setIpaBusy(true);
    try {
      const res = await base44.functions.invoke("speakIpa", { ipa, accent });
      const data = res?.data ?? res;
      if (data?.error || !data?.audio) throw new Error(data?.error || "No audio");
      const audio = new Audio(`data:${data.mime || "audio/mpeg"};base64,${data.audio}`);
      ipaAudioRef.current = audio;
      audio.play();
    } catch {
      speakWord({ word: true, say: ipaToSay(ipa), text: ipa });
    } finally {
      setIpaBusy(false);
    }
  };

  const onWordRef = useRef(onWord);
  useEffect(() => {
    onWordRef.current = onWord;
  }, [onWord]);
  useEffect(() => {
    if (activeSegment == null) return;
    const segment = segments[activeSegment];
    if (segment) onWordRef.current?.(segment, activeSegment);
  }, [activeSegment, segments]);

  return (
    <div className={className}>
      <button
        type="button"
        onClick={() => (speaking ? stop() : speak(segments))}
        disabled={!supported || !segments.length}
        className="mb-5 inline-flex h-9 items-center rounded-full bg-primary px-5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
      >
        {speaking ? "Stop" : "Read aloud"}
      </button>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <input
          value={ipaInput}
          onChange={(e) => setIpaInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") hearIpa();
          }}
          placeholder="Paste IPA, e.g. lɪv"
          aria-label="Paste IPA to hear it"
          className="h-9 w-48 rounded-lg border border-border bg-background px-2.5 font-sans text-sm text-foreground outline-none focus:border-primary"
        />
        <button
          type="button"
          onClick={hearIpa}
          disabled={ipaBusy || !ipaInput.trim()}
          className="h-9 rounded-lg border border-border bg-secondary px-3 font-sans text-xs font-medium text-secondary-foreground hover:bg-accent/20 disabled:opacity-50"
        >
          {ipaBusy ? "Loading…" : "Hear IPA"}
        </button>
      </div>

      {onChangeRule && showIpa && segments.length ? (
        <p className="mb-2 font-sans text-xs text-muted-foreground">
          Click the IPA under any word to change its reading. Type the new IPA and press Enter.
        </p>
      ) : null}

      {segments.length ? (
        <p
          className={
            showIpa
              ? "whitespace-pre-wrap text-[21px] leading-[2.4] tracking-[-0.01em] sm:text-[25px] sm:leading-[2.45]"
              : "whitespace-pre-wrap text-[21px] leading-[1.95] sm:text-[25px] sm:leading-[1.9]"
          }
        >
          {segments.map((segment, index) => {
            if (segment.marker) {
              const active = activeEmotion === segment.marker;
              return (
                <span
                  key={index}
                  className={
                    active
                      ? "mx-[0.15em] inline-flex -translate-y-[0.08em] items-center rounded-full border border-primary/50 bg-primary/10 px-[0.42em] py-[0.12em] align-middle text-[9.5px] uppercase tracking-[0.1em] text-primary"
                      : "mx-[0.15em] inline-flex -translate-y-[0.08em] items-center rounded-full border border-border bg-muted px-[0.42em] py-[0.12em] align-middle text-[9.5px] uppercase tracking-[0.1em] text-muted-foreground"
                  }
                >
                  {segment.marker === "pause" ? `${segment.pause}ms` : segment.marker}
                </span>
              );
            }

            if (!segment.word) return <span key={index}>{segment.text}</span>;

            // The IPA sits in normal flow under its word (a column), so
            // neighbouring readings can never overlap one another.
            return (
              <span
                key={index}
                role="button"
                tabIndex={0}
                onClick={() => speakWord(segment)}
                onKeyDown={(e) => {
                  if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
                    e.preventDefault();
                    speakWord(segment);
                  }
                }}
                className={
                  activeSegment === index
                    ? "mx-[0.14em] inline-flex flex-col items-center rounded-[6px] bg-primary px-[0.22em] align-baseline text-primary-foreground transition-colors duration-150"
                    : "mx-[0.14em] inline-flex flex-col items-center rounded-[6px] px-[0.22em] align-baseline transition-colors duration-150 hover:bg-primary/10"
                }
              >
                <span className="whitespace-nowrap">{segment.text}</span>
                {showIpa && segment.ipa ? (
                  editIndex === index ? (
                    <input
                      autoFocus
                      value={editValue}
                      onChange={(e) => setEditValue(e.target.value)}
                      onClick={(e) => e.stopPropagation()}
                      onBlur={() => commitEdit(segment)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") e.currentTarget.blur();
                        if (e.key === "Escape") {
                          setEditValue(segment.ipa);
                          setEditIndex(null);
                        }
                      }}
                      aria-label={`IPA for ${segment.text}`}
                      className="mt-[0.14em] w-24 rounded border border-primary bg-background px-1 text-center font-sans text-[12px] leading-tight text-foreground outline-none"
                    />
                  ) : onChangeRule ? (
                    <span
                      role="button"
                      tabIndex={0}
                      title="Click to change this reading"
                      onClick={(e) => {
                        e.stopPropagation();
                        setEditValue(segment.ipa);
                        setEditIndex(index);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          e.stopPropagation();
                          setEditValue(segment.ipa);
                          setEditIndex(index);
                        }
                      }}
                      className={
                        activeSegment === index
                          ? "mt-[0.14em] cursor-text whitespace-nowrap rounded-sm border border-dashed border-primary/60 px-[0.25em] font-sans text-[10.5px] leading-none tracking-tight text-primary hover:bg-primary/10 sm:text-[12px]"
                          : "mt-[0.14em] cursor-text whitespace-nowrap rounded-sm border border-dashed border-border px-[0.25em] font-sans text-[10.5px] leading-none tracking-tight text-muted-foreground/80 hover:border-primary hover:text-primary sm:text-[12px]"
                      }
                    >
                      {segment.ipa} ✎
                    </span>
                  ) : (
                    <span
                      aria-hidden="true"
                      className={
                        activeSegment === index
                          ? "mt-[0.14em] whitespace-nowrap font-sans text-[10.5px] leading-none tracking-tight text-primary sm:text-[12px]"
                          : "mt-[0.14em] whitespace-nowrap font-sans text-[10.5px] leading-none tracking-tight text-muted-foreground/80 sm:text-[12px]"
                      }
                    >
                      {segment.ipa}
                    </span>
                  )
                ) : null}
              </span>
            );
          })}
        </p>
      ) : (
        <p className="text-muted-foreground">Nothing to read yet.</p>
      )}
    </div>
  );
}