import assert from 'node:assert/strict';
import test from 'node:test';
import { respellToIpa } from './respellToIpa.ts';
import { IPA_NAMES } from './speechText.ts';

// A reading is written in English spelling ("fih-LISS-teenz") and turned into
// IPA. Four faults used to reach the voice from that conversion and each one was
// heard by a listener, so each is pinned here:
//   grape  -> "ɡræp"  (the silent e did not lengthen the vowel)
//   eye    -> "i"     (the e was stripped, leaving "ey")
//   liss   -> "laɪs"  (a short vowel was read long)
//   fih    -> "fɪh"   (the h of the spelling became a sound)
//   jer-uh -> "dʒəə"  (the linking r was lost)
test('a silent final e keeps its vowel long', () => {
  assert.equal(respellToIpa('grape'), 'ˈɡreɪp');
  assert.equal(respellToIpa('rite'), 'ˈraɪt');
  assert.equal(respellToIpa('grapes'), 'ˈɡreɪpes');
});

test('a short vowel stays short', () => {
  assert.equal(respellToIpa('liss'), 'ˈlɪs');
  assert.equal(respellToIpa('fih-LISS-teenz'), 'fɪˈlɪstinz');
});

test('eye is its own vowel, not "ey"', () => {
  assert.equal(respellToIpa('eye-ZAY-uh'), 'aɪˈzeɪə');
});

test('the h of a spelling is never a sound', () => {
  assert.equal(respellToIpa('fih-liss-teenz'), 'ˈfɪlɪstinz');
  assert.equal(respellToIpa('TIK-ih-kus'), 'ˈtɪkɪkəs');
});

test('the linking r survives before a vowel', () => {
  assert.equal(respellToIpa('jer-uh-BOH-um'), 'dʒərəˈbəʊəm');
  assert.equal(respellToIpa('FAIR-uh-seez'), 'ˈfeərəsiz');
});

// The faults above must never be present in a reading the app actually sends.
test('no reading sent to the voice carries a doubled schwa', () => {
  for (const [word, ipa] of Object.entries(IPA_NAMES)) {
    assert.ok(!ipa.includes('əə'), `${word} = ${ipa}`);
  }
});

// The three words Wiktionary cannot supply, written as phonemes by hand, and
// the dictionary's own reading of lasciviousness.
test('the reported words read as intended', () => {
  assert.equal(IPA_NAMES.grapegatherers, 'ˈɡreɪpˌɡæðərəz');
  assert.equal(IPA_NAMES.zarephath, 'ˈzærəfæθ');
  assert.equal(IPA_NAMES.philistines, 'fɪˈlɪstɪnz');
  assert.equal(IPA_NAMES.lasciviousness, 'ləˈsɪvɪ.əsnəs');
});