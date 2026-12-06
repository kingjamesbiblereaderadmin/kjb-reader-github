import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { isAppleStoreApp } from '@/lib/isAppleStoreApp';
import { Info, Mail, MessageSquare, ExternalLink, BookOpen, Globe, ChevronDown, ChevronRight, Youtube, PlayCircle, Link2, FileText, ShieldAlert, Heart, Users } from 'lucide-react';
import ContactLinks from '@/components/ContactLinks';
import PageHero from '@/components/PageHero';
import ColorSection from '@/components/ColorSection';

function AccordionSection({ title, children }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="bg-gradient-to-br from-card via-card to-accent/15 border border-accent/25 backdrop-blur-xl rounded-2xl overflow-hidden mb-5 shadow-lg shadow-black/[0.03]">
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center justify-between px-5 py-3.5 hover:bg-accent/5 transition-colors text-left"
      >
        <h3 className="font-serif text-lg font-semibold text-foreground">{title}</h3>
        {open ? <ChevronDown className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground rotate-[-90deg]" />}
      </button>
      {open && (
        <div className="px-5 pb-6 pt-4 border-t border-border/60">
          {children}
        </div>
      )}
    </div>
  );
}

// Linktree icon SVG
function LinktreeIcon({ className }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor">
      <path d="M13.736 5.853l4.005-4.117 2.325 2.381-4.2 4.005h5.908v3.288h-5.937l4.229 4.108-2.325 2.339-5.74-5.794-5.741 5.794-2.325-2.339 4.229-4.108H7.436V8.122h5.909l-4.2-4.005 2.324-2.381 4.005 4.117V0h3.062v5.853zm-3.062 9.479h3.062V24h-3.062v-8.668z"/>
    </svg>
  );
}

// TikTok icon SVG
function TikTokIcon({ className }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor">
      <path d="M19.59 6.69a4.83 4.83 0 01-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 01-2.88 2.5 2.89 2.89 0 01-2.89-2.89 2.89 2.89 0 012.89-2.89c.28 0 .54.04.79.1V9.01a6.27 6.27 0 00-.79-.05 6.34 6.34 0 00-6.34 6.34 6.34 6.34 0 006.34 6.34 6.34 6.34 0 006.33-6.34V8.69a8.18 8.18 0 004.78 1.52V6.72a4.85 4.85 0 01-1.01-.03z"/>
    </svg>
  );
}

// Instagram icon SVG
function InstagramIcon({ className }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor">
      <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z"/>
    </svg>
  );
}

// Discord icon SVG
function DiscordIcon({ className }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor">
      <path d="M20.317 4.37a19.791 19.791 0 00-4.885-1.515.074.074 0 00-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 00-5.487 0 12.64 12.64 0 00-.617-1.25.077.077 0 00-.079-.037A19.736 19.736 0 003.677 4.37a.07.07 0 00-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 00.031.057 19.9 19.9 0 005.993 3.03.078.078 0 00.084-.028c.462-.63.874-1.295 1.226-1.994a.076.076 0 00-.041-.106 13.107 13.107 0 01-1.872-.892.077.077 0 01-.008-.128 10.2 10.2 0 00.372-.292.074.074 0 01.077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 01.078.01c.12.098.246.198.373.292a.077.077 0 01-.006.127 12.299 12.299 0 01-1.873.892.077.077 0 00-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 00.084.028 19.839 19.839 0 006.002-3.03.077.077 0 00.032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 00-.031-.03zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z"/>
    </svg>
  );
}

