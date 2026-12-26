import { useCallback, useEffect, useState } from 'react';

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