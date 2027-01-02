# Production audio paid-tier cutoff

Confirmed KJBReaderTTS F0 to S0 upgrade: **2027-01-02T01:27:32.6781208Z** (09:27:32.678 Singapore time). Evidence: Azure account skuChangeInfo.lastChangeDate and Resource Graph SKU change F0 → S0. KJBReader also reports S0. This cutoff is a conservative remediation policy, not a finding that all earlier audio was free-tier.

## Deferred remediation

Do not start regeneration or change the running RP job. After RP and pronunciation review are complete, inventory actual production playback across all supported platforms and downloadable bundles, including all 66 books and announcements, title pages, stanzas, subscripts, colophons and end notes. Resolve overrides and fallbacks; exclude superseded recordings and rejected trials. Deduplicate by recording hash.

- Regenerate active recordings generated before the cutoff, including earlier paid recordings, under the conservative policy.
- Retain recordings generated at or after the cutoff only when paid resource provenance is verified. Retain successful current paid RP replacements.
- Investigate unknown generation dates or resource provenance; regenerate if unverifiable. Never substitute database modification time for generation time.
- Use approved single Ryan Dragon HD voice, final canonical pronunciation rules and unchanged PCE text. Preserve pronunciation approvals; validate new audio and remeasure all word timestamps before publication.
- Persist actual generation timestamp, resource ID, verified SKU, voice/model, rule version, recording hash and request identifier where available. Never expose credentials.
- Produce a read-only inventory and cost estimate before any paid regeneration; obtain explicit authorization to start. No automatic job or production mutation is authorized by this policy.
