// Context rules for the fixed English Bible source. These select grammatical
// senses, not dictionary pronunciations; IPA pins are applied afterwards.
export function readSense(before, after) {
  if (/\bdid\s+ye\s+never\s*$/i.test(before)) return 'reed';
  if (/\b(?:shall|shalt|will|wilt|would|wouldst|may|mayest|might|must|can|canst|could|couldest|should|shouldst|to|let|do|doth|dost|did|didst)\s+(?:not\s+)?$/i.test(before)) return 'reed';
  if (/\b(?:heard him|when ye|what ye|ye likewise)\s*$/i.test(before)) return 'reed';
  if (/\bsaying,\s*$/i.test(before) && /^\s*this\b/i.test(after)) return 'reed';
  if (/\b(?:go thou|sit down now),\s*and\s*$/i.test(before)) return 'reed';
  if (/\bseek ye out\b[^.!?]*\band\s*$/i.test(before)) return 'reed';
  // Passive "is read / be read" is the past participle /red/, not /reed/.
  // Narrative "Joshua read", "Baruch read" and "read Esaias" are past too.
  return 'red';
}
export function learnedSense(before, after) {
  if (/\b(?:have|hast|has|hath|had|having)\s+(?:not\s+|never\s+)?$/i.test(before)) return 'learnd';
  if (/\b(?:am|is|are|art|was|were|being)\s+(?:not\s+)?$/i.test(before)) return 'learn-ed';
  if (/\b(?:a|an|the|most|very|more)\s*$/i.test(before)) return 'learn-ed';
  return /^\s*(?:in|man|men)\b/i.test(after) ? 'learn-ed' : 'learnd';
}
export function blessedSense(before, after) {
  if (/\b(?:have|hast|has|hath|had|having)\s+(?:(?:not|already|also|thus)\s+)?$/i.test(before)) return 'blest';
  if (/\b(?:a|an|the|most|thy|my|his|her|our|your)\s*$/i.test(before)) return 'bless-ed';
  if (/\b(?:be|am|is|are|art|was|were|being)\s*$/i.test(before)) return 'bless-ed';
  if (/^\s*(?:be|is|are|art|shall|shalt|of|above|for|in|with)\b/i.test(after)) return 'bless-ed';
  if (/\bcall(?:ed)?\s+(?:me|us|them|him|her|you|thee)\s*$/i.test(before)) return 'bless-ed';
  // Everything else in this source is the transitive past, including proper
  // names not known by a hand-picked list: "they blessed Rebekah".
  return 'blest';
}
export function cursedSense(before, after) {
  if (/\b(?:have|hast|has|hath|had|having)\s+(?:not\s+)?$/i.test(before)) return 'curst';
  if (/^\s*(?:be|is|are|art|shall|shalt|thing|things|children|above|from)\b/i.test(after)) return 'curs-ed';
  if (/\b(?:a|an|the|be|am|is|are|art|was|were|being)\s*$/i.test(before)) return 'curs-ed';
  return 'curst';
}