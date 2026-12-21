# KJB Reader listening review

## Current policy — 2026-12-21

The user superseded the former multi-speaker narration policy. Use Ryan throughout: narrator, male and female speech, divine speech, serpent, and every other speaker. Prefer the approved Ryan Dragon HD testing voice where compatible; use standard Ryan otherwise. No speaker-based voices, explicit speaker/tone prosody, or narration-driven recording revisions. Natural punctuation remains intact.

- Review pronunciation only, including contextual, historical and supplementary text.
- Follow the vocabulary list in alphabetical order. Test new words in biblical verse context. Skip previously approved targets unless retesting and preserve their approved readings in surrounding text.
- Provide complete, copyable SSML with the speak root, namespace, language and one Ryan voice.
- Backtrack previous approvals for words that change sound with meaning, stress or grammar. Present contrasting verse samples for unresolved readings.
- Retain historical speaker/tone reports and classifier as archival evidence only. Do not continue speaker or tone audits, or treat historical assignments as current narration instructions.
- No production audio regeneration, deployment or native playback; keep system/device TTS policies and the independent RP evidence gate unchanged.

## Checkpoint after C group 6

Approved 34 original readings from charge through cheeses and both readings of blessed in Genesis 14:19. Chapter remains pending as a spoken heading. Keep heading samples separate from verse vocabulary. Check all occurrences, including repeated words in a single verse, using the surrounding text. Run `node scripts/check-blessed.mjs` for the two blessed readings.

## 2026-12-19 contextual listening approvals

User-approved IPA (review evidence, not runtime implementation): bow weapon/rainbow /bəʊ/, bending /baʊ/; bowed /baʊd/, bowing /ˈbaʊɪŋ/, bows (weapons) /bəʊz/, bowels /ˈbaʊəlz/; breath /brɛθ/, breathe /briːð/, breathed /briːðd/, breatheth /ˈbriːðɪθ/, breathing /ˈbriːðɪŋ/. Beloved contextual IPA approach approved; individual sense verification pending.

Blessed individual approvals: GEN 1:22, 1:28, 2:3, 5:2, 9:1, 12:3 and 14:19 occurrence 1 /blɛst/; GEN 9:26, 14:19 occurrence 2 and 14:20 /ˈblɛsɪd/. Genesis inventory: 48 blessed, 11 bow, 0 exact beloved. 10/48 blessed occurrences approved; 0/11 bow individually approved. Preserve earlier approvals.

Run new alphabetical batches and historical contextual review in parallel. For every word with multiple readings, enqueue every occurrence for the next review, including repeated tokens in a verse. Integrate headings, titles, testament pages, colophons, subscripts and end notes. Commit approved decisions, verify readback and run regression checks; distinguish approval, runtime implementation, CI and playback. No production regeneration or native playback yet; preserve separate RP evidence gate.
