// Words the Authorised Version spells the same but says differently by the part
// of speech the verse gives them, and the readings of the words that carry only
// one sense but which the engine still guesses.
//
// The printed verse never changes. What the voice hears does: the heteronym
// rules (heteronyms.ts) hand a word's other sense a hyphenated token, and the
// token is pinned here in IPA, so the engine says exactly that sense and cannot
// drift back to the dictionary's first entry. This is the same mechanism the
// "-ed" adjectives already use (bless-ed, curs-ed, be-lov-ed): a token keyed to
// its own reading, not a spelling the engine has to interpret.
//
// Every reading is British (RP), matching the rest of the app: Wiktionary's
// entry where it has one, otherwise the app's own transcription.

// Keyed by the token the spoken text carries, never by the printed word.
export const SENSE_IPA: Record<string, string> = {
  // Actual speech aliases selected by TypeScript and Swift; Wiktionary RP desert/deserts (syllable dots omitted).
  'dezert': 'ˈdɛzət',
  'dezerts': 'ˈdɛzəts',
  'dessert': 'dɪˈzɜːt',
  'desserts': 'dɪˈzɜːts',
  // Regular inflections derived from their RP verb roots; not direct dictionary attestations.
  'reedeth': 'ˈriːdɪθ',
  'reedest': 'ˈriːdɪst',
  'reeding': 'ˈriːdɪŋ',
  'soheth': 'ˈsəʊɪθ',
  'sohest': 'ˈsəʊɪst',
  'sohd': 'səʊd',
  'liveth': 'ˈlɪvɪθ',
  'livest': 'ˈlɪvɪst',
  'leedeth': 'ˈliːdɪθ',
  'leedest': 'ˈliːdɪst',
  'leeding': 'ˈliːdɪŋ',
  'leeds': 'liːdz',
  'leed': 'liːd',
  'led': 'lɛd',
  // Bow noun and bending verb: distinct whole-word phonemes; inflections follow their roots.
  'boh': 'bəʊ',
  'bohz': 'bəʊz',
  'boughd': 'baʊd',
  'bougheth': 'ˈbaʊɪθ',
  'bough-ith': 'ˈbaʊɪθ',
  'boughing': 'ˈbaʊɪŋ',
  'ay-jid': 'ˈeɪdʒɪd',
  'teerz': 'tɪəz',
  'tair': 'tɛə',
  // Context-selected British readings, rechecked against Wiktionary read, sow, wound and live.
  'reed': 'riːd',
  'red': 'rɛd',
  'soh': 'səʊ',
  'sau': 'saʊ',
  'woond': 'wuːnd',
  'wownd': 'waʊnd',
  'woondz': 'wuːndz',
  'liv': 'lɪv',
  'lyve': 'laɪv',
  // present: the verb, "present thyself before the LORD" (pre-ZENT). The gift
  // and the adjective ("a present for Esau", "were all present") keep the
  // printed word and its first-syllable stress.
  'pre-sent': 'prɪˈzɛnt',
  // record: the verb, "call heaven and earth to record" (re-CORD). "bare
  // record", "the record that God gave" are the noun and stay as printed.
  're-cord': 'rɪˈkɔːd',
  // rebel: every "rebel" in the AV is the verb, "that ye might rebel" (re-BEL).
  // The noun is printed "rebels" and keeps its own reading.
  're-bel': 'rɪˈbɛl',
  // use: the noun, "the use of the bow", "the natural use" (the hiss of "juice").
  // The verb, "use hospitality", keeps the printed word and its buzz.
  'yoos': 'juːs',
  'yoos-es': 'ˈjuːsɪz',
  'yooz': 'juːz',
  // increase: the verb, "thou shalt increase the price" (in-CREASE). The noun
  // ("the increase of thy kine") keeps the printed word.
  'in-crease': 'ɪnˈkriːs',
  // perfect: the verb, "the LORD will perfect that which concerneth me".
  'per-fect': 'pəˈfɛkt',
  // close: the verb, "close up the breaches" (cloze). "kept close", "close
  // places", "come close unto" keep the printed word.
  'cloze': 'kləʊz',
  // torment: the verb, "art thou come hither to torment us".
  'tor-ment': 'tɔːˈmɛnt',
  // desert: what is deserved, "render to them their desert" — the wilderness
  // keeps the printed word (DEZ-ert).
  'dih-zurt': 'dɪˈzɜːt',
  'dih-zurts': 'dɪˈzɜːts',
  // excuse: the noun, "began to make excuse" (the hiss). The verb, "we excuse
  // ourselves unto you", keeps the printed word and its buzz.
  'ex-kyoos': 'ɪkˈskjuːs',
  // separate: the adjective, "the separate place", "be ye separate"
  // (SEP-uh-rut). The verb, "separate thyself", keeps the printed word.
  'sep-rat': 'ˈsɛpərət',
  // object: the verb, "and object, if they had ought against me" (ob-JECT).
  // The noun keeps the printed word and its first-syllable stress.
  'ob-ject': 'əbˈdʒɛkt',
  // refuse: the noun, "the refuse of the wheat" (Amos 8:6) and "the
  // offscouring and refuse" (Lamentations 3:45) — REF-yoos. The verb, "if they
  // refuse to take the cup", keeps the printed word and its buzz.
  'ref-use': 'ˈrɛfjuːs',
  'reffyooss': 'ˈrɛfjuːs',
  'blest': 'blɛst',
  'curst': 'kɜːst',
  'learnd': 'lɜːnd',
};

// Words whose AV sense never changes, so no context rule is needed: the printed
// word is pinned and every verse that prints it says the one reading.
export const SENSE_WORD_IPA: Record<string, string> = {
  // "be content with such things as ye have" — the AV never prints the noun.
  content: 'kənˈtɛnt',
  // "presented" is always the verb, "presented themselves before the LORD".
  presented: 'prɪˈzɛntɪd',
  // Every "increased" / "increaseth" / "increasest" is the verb.
  increased: 'ɪnˈkriːst',
  increaseth: 'ɪnˈkriːsɪθ',
  increasest: 'ɪnˈkriːsɪst',
  // "perfected" / "perfecting" are the verb's forms, stressed on the last
  // syllable; only the adjective keeps the first-syllable stress.
  perfected: 'pəˈfɛktɪd',
  perfecting: 'pəˈfɛktɪŋ',
  // Archaic pasts the engine reads off their letters: "clave" (clove, split or
  // clung) and "drave" (drove).
  clave: 'kleɪv',
  drave: 'dreɪv',
  // Every "conduct" in the AV is the verb, "to conduct him forth in peace"
  // (con-DUCT); the noun does not appear.
  conduct: 'kənˈdʌkt',
  // Both "decrease" are the verb, "he must increase, but I must decrease".
  decrease: 'dɪˈkriːs',
};