export default function AboutPage() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-accent/5 to-background">
    <div className="w-full max-w-7xl mx-auto px-5 sm:px-8 lg:px-12 py-10">
      {/* Header */}
      <PageHero icon={<Info className="w-7 h-7" />} iconGradient="from-sky-500 to-cyan-600 shadow-sky-500/30" headlineGradient="from-sky-500 via-cyan-500 to-cyan-600 dark:from-sky-400 dark:via-cyan-400 dark:to-cyan-500" title="About" />

      {/* About Shawn */}
      <ColorSection collapsible edge="from-amber-500 to-orange-500" iconBg="from-amber-500 to-orange-600" icon={<Users className="w-5 h-5" />} title="About the App Creator" className="notranslate" translate="no">
        <p className="font-sans text-foreground/85 leading-relaxed mb-4">
          I'm <span className="notranslate" translate="no">Shawn</span>, a firm believer that the King James Bible is the pure, infallible, perfect Word of God in the English language. 
          I am a dispensational salvationist, rightly dividing the word of truth.
        </p>
        <ul className="space-y-2 font-sans text-sm text-foreground/80">
          <li className="flex items-start gap-2">
            <span className="text-accent mt-1">•</span>
            <span>I believe in the blood-stained gospel as the only way to be saved, and I reject "repent of sins to be saved" (<span className="notranslate" translate="no">ROYS</span>), "confess with your mouth to be saved," Lordship Salvation, infant baptism, baptism regeneration, etc.</span>
          </li>
          <li className="flex items-start gap-2">
            <span className="text-accent mt-1">•</span>
            <span>To be saved, you must believe that Jesus is God, that He shed His blood on <span className="notranslate" translate="no">Calvary</span>, died, was buried, and rose again for your justification.</span>
          </li>
          <li className="flex items-start gap-2">
            <span className="text-accent mt-1">•</span>
            <span>I believe in <span className="notranslate" translate="no">OSAS (Once Saved, Always Saved)</span>: a believer who has trusted the gospel cannot lose salvation, no matter what happens in their life.</span>
          </li>
        </ul>
      </ColorSection>

      {/* The Bible Text source */}
      <ColorSection collapsible edge="from-blue-600 to-indigo-500" iconBg="from-blue-600 to-indigo-500" icon={<BookOpen className="w-5 h-5" />} title="The Bible Text" className="notranslate" translate="no">
        <p className="font-sans text-foreground/85 leading-relaxed mb-4">
          This app uses the <span className="notranslate" translate="no">King James Bible (Pure Cambridge Edition)</span> — the standard text of the
          preserved King James Bible. The text is taken directly from our authoritative
          <span className="notranslate" translate="no"> PCE</span> source document, with every word verified against the original: all 66 books,
          1,189 chapters, and 31,102 verses, with italics and paragraph marks preserved exactly as printed.
        </p>
        <ul className="space-y-2 font-sans text-sm text-foreground/80">
          <li className="flex items-start gap-2">
            <span className="text-accent mt-1">•</span>
            <span>Verified word-for-word, verse-by-verse, against an independent <span className="notranslate" translate="no">Pure Cambridge Edition</span> reference text.</span>
          </li>
          <li className="flex items-start gap-2">
            <span className="text-accent mt-1">•</span>
            <span>Italics shown as they appear in print, paragraph marks (pilcrows) preserved, and small-caps <span className="notranslate" translate="no">LORD</span> and <span className="notranslate" translate="no">GOD</span> kept intact.</span>
          </li>
          <li className="flex items-start gap-2">
            <span className="text-accent mt-1">•</span>
            <span>The same verified text is used everywhere — the reader, search, daily verses, exports, the browser extension, and the {isAppleStoreApp() ? 'iOS' : 'Android'} app.</span>
          </li>
        </ul>
      </ColorSection>

      {/* Pronunciation references and method */}
      <ColorSection collapsible edge="from-violet-500 to-indigo-500" iconBg="from-violet-500 to-indigo-500" icon={<BookOpen className="w-5 h-5" />} title="Bible Pronunciation Sources">
        <p className="font-sans text-sm text-foreground/85 leading-relaxed mb-3">
          KJB Reader's speech corrections are checked against published biblical-name pronunciation guides and historical English references. The goal is clear, consistent British-English reading while preserving the exact printed King James Bible text. Pronunciation traditions can differ, so a guide is treated as evidence rather than as an infallible or universally agreed standard.
        </p>
        <ul className="space-y-3 font-sans text-sm text-foreground/80">
          <li>
            <a href="https://distinguishingtruth.com/wp-content/uploads/2017/03/bullingers-companion-bible-appendices.pdf" target="_blank" rel="noopener noreferrer" className="font-medium text-accent underline underline-offset-2">The Companion Bible — Appendix 52, “Proper Names”</a>
            <p className="mt-1">A comparative guide to difficult biblical names, syllable division and stress. Its introduction expressly notes that original pronunciation and modern English usage can vary.</p>
          </li>
          <li>
            <a href="https://biblecentre.org/content.php?item=1270&mode=7" target="_blank" rel="noopener noreferrer" className="font-medium text-accent underline underline-offset-2">J. B. Jackson — A Dictionary of Proper Bible Names</a>
            <p className="mt-1">A historical reference for biblical proper names, including stated pronunciation conventions and syllable guidance.</p>
          </li>
          <li>
            <a href="https://irp.cdn-website.com/5e165f12/files/uploaded/Biblical_Pronunciations.pdf" target="_blank" rel="noopener noreferrer" className="font-medium text-accent underline underline-offset-2">Biblical Pronunciation Guide</a>
            <p className="mt-1">An alphabetical comparison list of biblical names and suggested pronunciations.</p>
          </li>
          <li>
            <a href="https://www.netministries.org/resources/resource-pronunciation-guide/b" target="_blank" rel="noopener noreferrer" className="font-medium text-accent underline underline-offset-2">Net Ministries — Bible Pronunciation Guide</a>
            <p className="mt-1">An A–Z pronunciation resource with phonetic spellings and audio for biblical names and words.</p>
          </li>
          <li>
            <a href="https://biblespeak.org/" target="_blank" rel="noopener noreferrer" className="font-medium text-accent underline underline-offset-2">BibleSpeak — Bible Word Pronunciation Guide</a>
            <p className="mt-1">A searchable reference with phonetic spellings, spoken examples, meanings and historical context for biblical names, places and terms.</p>
          </li>
          <li>
            <a href="https://www.thehistoricfaith.com/bible-dictionary/pronunciation" target="_blank" rel="noopener noreferrer" className="font-medium text-accent underline underline-offset-2">The Historic Faith — Bible Dictionary Pronunciation Index</a>
            <p className="mt-1">A large A–Z index linking biblical names to Hebrew or Greek transliterations and recorded pronunciations; transliterations are compared with the KJB's English spellings rather than substituted for them.</p>
          </li>
          <li>
            <a href="https://libguides.bodleian.ox.ac.uk/c.php?g=680388&p=4850777" target="_blank" rel="noopener noreferrer" className="font-medium text-accent underline underline-offset-2">Oxford English Dictionary — historical dictionary reference</a>
            <p className="mt-1">Used as a reference framework for word history, historical forms, meaning and pronunciation.</p>
          </li>
          <li>
            <a href="https://www.gutenberg.org/ebooks/19033" target="_blank" rel="noopener noreferrer" className="font-medium text-accent underline underline-offset-2">Henry Sweet — A Short Historical English Grammar</a>
            <p className="mt-1">Historical grammar reference for older English verb forms and inflectional endings.</p>
          </li>
          <li>
            <a href="https://academic.oup.com/edited-volume/61882/chapter/547677079" target="_blank" rel="noopener noreferrer" className="font-medium text-accent underline underline-offset-2">Oxford Handbook of English Historical Linguistics — Early Modern English</a>
            <p className="mt-1">Historical evidence for Early Modern English pronunciation and grammar, including the period and development of older forms.</p>
          </li>
        </ul>
        <p className="font-sans text-xs text-muted-foreground leading-relaxed mt-4">
          Scope note: these are the reference works consulted for the pronunciation audit. They do not all agree on every name, and listing them does not mean every entry has already been individually certified. The audit records unresolved variants for further review; it does not claim that a modern voice reproduces ancient Hebrew or Greek exactly.
        </p>
      </ColorSection>

      {/* Statement of Faith — expandable sections */}
      <div className="notranslate mb-8" translate="no">
        <h2 className="font-serif text-2xl font-semibold text-foreground mb-4">Statement of Faith</h2>

        <AccordionSection title="The King James Bible">
          <ul className="space-y-2 font-sans text-sm text-foreground/80">
            <li className="flex items-start gap-2"><span className="text-accent mt-1">•</span><span><span className="notranslate" translate="no">Westcott and Hort</span> created the Critical Text, based on manuscripts from the Vatican and Egypt. These manuscripts have hundreds of errors, deletions and additions to the Bible, attacking doctrines such as the Godhead/Trinity and deity of Christ. Their text was used in the <span className="notranslate" translate="no">Revised Version of 1881</span>.</span></li>
            <li className="flex items-start gap-2"><span className="text-accent mt-1">•</span><span>The King James Bible is the infallible, perfect Word of God in the English language.</span></li>
            <li className="flex items-start gap-2"><span className="text-accent mt-1">•</span><span>Translated with the <span className="notranslate" translate="no">Textus Receptus (Received Text)</span> that the historical church has always used.</span></li>
            <li className="flex items-start gap-2"><span className="text-accent mt-1">•</span>Translated by godly men well versed in the Biblical languages who studied commentaries and foreign translations from an early age.</li>
            <li className="flex items-start gap-2"><span className="text-accent mt-1">•</span>The Bible God has used for countless revivals and bringing the gospel to the world. It is mathematically proven to be a miracle.</li>
          </ul>
          <a
            href="https://youtube.com/playlist?list=PLNGhZnJavRf01ILv3TJu_ke4IPYcKcpJm&si=DZZUQXC_e-8LaQGI"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-3 p-4 mt-3 rounded-2xl bg-gradient-to-br from-card via-card to-accent/15 border border-accent/25 backdrop-blur-xl shadow-sm hover:shadow-lg hover:border-accent/40 hover:-translate-y-0.5 active:scale-[0.98] transition-all duration-200 group"
          >
            <div className="flex-shrink-0 w-10 h-10 flex items-center justify-center rounded-xl text-white shadow-md bg-gradient-to-br from-red-500 to-rose-600">
              <Youtube className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="notranslate font-sans font-medium text-sm text-foreground group-hover:text-accent transition-colors break-words" translate="no">King James Bible Playlist</p>
              <p className="font-sans text-xs text-muted-foreground break-words">YouTube playlist</p>
            </div>
            <ExternalLink className="w-3.5 h-3.5 text-muted-foreground ml-auto flex-shrink-0" />
          </a>
          <Link
            to="/kjb-defence"
            className="flex items-center gap-3 p-4 mt-3 rounded-2xl bg-gradient-to-br from-card via-card to-accent/15 border border-accent/25 backdrop-blur-xl shadow-sm hover:shadow-lg hover:border-accent/40 hover:-translate-y-0.5 active:scale-[0.98] transition-all duration-200 group"
          >
            <div className="flex-shrink-0 w-10 h-10 flex items-center justify-center rounded-xl text-white shadow-md bg-gradient-to-br from-blue-500 to-indigo-600">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="notranslate font-sans font-medium text-sm text-foreground group-hover:text-accent transition-colors break-words" translate="no">KJB Defence</p>
              <p className="font-sans text-xs text-muted-foreground break-words">Resources defending the King James Bible</p>
            </div>
            <ExternalLink className="w-3.5 h-3.5 text-muted-foreground ml-auto flex-shrink-0" />
          </Link>
        </AccordionSection>

        <AccordionSection title="Satan & Hell">
          <ul className="space-y-2 font-sans text-sm text-foreground/80">
            <li className="flex items-start gap-2"><span className="text-accent mt-1">•</span>Satan is also known as the Devil, Lucifer and the king of Pride. His goal is to steal, kill and deceive the world — through things such as abortion, sodomy, and going after worldly things instead of what truly matters.</li>
            <li className="flex items-start gap-2"><span className="text-accent mt-1">•</span>He deceives people that they are without a Saviour, that there is no God, no hell, and no afterlife.</li>
            <li className="flex items-start gap-2"><span className="text-accent mt-1">•</span>All people come short of the glory of God and have committed sin.</li>
            <li className="flex items-start gap-2"><span className="text-accent mt-1">•</span>The wages of sin is death and the wicked shall be turned into hell.</li>
            <li className="flex items-start gap-2"><span className="text-accent mt-1">•</span>Hell is a place of torment day and night. Hell was created for Satan and his angels. Hell will be thrown into the lake of fire at the second death.</li>
          </ul>
          <a
            href="https://youtube.com/playlist?list=PLPVNJ2ztsABc&si=YJQYHu7YYT_F8v3s"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-3 p-4 mt-3 rounded-2xl bg-gradient-to-br from-card via-card to-accent/15 border border-accent/25 backdrop-blur-xl shadow-sm hover:shadow-lg hover:border-accent/40 hover:-translate-y-0.5 active:scale-[0.98] transition-all duration-200 group"
          >
            <div className="flex-shrink-0 w-10 h-10 flex items-center justify-center rounded-xl text-white shadow-md bg-gradient-to-br from-red-500 to-rose-600">
              <Youtube className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="notranslate font-sans font-medium text-sm text-foreground group-hover:text-accent transition-colors break-words" translate="no">Satan & Hell Playlist</p>
              <p className="font-sans text-xs text-muted-foreground break-words">YouTube playlist</p>
            </div>
            <ExternalLink className="w-3.5 h-3.5 text-muted-foreground ml-auto flex-shrink-0" />
          </a>
        </AccordionSection>

        <AccordionSection title="Salvation & Pre-Tribulation Rapture">
          <ul className="space-y-2 font-sans text-sm text-foreground/80">
            <li className="flex items-start gap-2"><span className="text-accent mt-1">•</span>Jesus Christ is God manifested in the flesh, born of the virgin Mary.</li>
            <li className="flex items-start gap-2"><span className="text-accent mt-1">•</span><span>Jesus Christ lived a perfect life, died on <span className="notranslate" translate="no">Calvary's</span> cross, shed his blood, was buried and rose again on the third day.</span></li>
            <li className="flex items-start gap-2"><span className="text-accent mt-1">•</span>Jesus went to heaven to put his precious blood in the mercy seat so we can have eternal life.</li>
            <li className="flex items-start gap-2"><span className="text-accent mt-1">•</span>To be saved: Believe Jesus is God and that he died for your sins, shed his blood, was buried and rose again for your justification.</li>
            <li className="flex items-start gap-2"><span className="text-accent mt-1">•</span>Repenting of sins, water baptism, making him Lord or letting him into your heart is not salvation.</li>
            <li className="flex items-start gap-2"><span className="text-accent mt-1">•</span><span>I believe in the Pre-Tribulation Rapture where the church will meet in the clouds with our Saviour before the <span className="notranslate" translate="no">Antichrist</span> reigns on earth.</span></li>
            <li className="flex items-start gap-2"><span className="text-accent mt-1">•</span>Those in the 7-year tribulation will have to endure to the end, not take the mark, and be martyrs for Christ.</li>
            <li className="flex items-start gap-2"><span className="text-accent mt-1">•</span>I believe Jesus will reign in the new heaven and earth after the white throne judgment.</li>
          </ul>
          <Link
            to="/gospel"
            className="flex items-center gap-3 p-4 mt-3 rounded-2xl bg-gradient-to-br from-card via-card to-accent/15 border border-accent/25 backdrop-blur-xl shadow-sm hover:shadow-lg hover:border-accent/40 hover:-translate-y-0.5 active:scale-[0.98] transition-all duration-200 group"
          >
            <div className="flex-shrink-0 w-10 h-10 flex items-center justify-center rounded-xl text-white shadow-md bg-gradient-to-br from-rose-500 to-red-600">
              <Heart className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="notranslate font-sans font-medium text-sm text-foreground group-hover:text-accent transition-colors break-words" translate="no">How to be Saved</p>
              <p className="font-sans text-xs text-muted-foreground break-words">The Gospel of Jesus Christ</p>
            </div>
            <ExternalLink className="w-3.5 h-3.5 text-muted-foreground ml-auto flex-shrink-0" />
          </Link>
          <a
            href="https://youtube.com/playlist?list=PLNGhZnJavRf3LX3ZaUiQaSn4kLLT7dt1c&si=M6mzCAKvtJjr_eH4"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-3 p-4 mt-3 rounded-2xl bg-gradient-to-br from-card via-card to-accent/15 border border-accent/25 backdrop-blur-xl shadow-sm hover:shadow-lg hover:border-accent/40 hover:-translate-y-0.5 active:scale-[0.98] transition-all duration-200 group"
          >
            <div className="flex-shrink-0 w-10 h-10 flex items-center justify-center rounded-xl text-white shadow-md bg-gradient-to-br from-red-500 to-rose-600">
              <Youtube className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="notranslate font-sans font-medium text-sm text-foreground group-hover:text-accent transition-colors break-words" translate="no">Pre-Tribulation Rapture Playlist</p>
              <p className="font-sans text-xs text-muted-foreground break-words">YouTube playlist</p>
            </div>
            <ExternalLink className="w-3.5 h-3.5 text-muted-foreground ml-auto flex-shrink-0" />
          </a>
          <a
            href="https://youtube.com/playlist?list=PLNGhZnJavRf3f2_NI79j5GigC6xK5_YYq&si=JfYeXBybD1baCm74"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-3 p-4 mt-3 rounded-2xl bg-gradient-to-br from-card via-card to-accent/15 border border-accent/25 backdrop-blur-xl shadow-sm hover:shadow-lg hover:border-accent/40 hover:-translate-y-0.5 active:scale-[0.98] transition-all duration-200 group"
          >
            <div className="flex-shrink-0 w-10 h-10 flex items-center justify-center rounded-xl text-white shadow-md bg-gradient-to-br from-red-500 to-rose-600">
              <Youtube className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="notranslate font-sans font-medium text-sm text-foreground group-hover:text-accent transition-colors break-words" translate="no">Salvation Playlist</p>
              <p className="font-sans text-xs text-muted-foreground break-words">YouTube playlist</p>
            </div>
            <ExternalLink className="w-3.5 h-3.5 text-muted-foreground ml-auto flex-shrink-0" />
          </a>
        </AccordionSection>

        <AccordionSection title="Pagan Holidays & Traditions">
          <p className="font-sans text-sm text-foreground/80 mb-3">
            Many widely-observed holidays have roots in pagan customs that were later given a Christian veneer. Believers should study these origins for themselves.
          </p>
          <ul className="space-y-2 font-sans text-sm text-foreground/80">
            <li className="flex items-start gap-2"><span className="text-accent mt-1">•</span><span><span className="notranslate" translate="no">Easter</span> — its name, timing and symbols (eggs, rabbits) trace back to pagan spring fertility festivals rather than scripture.</span></li>
            <li className="flex items-start gap-2"><span className="text-accent mt-1">•</span><span><span className="notranslate" translate="no">Christmas</span> — December 25th and many of its customs (trees, wreaths, yule logs) originate in pagan winter solstice celebrations, not the biblical account of Christ's birth.</span></li>
            <li className="flex items-start gap-2"><span className="text-accent mt-1">•</span><span><span className="notranslate" translate="no">Halloween</span> — descends from pagan harvest and death festivals (such as <span className="notranslate" translate="no">Samhain</span>) later absorbed into the church calendar as "<span className="notranslate" translate="no">All Hallows' Eve</span>."</span></li>
          </ul>
          <a
            href="https://youtube.com/playlist?list=PLNGhZnJavRf183iEUeQHer5aKnlV3LWKP&si=iaMUuwhLBzeGuHyn"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-3 p-4 mt-3 rounded-2xl bg-gradient-to-br from-card via-card to-accent/15 border border-accent/25 backdrop-blur-xl shadow-sm hover:shadow-lg hover:border-accent/40 hover:-translate-y-0.5 active:scale-[0.98] transition-all duration-200 group"
          >
            <div className="flex-shrink-0 w-10 h-10 flex items-center justify-center rounded-xl text-white shadow-md bg-gradient-to-br from-red-500 to-rose-600">
              <Youtube className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="notranslate font-sans font-medium text-sm text-foreground group-hover:text-accent transition-colors break-words" translate="no">Pagan Holidays Playlist</p>
              <p className="font-sans text-xs text-muted-foreground break-words">YouTube playlist &middot; <span className="notranslate" translate="no">Robert Breaker</span></p>
            </div>
            <ExternalLink className="w-3.5 h-3.5 text-muted-foreground ml-auto flex-shrink-0" />
          </a>
        </AccordionSection>

        <AccordionSection title="Why I Am Not... Series">
          <p className="font-sans text-sm text-foreground/80 mb-3">
            I reject <span className="notranslate" translate="no">Catholicism, Calvinism, Pentecostalism, Church of God, Mormonism, Jehovah's Witnesses</span>, etc. This video series by <span className="notranslate" translate="no">Robert Breaker</span> examines why various religious movements depart from the truth of scripture.
          </p>
          <a
            href="https://youtube.com/playlist?list=PLNGhZnJavRf293XCMldBgwRpQ4U1o8uEf&si=U518NbpNw7HhaCBx"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-3 p-4 rounded-2xl bg-gradient-to-br from-card via-card to-accent/15 border border-accent/25 backdrop-blur-xl shadow-sm hover:shadow-lg hover:border-accent/40 hover:-translate-y-0.5 active:scale-[0.98] transition-all duration-200 group"
          >
            <div className="flex-shrink-0 w-10 h-10 flex items-center justify-center rounded-xl text-white shadow-md bg-gradient-to-br from-red-500 to-rose-600">
              <Youtube className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="notranslate font-sans font-medium text-sm text-foreground group-hover:text-accent transition-colors break-words" translate="no">Why I Am Not... Series</p>
              <p className="font-sans text-xs text-muted-foreground break-words">7-video playlist &middot; <span className="notranslate" translate="no">Robert Breaker</span></p>
            </div>
            <ExternalLink className="w-3.5 h-3.5 text-muted-foreground ml-auto flex-shrink-0" />
          </a>
        </AccordionSection>
      </div>

      {/* Links */}
      <ColorSection collapsible edge="from-emerald-500 to-teal-400" iconBg="from-emerald-500 to-teal-500" eyebrow="Reach us" icon={<Globe className="w-5 h-5" />} title="Links & Contact">
        <ContactLinks />
      </ColorSection>


    </div>
    </div>
  );
}