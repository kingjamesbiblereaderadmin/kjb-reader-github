import { useCallback, useEffect, useState } from 'react';
import { base44 } from '@/api/base44Client';

// The custom lexicon: IPA overrides made by clicking a reading in the
// PhoneticReader. Shared between the Dev Tools tester and the reader's
// Device voice panel, and saved so the edits persist.
const KEY = 'kjb-phonetic-lexicon';
const EVENT = 'kjb-phonetic-lexicon-change';

export function readLexicon() {
  try {
    const raw = localStorage.getItem(KEY);
    const list = JSON.parse(raw || '[]');
    return Array.isArray(list)
      ? list.filter((rule) => rule && typeof rule.word === 'string' && typeof rule.ipa === 'string')
      : [];
  } catch {
    return [];
  }
}

export function saveLexicon(rules) {
  try {
    localStorage.setItem(KEY, JSON.stringify(rules || []));
    window.dispatchEvent(new Event(EVENT));
  } catch {}
}

// Sends one reading to the app's approved pronunciation overrides (the same
// place the recording pipeline reads from). Admin only.
export async function pushReadingToApp(word, ipa) {
  const response = await base44.functions.invoke('savePronunciation', { word, ipa });
  const data = response?.data ?? response;
  if (data?.error) throw new Error(data.error);
  return data;
}

// Same normalisation the PhoneticReader uses for matching a rule to a word.
const normWord = (text) =>
  String(text || '')
    .toLowerCase()
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');

// A reading changed by clicking its IPA under a word: replaces the word's
// plain rule in place (dropping any duplicates, whatever casing or punctuation
// the word was saved with), or adds one if there isn't one yet.
export function upsertPlainRule(rules, word, ipa) {
  const key = normWord(word);
  const next = String(ipa || '').trim();
  if (!key || !next) return rules || [];
  let replaced = false;
  const out = [];
  for (const rule of rules || []) {
    const isPlain = !String(rule?.context || '').trim();
    if (isPlain && normWord(rule?.word) === key) {
      if (!replaced) {
        out.push({ ...rule, word: key, ipa: next, context: '' });
        replaced = true;
      }
      continue;
    }
    out.push(rule);
  }
  if (!replaced) out.push({ word: key, ipa: next, context: '' });
  return out;
}

export function usePhoneticLexicon() {
  const [rules, setRules] = useState(readLexicon);

  useEffect(() => {
    const sync = () => setRules(readLexicon());
    window.addEventListener(EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const update = useCallback((updater) => {
    const current = readLexicon();
    const next = typeof updater === 'function' ? updater(current) : updater;
    saveLexicon(next);
  }, []);

  return [rules, update];
}