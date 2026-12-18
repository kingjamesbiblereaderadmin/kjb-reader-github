# Current SSML / IPA pronunciation review

2026-12-19: user reset the permanent approval list and retired all old respelling approvals. The historical list remains available in Git at 77b616a1175013d2889346aa1ced73cd0c5b16e8; it is not active. The p10 snapshot and bundled baseline remain byte-for-byte unchanged.

Canonical approval register: `reports/pronunciation-audit/contextual-listener-approvals.json`. The four SSML batches contain 37 listener-approved passages. Use only Wiktionary pronunciation evidence, explicitly distinguish derived inflections, and add future approvals only after listening to actual SSML with original spelling. No new guessed respellings. Azure Ryan Dragon HD listening approval is not native-device listening approval.

Azure wraps original words with IPA phoneme tags. Apple Watch, TV and Vision use the equivalent AVSpeechSynthesisIPANotationAttribute on the original word using the same rule list; the device voice remains offline. Unreviewed p10 readings stay a legacy runtime fallback, not approved entries. Do not remove the immutable baseline or existing clips. Ambiguous senses without a matching rule need additional occurrence review.

Production recording remains paused. Prior deferred live adjective and calve family and wound/desert/tear repairs are still on hold. No audio regeneration authorized. PCE display text is unchanged. Verify device playback and every affected occurrence before re-recording.

Next: batch 5, using SSML only.
