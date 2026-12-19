# A01 pronunciation retest

**Listening approved · Device verification pending · A02 blocked**  
20 groups, 40 forms. All 40 have historical original-spelling approvals in contextual-listener-approvals.json. All 20 groups and four follow-up verbs approved on 19 December 2026. Preserve historical decisions until explicitly superseded.

## Completion rule for every batch

Use the latest explicit approval for each form and sense first. Compare runtime output if different and the original if distinct. Keep names separate. Use complete SSML without timed breaks. Record both approvals and exceptions by form, sense and reference. Keep every issue in its batch until resolved. Never count silence, a source match or a passing build as listener approval.

Before opening the next batch, close every applicable item with evidence.

- [x] Match the 40 target forms against historical listener records and locate PCE examples.
- [x] Reconcile later decisions, all occurrences, contextual exceptions and other approved pronunciations in the samples with shared runtime output.
- [x] Record fresh listening results for every group. Resolve flagged items and retest corrections.
- [x] Reconcile the permanent approval register, shared rules and native bundles. Preserve the PCE source and P10 backup.
- [ ] Record regression results, platform checks, device playback and any required revoice follow-up. Do not regenerate production audio.
- [ ] Confirm zero open items and record closure evidence before advancing.

## Listening register

Each row uses original spelling. Check the article in running text and a heading in group 1, the ending and spacing of abideth in group 6, and abode as both verb and noun in group 11. Group 10 corrects the previous reference to Acts 21:2.

| Group | Forms | References in playback order | Retest |
|---|---|---|---|
| 1 | a | Genesis 2:7, Psalm 3 heading | Approved original |
| 2 | abase, abased, abasing | Job 40:11, Luke 14:11, 2 Corinthians 11:7 | Approved original |
| 3 | abated | Genesis 8:8 | Approved original |
| 4 | abba | Galatians 4:6 | Approved original |
| 5 | abhor, abhorred, abhorrest, abhorreth, abhorring | Psalms 119:163, Psalms 78:59, Romans 2:22, Job 33:20, Isaiah 66:24 | Approved original |
| 6 | abide, abideth, abiding | Acts 15:34, Proverbs 15:31, John 5:38 | Approved original |
| 7 | ability | Acts 11:29 | Approved original |
| 8 | abjects | Psalms 35:15 | Approved original |
| 9 | able | Luke 14:30 | Approved original |
| 10 | aboard | Acts 21:2 | Approved original |
| 11 | abode, abodest | Genesis 29:14, 2 Kings 19:27, Judges 5:16 | Approved original |
| 12 | abolish, abolished | Isaiah 2:18, 2 Corinthians 3:13 | Approved original |
| 13 | abominable, abominably, abomination, abominations | Deuteronomy 14:3, 1 Kings 21:26, Leviticus 18:22, Ezekiel 16:2 | Approved original |
| 14 | abound, abounded, aboundeth, abounding | Matthew 24:12, Ephesians 1:8, Proverbs 29:22, Proverbs 8:24 | Approved original |
| 15 | about | Acts 19:7 | Approved original |
| 16 | above | Luke 3:20 | Approved original |
| 17 | abroad | Matthew 9:26 | Approved original |
| 18 | absence, absent | Luke 22:6, Genesis 31:49 | Approved original |
| 19 | abstain, abstinence | 1 Thessalonians 5:22, Acts 27:21 | Approved original |
| 20 | abundance, abundant, abundantly | Job 36:31, Philippians 1:26, Job 36:28 | Approved original |

## Approved A01 follow-up for automatic verb endings

Original spelling approved for all 72 occurrences. The four decisions supersede the automatic spellings shown in the table.

| Word | Previous speech input | Reference | PCE matches | Decision |
|---|---|---|---:|---|
| judgeth | judge-ith | Job 36:31 | 17 | Approved original |
| humbleth | humble-ith | Luke 14:11 | 7 | Approved original |
| sayest | say-ist | Romans 2:22 | 40 | Approved original |
| stirreth | stir-ith | Proverbs 29:22 | 8 | Approved original |

```xml
<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="en-GB">
<voice name="en-GB-Ryan:DragonHDLatestNeural">
  <!-- Job 36:31 -->
  For by them judgeth he the people; he giveth meat in abundance.
  <!-- Luke 14:11 -->
  For whosoever exalteth himself shall be abased; and he that humbleth himself shall be exalted.
  <!-- Romans 2:22 -->
  Thou that sayest a man should not commit adultery, <phoneme alphabet="ipa" ph="dʌst">dost</phoneme> thou commit adultery? thou that abhorrest idols, <phoneme alphabet="ipa" ph="dʌst">dost</phoneme> thou commit <phoneme alphabet="ipa" ph="ˈsækrɪlɪdʒ">sacrilege</phoneme>?
  <!-- Proverbs 29:22 -->
  An angry man stirreth up strife, and a furious man aboundeth in transgression.
</voice>
</speak>
```

