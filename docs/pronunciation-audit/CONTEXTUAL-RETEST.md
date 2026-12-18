# Current SSML / IPA pronunciation review

2026-12-19: user reset the permanent approval list and retired all old respelling approvals. The historical list remains available in Git at 77b616a1175013d2889346aa1ced73cd0c5b16e8; it is not active. The p10 snapshot and bundled baseline remain byte-for-byte unchanged.

Canonical approval register: `reports/pronunciation-audit/contextual-listener-approvals.json`. Thirty-three complete SSML batches contain 129 distinct listener-approved word/context samples (104 explicit IPA and twenty-five original-spelling selections); batch 34 Corban comparison pending. Use only Wiktionary pronunciation evidence, explicitly distinguish derived inflections, and add future approvals only after listening to actual SSML with original spelling. No new guessed respellings. Azure Ryan Dragon HD listening approval is not native-device listening approval.

Azure wraps original words with IPA phoneme tags. Apple Watch, TV and Vision use the equivalent AVSpeechSynthesisIPANotationAttribute on the original word using the same rule list; the device voice remains offline. Unreviewed p10 readings stay a legacy runtime fallback, not approved entries. Do not remove the immutable baseline or existing clips. Ambiguous senses without a matching rule need additional occurrence review.

Production recording remains paused. Prior deferred live adjective and calve family and wound/desert/tear repairs are still on hold. No audio regeneration authorized. PCE display text is unchanged. Verify device playback and every affected occurrence before re-recording.

Batch 5: bade /beɪd/ selected over /bæd/; blessed, blessedness, bough(s), bow, bowed, boweth, bowing and bows approved in 14 passages. p10 bless-ed and blessedness IPA agree with the chosen targets; other target spellings lack direct p10 pins. New original-word contextual rules distinguish bending down, weapon/rainbow and the bowing wall. Compare existing clips before any re-recording, especially Psalms 62:3. Full per-occurrence acoustic verification and native-device listening remain pending.

Batch 6 complete: breeches original spelling (no IPA override), chastisement /tʃæˈstaɪzmənt/, and all 14 remaining samples approved. Chapiter and chapiters have explicitly documented non-rhotic adaptation; archaic inflections without independent IPA are derived. Keep alternate pronunciations in separate per-word SSML comparison groups.

Batch 7 complete: Levi and Leviticus use original spelling without any IPA override; Levites subsequently approved with exact IPA. British RP scourge /skɜːdʒ/ was selected after comparing with American English; six previously presented scourge-family samples share the approved root. Levites repeated original playback was inconsistent; listener approved /ˈliː.vaɪts/ across three distinct contexts (five tags, including repeated samples). Apply the exact IPA; keep p10 immutable. Compare current recordings before any re-recording. User indirectly approved the first four tithe-family examples; exact tithe /taɪð/ and derived tithes /taɪðz/ saved. The explicit tithing IPA failed earlier and the listener clarified that tithing, not Levite, is the issue. The listener selected the exact Wiktionary phoneme sequence without the primary stress marker: /taɪðɪŋ/. Apply this exact IPA in both shared and native rules. The whole Deuteronomy 26:12 mixed verse was subsequently listener-approved for both tithing occurrences and tithes. Levite is fine and its p10 reading is unchanged.

Batch 8 complete: hast (no direct p10 pin). Listener selected Wiktionary stressed /hæst/ rather than original spelling across four paired contexts (five target occurrences), so apply this exact IPA in shared and Apple rules.

Batch 9 complete: hath (no direct p10 pin). Listener selected Wiktionary stressed /hæθ/ over original spelling and unstressed /həθ/ in both tested contexts; apply exact IPA, preserving the voiceless /θ/.

Batch 10 complete: hadst (no direct p10 pin). Listener selected original spelling over both stressed IPA variants in two contexts. Preserve the written word with no explicit IPA or new respell.

Batch 11 complete: doeth. Listener requested isolated-word comparison, then selected exact Wiktionary /ˈduːɪθ/. Use original word and exact IPA, overriding legacy do-ith without altering p10. This is isolated-word approval, not approval of verse audio.

