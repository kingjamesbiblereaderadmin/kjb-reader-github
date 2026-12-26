import React, { useMemo, useState } from 'react';
import { Mic } from 'lucide-react';
import PhoneticReader from '@/components/dev/PhoneticReader';
import { usePhoneticLexicon, upsertPlainRule, pushReadingToApp } from '@/lib/phoneticLexicon';

// Dev-tools-only option inside the reader's Listen bar: reads the open chapter
// with the on-device PhoneticReader (device voice + IPA) instead of recorded
// audio. Only shown when the Dev Tools switch is on.
const clean = (text) =>
  String(text || '')
    .replace(/\[([^\]]*)\]/g, '$1')
    .replace(/¶/g, '')
    .replace(/\s+/g, ' ')
    .trim();

// A Hebrew stanza name (ALEPH, BETH…) is read as a word, as the recorded
// narration does.
const headingSpeech = (raw) => {
  const word = String(raw || '').replace(/[.¶]/g, '').trim();
  return word ? word.charAt(0).toUpperCase() + word.slice(1).toLowerCase() : '';
};

// "1 Samuel" is read as "First Samuel", the way the recorded narration names
// a numbered book.
const spokenBook = (name) =>
  String(name || '').replace(/^([123])\s+/, (m, n) => `${['First', 'Second', 'Third'][Number(n) - 1]} `);

const sameWords = (a, b) =>
  String(a || '').replace(/\s+/g, ' ').trim().toLowerCase() ===
  String(b || '').replace(/\s+/g, ' ').trim().toLowerCase();

export default function DevDeviceVoice({
  verses = [],
  bookName = '',
  chapter = null,
  subscript = '',
  colophon = '',
  titleText = '',
  titlePageText = '',
  endMarker = '',
}) {
  const [open, setOpen] = useState(false);
  const [rules, setRules] = usePhoneticLexicon();
  const [pushState, setPushState] = useState({});
  const ruleKey = (rule) => `${String(rule.word || '').trim().toLowerCase()}|${String(rule.ipa || '').trim()}`;

  // Sends this reading to the app's approved pronunciation overrides.
  const pushRule = async (rule) => {
    const word = String(rule.word || '').trim().toLowerCase();
    const ipa = String(rule.ipa || '').trim();
    if (!word || !ipa) return;
    const key = ruleKey(rule);
    setPushState((s) => ({ ...s, [key]: 'saving' }));
    try {
      await pushReadingToApp(word, ipa);
      setPushState((s) => ({ ...s, [key]: 'saved' }));
    } catch (err) {
      setPushState((s) => ({ ...s, [key]: err?.message || 'Push failed' }));
    }
  };

  const changeRule = (word, ipa) => {
    setRules((current) => upsertPlainRule(current, word, ipa));
  };

  // The same order the recorded narration reads: title page (or the book name
  // and chapter number), the Psalm superscription, each stanza name before its
  // verse, the verses numbered aloud, then the subscription and the closing
  // line. Each part is the printed words, so the phonetic readings apply.
  const text = useMemo(() => {
    const parts = [];
    const page = clean(titlePageText);
    const cover = clean(titleText);

    if (page) {
      parts.push(page);
    } else if (cover) {
      parts.push(cover);
    } else {
      if (clean(bookName)) parts.push(`${spokenBook(clean(bookName))}.`);
      if (chapter != null && Number(chapter) >= 1) parts.push(`Chapter ${chapter}.`);

      const sub = clean(subscript);
      if (sub) parts.push(sub);

      let lastBody = '';
      (verses || []).forEach((v) => {
        if (!v) return;
        const head = headingSpeech(v.heading);
        if (head) parts.push(head);
        const body = clean(v.text);
        if (body) {
          parts.push(`Verse ${v.verse}. ${body}`);
          lastBody = body;
        }
      });

      const col = clean(colophon);
      if (col && !sameWords(col, lastBody)) {
        parts.push(col);
        lastBody = col;
      }
      const end = clean(endMarker);
      if (end && !sameWords(end, lastBody)) parts.push(end);
    }

    return parts.join(' ');
  }, [verses, bookName, chapter, subscript, colophon, titleText, titlePageText, endMarker]);

  if (!text) return null;

  return (
    <div className="border-t border-border mt-1.5 pt-1.5 print:hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        data-testid="dev-device-voice-btn"
        className="h-8 px-2.5 flex items-center gap-1.5 rounded-lg bg-secondary border border-border text-secondary-foreground hover:bg-accent/20 transition-colors font-sans text-xs font-medium whitespace-nowrap"
      >
        <Mic className="w-3.5 h-3.5" />
        Device voice (dev)
      </button>

      {open && (
        <div className="mt-2 rounded-lg border border-border bg-card p-3 max-h-[45vh] overflow-y-auto">
          <p className="font-sans text-[10px] uppercase tracking-wider text-muted-foreground mb-2">
            Dev tool · on-device phonetic reading · {bookName}{chapter != null ? ` ${chapter}` : ''}
          </p>
          <PhoneticReader text={text} rules={rules} accent="uk" rate={1} showIpa onChangeRule={changeRule} />
          <div className="mt-3 border-t border-border pt-2">
            <p className="font-sans text-[10px] uppercase tracking-wider text-muted-foreground mb-1">
              Custom lexicon{rules.length ? ` (${rules.length})` : ''}
            </p>
            {rules.length === 0 ? (
              <p className="font-sans text-[11px] text-muted-foreground">Click any IPA under a word to change it. Changes appear here.</p>
            ) : (
              <ul className="space-y-1">
                {rules.map((rule, index) => (
                  <li key={`${rule.word}-${index}`} className="flex items-center gap-2 font-sans text-xs text-foreground">
                    <span className="font-medium">{rule.word}</span>
                    <span className="text-muted-foreground">→ {rule.ipa}</span>
                    <button
                      type="button"
                      onClick={() => pushRule(rule)}
                      disabled={pushState[ruleKey(rule)] === 'saving'}
                      className="ml-auto px-2 py-0.5 rounded bg-primary text-primary-foreground hover:opacity-95 disabled:opacity-40 text-[11px]"
                    >
                      {pushState[ruleKey(rule)] === 'saving'
                        ? 'Pushing…'
                        : pushState[ruleKey(rule)] === 'saved'
                          ? 'Pushed ✓'
                          : 'Push to app'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setRules((current) => current.filter((_, i) => i !== index))}
                      className="px-2 py-0.5 rounded bg-secondary hover:bg-accent/20 text-[11px]"
                    >
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}