## Post-approval verification on 19 December 2026

Revision listener-2026-12-19-r2 preserves all 44 original spellings. The shared speech scan covered 10,057 matches across 7,610 source lines with zero mismatches. Both native bundles carry all 44 protected forms. All 2,553 registered samples and the pinned baseline passed locally. No production audio was regenerated. Native build results and device playback remain separate checks.

## Before approval on 19 December 2026

- Both check-p10-baseline.mjs and verify-backtrack-speech.ts passed locally at listener-2026-12-19-r1. All 2,549 listener samples passed. The P10 backup and both native bundle copies matched.
- All 40 forms occur in approvedWords with no competing native IPA, respelling or contextual entries. Across 7,557 PCE lines, speechText and buildSsml preserved all 9,985 target tokens in sequence without IPA on the targets. The scan used Latin-1 decoding and treated ligatures as letters, so the final letter of Judæa does not count as an article.
- Of 69 instances of abode, 66 are verbs and three are nouns (2 Kings 19:27, Isaiah 37:28 and John 14:23). Both readings use original spelling.
- The checks establish text and markup behaviour. Listening, device tests, final reconciliation and any follow-up corrections remain open.

## Approved listening pass with four corrections applied

The 42 examples below use shared speech output, including approved pronunciations on surrounding words. Each numbered XML comment starts a group. Check for unnatural gaps in surrounding words such as humbleth, sayest, stirreth and judgeth as well as the targets. There are no timed breaks.

