import React, { useState } from 'react';
import PhoneticReader from '@/components/dev/PhoneticReader';
import BiblePassagePicker from '@/components/dev/BiblePassagePicker';
import { useDevPhoneticReader, setDevPhoneticReader } from '@/lib/devPhoneticReader';
import { usePhoneticLexicon, upsertPlainRule, pushReadingToApp } from '@/lib/phoneticLexicon';

const DEFAULT_TEXT = 'He read the book. And he bowed himself before the LORD.';

export default function PhoneticReaderTester() {
  const [text, setText] = useState(DEFAULT_TEXT);
  const [rules, setRules] = usePhoneticLexicon();
  const [accent, setAccent] = useState('uk');
  const [rate, setRate] = useState(1);
  const [showIpa, setShowIpa] = useState(true);
  const inReader = useDevPhoneticReader();

  const updateRule = (index, key, value) => {
    setRules((current) => current.map((rule, i) => (i === index ? { ...rule, [key]: value } : rule)));
  };

  // A reading changed by clicking its IPA under a word: update the plain rule
  // for that word, or add one if there isn't one yet.
  const changeRule = (word, ipa) => {
    setRules((current) => upsertPlainRule(current, word, ipa));
  };

  // "Push to app": sends the reading to the app's approved pronunciation
  // overrides (the same place the recording pipeline reads from).
  const [pushState, setPushState] = useState({});
  const ruleKey = (rule) => `${String(rule.word || '').trim().toLowerCase()}|${String(rule.ipa || '').trim()}`;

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

  const pushAll = async () => {
    for (const rule of rules) {
      if (String(rule.word || '').trim() && String(rule.ipa || '').trim()) await pushRule(rule);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-4 p-3 rounded-xl bg-secondary/60 border border-border">
        <div>
          <p className="font-sans text-sm font-medium text-foreground">Device voice option in reader</p>
          <p className="font-sans text-xs text-muted-foreground">
            Adds a "Device voice (dev)" option to the reader's Listen bar that reads the open chapter with this reader.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setDevPhoneticReader(!inReader)}
          className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors shrink-0 ${
            inReader ? 'bg-primary text-primary-foreground' : 'bg-secondary text-foreground hover:bg-accent/20'
          }`}
        >
          {inReader ? 'On' : 'Off'}
        </button>
      </div>

      <BiblePassagePicker onLoadText={setText} />

      <div>
        <label className="block font-sans text-xs font-medium text-muted-foreground mb-1.5">Passage</label>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={4}
          className="w-full rounded-lg border border-border bg-background px-3 py-2 font-serif text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring/50"
        />
      </div>

      <div className="flex flex-wrap items-end gap-4">
        <div>
          <label className="block font-sans text-xs font-medium text-muted-foreground mb-1.5">Accent</label>
          <select
            value={accent}
            onChange={(e) => setAccent(e.target.value)}
            className="h-9 rounded-lg border border-border bg-background px-3 text-sm text-foreground"
          >
            <option value="uk">UK (RP)</option>
            <option value="us">US</option>
            <option value="au">AU</option>
          </select>
        </div>
        <div>
          <label className="block font-sans text-xs font-medium text-muted-foreground mb-1.5">Rate: {rate.toFixed(2)}</label>
          <input
            type="range"
            min="0.5"
            max="1.8"
            step="0.05"
            value={rate}
            onChange={(e) => setRate(Number(e.target.value))}
            className="w-40"
          />
        </div>
        <label className="flex items-center gap-2 font-sans text-sm text-foreground pb-2">
          <input type="checkbox" checked={showIpa} onChange={(e) => setShowIpa(e.target.checked)} />
          Show IPA
        </label>
      </div>

      <div>
        <div className="flex items-center justify-between mb-2">
          <label className="font-sans text-xs font-medium text-muted-foreground">
            Custom lexicon{rules.length ? ` (${rules.length})` : ''}
          </label>
          <div className="flex items-center gap-2">
            {rules.some((r) => String(r.word || '').trim() && String(r.ipa || '').trim()) && (
              <button
                type="button"
                onClick={pushAll}
                className="px-3 py-1.5 rounded-lg bg-primary text-primary-foreground hover:opacity-95 text-xs font-medium transition-colors"
              >
                Push all to app
              </button>
            )}
            <button
              type="button"
              onClick={() => setRules((current) => [...current, { word: '', ipa: '', context: '' }])}
              className="px-3 py-1.5 rounded-lg bg-secondary text-foreground hover:bg-accent/20 text-xs font-medium transition-colors"
            >
              Add rule
            </button>
          </div>
        </div>
        {rules.length === 0 ? (
          <p className="font-sans text-xs text-muted-foreground">No entries yet. Click any IPA under a word to add one.</p>
        ) : (
          <div className="space-y-2">
            {rules.map((rule, index) => (
              <div key={index} className="flex flex-wrap items-center gap-2">
                <input
                  value={rule.word}
                  onChange={(e) => updateRule(index, 'word', e.target.value)}
                  placeholder="word"
                  className="h-9 w-32 rounded-lg border border-border bg-background px-2 text-sm text-foreground"
                />
                <input
                  value={rule.ipa}
                  onChange={(e) => updateRule(index, 'ipa', e.target.value)}
                  placeholder="IPA (e.g. rɛd)"
                  className="h-9 w-36 rounded-lg border border-border bg-background px-2 text-sm text-foreground"
                />
                <input
                  value={rule.context}
                  onChange={(e) => updateRule(index, 'context', e.target.value)}
                  placeholder="context phrase (optional)"
                  className="h-9 flex-1 min-w-[10rem] rounded-lg border border-border bg-background px-2 text-sm text-foreground"
                />
                <button
                  type="button"
                  onClick={() => pushRule(rule)}
                  disabled={!String(rule.word || '').trim() || !String(rule.ipa || '').trim() || pushState[ruleKey(rule)] === 'saving'}
                  className="px-3 py-1.5 rounded-lg bg-primary text-primary-foreground hover:opacity-95 disabled:opacity-40 text-xs font-medium transition-colors"
                >
                  {pushState[ruleKey(rule)] === 'saving'
                    ? 'Pushing…'
                    : pushState[ruleKey(rule)] === 'saved'
                      ? 'Pushed ✓'
                      : 'Push to app'}
                </button>
                {pushState[ruleKey(rule)] && !['saving', 'saved'].includes(pushState[ruleKey(rule)]) && (
                  <span className="font-sans text-xs text-destructive">{pushState[ruleKey(rule)]}</span>
                )}
                <button
                  type="button"
                  onClick={() => setRules((current) => current.filter((_, i) => i !== index))}
                  className="px-3 py-1.5 rounded-lg bg-secondary text-foreground hover:bg-accent/20 text-xs font-medium transition-colors"
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="rounded-xl border border-border bg-card p-5">
        <p className="font-sans text-[11px] text-muted-foreground mb-3">Tap a word to hear it. Click any IPA under a word to change it.</p>
        <PhoneticReader text={text} rules={rules} accent={accent} rate={rate} showIpa={showIpa} onChangeRule={changeRule} />
      </div>
    </div>
  );
}