Batch 12 complete: doest. After requesting context, listener corrected the selection to option 3, exact Wiktionary /ˈduːəst/, in Genesis 4:7 and Matthew 6:3. Doeth retains its separately approved /ˈduːɪθ/; the unstressed vowels differ and no unapproved change is made. Override legacy do-est with original word and approved IPA, leaving p10 unchanged.

Batch 13 complete: doth. Listener selected original spelling over Wiktionary /dʌθ/ (the existing p10 IPA) in both contexts. Explicitly bypass the pin in current Web/native rules; preserve the p10 backup unchanged.

Batch 14 complete: dost. Listener selected exact Wiktionary RP /dʌst/ in both contexts; Northern English /dʊst/ was not tested. No direct p10 pin.

Batch 15 complete: didst. Listener preferred exact Wiktionary /dɪdst/ over original and /dɪtst/ in two contextual comparisons. No direct p10 pin.

Batch 16 complete: shalt. Listener selected exact Wiktionary /ʃælt/ in both contexts. No direct p10 pin. Shouldst was not queued because the checked KJB examples use shouldest; review the latter separately.

Batch 17 complete: wilt. Listener selected exact Wiktionary /wɪlt/ in both contexts. No direct p10 pin.

Batch 18 complete, latest selection supersedes original spelling: Dinah /ˈdaɪnə/ and Perizzites /ˈpɜːɪzzaɪtɪs/ use exact p10 IPA by explicit listener request. Dinah matches Wiktionary. No English IPA found for Perizzites on Wiktionary; record as user-selected legacy p10, not source-verified.

Batch 19 complete, latest selection supersedes original spelling: singular Perizzite /ˈpɜːɪzaɪt/ uses exact p10 at explicit listener request. No English IPA found on Wiktionary; this is legacy p10, not source-verified.

Batch 20 complete, latest selection: clave original spelling in both senses. User superseded the prior p10 selection; historical p10 /kleɪv/ remains unchanged.

Batch 21 complete, latest selection: cleave original spelling in both senses, superseding the prior Wiktionary IPA. User clarified that unqualified "approved" means Wiktionary IPA; explicit original or p10 selection overrides this default, and multiple IPA candidates require a selected option.

Batch 22 complete, latest selection: cleaveth original spelling in both senses. Supersede previous derived IPA and bypass legacy cleave-eth; retain p10.

Batch 23 complete: cloven original spelling in both contexts. No direct English whole-word IPA in Wiktionary, no new IPA or respell. Dinah and both Perizzite forms remain on explicitly selected exact p10.

Batch 24 complete: hoof original spelling selected over Wiktionary US-labelled /huːf/ and /hʊf/. No new IPA or respelling.

Batch 25 complete: hoofs original spelling chosen instead of long and short vowel test candidates. Singular hoof and plural hoofs separately approved as original.

Batch 26 complete: cometh original spelling over exact Wiktionary /ˈkʌm.əθ/. Bypass legacy come-eth fallback; retain p10 unchanged.

Batch 27 complete: comest original spelling chosen over Wiktionary-derived /ˈkʌmɪst/. Bypass legacy com-est fallback; retain p10.

Batch 28 revised: coney historical Wiktionary IPA /ˈkʌni/ supersedes the preceding original-spelling selection. Apply to all occurrences; preserve p10.

Batch 29 complete: conies historical Wiktionary-derived /ˈkʌniz/ (cony + voiced plural /z/) approved alongside the singular. No direct plural IPA or precise historical date is provided by Wiktionary.

Batch 30 complete: contemn original spelling selected over Wiktionary /kənˈtɛm/. Preserve p10.

Batch 31 complete: contemned original spelling selected over Wiktionary-derived /kənˈtɛmd/. Preserve p10.

Batch 32 complete: contemneth original spelling selected over both Wiktionary-derived suffix variants. Preserve p10.

Batch 33 complete: contrite original spelling selected over both Wiktionary RP alternatives. Preserve p10.

Batch 34 pending: Corban original versus exact p10 /ˈkɔːbæn/ and Wiktionary alternative spelling korban nonrhotic /ˈkɔːbən/. Corban has no direct IPA listed.