```xml
<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="en-GB">
<voice name="en-GB-Ryan:DragonHDLatestNeural">
  <!-- 1 -->
  And the Lord God formed man of the dust of the ground, and <phoneme alphabet="ipa" ph="briːðd">breathed</phoneme> into his nostrils the <phoneme alphabet="ipa" ph="brɛθ">breath</phoneme> of <phoneme alphabet="ipa" ph="laɪf">life</phoneme>; and man became a living soul.
  A Psalm of <phoneme alphabet="ipa" ph="ˈdeɪvɪd">David</phoneme>, when he fled from <phoneme alphabet="ipa" ph="ˈæbsələm">Absalom</phoneme> his son.
  <!-- 2 -->
  Cast abroad the rage of thy wrath: and behold every one that is proud, and abase him.
  For whosoever exalteth himself shall be abased; and he that humbleth himself shall be exalted.
  Have I committed an offence in abasing myself that <phoneme alphabet="ipa" ph="jiː">ye</phoneme> might be exalted, because I have preached to you the gospel of God freely?
  <!-- 3 -->
  Also he sent forth a dove from him, to see if the waters were abated from off the face of the ground;
  <!-- 4 -->
  And because <phoneme alphabet="ipa" ph="jiː">ye</phoneme> are sons, God <phoneme alphabet="ipa" ph="hæθ">hath</phoneme> sent forth the Spirit of his Son into your hearts, crying, Abba, Father.
  <!-- 5 -->
  I hate and abhor lying: but thy law do I love.
  When God heard this, he was wroth, and greatly abhorred <phoneme alphabet="ipa" ph="ˈɪzreɪəl">Israel</phoneme>:
  Thou that sayest a man should not commit adultery, <phoneme alphabet="ipa" ph="dʌst">dost</phoneme> thou commit adultery? thou that abhorrest idols, <phoneme alphabet="ipa" ph="dʌst">dost</phoneme> thou commit <phoneme alphabet="ipa" ph="ˈsækrɪlɪdʒ">sacrilege</phoneme>?
  So that his <phoneme alphabet="ipa" ph="laɪf">life</phoneme> abhorreth bread, and his soul dainty meat.
  And they shall go forth, and look upon the carcases of the men that have transgressed against me: for their worm shall not die, neither shall their fire be quenched; and they shall be an abhorring unto all flesh.
  <!-- 6 -->
  Notwithstanding it pleased <phoneme alphabet="ipa" ph="ˈsaɪ.ləs">Silas</phoneme> to abide there still.
  The ear that heareth the <phoneme alphabet="ipa" ph="rɪˈpruːf">reproof</phoneme> of <phoneme alphabet="ipa" ph="laɪf">life</phoneme> abideth among the wise.
  And <phoneme alphabet="ipa" ph="jiː">ye</phoneme> have not his word abiding in you: for whom he <phoneme alphabet="ipa" ph="hæθ">hath</phoneme> sent, him <phoneme alphabet="ipa" ph="jiː">ye</phoneme> believe not.
  <!-- 7 -->
  Then the disciples, every man according to his ability, determined to send relief unto the brethren which dwelt in <phoneme alphabet="ipa" ph="dʒuˈdiːə">Judaea</phoneme>:
  <!-- 8 -->
  But in mine adversity they rejoiced, and gathered themselves together: <phoneme alphabet="ipa" ph="jeɪ">yea</phoneme>, the abjects gathered themselves together against me, and I knew it not; they did <phoneme alphabet="ipa" ph="tɛə">tear</phoneme> me, and ceased not:
  <!-- 9 -->
  Saying, This man began to build, and was not able to finish.
  <!-- 10 -->
  And finding a ship sailing over unto <phoneme alphabet="ipa" ph="fəˈnɪʃiə">Phenicia</phoneme>, we went aboard, and set forth.
  <!-- 11 -->
  And <phoneme alphabet="ipa" ph="ˈlɑːbən">Laban</phoneme> said to him, Surely thou art my bone and my flesh. And he abode with him the space of a month.
  But I know thy abode, and thy going out, and thy coming in, and thy rage against me.
  Why abodest thou among the sheepfolds, to hear the bleatings of the flocks? For the divisions of <phoneme alphabet="ipa" ph="ˈruːbən">Reuben</phoneme> there were great searchings of heart.
  <!-- 12 -->
  And the idols he shall utterly abolish.
  And not as <phoneme alphabet="ipa" ph="ˈməʊzɪz">Moses</phoneme>, which put a vail over his face, that the children of <phoneme alphabet="ipa" ph="ˈɪzreɪəl">Israel</phoneme> could not stedfastly look to the end of that which is abolished:
  <!-- 13 -->
  Thou <phoneme alphabet="ipa" ph="ʃælt">shalt</phoneme> not eat any abominable thing.
  And he did very abominably in following idols, according to all things as did the <phoneme alphabet="ipa" ph="ˈæməraɪtɪs">Amorites</phoneme>, whom the Lord cast out before the children of <phoneme alphabet="ipa" ph="ˈɪzreɪəl">Israel</phoneme>.
  Thou <phoneme alphabet="ipa" ph="ʃælt">shalt</phoneme> not lie with mankind, as with womankind: it is abomination.
  Son of man, cause <phoneme alphabet="ipa" ph="dʒəˈruːsələm">Jerusalem</phoneme> to know her abominations,
  <!-- 14 -->
  And because iniquity shall abound, the love of many shall wax cold.
  Wherein he <phoneme alphabet="ipa" ph="hæθ">hath</phoneme> abounded toward us in all wisdom and <phoneme alphabet="ipa" ph="ˈpruːdənts">prudence</phoneme>;
  An angry man stirreth up strife, and a furious man aboundeth in transgression.
  When there were no <phoneme alphabet="ipa" ph="dɛpθs">depths</phoneme>, I was brought forth; when there were no fountains abounding with water.
  <!-- 15 -->
  And all the men were about twelve.
  <!-- 16 -->
  Added yet this above all, that he shut up <phoneme alphabet="ipa" ph="dʒɒn">John</phoneme> in prison.
  <!-- 17 -->
  And the fame <phoneme alphabet="ipa" ph="hɪəˈrɒv">hereof</phoneme> went abroad into all that land.
  <!-- 18 -->
  And he promised, and sought opportunity to betray him unto them in the absence of the multitude.
  And <phoneme alphabet="ipa" ph="ˈmɪzpɑː">Mizpah</phoneme>; for he said, The Lord watch between me and thee, when we are absent one from another.
  <!-- 19 -->
  Abstain from all appearance of evil.
  But after long abstinence <phoneme alphabet="ipa" ph="pɔːl">Paul</phoneme> stood forth in the midst of them, and said, Sirs, <phoneme alphabet="ipa" ph="jiː">ye</phoneme> should have hearkened unto me, and not have loosed from <phoneme alphabet="ipa" ph="ˈkriːt">Crete</phoneme>, and to have gained this harm and loss.
  <!-- 20 -->
  For by them judgeth he the people; he giveth meat in abundance.
  That your rejoicing may be more abundant in <phoneme alphabet="ipa" ph="ˈdʒiːzəs">Jesus</phoneme> <phoneme alphabet="ipa" ph="kraɪst">Christ</phoneme> for me by my coming to you again.
  Which the clouds do drop and distil upon man abundantly.
</voice>
</speak>
```

