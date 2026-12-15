# KJB Reader — Full Bible Pronunciation Completion Handoff

Reset: 2026-12-15. Cycle: full_restart_2026-12-15.

All previous review progress is reset. Historical records remain only in Git history; existing app pronunciation tables and PCE text are unchanged and do not count as approval.

- Approved: 0 / 12,577 unique word forms (inventory summary.json).
- Remaining: 12,577. Today: 0 / 1,000. Batch: 0. Cursor: none.
- Start from the first attested word in unique-words.txt, including ordinary words; batches of 10. Context-dependent readings and multiword units tracked separately.
- Canonical register: reports/pronunciation-audit/listener-approvals.json. Retest file is derived, not an independent approval authority.
- Use Wiktionary only for external pronunciation evidence; distinguish listener approval from source verification. Verify actual shared roots before applying consistency rules.
- Save each approved batch to GitHub, read back and verify before proceeding. Calculate counts from canonical register; stop if saving fails.
- No previous approvals carry over. No pending reconciliation from earlier cycles.
