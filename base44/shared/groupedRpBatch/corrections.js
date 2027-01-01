// Approved RP readings take precedence over any earlier IPA, respelling or
// original-spelling approval for the same occurrence. Targets marked keep are
// not newly approved RP rules, so earlier decisions on them stay as they are.
export const rpCorrections = (targets) => targets
  .filter((c) => !c.keep)
  .map(({ word, occurrence, ipa }) => ({ word, occurrence, ipa }));
