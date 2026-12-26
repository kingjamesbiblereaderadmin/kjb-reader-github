import React, { useMemo, useState } from 'react';
import { Mic } from 'lucide-react';
import PhoneticReader from '@/components/dev/PhoneticReader';

// Dev-tools-only option inside the reader's Listen bar: reads the open chapter
// with the on-device PhoneticReader (device voice + IPA) instead of recorded
// audio. Only shown when the Dev Tools switch is on.
const clean = (text) =>
  String(text || '')
    .replace(/\[([^\]]*)\]/g, '$1')
    .replace(/¶/g, '')
    .replace(/\s+/g, ' ')
    .trim();

export default function DevDeviceVoice({ verses = [], bookName = '', chapter = null }) {
  const [open, setOpen] = useState(false);
  const [rules, setRules] = useState([]);

  const changeRule = (word, ipa) => {
    setRules((current) => {
      const plain = current.findIndex((rule) => rule.word.trim().toLowerCase() === word && !rule.context.trim());
      if (plain >= 0) return current.map((rule, i) => (i === plain ? { ...rule, ipa } : rule));
      return [...current, { word, ipa, context: '' }];
    });
  };

  const text = useMemo(
    () => (verses || [])
      .filter((v) => v && v.text)
      .map((v) => `${v.verse}. ${clean(v.text)}`)
      .join(' '),
    [verses],
  );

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
        </div>
      )}
    </div>
  );
}