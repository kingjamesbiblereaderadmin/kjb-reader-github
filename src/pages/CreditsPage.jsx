import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Heart, BookOpen, Type, Wrench, Info, ArrowLeft, Scale } from 'lucide-react';
import FontsSection from '@/components/credits/FontsSection';
import LicensingSection from '@/components/credits/LicensingSection';
import WiktionaryPronunciationCredits from '@/components/credits/WiktionaryPronunciationCredits';
import { isAppleStoreApp } from '@/lib/isAppleStoreApp';

// App Store Review (2.3.10): on Apple builds, leave out Android / Google Play
// references (Google Play, Android Studio, Java and Gradle cards).
function getVisibleCards() {
  if (!isAppleStoreApp()) return TM_CARDS;
  return TM_CARDS
    .filter((c) => c.owner !== 'Oracle' && c.owner !== 'Gradle, Inc.')
    .map((c) => c.owner === 'Google LLC'
      ? { ...c, marks: 'Google, Chrome, YouTube', use: 'Google Fonts; browser-compatibility references.' }
      : c);
}

// A simple, static credits / acknowledgements page.
// Linked from Settings (the "About & Credits" card).
//
// Layout notes: every section uses the same card pattern — a thin
// section-specific coloured top edge (matching the app-wide hierarchy
// system), an eyebrow label, a serif heading, and the content. The
// trademark grid is deliberately compact: cards hug their text with
// small paddings so the grid stays even.

const TM_CARDS = [
  { owner: 'Apple Inc.', slug: 'apple', color: '#000000', darkColor: '#FFFFFF', marks: 'Apple, App Store, Xcode, WebKit, Safari, iPhone, iPad, iOS, macOS', extra: 'registered in the U.S. and other countries.', use: 'iOS development tools (Xcode, WebKit) and App Store distribution.' },
  { owner: 'Google LLC', slug: 'google', color: '#4285F4', marks: 'Google, Google Play, Google Play Console, Chrome, Android, Android Studio, YouTube', use: 'Android tooling and Play Store distribution; Google Fonts; browser-compatibility references.' },
  { owner: 'Microsoft Corporation', logo: 'microsoft', marks: 'Microsoft, Azure, Edge, Windows, Internet Explorer', use: 'Browser-compatibility references for the web app and extension; Microsoft Azure AI Speech neural voices for the Listen audio.' },
  { owner: 'Oracle', slug: 'oracle', color: '#F80000', marks: 'Java', extra: 'Java is a registered trademark of Oracle and/or its affiliates.', use: 'The Java toolchain inside the Android app build.' },
  { owner: 'Gradle, Inc.', slug: 'gradle', color: '#02303A', darkColor: '#5FC8CE', marks: 'Gradle', use: 'Build tool that compiles and signs the Android app.' },
  { owner: 'Anthropic PBC', slug: 'anthropic', color: '#191919', darkColor: '#D4A27F', marks: 'Claude', use: 'AI assistance used to help generate the app code.' },
  { owner: 'Linktree Pty Ltd', slug: 'linktree', color: '#43E559', marks: 'Linktree', use: 'Ministry and preacher link pages opened in the device browser.' },
  { owner: 'The Document Foundation', slug: 'libreoffice', color: '#18A303', marks: 'LibreOffice', use: 'en-US Liang hyphenation patterns for the two-column reading layout.' },
  { owner: 'Mozilla Foundation', slug: 'firefoxbrowser', color: '#FF7139', marks: 'Mozilla, Firefox', use: 'Browser-compatibility reference for the web app and extension.' },
  { owner: 'Opera Software', slug: 'opera', color: '#FF1B2D', marks: 'Opera', use: 'Browser-compatibility reference for the web app and extension.' },
  { owner: 'Brave Software, Inc.', slug: 'brave', color: '#FB542B', marks: 'Brave', use: 'Browser-compatibility reference for the web app and extension.' },
  { owner: 'Kiwi Browser', slug: null, badge: 'bg-gradient-to-br from-lime-500 to-green-600', marks: 'Kiwi Browser', extra: 'trademark of its respective owner.', use: 'Browser-compatibility reference for the browser extension.' },
  { owner: 'Meta Platforms, Inc.', slug: 'meta', color: '#0467D1', marks: 'Instagram, Facebook', use: 'Ministry and preacher social links opened in the device browser.' },
  { owner: 'ByteDance Ltd.', slug: 'bytedance', color: '#3255D4', marks: 'TikTok', use: 'Ministry and preacher social links opened in the device browser.' },
  { owner: 'X Corp.', slug: 'x', color: '#000000', darkColor: '#FFFFFF', marks: 'X, the X logo, Twitter', use: 'Preacher social links opened in the device browser.' },
  { owner: 'Discord Inc.', slug: 'discord', color: '#5865F2', marks: 'Discord', use: 'Community server invite links.' },
  { owner: 'Rumble Inc.', slug: 'rumble', color: '#85C742', marks: 'Rumble', use: 'Ministry video links opened in the device browser.' },
  { owner: 'Base44', logo: 'base44', use: 'Web app hosting, backend, and optional user authentication.' }
];

