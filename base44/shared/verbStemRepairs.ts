// Morphological spelling repairs, not invented name pronunciations.
// Splitting an archaic ending must preserve the real verb: make, not "mak".
export const VERB_STEM_REPAIRS = {
  se: 'see', li: 'lie', fli: 'fly', cri: 'cry', tri: 'try', dri: 'dry', spi: 'spy', fri: 'fry',
  abod: 'abode', approv: 'approve', bad: 'bade', bak: 'bake', baptiz: 'baptize',
  becam: 'became', believ: 'believe', blasphem: 'blaspheme', chang: 'change',
  cloth: 'clothe', com: 'come', crav: 'crave', curs: 'curse', despis: 'despise',
  di: 'die', dissolv: 'dissolve', forgav: 'forgave', gav: 'gave', giv: 'give',
  hat: 'hate', hid: 'hide', hir: 'hire', increas: 'increase', inquir: 'inquire',
  judg: 'judge', lodg: 'lodge', lov: 'love', mak: 'make', observ: 'observe',
  oppos: 'oppose', ow: 'owe', partak: 'partake', perceiv: 'perceive',
  persecut: 'persecute', recompens: 'recompense', rejoic: 'rejoice',
  requir: 'require', ris: 'rise', rul: 'rule', sav: 'save', scar: 'scare',
  serv: 'serve', shak: 'shake', smit: 'smite', spar: 'spare', spak: 'spake',
  ston: 'stone', striv: 'strive', tak: 'take', tast: 'taste', troubl: 'trouble',
  us: 'use', wast: 'waste', writ: 'write',
};
export const repairVerbStem = stem => VERB_STEM_REPAIRS[stem.toLowerCase()] || stem;