// New approval cycle: original spelling plus explicit IPA, no respelling aliases.
// Context rules target tested senses; unresolved senses are left to the voice.
// Keep the Swift rule table in Pronunciation.swift synchronized.
export const APPROVED_IPA_RULES = [
  {
    "word": "a",
    "ipa": "ə",
    "before": "",
    "after": "^\\s+living soul\\b"
  },
  {
    "word": "absent",
    "ipa": "ˈæb.sn̩t",
    "before": "",
    "after": ""
  },
  {
    "word": "abuse",
    "ipa": "əˈbjuːz",
    "before": "",
    "after": ""
  },
  {
    "word": "advocate",
    "ipa": "ˈædvəkət",
    "before": "",
    "after": ""
  },
  {
    "word": "aged",
    "ipa": "ˈeɪdʒɪd",
    "before": "",
    "after": ""
  },
  {
    "word": "associate",
    "ipa": "əˈsəʊʃieɪt",
    "before": "",
    "after": ""
  },
  {
    "word": "calf",
    "ipa": "kɑːf",
    "before": "",
    "after": ""
  },
  {
    "word": "calves",
    "ipa": "kɑːvz",
    "before": "",
    "after": ""
  },
  {
    "word": "calve",
    "ipa": "kɑːv",
    "before": "",
    "after": ""
  },
  {
    "word": "calved",
    "ipa": "kɑːvd",
    "before": "",
    "after": ""
  },
  {
    "word": "calveth",
    "ipa": "ˈkɑːvɪθ",
    "before": "",
    "after": ""
  },
  {
    "word": "live",
    "ipa": "laɪv",
    "before": "",
    "after": "^\\s+(?:coal|ox|goat)\\b"
  },
  {
    "word": "live",
    "ipa": "lɪv",
    "before": "",
    "after": ""
  },
  {
    "word": "lives",
    "ipa": "laɪvz",
    "before": "\\b(?:our|their|your|his|her)\\s+$",
    "after": ""
  },
  {
    "word": "life",
    "ipa": "laɪf",
    "before": "",
    "after": ""
  },
  {
    "word": "give",
    "ipa": "ɡɪv",
    "before": "",
    "after": ""
  },
  {
    "word": "present",
    "ipa": "prɪˈzɛnt",
    "before": "",
    "after": "^\\s+(?:your bodies|thyself|yourselves|yourself|himself|herself|themselves)\\b"
  },
  {
    "word": "present",
    "ipa": "ˈprɛzənt",
    "before": "\\b(?:a|the|all|his|her|their|thy|my|our|your)\\s+$",
    "after": ""
  },
  {
    "word": "present",
    "ipa": "ˈprɛzənt",
    "before": "",
    "after": "^\\s+in spirit\\b"
  },
  {
    "word": "use",
    "ipa": "juːs",
    "before": "\\b(?:the|a|an|any|no|other|unclean|natural|master's|necessary|every|of|its|their|his|her|thy|my|our|your)\\s+$",
    "after": ""
  },
  {
    "word": "use",
    "ipa": "juːz",
    "before": "",
    "after": "^\\s+not vain\\b"
  },
  {
    "word": "selah",
    "ipa": "ˈsiːlə",
    "before": "",
    "after": "^\\s*(?:[.,;:!?]|$)"
  },
  {
    "word": "favour",
    "ipa": "ˈfeɪvə",
    "before": "",
    "after": ""
  },
  {
    "word": "favourest",
    "ipa": "ˈfeɪvərɪst",
    "before": "",
    "after": ""
  },
  {
    "word": "wound",
    "ipa": "waʊnd",
    "before": "",
    "after": "^\\s*(?:(?:it|him|them)\\s+)?(?:about|round|roundabout|up|in\\s+linen)\\b"
  },
  {
    "word": "wound",
    "ipa": "wuːnd",
    "before": "",
    "after": ""
  },
  {
    "word": "desert",
    "ipa": "dɪˈzɜːt",
    "before": "\\btheir\\s+$",
    "after": ""
  },
  {
    "word": "deserts",
    "ipa": "dɪˈzɜːts",
    "before": "\\btheir\\s+$",
    "after": ""
  },
  {
    "word": "desert",
    "ipa": "ˈdɛzət",
    "before": "",
    "after": ""
  },
  {
    "word": "tear",
    "ipa": "tɛə",
    "before": "",
    "after": ""
  },
  {
    "word": "tears",
    "ipa": "tɪəz",
    "before": "",
    "after": ""
  }
] as const;
const approvedWords = new Set<string>(APPROVED_IPA_RULES.map(rule => rule.word));
export const isApprovedWord = (word: string) => approvedWords.has(word.toLowerCase());
export function approvedIpaFor(word: string, before: string, after: string): string | undefined {
  return APPROVED_IPA_RULES.find(rule => rule.word === word.toLowerCase()
    && (!rule.before || new RegExp(rule.before, 'i').test(before))
    && (!rule.after || new RegExp(rule.after, 'i').test(after)))?.ipa;
}
export const APPROVED_CONTEXT_REVISION = 'p22';
export const needsApprovedContextRecording = (text: string) =>
  /\b(?:wound|tear|tears)\b|\btheir\s+deserts?\b/i.test(text);