function OwnerLogo({ card }) {
  // Microsoft isn't in simple-icons (their trademark policy) — render its
  // four-square logo inline, in full colour.
  if (card.logo === 'microsoft') {
    return (
      <span className="flex-shrink-0 w-7 h-7 rounded-lg bg-secondary/60 border border-border flex items-center justify-center">
        <svg viewBox="0 0 23 23" className="w-4 h-4" aria-hidden="true">
          <rect x="1" y="1" width="10.5" height="10.5" fill="#F25022" />
          <rect x="11.5" y="1" width="10.5" height="10.5" fill="#7FBA00" />
          <rect x="1" y="11.5" width="10.5" height="10.5" fill="#00A4EF" />
          <rect x="11.5" y="11.5" width="10.5" height="10.5" fill="#FFB900" />
        </svg>
      </span>
    );
  }
  // Base44 isn't in simple-icons either — render its orange circle mark
  // (divided by three thin white stripes) inline, in full colour.
  if (card.logo === 'base44') {
    return (
      <span className="flex-shrink-0 w-7 h-7 rounded-lg bg-secondary/60 border border-border flex items-center justify-center">
        <img
          src="https://th.bing.com/th/id/ODF.b6FGRlYQnu_En6XxvnNFjg?w=32&h=32&qlt=90&pcl=fffffa&o=6&pid=1.2"
          alt="Base44"
          loading="lazy"
          className="w-4 h-4 object-contain"
        />
      </span>
    );
  }
  // No simple-icons entry — a brand-coloured letter badge instead of grey.
  if (!card.slug) {
    return (
      <span className={`flex-shrink-0 w-7 h-7 rounded-lg flex items-center justify-center text-white shadow-sm font-sans text-[13px] font-semibold notranslate ${card.badge}`} translate="no">
        {card.owner.replace(/[^A-Za-z0-9]/g, '')[0]}
      </span>
    );
  }
  // simple-icons glyphs are monochrome — mask the SVG shape and fill it
  // with the brand's own colour so every logo is instantly recognisable.
  // Brands that are black (Apple, ByteDance) get white in dark mode.
  const url = `https://cdn.jsdelivr.net/npm/simple-icons@13/icons/${card.slug}.svg`;
  const mask = {
    maskImage: `url("${url}")`,
    WebkitMaskImage: `url("${url}")`,
    maskSize: 'contain',
    WebkitMaskSize: 'contain',
    maskRepeat: 'no-repeat',
    WebkitMaskRepeat: 'no-repeat',
    maskPosition: 'center',
    WebkitMaskPosition: 'center',
  };
  return (
    <span className="flex-shrink-0 w-7 h-7 rounded-lg bg-secondary/60 border border-border flex items-center justify-center">
      {card.darkColor ? (
        <>
          <span className="w-4 h-4 dark:hidden" style={{ ...mask, backgroundColor: card.color }} />
          <span className="w-4 h-4 hidden dark:block" style={{ ...mask, backgroundColor: card.darkColor }} />
        </>
      ) : (
        <span className="w-4 h-4" style={{ ...mask, backgroundColor: card.color }} />
      )}
    </span>
  );
}