## Original spelling listening pass

Source is public/pce-bible.txt at blob 7ba3bc40fcc9ff8f16801fd6f9b34058a9f2c28c. Editorial brackets and verse numbers are omitted for speech. This pass does not certify runtime output.

```xml
<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="en-GB">
<voice name="en-GB-Ryan:DragonHDLatestNeural">
  <!-- 1 -->
  And the LORD God formed man of the dust of the ground, and breathed into his nostrils the breath of life; and man became a living soul.
  A Psalm of David, when he fled from Absalom his son.
  <!-- 2 -->
  Cast abroad the rage of thy wrath: and behold every one that is proud, and abase him.
  For whosoever exalteth himself shall be abased; and he that humbleth himself shall be exalted.
  Have I committed an offence in abasing myself that ye might be exalted, because I have preached to you the gospel of God freely?
  <!-- 3 -->
  Also he sent forth a dove from him, to see if the waters were abated from off the face of the ground;
  <!-- 4 -->
  And because ye are sons, God hath sent forth the Spirit of his Son into your hearts, crying, Abba, Father.
  <!-- 5 -->
  I hate and abhor lying: but thy law do I love.
  When God heard this, he was wroth, and greatly abhorred Israel:
  Thou that sayest a man should not commit adultery, dost thou commit adultery? thou that abhorrest idols, dost thou commit sacrilege?
  So that his life abhorreth bread, and his soul dainty meat.
  And they shall go forth, and look upon the carcases of the men that have transgressed against me: for their worm shall not die, neither shall their fire be quenched; and they shall be an abhorring unto all flesh.
  <!-- 6 -->
  Notwithstanding it pleased Silas to abide there still.
  The ear that heareth the reproof of life abideth among the wise.
  And ye have not his word abiding in you: for whom he hath sent, him ye believe not.
  <!-- 7 -->
  Then the disciples, every man according to his ability, determined to send relief unto the brethren which dwelt in Judæa:
  <!-- 8 -->
  But in mine adversity they rejoiced, and gathered themselves together: yea, the abjects gathered themselves together against me, and I knew it not; they did tear me, and ceased not:
  <!-- 9 -->
  Saying, This man began to build, and was not able to finish.
  <!-- 10 -->
  And finding a ship sailing over unto Phenicia, we went aboard, and set forth.
  <!-- 11 -->
  And Laban said to him, Surely thou art my bone and my flesh. And he abode with him the space of a month.
  But I know thy abode, and thy going out, and thy coming in, and thy rage against me.
  Why abodest thou among the sheepfolds, to hear the bleatings of the flocks? For the divisions of Reuben there were great searchings of heart.
  <!-- 12 -->
  And the idols he shall utterly abolish.
  And not as Moses, which put a vail over his face, that the children of Israel could not stedfastly look to the end of that which is abolished:
  <!-- 13 -->
  Thou shalt not eat any abominable thing.
  And he did very abominably in following idols, according to all things as did the Amorites, whom the LORD cast out before the children of Israel.
  Thou shalt not lie with mankind, as with womankind: it is abomination.
  Son of man, cause Jerusalem to know her abominations,
  <!-- 14 -->
  And because iniquity shall abound, the love of many shall wax cold.
  Wherein he hath abounded toward us in all wisdom and prudence;
  An angry man stirreth up strife, and a furious man aboundeth in transgression.
  When there were no depths, I was brought forth; when there were no fountains abounding with water.
  <!-- 15 -->
  And all the men were about twelve.
  <!-- 16 -->
  Added yet this above all, that he shut up John in prison.
  <!-- 17 -->
  And the fame hereof went abroad into all that land.
  <!-- 18 -->
  And he promised, and sought opportunity to betray him unto them in the absence of the multitude.
  And Mizpah; for he said, The LORD watch between me and thee, when we are absent one from another.
  <!-- 19 -->
  Abstain from all appearance of evil.
  But after long abstinence Paul stood forth in the midst of them, and said, Sirs, ye should have hearkened unto me, and not have loosed from Crete, and to have gained this harm and loss.
  <!-- 20 -->
  For by them judgeth he the people; he giveth meat in abundance.
  That your rejoicing may be more abundant in Jesus Christ for me by my coming to you again.
  Which the clouds do drop and distil upon man abundantly.
</voice>
</speak>
```
