import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, History, Sparkles } from 'lucide-react';

const CHANGELOG_RAW = [
  { version: 'v0.4.342', date: 'November 13, 2026', items: [
    { tag: 'fixed', text: 'The Gospel panel\'s Copy, Copy All and Print no longer include the 2 Timothy 2:15 study verse. It still shows in the panel.' },
  ] },
  { version: 'v0.4.341', date: 'November 11, 2026', items: [
    { tag: 'fixed', text: 'Copied epistle colophons now sit inside the quotation on their own line, after a blank line, instead of being run onto the end of the verse. Brackets continue to mark supplied words only.' },
    { tag: 'fixed', text: 'A blank line now separates a Psalm superscription or Hebrew section heading from the verse beneath it in copied text.' },
  ] },
  { version: 'v0.4.340', date: 'November 9, 2026', items: [
    { tag: 'new', text: 'Every package now ships a persona.ini describing the panel name and its colours.' },
  ] },
  { version: 'v0.4.339', date: 'November 9, 2026', items: [
    { tag: 'fixed', text: 'Gospel page: the \u201cOnce Saved, Always Saved\u201d and \u201cWatch the Gospel\u201d headings now end with a colon too, on the page and in the copied text.' },
  ] },
  { version: 'v0.4.338', date: 'November 8, 2026', items: [
    { tag: 'fixed', text: 'Gospel page: the three numbered points now end with a colon, on the page and in the copied text.' },
  ] },
  {
    version: 'v0.4.337',
    date: 'November 3, 2026',
    items: [
      { tag: 'fixed', text: 'Search results are no longer capped at 1,000: a search such as "Israel" now lists all 2,319 verses instead of stopping early.' },
      { tag: 'fixed', text: 'The result count now reports occurrences rather than verses, matching Pure Bible Search (2,601 occurrences for "Israel").' },
      { tag: 'new', text: 'Psalm superscriptions, Hebrew letter headings and epistle colophons are included in the result count.' },
      { tag: 'new', text: 'Very broad searches render the first 3,000 verses and say so in the count line, so the side panel stays responsive.' },
    ],
  },
  { version: 'v0.4.336', date: 'November 3, 2026', items: [
    { tag: 'new', text: "Pastor Jim Hunsucker's Facebook page is now linked in the verified KJB preachers list." },
  ] },
  { version: 'v0.4.335', date: 'November 2, 2026', items: [
    { tag: 'new', text: 'Zach Pina (Faith in the Blood) joined the verified KJB preachers list in the Gospel information panel.' },
    { tag: 'new', text: 'Pastor Jim Hunsucker joined the verified KJB preachers list in the Gospel information panel.' },
  ] },
  { version: 'v0.4.334', date: 'November 2, 2026', items: [
    { tag: 'fixed', text: 'Search results are now listed in verse order, so Romans 16:1 comes before Romans 16:27 instead of after it.' },
    { tag: 'fixed', text: 'An epistle colophon such as "Written to the Romans from Corinthus" always stays attached to its chapter\'s last verse.' },
    { tag: 'new', text: 'Hebrew letter headings, psalm superscriptions and colophons can now be combined with verse words in one search, such as "aleph blessed" or "gimel bountifully".' },
    { tag: 'new', text: 'When the keyword matches a Hebrew letter heading, psalm superscription or colophon, the match is now highlighted there too.' },
  ] },
  { version: 'v0.4.333', date: 'October 30, 2026', items: [
    { tag: 'fixed', text: 'Starting a new search or typing a new keyword now leaves Results select mode: the select bar closes and the ticks clear instead of staying on the old results.' },
  ] },
  { version: 'v0.4.332', date: 'October 28, 2026', items: [
    { tag: 'fixed', text: 'The per-verse Copy button now gives a single-verse copy the same external bullet as every other copied item, placed outside the quote.' },
  ] },
  { version: 'v0.4.331', date: 'October 27, 2026', items: [
    { tag: 'fixed', text: 'Copy: Plain now marks every copied item with an external bullet — group quotes, single verses, and Copy Selected copies alike.' },
  ] },
  { version: 'v0.4.330', date: 'October 27, 2026', items: [
    { tag: 'fixed', text: 'Copy All of a group whose verses skip some now always marks each quoted verse line with an external bullet, even when it is the only group in the results.' },
  ] },
  { version: 'v0.4.329', date: 'October 27, 2026', items: [
    { tag: 'fixed', text: 'Copying a group whose verses skip some no longer claims a range like 7-9 or merges them into one quote: each verse copies as its own quoted line with its own single-verse reference.' },
  ] },
  { version: 'v0.4.328', date: 'October 27, 2026', items: [
    { tag: 'fixed', text: 'Copy: Plain mode now groups consecutive verses into one flowing quoted paragraph again, in both Copy All and Copy Selected.' },
    { tag: 'fixed', text: 'Single-verse results keep their external bullet, still placed outside the quote.' },
  ] },
  { version: 'v0.4.327', date: 'October 26, 2026', items: [
    { tag: 'fixed', text: 'Copy All in Copy: Plain mode no longer prints one bullet per verse inside the quotation. A consecutive group copies as a single quoted paragraph with its range and (KJB) at the end.' },
    { tag: 'fixed', text: 'What remains bullets: lone verses in mixed results, and each verse of a group whose verses skip some.' },
  ] },
  { version: 'v0.4.326', date: 'October 26, 2026', items: [
    { tag: 'fixed', text: 'Copy: Plain output puts the bullet outside the quotation marks instead of inside them.' },
  ] },
  { version: 'v0.4.325', date: 'October 26, 2026', items: [
    { tag: 'fixed', text: 'Copy: Plain mode now gives a group of consecutive verses one flowing quoted paragraph, with the range and (KJB) after the closing quote, matching the single-verse format.' },
  ] },
  { version: 'v0.4.324', date: 'October 25, 2026', items: [
    { tag: 'new', text: 'Copy: Plain and Copy: Full toggle in the Results toolbar, remembered between sessions.' },
    { tag: 'fixed', text: 'Read tab Copy Chapter keeps the full chapter format and does not follow the Plain toggle.' },
  ] },
  { version: 'v0.4.323', date: 'October 24, 2026', items: [
    { tag: 'fixed', text: 'Search results toolbar stays visible while scrolling long result lists.' },
  ] },
  { version: 'v0.4.322', date: 'October 23, 2026', items: [
    { tag: 'fixed', text: 'Detected verse references always keep the page\'s own font colour — pages with soft-grey or otherwise low-contrast text no longer have their verse references recoloured. The dotted underline, pointer cursor and solid hover underline are unchanged.' },
  ] },
  { version: 'v0.4.321', date: 'October 22, 2026', items: [
    { tag: 'fixed', text: 'Pilcrow verses at the top of a column start flush at the column top, while a paragraph gap above a pilcrow verse that is not column-leading stays mid-column.' },
  ] },
  { version: 'v0.4.320', date: 'October 21, 2026', items: [
    { tag: 'fixed', text: 'Release notes and store metadata now follow the platform-specific version header format.' },
  ] },
  { version: 'v0.4.319', date: 'October 20, 2026', items: [
    { tag: 'fixed', text: 'The extension homescreen name reads KJB Panel to fit character limits, while the store listing name remains KJB Reader - SidePanel.' },
  ] },
  { version: 'v0.4.318', date: 'October 19, 2026', items: [
    { tag: 'fixed', text: 'Safari: clicking a verse reference on a page now always opens the in-page reader. Safari has no side-panel API, so lookups no longer try to hand off to a panel or a popup window.' },
  ] },
  { version: 'v0.4.317', date: 'October 19, 2026', items: [
    { tag: 'fixed', text: 'The Resources tab now links Robert Potthoff\'s TikTok to @bigredpreacher87 again.' },
  ] },
  { version: 'v0.4.316', date: 'October 18, 2026', items: [
    { tag: 'fixed', text: 'Verse clicks no longer disappear into a side panel that was closed with its toolbar button: a panel that is alive but hidden is now treated as closed, so the lookup falls back to the in-page reader instead of going nowhere.' },
    { tag: 'new', text: 'The panel button in the header now defaults to 80% zoom on iPhone.' },
  ] },
  { version: 'v0.4.315', date: 'October 18, 2026', items: [
    { tag: 'new', text: 'Accessibility fonts: a new "Aa" button in the panel header offers the OpenDyslexic and Atkinson Hyperlegible typefaces — the same accessibility choices as the main app — bundled locally so the panel makes no network requests. The choice is remembered and applies across the whole panel.' },
  ] },
  { version: 'v0.4.314', date: 'October 17, 2026', items: [
    { tag: 'new', text: 'While any advanced search filter is active, a reminder chip under the search bar shows exactly which filters are on — Match whole word, Testament, Book, Case sensitive, or Wildcards off — and clicking it opens the advanced panel, so search results never appear mysteriously short because of a forgotten filter.' },
  ] },
  { version: 'v0.4.313', date: 'October 16, 2026', items: [
    { tag: 'improved', text: 'The action rows now stay visible while you scroll — Results keeps Select / Copy All / Copy: Full at the top, and the Gospel (Copy / Copy All / Print) and Resources (Copy / Print) toolbars stick to the top of the panel.' },
  ] },
  { version: 'v0.4.312', date: 'October 15, 2026', items: [
    { tag: 'fixed', text: 'At heavy zoom the header title now shrinks smoothly, keeping the full "KJB Reader - SidePanel" visible instead of clipping to just "KJB Reader".' },
  ] },
  { version: 'v0.4.311', date: 'October 15, 2026', items: [
    { tag: 'improved', text: 'Chrome\'s side panel now shows the in-panel logo and "KJB Reader - SidePanel" title like Edge, Firefox and Safari. Opera remains centre-only.' },
  ] },
  { version: 'v0.4.310', date: 'October 15, 2026', items: [
    { tag: 'improved', text: 'Firefox and desktop Safari side panels keep the header on one row — logo and title on the left, zoom controls and website button on the right — instead of stacking in narrow panels.' },
  ] },
  { version: 'v0.4.309', date: 'October 15, 2026', items: [
    { tag: 'improved', text: 'Resource links and preachers now copy as bullet points (bullets appear in the copied text only, not in the panel).' },
  ] },
  { version: 'v0.4.308', date: 'October 15, 2026', items: [
    { tag: 'new', text: 'Gospel tab "Copy" now copies just the gospel; the new "Copy All" button copies the whole page including the extra resources and preachers.' },
  ] },
  { version: 'v0.4.307', date: 'October 15, 2026', items: [
    { tag: 'removed', text: 'Removed the KJB Knights personal Discord server section from the extension Resources tab and the website Resources page. The KJB Reader Discord bot remains unchanged.' },
  ] },
  { version: 'v0.4.306', date: 'October 13, 2026', items: [
    { tag: 'improved', text: "Edge's side panel header now stays on one row, with the logo and \"KJB Reader - SidePanel\" title on the left and the zoom controls and website button right-aligned, instead of stacking under the title in narrow panels. Other browsers unchanged." },
  ] },
  { version: 'v0.4.305', date: 'October 13, 2026', items: [
    { tag: 'fix', text: 'Fixed the mobile header: mobile browsers (Edge on Android, Chrome, Samsung, Opera Mobile) were picking up the desktop centre-only styling, which hid the in-panel logo and title on phones. Mobile now always keeps the logo and "KJB Reader - SidePanel" title on one header row, with the zoom controls and website button right-aligned. Desktop side panels are unchanged.' },
  ] },
  { version: 'v0.4.304', date: 'October 13, 2026', items: [
    { tag: 'ui', text: 'Mobile keeps the in-panel logo and "KJB Reader - SidePanel" title on one header row, with the zoom controls and website button right-aligned beside the branding' },
  ] },
  { version: 'v0.4.303', date: 'October 12, 2026', items: [
    { tag: 'improved', text: 'Copy: Plain multi-verse copies are now one flowing paragraph: verses join with single spaces (pilcrow paragraph marks keep their space, as printed in the source), and the whole text is wrapped in quotes followed by the verse ref and (KJB), matching the single-verse copy format. Applies to search-results group copy and select-bar copies, consecutive and non-consecutive. Copy: Full is unchanged.' },
  ] },
  { version: 'v0.4.292', date: 'October 9, 2026', items: [
    { tag: 'improved', text: 'Updated the extension toolbar icon to the hand-drawn KJB Reader icon' },
  ] },
  { version: 'v0.4.291', date: 'October 9, 2026', items: [
    { tag: 'improved', text: 'Restored the classic extension toolbar icon' },
  ] },
  { version: 'v0.4.290', date: 'October 9, 2026', items: [
    { tag: 'improved', text: 'New hand-drawn KJB Reader icon across the toolbar and app' },
    { tag: 'improved', text: 'Safari App Store release moves to version 1.0 (iOS and macOS); the extension engine is unchanged' },
  ] },
  { version: 'v0.4.289', date: 'October 5, 2026', items: [
    { tag: 'improved', text: 'Updated the KJB Knights Discord invite link in the Resources tab (the previous invite had expired)' },
  ] },
  { version: 'v0.4.288', date: 'October 4, 2026', items: [
    { tag: 'fix', text: 'Clicking autocomplete/autosuggest dropdown items (e.g. X @-mentions, site search suggestions) no longer triggers the KJB Reader overlay \u2014 those clicks now go to the page as intended' },
    { tag: 'new', text: 'kjb-guard isolation \u2014 typed text in compose boxes and editors is never touched by reference detection, fixing focus/caret issues on sites like X (Twitter)' },
    { tag: 'improved', text: 'Book abbreviation detection recognizes short forms such as "Deu" and "Dt" for Deuteronomy' },
    { tag: 'improved', text: 'After extension updates, the new version\u2019s script now automatically takes over pages still running an old script, without needing a hard refresh' },
  ] },
  { version: 'v0.4.284', date: 'October 3, 2026', items: [
    { tag: 'fix', text: 'Fixed click interception on sites that layer UI over verse references (Facebook\u2019s post and comment dialogs, \u201CWrite a comment...\u201D placeholders, sticky headers, dropdown menus, nav links, cookie bars, embedded content): the reader no longer steals those clicks, so compose boxes keep taking focus and stay typable after navigating around a page. Clicks on a reference\u2019s own visible text still open the reader exactly as before' },
  ] },
  { version: 'v0.4.283', date: 'October 3, 2026', items: [
    { tag: 'fix', text: 'Fixed reply/compose boxes on X (Twitter), Facebook, TikTok and other social sites stealing focus or becoming untypable: a verse reference in the post above a reply box had a small invisible click fringe that could reach into the compose box, blocking caret placement and popping the reader open. Clicks on a reference\u2019s own text are unchanged and still open the reader' },
  ] },
  { version: 'v0.4.282', date: 'September 28, 2026', items: [
    { tag: 'improved', text: 'Supplied words joined by an apostrophe or hyphen now share one set of italic brackets, matching the printed page: \u201Che taketh [a] [man\u2019s] life\u201D and \u201C[Ben-hadad]\u201D instead of split brackets like \u201C[a] [man]\u2019[s]\u201D and \u201C[Ben]-[hadad]\u201D. Copy and search treat the joined words the same way' },
  ] },
  { version: 'v0.4.281', date: 'September 28, 2026', items: [
    { tag: 'fix', text: 'Verse clicks open the reader on the first click again, the way v0.4.146 did. When the side panel cannot open or fails to answer a lookup, the in-page reader steps in \u2014 but only after the side panel has been given a brief chance to acknowledge the verse, so nothing appears twice. Tabs are never mis-flagged by a failed panel open' },
    { tag: 'improved', text: 'Standalone/PWA windows and Firefox open the in-page reader directly on click, with no routing round-trip' },
  ] },
  { version: 'v0.4.280', date: 'September 28, 2026', items: [
    { tag: 'fix', text: 'On Microsoft Edge, verse lookups are back to the classic behavior: clicking a reference opens the docked side panel, and the in-page reader appears only when no panel is available \u2014 the same flow as Chrome. The separate popup lookup window fallback is gone' },
  ] },
  { version: 'v0.4.277', date: 'September 27, 2026', items: [
    { tag: 'fix', text: 'Same fixes as v0.4.276 (which Firefox users already have from AMO), now rolled out to all platforms:' },
    { tag: 'improved', text: 'Wildcard search highlighting now follows the Match word option: with Match word on, a wildcard pattern like \u201Clov?\u201D only highlights whole words, exactly matching the results list' },
    { tag: 'fix', text: 'Fixed the sidebar highlight treating \u201C?\u201D as \u201Coptional previous character\u201D instead of a wildcard \u201Cany single character\u201D (e.g. \u201Clov?\u201D highlighted \u201Clo\u201D inside every word)' },
    { tag: 'fix', text: 'Fixed a rare conflict where clicking back into a comment or post compose box on some sites (Facebook, TikTok and other editors that render behind shadow DOM) failed to focus the box and typing couldn\u2019t be resumed: verse-link hit detection now always yields to editable areas' },
  ] },
  { version: 'v0.4.276', date: 'September 27, 2026', items: [
    { tag: 'improved', text: 'Wildcard search highlighting now follows the Match word option: with Match word on, a wildcard pattern like \u201Clov?\u201D only highlights whole words, exactly matching the results list' },
    { tag: 'fix', text: 'Fixed the sidebar highlight treating \u201C?\u201D as \u201Coptional previous character\u201D instead of a wildcard \u201Cany single character\u201D (e.g. \u201Clov?\u201D highlighted \u201Clo\u201D inside every word)' },
    { tag: 'fix', text: 'Fixed a rare conflict where clicking back into a comment or post compose box on some sites (Facebook, TikTok and other editors that render behind shadow DOM) failed to focus the box and typing couldn\u2019t be resumed: verse-link hit detection now always yields to editable areas' },
  ] },
  { version: 'v0.4.275', date: 'September 27, 2026', items: [
    { tag: 'ui', text: 'On Microsoft Edge, the side panel no longer shows the extension name twice. Edge\u2019s own native header already displays the name, so the panel\u2019s duplicate title text is now hidden (the logo and zoom/website controls remain)' },
  ] },
  { version: 'v0.4.274', date: 'September 27, 2026', items: [
    { tag: 'improved', text: 'Personal Ministry Links in the extension\u2019s Resources tab now include TikTok, Instagram and Discord, and the Rumble link points to rumble.com/user/Godisgracious1031.' },
  ] },
  { version: 'v0.4.273', date: 'September 25, 2026', items: [
    { tag: 'fix', text: 'Punctuation attached to an italicised (bracketed) word now sits inside the brackets on screen and when copying, e.g. \u201Cthou [art,] and unto dust\u201D. The PCE source already prints \u201C:\u201D and \u201C;\u201D inside the brackets; commas and periods now follow the same rule' },
    { tag: 'improved', text: 'Updated the Verified KJB Preachers list with corrected and expanded links' },
  ] },
  { version: 'v0.4.272', date: 'September 23, 2026', items: [
    { tag: 'improved', text: 'Bible-reference detection now runs on the exact kingjamesbiblereader.com/extension test page (with or without a trailing slash, including the www form), while all other pages on kingjamesbiblereader.com — including /extension-privacy and similarly named paths — remain excluded' },
    { tag: 'fix', text: 'Recent search fixes are included: combined apostrophe and \u00c6-ligature variants now match (typed \u201CCaesar\u2019s\u201D finds printed \u201CC\u00e6sar\u2019s\u201D), and long searches no longer drop verses when Psalm headings or other structural lines occur in results' },
    { tag: 'improved', text: 'Safari/iOS-specific improvements: painted verse references are tap-friendly, the toolbar fills the available viewport, and opening the print page is routed through the extension background without changing printing on macOS' },
    { tag: 'ui', text: 'Safari\u2019s installed container display name is KJB Panel, while its extension/App Store listing remains KJB Reader - SidePanel' },
  ] },
  { version: 'v0.4.259', date: 'September 21, 2026', items: [
    { tag: 'fix', text: "Two search fixes: (1) searches combining ligature with apostrophe (typed 'Caesar's' for printed 'C\u00e6sar\u2019s') returned no results; variant transforms now cross-apply. (2) Long keyword searches could silently drop verses near the end of results because structural lines (Psalm titles etc.) consumed paging slots; they now stay anchored to their verse \u2014 e.g. 'right' was missing Revelation 22:14." },
  ] },
  { version: 'v0.4.258', date: 'September 21, 2026', items: [
    { tag: 'fix', text: 'Fixed searching for words the Bible prints with the \u00c6 ligature (\u00c6non, Jud\u00e6a, C\u00e6sar, Galil\u00e6an). Typing AEnon, Judaea, Caesar \u2014 or the modern spellings Enon, Judea, Galileans \u2014 now finds and highlights every occurrence' },
    { tag: 'improved', text: 'The \u201CNo results\u201D screen now invites you to email kingjamesbiblereader@outlook.sg if a search looks wrong' },
  ] },
  { version: 'v0.4.257', date: 'September 21, 2026', items: [
    { tag: 'fix', text: 'Fixed searching for words with apostrophes (God\u2019s, Jacob\u2019s, Christ\u2019s). The Bible text prints the typographic apostrophe, so typed searches using a plain apostrophe never matched; searches now match either style and the highlight covers the whole word' },
  ] },
  { version: 'v0.4.256', date: 'September 20, 2026', items: [
    { tag: 'improved', text: 'Keyword search highlighting now includes the punctuation attached to a matched word, so a hit like \u201Cgrace,\u201D is highlighted as one unit instead of leaving a stray comma or period outside the highlight' },
  ] },
  { version: 'v0.4.255', date: 'September 19, 2026', items: [
    { tag: 'fix', text: 'Fixed the panel footer showing in the middle of the page with a blank gap beneath it, instead of anchored to the bottom, when search results or page content are short' },
    { tag: 'fix', text: 'The footer is now correctly re-verified against the panel\u2019s real size on load and on resize, so it never gets stuck in the wrong layout mode' },
  ] },
  { version: 'v0.4.253', date: 'September 19, 2026', items: [
    { tag: 'improved', text: 'Epistle subscriptions are now printed exactly as the source text reads them (\u201CWritten to the Romans from Corinthus, [and] [sent] by Phebe servant of the church at Cenchrea.\u201D) instead of an editorial summary line' },
    { tag: 'fix', text: 'Removed invented end-of-book lines the source never prints (\u201CThe End of the Epistle of Paul the Apostle to the Romans.\u201D); books with no subscription in the source now show nothing after the last verse' },
    { tag: 'improved', text: 'Copying a non-consecutive verse selection now uses the same numbered block format as Copy All' },
  ] },
  { version: 'v0.4.251', date: 'September 13, 2026', items: [
    'The book shortcut shown above search results (when a search term is also a book name) now reads \u201Copen Joshua \u2014 Chapter 1\u201D using the short book name',
    'Opening a book from that shortcut now shows the chapter cleanly \u2014 verses matching the searched word are no longer carried over as highlights',
  ] },
  { version: 'v0.4.250', date: 'September 13, 2026', items: [
    'Typing a book name in the search box now ALWAYS runs a text search of every verse \u2014 including one-chapter books like Jude and Obadiah, whose names also appear elsewhere in Scripture (Obadiah is mentioned throughout 1 Kings 18), so those verses are no longer hidden behind an automatic book jump',
    'A shortcut appears above the results (\u201Copen The Book of Joshua 1\u201D) for readers who did want the book itself',
    'Typing a reference with a chapter or verse (\u201CJoshua 1\u201D, \u201CJude 1\u201D, \u201CRomans 3:25\u201D) still opens the book directly, and page-click scripture detection is unchanged',
  ] },
  { version: 'v0.4.249', date: 'September 13, 2026', items: [
    'Searching for a word that is also a book name (\u201CJoshua\u201D, \u201CDaniel\u201D, \u201CJob\u201D) now runs a text search of every verse, matching the website \u2014 previously typing a book name always jumped to that book\u2019s first chapter, so the 197 verses mentioning Joshua were unreachable from the search box',
    'One-chapter books (Jude, Philemon, 2 John, 3 John, Obadiah) still open directly when typed, since chapter 1 is the whole book',
    'When the search term is a multi-chapter book name, a shortcut appears above the results (\u201Copen The Book of Joshua 1\u201D) for readers who did want the book itself',
    'Reference lookups with a chapter or verse (\u201CJoshua 1\u201D, \u201CRomans 3:25\u201D) and page-click detection are unchanged',
  ] },
  { version: 'v0.4.248', date: 'September 13, 2026', items: [
    { tag: 'fix', text: 'Fixed book titles being cut off after their first line \u2014 Genesis showed as \u201CThe First Book of Moses,\u201D with a dangling comma instead of \u201CThe First Book of Moses, called Genesis\u201D. The text prints these titles across up to three lines and only the first was being read, which also shortened Revelation, Ecclesiastes, Samuel and Kings.' },
    { tag: 'fix', text: 'Removed the trailing full stop from book titles \u2014 \u201CThe Book of Joshua.\u201D now reads \u201CThe Book of Joshua\u201D \u2014 while keeping inner points such as \u201CSt. John\u201D intact' },
    { tag: 'improved', text: 'Book titles now follow the text exactly, using \u201CSt.\u201D rather than \u201CSaint\u201D, and Read mode, printing and copied text all draw from the same titles so they can no longer disagree' },
  ] },
  { version: 'v0.4.246', date: 'September 12, 2026', items: [
    { tag: 'ui', text: 'Copied verses now keep Psalm 119 Hebrew letter names and Psalm titles inside the quotation marks, matching how epistle colophons already copied \u2014 a copied Psalm now reads as one quoted passage instead of a heading floating above the quote' },
  ] },
  { version: 'v0.4.245', date: 'September 12, 2026', items: [
    { tag: 'fix', text: 'Fixed Read mode showing no text at all \u2014 choosing a book appeared to do nothing and the arrow keys moved the selection with nothing ever appearing, because chapter requests stopped returning the joined chapter text that the reader checks for before rendering; all 1,189 chapters have been verified to render' },
  ] },
  { version: 'v0.4.244', date: 'September 12, 2026', items: [
    { tag: 'fix', text: 'Fixed \u201CThe End of the Psalms.\u201D appearing at the end of Psalm 1 instead of Psalm 150' },
    { tag: 'improved', text: 'Verified every chapter\u2019s verse count and all 116 Psalm titles against the authoritative Pure Cambridge Edition text' },
  ] },
  { version: 'v0.4.243', date: 'September 12, 2026', items: [
    { tag: 'fix', text: 'Search is now hyphen-insensitive \u2014 \u201CBethel\u201D and \u201CBeth-el\u201D both find all 61 verses, and \u201CBeersheba\u201D, \u201CAbednego\u201D and \u201Cson-in-law\u201D now return results where they previously found nothing; no search that worked before returns fewer results' },
  ] },
  { version: 'v0.4.242', date: 'September 12, 2026', items: [
    { tag: 'fix', text: 'Fixed Psalm 145 losing its first verse \u2014 a curly apostrophe in the Psalm title was mis-decoded, so the title was read as verse 1 and the real verse 1 was dropped' },
    { tag: 'improved', text: 'Bible text is now decoded with an explicit Windows-1252 table so results are identical in every browser' },
  ] },
  { version: 'v0.4.241', date: 'September 12, 2026', items: [
    { tag: 'fix', text: 'Genesis 1:8 restored in full \u2014 \u201CAnd God called the firmament Heaven. And the evening and the morning were the second day.\u201D \u2014 corrected in the bundled Bible text itself' },
    { tag: 'improved', text: 'Full verification against the authoritative source: 66 books, 1,189 chapters, 31,102 verses' },
  ] },
  { version: 'v0.4.240', date: 'September 12, 2026', items: [
    { tag: 'fix', text: 'Added a repair for Genesis 1:8, which was truncated in the bundled text and ended early at \u201CAnd God called the firmament Heaven.\u201D' },
  ] },
  { version: 'v0.4.239', date: 'September 12, 2026', items: [
    { tag: 'fix', text: 'Fixed missing Psalm titles and end-of-book lines \u2014 a Psalm title now appears whenever the passage includes verse 1, and an end-of-book line whenever the passage reaches the chapter\u2019s final verse, instead of both being suppressed by a guess about the text\u2019s structure' },
  ] },
  { version: 'v0.4.238', date: 'September 11, 2026', items: ['Added a bundled offline Bible-text engine — lookups and searches are now served locally and instantly, with the remote API only as a fallback', 'Merged in every fix from v0.4.228–v0.4.236 (colophon placement, Facebook/TikTok click and typing issues, "Genesis 1:0"-style bad references, uncapped search results, and copy-formatting fixes) that had been missed in a prior build'] },
  { version: 'v0.4.236', date: 'September 10, 2026', items: ['Fixed copied text showing back-to-back italic words as separate bracket pairs (e.g. "[Lord] [thy] [God]") instead of one continuous span ("[Lord thy God]") — applies everywhere verse text is copied: single verse, Copy Selected, Copy Chapter, and Copy All, on both the Results and Read tabs'] },
  { version: 'v0.4.235', date: 'September 9, 2026', items: ['Fixed Copy (and Copy All) on a search result that only turned up one verse in a chapter — it copied a full chapter-style header (book title stacked over "Chapter N") as if the whole chapter were included; a single-verse result now copies as a quoted line with its reference, matching the individual verse copy button'] },
  { version: 'v0.4.234', date: 'September 7, 2026', items: ['Fixed copying an individual verse (or verses via Copy Selected) dropping the [bracket] italics that Copy Chapter always kept — both used a text-cleanup step meant for internal search matching that happened to strip brackets as a side effect; single-verse and multi-verse copy now match Copy Chapter\u2019s output exactly'] },
  { version: 'v0.4.233', date: 'September 6, 2026', items: ['Fixed keyword search silently cutting off long result lists with no indication anything was missing — search results were capped well below the true match count (e.g. searching "chariot" without Whole Word also matches every "chariots" verse, pushing the combined total past the old cap and stopping the list at 2 Chronicles even though later matches exist); search now returns every match with nothing held back'] },
  { version: 'v0.4.232', date: 'September 5, 2026', items: ['Version bump for Edge Add-ons resubmission (no functional changes)'] },
  { version: 'v0.4.231', date: 'September 5, 2026', items: ['Fixed clicks on links, buttons, and plain text sometimes wrongly opening the panel when the same Bible reference appeared more than once elsewhere on the page — the click-detection area for a reference was grouped by matching text rather than by each individual occurrence, so two separate mentions of the same verse (e.g. in a header and a footer) could combine into one hit zone stretching across everything in between'] },
  { version: 'v0.4.230', date: 'September 5, 2026', items: ['Fixed a reference like "Genesis 1:0" showing the entire chapter with every verse highlighted — verse 0 isn\u2019t a real verse, but was being silently treated as "no verse specified" deep in the lookup, which both fetched the whole chapter and then matched every verse in it against the highlight list; verse 0 (and similar malformed specs) are now rejected up front instead'] },
  { version: 'v0.4.229', date: 'September 4, 2026', items: ['Fixed the extension blocking typing in compose boxes on Facebook and TikTok — clicks into contenteditable areas are now always left alone, even when a verse-detection hit area happened to overlap that spot', 'Fixed the sidebar opening on plain text with no Bible reference on text-dense pages like Facebook and TikTok — the scanner previously joined separate nearby elements with a single space, letting the end of one unrelated block combine with the start of another into a false match'] },
  { version: 'v0.4.228', date: 'September 2, 2026', items: ['Fixed a chapter\u2019s colophon appearing after the wrong verse when a search only covered part of the chapter (e.g. a specific verse range) instead of the chapter\u2019s true last verse', 'Fixed clicks on Facebook Messenger occasionally opening the panel on the wrong message or with no verse, caused by the browser reusing a scanned text position for new message content'] },
  { version: 'v0.4.227', date: 'September 1, 2026', items: ['Copy Selected (tick mode in Results) now includes Psalm superscriptions/Hebrew section names and epistle colophons in the copied text, matching every other copy path — it was the one path that never included them'] },
  { version: 'v0.4.226', date: 'September 1, 2026', items: ['Replaced the native book/chapter dropdowns in Read mode with custom-built popup lists — native <select> elements had unreliable click hit-testing inside Chrome side panels for some users regardless of panel size or zoom level, so this is entirely our own click handling instead'] },
  { version: 'v0.4.225', date: 'September 1, 2026', items: ['Removed the duplicate floating "Copy Selected / Cancel" bar in Results select mode — the toolbar already had its own Copy Selected/Clear, so both were doing the same thing at once', 'Made the Results toolbar (Select / Copy All) sticky while scrolling, since it lives inside the scrolling list and needs to stay reachable', 'Fixed verse text overlapping the copy/open icons in the Results chapter view by giving the verse text real reserved padding — position:absolute does not make text wrap around an element the way float does'] },
  { version: 'v0.4.224', date: 'September 1, 2026', items: ['Restored the toolbar\u2019s global "Copy All" button (copies every chapter/book group shown, clearly separated) alongside the per-group buttons added in v0.4.223'] },
  { version: 'v0.4.223', date: 'September 1, 2026', items: ['Each chapter/book group in a Results search now gets its own "Copy All" button scoped to just that group, since a single button was merging verses from different chapters/books together in mixed-reference searches (e.g. "Psalm 119:1-2, Romans 3:25")'] },
  { version: 'v0.4.222', date: 'September 1, 2026', items: ['Fixed a verse\u2019s copy/open icons floating above its group\u2019s structural heading (e.g. ALEPH) instead of beside the verse\u2019s own text', '"Copy All" in Results now only shows once there\u2019s more than one verse — a single verse\u2019s own copy button already covers it'] },
  { version: 'v0.4.221', date: 'September 1, 2026', items: ['Fixed colophon and Psalm-heading text losing its formatting when copied — italic portions are now rendered back to [bracketed] plain text individually, with the pilcrow preserved, instead of flattening everything to plain text or wrapping the whole line in brackets'] },
  { version: 'v0.4.220', date: 'September 1, 2026', items: ['A colophon is now folded into the same quoted passage as the verse it follows when copying a single verse, instead of appearing as a separate line after the reference'] },
  { version: 'v0.4.219', date: 'September 1, 2026', items: ['Fixed the Results tab\u2019s Select/Copy All toolbar staying visible after switching to the Read tab — it was only gated on whether result cards existed, not on which tab was active', 'Fixed a verse\u2019s copy/open icon floating above a preceding Psalm heading instead of beside its own text'] },
  { version: 'v0.4.218', date: 'September 1, 2026', items: ['Reverted verse-range searches (e.g. "Psalm 119:1-2") to open in Results mode rather than Read mode, so only the requested verses are shown instead of the entire chapter'] },
  { version: 'v0.4.217', date: 'September 1, 2026', items: ['Simplified Read mode to just "Copy Chapter" — removed the per-verse copy icon added in v0.4.210, along with the Select (tick) mode added in v0.4.211'] },
  { version: 'v0.4.216', date: 'September 1, 2026', items: ['Removed Read mode\u2019s Select (tick) feature in favor of the Results tab\u2019s existing, more reliable Select', 'Verse ranges now default to opening in Read mode, which has the more complete Copy Chapter'] },
  { version: 'v0.4.215', date: 'September 1, 2026', items: ['Added structural text (Psalm superscriptions, Hebrew section names, epistle colophons) and a "Copy Chapter" button to the Results tab\u2019s chapter view, matching what Read mode already had'] },
  { version: 'v0.4.214', date: 'September 1, 2026', items: ['Fixed a chapter\u2019s colophon not being included when copying its last verse', 'Fixed Select mode showing no tick boxes on chapters that render through a fallback single-block path instead of individual verses'] },
  { version: 'v0.4.213', date: 'September 1, 2026', items: ['Per-verse copy in Read mode now includes the Psalm superscription or Hebrew section name (e.g. "ALEPH") centred above the verse when present', 'Renamed the chapter copy button to "Copy Chapter" for clarity'] },
  { version: 'v0.4.212', date: 'September 1, 2026', items: ['Per-verse copy in Read mode now uses the short book name (e.g. "Psalms") instead of the full KJV chapter title (e.g. "The Book of Psalms") in the reference'] },
  { version: 'v0.4.211', date: 'September 1, 2026', items: ['Added a Select (tick) mode to Read mode with Copy Selected/Clear, alongside the existing Copy Chapter'] },
  { version: 'v0.4.210', date: 'September 1, 2026', items: ['Added a per-verse copy button to each verse in Read mode'] },
  { version: 'v0.4.209', date: 'August 29, 2026', items: ['Fixed clicking on non-verse page elements (buttons, links, text, empty space) falsely triggering the verse lookup panel. Removed an overly broad container-based hit detection fallback that matched clicks on any element that merely contained a verse reference somewhere inside it, instead of only matching clicks directly on verse text.'] },
  { version: 'v0.4.208', date: 'August 28, 2026', items: ['Copy Selected now shows a checkmark confirmation on both the toolbar button and the floating bottom bar button after copying', 'Selecting multiple verses from the same chapter now combines them into one paragraph with a range reference (e.g. \u201Cverse1 verse2 verse3\u201D - John 3:16-18 (KJB)) instead of separate entries per verse'] },
  { version: 'v0.4.205', date: 'August 27, 2026', items: ['Fixed verse reference clicks being silently swallowed on complex websites (Facebook, React apps, Bootstrap sites). The interactive-element guard was too aggressive, blocking clicks on verse text inside containers with tabindex or onclick attributes. The guard now only blocks genuinely interactive controls (buttons, selects, inputs, textarea, summary, and elements with ARIA roles like role="button")'] },
  { version: 'v0.4.204', date: 'August 25, 2026', items: ['Fixed multi-word keyword search returning no results when any word appears in 500+ verses (e.g. "holy, men, moved" now correctly finds 2 Peter 1:21)', 'Multi-word AND search now searches the rarest word first, then filters results client-side for remaining words \u2014 eliminates the API result limit that was cutting off valid matches'] },
  { version: 'v0.4.202', date: 'August 23, 2026', items: ['Updated search result copy format to use curly quotation marks around verse text with the reference after a dash: \u201Cverse text\u201D - Reference (KJB)', 'Full chapter copy remains unchanged \u2014 no quotes, verse numbers and text only'] },
  { version: 'v0.4.201', date: 'August 23, 2026', items: ['Fixed verse detection intercepting clicks on nearby buttons, dropdowns, and close (X) controls \u2014 interactive elements now work normally even when a Bible reference is nearby', 'Removed aggressive bounding box fallback that was capturing clicks within the expanded padding area of verse references', 'Added interactive element guard that skips verse detection when clicking on buttons, selects, inputs, accordion toggles, and ARIA role="button" elements'] },
  { version: 'v0.4.200', date: 'August 22, 2026', items: ['Version bump consolidating race condition fixes from v0.4.199 — first-click verse lookups now reliably display results instead of being overwritten by panel initialization', 'Updated promotional screenshots and store listing materials across all browsers'] },
  { version: 'v0.4.199', date: 'August 22, 2026', items: ['Fixed race condition where first verse click opened the side panel but search results were immediately overwritten by the last-viewed chapter — the panel now correctly displays the clicked verse on the first click', 'Added delayed retry for verse lookup delivery after side panel opens, ensuring reliable first-click search on Chrome and Edge', 'Reduced duplicate-click detection window from 800ms to 500ms for more responsive retry'] },
  { version: 'v0.4.195', date: 'August 22, 2026', items: ['Fixed verse click dead zones with forgiving hit detection — 6px horizontal and 4px vertical padding around painted text ranges, with bounding-box fallback for multi-line references', 'Resolved side panel not opening after service worker restarts by switching from stale storage flags to live port and heartbeat signals', 'Restored direct verse lookup for detected references inside hyperlinks (no choice menu)'] },
  { version: 'v0.4.194', date: 'August 22, 2026', items: ['Reverted hyperlink choice menu — verse references inside links now trigger lookups directly', 'Restored static 2 Timothy 2:15 sidebar banner with normal font-style', 'Fixed side panel activation flash by switching to promise-based sidePanel.open flow with fallback only on rejection'] },
  { version: 'v0.4.193', date: 'August 22, 2026', items: ['Re-enabled Bible reference detection inside existing hyperlinks — clicking a detected verse reference in a link now opens the KJB Reader sidebar directly', 'Fixed sidebar not opening after service worker restart — stale panel-open flag caused the background to skip opening the sidebar on verse clicks'] },
  { version: 'v0.4.192', date: 'August 22, 2026', items: ['Replaced dynamic daily verse with a static 2 Timothy 2:15 banner in the sidebar', 'Fixed Firefox-specific background.js validation warning — Chromium-only sidePanel API calls are now properly gated', 'Fixed JavaScript syntax error (stray brace) that broke sidebar parsing on AMO', 'Removed hyperlink choice menu for a cleaner click experience'] },
  { version: 'v0.4.181', date: 'August 21, 2026', items: ['Fixed overlay flash caused by incorrect Firefox detection — modern Chromium defines a `browser` alias, so the content script was taking the Firefox code path on Chrome/Edge/Opera and briefly injecting an overlay'] },
  { version: 'v0.4.184', date: 'August 19, 2026', items: ['Fixed the legal footer sitting behind the browser address bar on mobile. The panel is now sized to the visible viewport rather than the full-screen height, so nothing is laid out underneath the browser toolbars — this matters most in Edge and Opera on Android, which place the address bar at the bottom of the screen.', 'The footer is now compact and stays on screen in landscape instead of being reachable only after scrolling to the end of a chapter.', 'The footer now also clears the home indicator and rounded display corners on modern phones.', 'The in-page overlay is sized the same way, so its lower edge is no longer covered by browser chrome.'] },
  { version: 'v0.4.190', date: 'August 19, 2026', items: ['Fixed PWA verse-click overlay being refused by content script when the background detected standalone mode but the content script\u2019s own detectStandalone() missed it (e.g., "Create shortcut" windows where display-mode is browser)', 'Fixed sidePanel.open() resolving silently in PWA windows with no visible panel — timeout now checks for a panel heartbeat and falls back to the in-page overlay via window-type detection', 'Increased fallback timeout to 1000ms to allow the side panel heartbeat to arrive for normal tabs before triggering a fallback'] },
  { version: 'v0.4.189', date: 'August 19, 2026', items: ['sidePanel.open() rejection now marks the tab as standalone so the timeout uses the overlay path instead of the popup-window path', 'Dynamic standalone check inside the timeout — was previously pre-computed before sidePanel.open() could reject, using a stale value', 'Toolbar click (onClicked) now tries sidePanel.open() and falls back to the in-page overlay on rejection for PWA windows'] },
  { version: 'v0.4.188', date: 'August 19, 2026', items: ['Removed all chrome.sidePanel.setOptions() calls that were wiping the manifest\u2019s default side panel path for normal tabs, causing every verse click to fall back to a popup window'] },
  { version: 'v0.4.187', date: 'August 18, 2026', items: ['Reverted openPanelOnActionClick to true — normal tabs now open the side panel instantly on toolbar click as before', 'Removed setOptions calls that were breaking the side panel path'] },
  { version: 'v0.4.185', date: 'August 18, 2026', items: ['Fixed PWA overlay being suppressed by stale side panel heartbeats from other tabs — background now skips the heartbeat check for standalone tabs and forwards the force flag to the overlay injector'] },
  { version: 'v0.4.184', date: 'August 18, 2026', items: ['Switched to dynamic small-viewport units (dvh) for mobile overlays to prevent content truncation by browser UI chrome', 'Hardened build pipeline to derive file lists from manifests, preventing stale packaging', 'Updated Edge API endpoints to v1.1 (api.addons.microsoftedge.microsoft.com)'] },
  { version: 'v0.4.183', date: 'August 19, 2026', items: ['Fixed the reading area becoming invisible and impossible to scroll on short viewports, such as mobile landscape and small popup windows. The panel now scrolls as a single document instead of a clipped full-height column, so the reading area can no longer collapse to nothing.', 'The legal footer is pinned to the bottom edge of the panel instead of sitting at the very end of the document.', 'Verified across interface zoom levels from 75% to 150% in both portrait and landscape orientations.'] },
  { version: 'v0.4.182', date: 'August 19, 2026', items: ['Fixed printing when the extension is opened from the browser menu on mobile. Print now opens a dedicated print page in a new tab: on Chromium-based mobile browsers (Edge for Android, Kiwi) the print dialog opens automatically, and on Firefox for Android \u2014 which cannot open a print dialog from a script \u2014 the page provides a \u201CPrint / Save as PDF\u201D button plus guidance to use the browser\u2019s own Print or Share option. This replaces the earlier fallback chain from v0.4.145, which reported success on mobile without ever printing.', 'Improved the print page to carry the scripture styling of the document being printed, with the on-screen toolbar automatically hidden on the printed page.'] },
  { version: 'v0.4.181', date: 'August 18, 2026', items: ['Fixed the long-standing brief flash of an in-page overlay when clicking a Bible reference on Chrome, Edge and Opera, caused by modern Chromium browsers also defining the \u201Cbrowser\u201D namespace historically unique to Firefox; browser detection is now based on the user agent and a Firefox-only API.'] },
  { version: 'v0.4.180', date: 'August 18, 2026', items: ['Fixed verse lookups on Firefox failing silently in several places due to Chrome-style callback APIs being used where Firefox expects promises.', 'Improved verse requests made while the extension\u2019s background service worker is starting up \u2014 now retried instead of reported as \u201Cnot found\u201D.'] },
  { version: 'v0.4.179', date: 'August 18, 2026', items: ['Fixed the brief flash of the default text size when opening the side panel by applying the saved interface scale before the panel\u2019s first paint rather than after loading from storage.', 'Fixed a small layout shift on open caused by the Verse of the Day banner.'] },
  { version: 'v0.4.178', date: 'August 18, 2026', items: ['Fixed the first verse click after opening the panel not reliably showing the requested verse by handing the verse to the panel through the page address.', 'Improved the header title to scale down to fit the available width, with a fallback for browsers that do not support container queries.'] },
  { version: 'v0.4.177', date: 'August 18, 2026', items: ['At high zoom levels, moved the header title onto its own row and reduced its size instead of dropping the logo and branding, with layout tiers derived from the panel\u2019s actual available width.'] },
  { version: 'v0.4.176', date: 'August 18, 2026', items: ['Fixed the first verse click after opening the panel occasionally showing the previous content, caused by two delivery paths racing each other.'] },
  { version: 'v0.4.175', date: 'August 18, 2026', items: ['Fixed the header clipping the title when the browser is zoomed in by having the panel measure its own effective width using container queries.', 'Fixed verse navigation failing on the first click when the panel was still initialising.'] },
  { version: 'v0.4.174', date: 'August 18, 2026', items: ['Removed the "scripting" permission entirely. It could never have worked without broad host access, so instead of requesting more permissions, an outdated content script now stands down on its own after an update and shows a small "reload this page" notice instead of acting.'] },
  { version: 'v0.4.173', date: 'August 18, 2026', items: ['Fixed interface zoom on browsers without CSS zoom support (Firefox before 126, including ESR builds): the panel now detects support at runtime and falls back to transform-based scaling with matching geometry, so no side gaps or clipped edges at any zoom level.'] },
  { version: 'v0.4.172', date: 'August 18, 2026', items: ['Clicking a verse now opens the real side panel instead of a popup window, by requesting it while the click is still active. A popup remains only as a fallback.'] },
  { version: 'v0.4.171', date: 'August 18, 2026', items: ['Added a DOM guard that instantly removes any leftover in-page overlay injected by an outdated copy of the extension in tabs that have not been reloaded.'] },
  { version: 'v0.4.170', date: 'August 18, 2026', items: ['The page now learns from the extension whether the browser has a real side panel, and refuses in-page overlays on browsers that do — except as a genuine last resort.'] },
  { version: 'v0.4.169', date: 'August 18, 2026', items: ['Fixed the context-menu lookup path bypassing the single-surface rule, and tightened the rule so two simultaneous requests can never open two windows.'] },
  { version: 'v0.4.168', date: 'August 18, 2026', items: ['Verse lookups now settle on one surface only: any overlay is withdrawn the moment a real panel or window takes the verse.'] },
  { version: 'v0.4.167', date: 'August 18, 2026', items: ['Improved detection of whether the side panel is already open, so lookups are routed to it rather than duplicating it.'] },
  { version: 'v0.4.166', date: 'August 18, 2026', items: ['Verse clicks on Chrome and Edge no longer create an in-page overlay: the verse goes to the side panel, with a lookup window as fallback. Content scripts are now version-stamped so an updated version reliably takes over.'] },
  { version: 'v0.4.159', date: 'August 18, 2026', items: ['Improved side panel presence detection and verse delivery reliability', 'Added storage-based heartbeat so content scripts can verify panel status without waking the service worker'] },
  { version: 'v0.4.147', date: 'August 17, 2026', items: ['Fixed UI clipping when zooming in (above 100%) by narrowing the root element width proportionally so content always fills 100% of the panel at any zoom level', 'Fixed blank space on the right when zooming out (below 100%) by widening the root element width to compensate for the scale reduction'] },
  { version: 'v0.4.146', date: 'August 17, 2026', items: ['Fixed zoom-out blank space by compensating root width proportional to scale (e.g., width set to 125% when zoom is 0.8)'] },
  { version: 'v0.4.145', date: 'August 17, 2026', items: ['Fixed print not working when the extension is opened from the browser menu on mobile by adding a three-tier fallback (new window \u2192 off-screen iframe \u2192 background tab creation)', 'Added a \u2018from=extension\u2019 URL parameter to Open Chapter links to prevent stale search results from flashing on the website'] },
  { version: 'v0.4.144', date: 'August 16, 2026', items: ['Fixed horizontal overflow and content clipping during zoom by applying zoom to the root <html> element instead of the inner #app container', 'Added flex-wrap to the Read navigation bar for narrow viewport widths'] },
  { version: 'v0.4.143', date: 'August 16, 2026', items: ['Added state persistence for book and chapter selection using chrome.storage.local for seamless transitions between popup and side panel', 'Added an iframe fallback for the print function on mobile devices'] },
  { version: 'v0.4.142', date: 'August 16, 2026', items: ['Internal version bump for store resubmission'] },
  { version: 'v0.4.141', date: 'August 16, 2026', items: ['Fixed copy buttons (Read chapter, Results cards, Gospel, Resources) that silently failed when the side panel lost focus — now uses a fallback clipboard method'] },
  { version: 'v0.4.140', date: 'August 16, 2026', items: ['Added a scroll-to-top button in the Read and Results tabs that appears when scrolling past 200px'] },
  { version: 'v0.4.139', date: 'August 16, 2026', items: ['Added WCAG 3:1 contrast safeguard: detected Bible references now fall back to a high-contrast colour when the host page\u2019s inherited text colour is too low contrast'] },
  { version: 'v0.4.138', date: 'August 16, 2026', items: ['Fixed a race condition where the in-page overlay would open even when the side panel was already visible'] },
  { version: 'v0.4.137', date: 'August 15, 2026', items: ['Replaced zoom-based scaling with fluid CSS reflow for correct tab and content wrapping at all viewport widths (300px\u2013900px) and zoom levels (75%\u2013150%)'] },
  { version: 'v0.4.136', date: 'August 15, 2026', items: ['Added \u201CCori\u201D as a recognised alias for \u201CCorinthians\u201D in Bible reference detection and sidebar lookup'] },
  { version: 'v0.4.135', date: 'August 15, 2026', items: ['Detected Bible references now inherit the host page\u2019s readable text colour instead of forcing a fixed blue, while retaining a dotted underline and pointer cursor'] },
  { version: 'v0.4.134', date: 'August 15, 2026', items: ['Switched to painted text ranges for reference detection \u2014 no DOM modification, preventing stale references and preserving page layout'] },
  { version: 'v0.4.133', date: 'August 15, 2026', items: ['Improved detection of Bible references that span multiple HTML elements, including text across different font styles or character spacing'] },
  { version: 'v0.4.132', date: 'August 15, 2026', items: ['Added subtle styling to detected references: dotted underline, pointer cursor, and solid underline on hover'] },
  { version: 'v0.4.131', date: 'August 15, 2026', items: ['Preserved host page styling for detected references \u2014 the extension no longer overrides existing link colours or styles'] },
  { version: 'v0.4.130', date: 'August 15, 2026', items: ['Stale content is now hidden while loading new verses to prevent flashing of previous chapter text'] },
  { version: 'v0.4.129', date: 'August 15, 2026', items: ['Fixed Gospel reference navigation and cross-chapter range highlights; highlights now persist correctly across chapters and books'] },
  { version: 'v0.4.128', date: 'August 14, 2026', items: ['Migrated to a self-hosted KJB Reader API endpoint for improved reliability'] },
  { version: 'v0.4.127', date: 'August 14, 2026', items: ['Added Opera legacy action API callback compatibility', 'Edge mobile users can now open the extension from the browser menu without selecting a verse first'] },
  { version: 'v0.4.126', date: 'August 14, 2026', items: ['Added Firefox Android support via an adaptive Manifest V2 event-page model \u2014 desktop uses native sidebar, Android uses a full-screen overlay'] },
  { version: 'v0.4.125', date: 'August 14, 2026', items: ['Added resizable panel width (280\u2013800px) with a drag grip supporting mouse, touch, and keyboard', 'Added persistent A-/100%/A+ interface scaling controls for text, icons, and spacing'] },
  { version: 'v0.4.124', date: 'August 14, 2026', items: ['Fixed overlay close button overlapping header actions on narrow screens by adding a dedicated 40px top toolbar'] },
  { version: 'v0.4.123', date: 'August 14, 2026', items: ['Fixed the Copy button overlapping verse text in result cards at narrow sidebar widths'] },
  { version: 'v0.4.122', date: 'August 13, 2026', items: ['Audited and corrected all 66 Bible book titles against the live API \u2014 fixed 19 mismatched fallback titles'] },
  { version: 'v0.4.121', date: 'August 13, 2026', items: ['Fixed truncated book titles for 1\u20132 Samuel and 1\u20132 Kings; local fallback now uses full KJV canonical titles'] },
  { version: 'v0.4.120', date: 'August 13, 2026', items: ['Redesigned Results heading to a two-line layout: full book name on top, chapter number below, with an 8px gap'] },
  { version: 'v0.4.119', date: 'August 13, 2026', items: ['Unified book title formatting between Read and Results modes; standardized chapter heading font to 15px'] },
  { version: 'v0.4.118', date: 'August 13, 2026', items: ['Added full KJV book titles to chapter headings in search results with correct text wrapping'] },
  { version: 'v0.4.117', date: 'August 13, 2026', items: ['Created a dedicated Firefox-native background script to remove all Chrome-specific sidePanel API references'] },
  { version: 'v0.4.116', date: 'August 13, 2026', items: ['Added 6px spacing beneath the superscription divider for improved readability'] },
  { version: 'v0.4.115', date: 'August 13, 2026', items: ['Fixed four-digit verse number truncation in the parser', 'Highlight map now only includes verses confirmed by the API, preventing stale highlights'] },
  { version: 'v0.4.114', date: 'August 13, 2026', items: ['Nonexistent chapters (e.g., Psalm 200) now display a \u201Cnot found\u201D message instead of defaulting to Chapter 1', 'Updated parser to support four-digit verse numbers'] },
  { version: 'v0.4.113', date: 'August 13, 2026', items: ['Normalized 404 error handling across single, multi-book, and cross-chapter verse lookups'] },
  { version: 'v0.4.112', date: 'August 13, 2026', items: ['Restored missing pilcrows in colophons and increased spacing between the final verse and colophon block', 'Fixed rendering bug where invalid verses were hidden when chapter headers were present'] },
  { version: 'v0.4.111', date: 'August 13, 2026', items: ['Standardized all verse and structural body text to 15px; restored single pilcrows in colophons'] },
  { version: 'v0.4.110', date: 'August 13, 2026', items: ['Increased structural text width by reducing side padding; separated action buttons onto a dedicated row'] },
  { version: 'v0.4.109', date: 'August 13, 2026', items: ['Removed background boxes from structural text in favor of clean divider lines with 16px typography'] },
  { version: 'v0.4.108', date: 'August 13, 2026', items: ['Fixed off-center chapter headings caused by action button padding; headings now center against full card width'] },
  { version: 'v0.4.107', date: 'August 13, 2026', items: ['Centred chapter headings and increased font size for superscriptions, names, and colophons'] },
  { version: 'v0.4.106', date: 'August 13, 2026', items: ['Fixed hyperlink highlighting compatibility with split verse references'] },
  { version: 'v0.4.105', date: 'August 13, 2026', items: ['Improved hyperlink-safe scanning to preserve original href destinations on detected references'] },
  { version: 'v0.4.104', date: 'August 13, 2026', items: ['Unified plain-text scanning to detect Bible references across disparate HTML elements and font styles'] },
  { version: 'v0.4.103', date: 'August 13, 2026', items: ['Added unwrapping of existing partial-match links before performing new reference detections'] },
  { version: 'v0.4.102', date: 'August 13, 2026', items: ['Added PWA-detection fallback to trigger in-page overlay when the sidePanel API is unavailable'] },
  { version: 'v0.4.101', date: 'August 13, 2026', items: ['Added multi-book and cross-chapter reference lookup with persistent highlight map'] },
  { version: 'v0.4.100', date: 'August 13, 2026', items: ['Replaced static emoji glyphs with SVG icons for theme-aware interface colours'] },
  { version: 'v0.4.99', date: 'August 13, 2026', items: ['Streamlined interface to four tabs: Results, Read, Gospel, and Resources; removed history and favourites'] },
  { version: 'v0.4.98', date: 'August 13, 2026', items: ['Removed the Highlighting tool from the extension interface'] },
  { version: 'v0.4.97', date: 'August 13, 2026', items: ['Added Gospel tab with salvation resources and Resources tab with preacher links and ministry info'] },
  { version: 'v0.4.96', date: 'August 13, 2026', items: ['Added \u201CView in Sidebar\u201D button to the popup for transitioning to the full side panel'] },
  { version: 'v0.4.95', date: 'August 14, 2026', items: ['Implemented manifest-based side panel activation for manual browsing with popup windows for automated lookups'] },
  { version: 'v0.4.94', date: 'August 13, 2026', items: ['Added right-click context menu for verse lookups on selected text'] },
  { version: 'v0.4.93', date: 'August 13, 2026', items: ['Added advanced search with wildcard support (? and *), whole-word match, case-sensitive toggle, and Old/New Testament filtering'] },
  { version: 'v0.4.92', date: 'August 13, 2026', items: ['Added epistle subscriptions as centred, bold, bracket-italicised text and Psalm superscriptions with leading pilcrow'] },
  { version: 'v0.4.91', date: 'August 13, 2026', items: ['Excluded kingjamesbiblereader.com from content script execution to prevent self-detection loops'] },
  { version: 'v0.4.90', date: 'August 11, 2026', items: ['Removed local legal pages and centralized links to the KJB Reader website', 'Fixed a double-panel issue caused by a 2-second timeout fallback'] },
  { version: 'v0.4.89', date: 'August 11, 2026', items: ['Redirected privacy and terms links to website-hosted pages; removed obsolete local legal files'] },
  { version: 'v0.4.88', date: 'August 11, 2026', items: ['Fixed broken sidebar legal links by pointing them to external website URLs'] },
  { version: 'v0.4.87', date: 'August 10, 2026', items: ['Updated extension branding to \u201CKJB Reader - SidePanel\u201D with official site icons'] },
  { version: 'v0.4.86', date: 'August 9, 2026', items: ['Added local Privacy, Terms, and Contact pages synced with the website'] },
  { version: 'v0.4.85', date: 'August 9, 2026', items: ['Added copy function with approximate visual centering for headers and bracketed notation for italics'] },
  { version: 'v0.4.84', date: 'August 9, 2026', items: ['Added printed page footer: \u201CPrinted from KJB Reader Web Extension \u2014 kingjamesbiblereader.com/extension\u201D'] },
  { version: 'v0.4.83', date: 'August 9, 2026', items: ['Standardized \u201CThe\u201D prefixes for all 66 KJV books in dropdowns and displays'] },
  { version: 'v0.4.82', date: 'August 9, 2026', items: ['Added hand-drawn logo icon for extension branding'] },
  { version: 'v0.4.81', date: 'August 9, 2026', items: ['Applied black text for pilcrows at 16px for clear visibility'] },
  { version: 'v0.4.80', date: 'August 9, 2026', items: ['Rendered Hebrew section headings and superscriptions as centred, bold text positioned above verse text'] },
  { version: 'v0.4.79', date: 'August 9, 2026', items: ['Added colophons placed at the end of the card as normal-weight text'] },
  { version: 'v0.4.78', date: 'August 9, 2026', items: ['Applied italics to structural text only when content is enclosed in brackets'] },
  { version: 'v0.4.77', date: 'August 9, 2026', items: ['Set 16px font size for structural text with clean divider lines instead of bordered boxes'] },
  { version: 'v0.4.76', date: 'August 9, 2026', items: ['Added a unified bordered, rounded card for Psalm Hebrew section headings, superscriptions, and colophons'] },
  { version: 'v0.4.75', date: 'August 9, 2026', items: ['Included Psalm superscriptions and epistle colophons in search results with pilcrow and italicised bracket formatting'] },
  { version: 'v0.4.74', date: 'August 9, 2026', items: ['Added robust verse detection for varied formats including Roman numerals, ordinals, and references within link tags'] },
  { version: 'v0.4.73', date: 'August 9, 2026', items: ['Implemented unified plain-text scanning to detect Bible references across disparate HTML elements'] },
  { version: 'v0.4.72', date: 'August 9, 2026', items: ['Added side panel for verse lookup and search functionalities'] },
  { version: 'v0.4.71', date: 'August 9, 2026', items: ['Connected extension to the KJB Reader API for verse lookup, advanced search, and reference detection'] },
  { version: 'v0.4.70', date: 'August 9, 2026', items: ['Built initial sidebar layout with stacked header, search strip, and tab bar'] },
  { version: 'v0.4.69', date: 'August 9, 2026', items: ['Applied compact spacing, restrained surfaces, light borders, and minimal decoration for side panel UI'] },
  { version: 'v0.4.66', date: 'August 9, 2026', items: ['Implemented content script for auto-detection of Bible verse references on web pages'] },
  { version: 'v0.4.65', date: 'August 9, 2026', items: ['Initial Opera build with sidebar, verse lookup, search, and reference detection'] },
];