const SECTION = 'bg-gradient-to-br from-card via-card to-accent/15 border border-accent/25 backdrop-blur-xl rounded-2xl mb-5 shadow-lg shadow-black/[0.03] overflow-hidden';

function Section({ edge, icon, iconBg, eyebrow, title, children }) {
  return (
    <section className={SECTION}>
      <div className={`h-1 w-full bg-gradient-to-r ${edge}`} />
      <div className="p-5 sm:p-6">
        <div className="flex items-center gap-3 mb-4">
          <div className={`flex-shrink-0 w-9 h-9 flex items-center justify-center rounded-xl text-white shadow-md bg-gradient-to-br ${iconBg || 'from-blue-500 to-indigo-600'}`}>
            {icon}
          </div>
          <div>
            <p className="font-sans text-[10px] font-semibold text-muted-foreground uppercase tracking-widest leading-none mb-1">{eyebrow}</p>
            <h2 className="font-serif text-xl font-semibold text-foreground leading-tight">{title}</h2>
          </div>
        </div>
        {children}
      </div>
    </section>
  );
}

export default function CreditsPage({ embedded = false } = {}) {
  const navigate = useNavigate();
  const goBack = () => {
    // Credits is opened from the About page; use a deterministic destination
    // rather than browser history, which may point outside the app on a direct
    // visit or after a refresh.
    navigate('/about', { replace: true });
  };
  return (
    <div className={embedded ? "w-full mt-10" : "min-h-screen bg-gradient-to-br from-background via-accent/5 to-background"}>
      <div className={embedded ? "w-full max-w-3xl mx-auto" : "w-full max-w-3xl mx-auto px-5 sm:px-8 lg:px-12 py-10 pb-24"}>

        {/* Header */}
        <div className="text-center mb-8">
          {!embedded && (
            <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-gradient-to-br from-primary to-accent shadow-lg shadow-primary/30 mb-4">
              <Heart className="w-7 h-7 text-white" />
            </div>
          )}
          <h2 className={embedded ? "font-serif text-2xl font-semibold mb-2 text-foreground" : "font-serif text-4xl font-bold mb-2 bg-gradient-to-r from-indigo-600 via-fuchsia-500 to-rose-500 dark:from-indigo-400 dark:via-fuchsia-400 dark:to-rose-400 bg-clip-text text-transparent"}>{embedded ? "Credits" : "About & Credits"}</h2>
          <p className="font-sans text-sm text-muted-foreground max-w-md mx-auto leading-relaxed">
            What KJB Reader is made of, the tools and people behind it, and the legal notices that come with it.
          </p>
        </div>

        {/* Facts strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 mb-6">
          <div className="rounded-xl border border-amber-300/60 dark:border-border bg-amber-100/50 dark:bg-card px-4 py-3">
            <p className="font-sans text-[10px] font-semibold text-amber-700 dark:text-amber-400 uppercase tracking-widest mb-1">Bible Text</p>
            <p className="font-sans text-sm font-medium text-foreground notranslate" translate="no">Pure Cambridge Edition</p>
            <p className="font-sans text-[11px] text-foreground/80 mt-0.5">public domain worldwide; UK Crown Copyright applies</p>
          </div>
          <div className="rounded-xl border border-purple-300/60 dark:border-border bg-purple-100/50 dark:bg-card px-4 py-3">
            <p className="font-sans text-[10px] font-semibold text-purple-700 dark:text-purple-400 uppercase tracking-widest mb-1">Copyright</p>
            <p className="font-sans text-sm font-medium text-foreground">© 2026 <span className="notranslate" translate="no">Shawn Poh Hanlin</span></p>
            <p className="font-sans text-[11px] text-foreground/80 mt-0.5">public domain, freely shareable</p>
          </div>
          <div className="rounded-xl border border-sky-300/60 dark:border-border bg-sky-100/50 dark:bg-card px-4 py-3">
            <p className="font-sans text-[10px] font-semibold text-sky-700 dark:text-sky-400 uppercase tracking-widest mb-1">Platforms</p>
            <p className="font-sans text-sm font-medium text-foreground">{isAppleStoreApp() ? 'Web · iOS · macOS' : 'Web · Android · iOS · macOS'}</p>
            <p className="font-sans text-[11px] text-foreground/80 mt-0.5">free, ad-free, no paywalls</p>
          </div>
        </div>

        {!embedded && (
          <div className="text-center mb-6">
            <button
              onClick={goBack}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-transparent border border-border text-foreground font-sans text-sm font-medium hover:border-accent transition-all duration-200"
            >
              <ArrowLeft className="w-4 h-4" />
              Back
            </button>
          </div>
        )}

        {/* Bible Text */}
        <Section edge="from-amber-500 to-amber-400" iconBg="from-amber-500 to-orange-500" eyebrow="The text" icon={<BookOpen className="w-5 h-5" />} title="Bible Text">
          <div className="space-y-2.5 notranslate" translate="no">
            {[
              <>The <strong className="text-foreground">King James Bible (KJB)</strong> — Pure Cambridge Edition, the text used throughout this app for reading, searching, sharing, and exporting.</>,
              <>Our master text file is generated directly from our authoritative Pure Cambridge Edition source document, kindly made available by <a href="https://bibleprotector.com" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">bibleprotector.com</a>.</>,
              <>It is then verified word-for-word and verse-by-verse against an independent Pure Cambridge Edition reference.</>,
              <>All 66 books, 1,189 chapters, and 31,102 verses are included in full, with nothing abridged, paraphrased, or reworded.</>,
              <>Italics, paragraph marks, and small-caps LORD and GOD are preserved exactly as printed.</>,
            ].map((line, i) => (
              <p key={i} className="font-sans text-sm text-foreground/85 leading-relaxed flex items-start gap-2">
                <span className="text-accent mt-1">•</span>
                <span>{line}</span>
              </p>
            ))}
          </div>
          <div className="space-y-2 mt-3">
            <p className="font-sans text-xs text-foreground/85 leading-relaxed flex items-start gap-2">
              <span className="text-accent mt-0.5">•</span>
              <span>The KJB text is public domain worldwide, with one regional exception:</span>
            </p>
            <div className="pl-5 space-y-1.5">
              {[
                <>In the United Kingdom, it is protected by a perpetual Crown Copyright administered by the King&apos;s Printer.</>,
                <>For commercial use within the UK, a licence from Cambridge University Press or the King&apos;s Printer may be required.</>,
              ].map((line, i) => (
                <p key={i} className="font-sans text-[11px] text-foreground/80 leading-relaxed flex items-start gap-2">
                  <span className="text-accent/70 mt-0.5">–</span>
                  <span>{line}</span>
                </p>
              ))}
            </div>
            <p className="font-sans text-xs text-foreground/85 leading-relaxed flex items-start gap-2">
              <span className="text-accent mt-0.5">•</span>
              <span>This app is provided for personal, non-commercial reading and study only, and is never to be sold or licensed for resale.</span>
            </p>
          </div>
        </Section>

        {/* Fonts */}
        <Section edge="from-purple-500 to-fuchsia-400" iconBg="from-purple-500 to-fuchsia-500" eyebrow="Typography" icon={<Type className="w-5 h-5" />} title="Fonts">
          <FontsSection />
        </Section>

        {/* Built With & Thanks */}
        <Section edge="from-blue-600 to-blue-500" iconBg="from-blue-600 to-indigo-500" eyebrow="How it's made" icon={<Wrench className="w-5 h-5" />} title="Built With &amp; Thanks">
          <div className="space-y-2.5">
            {[
              [<span key="b"><strong className="text-foreground">Base44</strong></span>, 'the web app platform — hosting, backend, and optional user authentication.'],
              [<span key="v"><strong className="text-foreground">Microsoft Azure AI Speech</strong></span>, "the prerecorded Bible narration used by the Listen player. The verses and reading headings are generated ahead of time with Microsoft Azure AI Speech, saved as MP3 recordings, and hosted on the KJB Reader audio server. The web player streams these existing recordings instead of generating speech each time you press Play. You can also download a book's recordings into your browser for offline listening. The Android and iOS apps include the audio library in the app, so listening works without an internet connection."],
              [<span key="c"><strong className="text-foreground">Capacitor</strong></span>, (isAppleStoreApp() ? 'open source (MIT License) — wraps the web app into the native iOS app.' : 'open source (MIT License) — wraps the web app into the native Android and iOS apps.')],
              [<span key="g"><strong className="text-foreground">Gradle + Android SDK</strong></span>, 'compile and sign the Android app.'],
              [<span key="p"><strong className="text-foreground">Google Play Console</strong></span>, 'distributes the Android app on Google Play.'],
              [<span key="x"><strong className="text-foreground">Xcode + WebKit (WKWebView)</strong></span>, "Apple's tools — compile, sign, and render the iOS app."],
              [<span key="a"><strong className="text-foreground">App Store Connect</strong></span>, 'distributes the iOS app on the App Store.'],
              [<span key="l"><strong className="text-foreground">Lucide</strong></span>, 'open source (ISC License) — the interface icons.'],
              [<span key="w"><strong className="text-foreground">Wiktionary contributors</strong></span>, 'the dictionary reference used for the documented Hebrew-letter stanza headings and selected proper-name pronunciations. The citations and adaptations are listed below; they do not imply that every Bible word has been independently pronunciation-verified.'],
              [<span key="h"><strong className="text-foreground">LibreOffice hyphenation patterns</strong></span>, "open source (LGPL/MPL) — break points for long words in the two-column printed layout; they derive from Franklin Liang's algorithm created for Donald Knuth's TeX typesetting system."],
              [<span key="s"><strong className="text-foreground">Special thanks</strong></span>, 'to Elvish Ishaan for fixing bugs and issues.']
            ].filter(([name]) => !(isAppleStoreApp() && (name.key === 'g' || name.key === 'p'))).map(([name, purpose], i) => (
              <p key={i} className="font-sans text-sm text-foreground/85 leading-relaxed flex items-start gap-2">
                <span className="text-accent mt-1">•</span>
                <span>{name} <span className="text-foreground/80">— {purpose}</span></span>
              </p>
            ))}
          </div>
          <p className="font-sans text-[11px] text-foreground/80 leading-relaxed mt-3">
            Wiktionary content is available under the{' '}
            <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">Creative Commons Attribution-ShareAlike 4.0 License</a>.
          </p>
          <WiktionaryPronunciationCredits />
        </Section>

        {/* Trademarks & Legal Notices */}
        <Section edge="from-teal-500 to-teal-400" iconBg="from-teal-500 to-cyan-500" eyebrow="Legal" icon={<Scale className="w-5 h-5" />} title="Trademarks &amp; Legal Notices">
          <div className="space-y-2.5 mb-4">
            {[
              <>KJB Reader mentions the product and company names below only to describe browser compatibility, social links, fonts, or development and distribution tools used.</>,
              <>No affiliation with, sponsorship by, or endorsement from their owners is claimed or implied.</>,
              <>All product names, logos, and brands are the property of their respective owners.</>,
            ].map((line, i) => (
              <p key={i} className="font-sans text-sm text-foreground/85 leading-relaxed flex items-start gap-2">
                <span className="text-accent mt-1">•</span>
                <span>{line}</span>
              </p>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 items-start mb-4">
            {getVisibleCards().map((t) => (
              <div key={t.owner} className={`rounded-xl bg-secondary/60 border border-border px-2.5 py-2 flex items-start gap-2${t.wide ? ' sm:col-span-2' : ''}`}>
                <OwnerLogo card={t} />
                <div className="min-w-0">
                  <p className="font-sans text-sm font-semibold text-foreground leading-tight notranslate" translate="no">{t.owner}</p>
                  {t.marks && (
                    <p className="font-sans text-xs text-foreground/85 leading-snug mt-0.5 notranslate" translate="no"><span className="text-foreground/80">–</span> {t.marks}{t.extra ? '.' : ''}{t.extra && <span className="block text-foreground/80">{t.extra}</span>}</p>
                  )}
                  <p className="font-sans text-[11px] text-foreground/80 leading-snug mt-0.5"><span className="text-accent">–</span> <span className="font-medium text-foreground/80">Used for:</span> {t.use}</p>
                </div>
              </div>
            ))}
          </div>

          <p className="font-sans text-sm text-foreground/85 leading-relaxed">
            <strong className="text-foreground">KJB Reader is an independent app.</strong> It is not affiliated with,
            sponsored by, or endorsed by <span className="notranslate" translate="no">Apple Inc.</span>,{' '}
            <span className="notranslate" translate="no">Google LLC</span>, or any other company or trademark owner
            listed above.
          </p>
        </Section>

        {/* Licensing & Permissions */}
        <Section edge="from-slate-600 to-slate-400" iconBg="from-slate-600 to-slate-500" eyebrow="Licensing" icon={<BookOpen className="w-5 h-5" />} title="Licensing &amp; Permissions">
          <LicensingSection />
        </Section>

        {/* Disclaimers & Legal */}
        <Section edge="from-rose-500 to-rose-400" iconBg="from-rose-500 to-red-500" eyebrow="Good to know" icon={<Info className="w-5 h-5" />} title="Disclaimers &amp; Legal">
          <div className="space-y-2.5">
            <p className="font-sans text-sm text-foreground/85 leading-relaxed flex items-start gap-2">
              <span className="text-accent mt-1">•</span>
              <span><strong className="text-foreground">AI Disclaimer:</strong> This app was built with the assistance of artificial intelligence (AI). AI-generated code and content may contain errors. The King James Bible text itself is not AI-generated. Please report any issues so we can correct them.</span>
            </p>
            <p className="font-sans text-sm text-foreground/85 leading-relaxed flex items-start gap-2">
              <span className="text-accent mt-1">•</span>
              <span><strong className="text-foreground">Feedback:</strong> Found a mistake, a wrong word, or something the Listen voice says badly? Email <a href="mailto:kingjamesbiblereader@outlook.sg" className="text-primary hover:underline notranslate" translate="no">kingjamesbiblereader@outlook.sg</a> and it will be put right.</span>
            </p>
          </div>
          <div className="rounded-xl bg-secondary/60 border border-border px-4 py-3 mt-4">
            <p className="font-sans text-xs text-muted-foreground leading-relaxed">© 2026 <span className="notranslate" translate="no">Shawn Poh Hanlin</span>. This app is public domain and freely shareable.</p>
            <p className="font-sans text-xs text-muted-foreground leading-relaxed mt-1.5">{isAppleStoreApp() ? 'The iOS (App Store) app uses only standard, operating-system-provided HTTPS encryption for all network communication. The app contains no proprietary encryption, proprietary algorithms, or any encryption requiring an export-compliance declaration.' : 'The Android (Google Play) and iOS (App Store) apps use only standard, operating-system-provided HTTPS encryption for all network communication. Neither app contains proprietary encryption, proprietary algorithms, or any encryption requiring an export-compliance declaration.'}</p>
          </div>
        </Section>
      </div>
    </div>
  );
}