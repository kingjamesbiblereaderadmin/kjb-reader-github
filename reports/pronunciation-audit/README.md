# KJB Reader listening review

Pair each two-chapter narration review with the next alphabetical pronunciation batch.

- Follow the vocabulary list in alphabetical order. Test each new word in biblical verse context. Skip approved words as targets unless explicitly retesting them. Preserve approved readings in the surrounding text.
- Provide complete, copyable SSML with the speak root, namespace, language and voice. Track listening approval separately from narration review.
- Check all speaker transitions automatically, then review the wording and attribution independently. Show only unresolved cases with a recommendation. Check continued speech, embedded quotations, returns to narration and changes between speakers sharing a voice.
- Use 🎙️ Ryan for narration, 👨 Thomas for male speech, 👧 Sonia for female speech, 🟡 Elliot for divine speech and 🐍 Oliver for the serpent.

- Run `node scripts/check-lord-speech.mjs` with Node 22.18+ for each narration review. Check each scanned verse individually against the original text and neighbouring verses. Keep automated results separate from individual review and actual playback.
- Identify the speaker, the addressee and the quoted source separately. Preserve original capitalisation. Inspect the exact start and end of every speech, especially nested quotations, "Thus saith the LORD", human masters, and returns to narration. Do not assign an entire verse to Jesus based on a title. Acts 9 records direct speech. Acts 22 and 26 record Paul quoting Jesus.
- Backtrack previous approvals for words that change sound with meaning, stress or grammatical use. Present contrasting verse samples for unresolved readings in each batch. Keep prior approvals unless explicitly revised.

- Check speaker review progress with each batch. Distinguish completed automated scans from individual review, flagged issues and listener approvals.

## Checkpoint after C group 6

Approved 34 original readings from charge through cheeses and both readings of blessed in Genesis 14:19. Chapter remains pending as a spoken heading. Keep heading samples separate from verse vocabulary. Check all occurrences, including repeated words in a single verse, using the surrounding text. Run `node scripts/check-blessed.mjs` for the two blessed readings.