// Every item is normalized to { tag, text }: objects keep their tag, plain
// strings are auto-classified, so no entry can ever render without a tag.
const CHANGELOG = CHANGELOG_RAW.map((entry) => ({
  ...entry,
  items: entry.items.map((it) => (
    typeof it === 'object' && it.tag
      ? it
      : { tag: classifyItem(typeof it === 'object' ? (it.text || '') : it), text: typeof it === 'object' ? (it.text || '') : it }
  )),
}));

// Category styles: each maps to a label, chip classes, badge classes, and a
// left-border accent colour. Categories are detected from the first verb of
// each changelog item.
const CATEGORIES = {
  new: {
    label: 'New',
    chip: 'bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300 border border-blue-300/60 dark:border-blue-500/30',
    badge: 'bg-gradient-to-r from-blue-500 to-blue-600 text-white border-blue-600/40',
    accent: 'border-l-blue-500',
  },
  fix: {
    label: 'Fix',
    chip: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300 border border-emerald-300/60 dark:border-emerald-500/30',
    badge: 'bg-gradient-to-r from-emerald-500 to-emerald-600 text-white border-emerald-600/40',
    accent: 'border-l-emerald-500',
  },
  improved: {
    label: 'Improved',
    chip: 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300 border border-amber-300/60 dark:border-amber-500/30',
    badge: 'bg-gradient-to-r from-amber-500 to-orange-500 text-white border-amber-600/40',
    accent: 'border-l-amber-500',
  },
  ui: {
    label: 'UI',
    chip: 'bg-purple-100 text-purple-700 dark:bg-purple-500/20 dark:text-purple-300 border border-purple-300/60 dark:border-purple-500/30',
    badge: 'bg-gradient-to-r from-purple-500 to-fuchsia-600 text-white border-purple-600/40',
    accent: 'border-l-purple-500',
  },
  fixed: {
    label: 'Fixed',
    chip: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300 border border-emerald-300/60 dark:border-emerald-500/30',
    badge: 'bg-gradient-to-r from-emerald-500 to-emerald-600 text-white border-emerald-600/40',
    accent: 'border-l-emerald-500',
  },
  removed: {
    label: 'Removed',
    chip: 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300 border border-rose-300/60 dark:border-rose-500/30',
    badge: 'bg-gradient-to-r from-rose-500 to-red-600 text-white border-rose-600/40',
    accent: 'border-l-rose-500',
  },
};

