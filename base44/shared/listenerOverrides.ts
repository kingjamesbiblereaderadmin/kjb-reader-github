// Canonical listener-approved pronunciation overrides.
// Wiktionary-sourced IPA stays source-labelled in the master IPA inventory;
// listener respellings here are explicitly user-approved and are not attributed to Wiktionary.
export const LISTENER_OVERRIDES: Record<string, {ipa?:string; respell?:string; review:string; ipa_revalidation:string}> = {
  enos: { respell: 'eenoss', review: 'Listener-approved British-voice respelling; replaces prior Enos reading EE-nos.', ipa_revalidation: 'Not a Wiktionary IPA entry; approved by contextual listening.' },
  juda: { ipa: 'ˈdʒuːdə', review: 'Listener-approved Juda pronunciation matching Judah, distinct from Judea.', ipa_revalidation: 'User-approved IPA; direct Wiktionary RP evidence not established.' },
  exodus: { ipa: 'ˈeksədəs', review: 'British pronunciation of the book name Exodus.', ipa_revalidation: 'British IPA correction; source revalidation pending.' },
  lovingkindness: { ipa: 'ˌlʌvɪŋˈkaɪndnəs', review: 'Whole compound pronunciation correction.', ipa_revalidation: 'Source revalidation pending.' },
  lovingkindnesses: { ipa: 'ˌlʌvɪŋˈkaɪndnəsɪz', review: 'Whole compound plural pronunciation correction.', ipa_revalidation: 'Source revalidation pending.' },
  many: { ipa: 'ˈmɛni', review: 'Pin correct vowel in many to prevent reported playback error.', ipa_revalidation: 'Matches existing native IPA inventory; independent source revalidation pending.' },
  doer: { ipa: 'ˈduːə', review: 'Preserve two syllables in doer.', ipa_revalidation: 'Source revalidation pending.' },
  doers: { ipa: 'ˈduːəz', review: 'Correct reported pronunciation of doers.', ipa_revalidation: 'Source revalidation pending.' },
};