function classifyItem(item) {
  const t = item.toLowerCase();
  if (t.startsWith('fixed') || t.startsWith('fix ')) return 'fix';
  if (t.startsWith('added') || t.startsWith('created') || t.startsWith('built') || t.startsWith('implemented') || t.startsWith('connected') || t.startsWith('included')) return 'new';
  if (t.startsWith('improved') || t.startsWith('increased') || t.startsWith('restored') || t.startsWith('normalized') || t.startsWith('audited') || t.startsWith('updated') || t.startsWith('migrated') || t.startsWith('replaced') || t.startsWith('switched') || t.startsWith('streamlined') || t.startsWith('redirected') || t.startsWith('removed') || t.startsWith('excluded')) return 'improved';
  return 'ui';
}

function itemCategory(item) {
  const tag = typeof item === 'object' ? item.tag : classifyItem(item);
  return CATEGORIES[tag] ? tag : classifyItem(typeof item === 'object' ? (item.text || '') : item);
}

function dominantCategory(items) {
  const counts = {};
  Object.keys(CATEGORIES).forEach((k) => { counts[k] = 0; });
  items.forEach((it) => { counts[itemCategory(it)]++; });
  let best = 'ui', max = -1;
  for (const k of Object.keys(counts)) {
    if (counts[k] > max) { max = counts[k]; best = k; }
  }
  return best;
}

export default function ChangelogPage() {
  useEffect(() => {
    document.title = 'KJB Reader — Extension Changelog';
    const meta = document.querySelector('meta[name="description"]');
    const desc = 'KJB Reader browser extension version history and changelog.';
    if (meta) meta.setAttribute('content', desc);
    else {
      const m = document.createElement('meta');
      m.name = 'description'; m.content = desc;
      document.head.appendChild(m);
    }
    return () => { document.title = 'KJB Reader'; };
  }, []);

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50 to-purple-50 dark:from-slate-900 dark:via-slate-900 dark:to-purple-950 text-foreground">
      <div className="w-full max-w-[900px] mx-auto px-5 sm:px-8 lg:px-12 py-10 pb-24">
        <div className="text-center mb-8">
          <Link
            to="/extension"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-transparent border border-border font-sans text-sm font-medium text-muted-foreground hover:text-foreground hover:border-accent transition-all duration-200"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Extension
          </Link>
        </div>

        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-gradient-to-br from-purple-500 to-blue-500 mb-5 shadow-lg shadow-purple-500/20">
            <History className="w-7 h-7 text-white" />
          </div>
          <h1 className="font-serif text-3xl sm:text-4xl font-bold text-foreground mb-4 bg-gradient-to-r from-purple-600 to-blue-600 dark:from-purple-400 dark:to-blue-400 bg-clip-text text-transparent">
            KJB Reader — Extension Changelog
          </h1>
          <p className="font-sans text-sm font-semibold text-muted-foreground mb-4">
            Current Version: v0.4.342
          </p>
          <p className="font-sans text-base leading-relaxed text-muted-foreground max-w-2xl mx-auto">
            A live, always-up-to-date record of every KJB Reader browser extension release. This page is linked from all store listings (Chrome, Edge, Firefox, Opera).
          </p>
        </div>

        {/* AI-generated disclaimer banner */}
        <div className="mb-8 rounded-2xl bg-gradient-to-r from-purple-600 via-indigo-600 to-blue-600 p-[1.5px] shadow-lg shadow-purple-500/20">
          <div className="rounded-2xl bg-gradient-to-r from-purple-600 via-indigo-600 to-blue-600 px-5 py-4 sm:px-6 sm:py-4">
            <div className="flex items-center gap-3">
              <span className="flex-shrink-0 inline-flex items-center justify-center w-9 h-9 rounded-xl bg-white/20 backdrop-blur-sm">
                <Sparkles className="w-5 h-5 text-white" />
              </span>
              <p className="font-sans text-sm sm:text-base font-medium text-white">
                These release notes are generated by AI after each build.
              </p>
            </div>
          </div>
        </div>

        <div className="space-y-4">
          {CHANGELOG.map((entry) => {
            const cat = dominantCategory(entry.items);
            const style = CATEGORIES[cat];
            return (
              <div
                key={entry.version}
                className={`rounded-2xl border border-border bg-white/80 dark:bg-card/80 backdrop-blur-sm shadow-sm p-6 border-l-4 ${style.accent}`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-3 mb-4">
                  <span className={`inline-flex items-center px-3 py-1 rounded-full border font-sans text-xs font-semibold ${style.badge}`}>
                    {entry.version}
                  </span>
                  <span className="font-sans text-sm text-muted-foreground">{entry.date}</span>
                </div>
                <ul className="space-y-2.5">
                  {entry.items.map((item, i) => {
                    const itemCat = itemCategory(item);
                    const itemStyle = CATEGORIES[itemCat];
                    return (
                      <li key={i} className="flex items-start gap-2.5 font-sans text-sm leading-relaxed text-foreground/90">
                        <span className="flex-shrink-0 w-1.5 h-1.5 rounded-full bg-accent mt-[0.55em]" />
                        <span className="flex-1 min-w-0">{typeof item === 'object' ? item.text : item}</span>
                        <span className={`flex-shrink-0 inline-flex items-center px-2 py-0.5 rounded-md font-sans text-[10px] font-semibold uppercase tracking-wide ${itemStyle.chip}`}>
                          {itemStyle.label}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </div>

        <div className="text-center mt-8">
          <Link
            to="/extension"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-transparent border border-border font-sans text-sm font-medium text-muted-foreground hover:text-foreground hover:border-accent transition-all duration-200"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Extension
          </Link>
        </div>
      </div>
    </div>
  );
}