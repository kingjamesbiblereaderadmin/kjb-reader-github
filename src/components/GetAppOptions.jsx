import React, { useState, useId } from 'react';
import { Smartphone, Globe, CheckCircle2, ExternalLink, ChevronDown, Copy, Check, Share2, Watch, Glasses } from 'lucide-react';
import { useInstallPrompt, PLAY_STORE_URL, isNativeAndroidApp } from '@/hooks/useInstallPrompt';
import { isNativeAndroid } from '@/lib/isNativeAndroid';
import { isNativeIos } from '@/lib/isNativeIos';
import { isAppleStoreApp } from '@/lib/isAppleStoreApp';
import './GetAppOptions.css';

const TWA_FLAG_KEY = 'kjb-twa-app';

// True when we're already running inside the Play Store app (Capacitor shell
// or legacy TWA) — no point offering either install option there.
export const isInsideStoreApp = () => {
  try {
    if (isNativeAndroid() || isNativeIos() || isNativeAndroidApp()) return true;
    if (localStorage.getItem(TWA_FLAG_KEY) === 'true') return true;
  } catch {}
  return false;
};

// Shown to every web user (any device, browser tab OR installed PWA) so people
// know the Play Store app exists. Only hidden inside the store apps themselves.
export const canOfferPlayStore = () => !isInsideStoreApp();

// Which platform this copy of KJB Reader is actually running on, so the install
// cards can check-mark the one the reader already has. A Mac build reports
// itself as the iOS shell plus a "mac-…" install source (see installSource.js).
export const getCurrentPlatform = () => {
  try {
    const src = typeof window !== 'undefined' ? window.__KJB_INSTALL_SOURCE__ : null;
    // The Mac build injects 'mac-appstore' / 'mac-testflight' / 'mac-development'.
    // Checked before any Capacitor platform check: a Mac build can report itself
    // as the iOS shell (or as plain web), and only this marker is authoritative.
    if (typeof src === 'string' && src.startsWith('mac-')) return 'mac';
    if (isNativeIos()) return 'ios';
    if (isNativeAndroid() || isNativeAndroidApp()) return 'android';
    if (localStorage.getItem(TWA_FLAG_KEY) === 'true') return 'android';
  } catch {}
  return 'web';
};

// "You already have this one" marker used on the matching platform card.
function InstalledHereBadge({ show, label = 'Installed on this device' }) {
  if (!show) return null;
  return (
    <div className="flex items-center gap-1.5 font-sans text-xs font-semibold text-emerald-700 dark:text-emerald-400">
      <CheckCircle2 className="w-4 h-4" />
      {label}
    </div>
  );
}

// Collapsible card. Open/closed state is remembered per card.
function OptionCard({ id, title, icon, defaultOpen, className, children, storageScope, stretchOpen = false }) {
  const storageKey = `kjb-getapp-${storageScope ? `${storageScope}-` : ''}${id}-open`;
  const [open, setOpen] = useState(() => {
    try {
      const v = localStorage.getItem(storageKey);
      return v === null ? defaultOpen : v === 'true';
    } catch { return defaultOpen; }
  });

  const toggle = () => {
    const next = !open;
    setOpen(next);
    try { localStorage.setItem(storageKey, String(next)); } catch {}
  };

  return (
    <div className={`rounded-xl border overflow-hidden flex flex-col ${stretchOpen && open ? 'self-stretch' : ''} ${className}`}>
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        className="w-full min-h-14 grid grid-cols-[1rem_1fr_1rem] items-center gap-2 px-4 py-3 touch-manipulation"
      >
        <span />
        <span className="flex items-center justify-center gap-2">
          {icon}
          <span className="font-sans text-sm font-bold text-foreground">{title}</span>
        </span>
        <ChevronDown className={`w-4 h-4 text-muted-foreground transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="px-4 pb-4 flex flex-col flex-1 items-center text-center gap-3">
          {children}
        </div>
      )}
    </div>
  );
}

// Store link row. Default = the original full-width label button. With
// `compact` (used on /download) the label is shortened and copy + share
// icon buttons sit beside it.
function StoreLinkRow({ href, fullLabel, shortLabel, icon, buttonClass, actionClass, shareText, compact }) {
  const [copied, setCopied] = useState(false);

  const link = (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={`flex items-center gap-2 rounded-xl font-sans text-sm font-medium transition-colors ${compact ? 'px-3 py-2' : 'px-4 py-2'} ${buttonClass}`}
    >
      {icon}
      {compact ? shortLabel : fullLabel}
    </a>
  );

  if (!compact) {
    return <div className="flex flex-wrap justify-center gap-2 mt-auto">{link}</div>;
  }

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(href);
    } catch {
      try {
        const ta = document.createElement('textarea');
        ta.value = href;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {}
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const share = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: 'KJB Reader', text: shareText, url: href });
      } catch (err) {
        if (err?.name !== 'AbortError') await copy();
      }
    } else {
      await copy();
    }
  };

  return (
    <div className="flex items-center justify-center gap-2 mt-auto">
      {link}
      <button
        type="button"
        onClick={copy}
        aria-label={copied ? 'Link copied' : 'Copy link'}
        title={copied ? 'Copied!' : 'Copy link'}
        className={`flex items-center justify-center w-9 h-9 rounded-xl border touch-manipulation transition-colors ${actionClass}`}
      >
        {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
      </button>
      <button
        type="button"
        onClick={share}
        aria-label="Share link"
        title="Share link"
        className={`flex items-center justify-center w-9 h-9 rounded-xl border touch-manipulation transition-colors ${actionClass}`}
      >
        <Share2 className="w-4 h-4" />
      </button>
    </div>
  );
}

// Web App (PWA) + Android (Google Play) + iOS (App Store, live) + macOS (coming soon).
// Used by the landing wizard (playOnly = store cards only) and Settings → Install App.
// `storeActions` (used on /download) shortens the store buttons and adds copy/share.
export function InstallOptionCards({ onWebInstallFallback, playOnly = false, storeActions = false, wizardMode = false }) {
  const { isInstalled, promptInstall } = useInstallPrompt();
  const current = getCurrentPlatform();
  // Every platform is always listed (owner 2026-11-03). Inside the Mac, iOS or
  // Android app this used to hide the store cards completely, so a Mac reader
  // saw only "Web App — Installed" and no way to reach the other platforms.
  // Now all cards show and the copy you are running carries a check mark.
  const showStores = true;
  // App Store Review (2.3.10): Apple builds must not show Google Play / Android.
  const hideAndroid = isAppleStoreApp();

  const handleWebInstall = async () => {
    try {
      const ok = await promptInstall();
      if (ok !== true) onWebInstallFallback?.();
    } catch {
      onWebInstallFallback?.();
    }
  };

  const androidCard = !hideAndroid && (
    <OptionCard
            id="android"
            storageScope={wizardMode ? 'setup' : undefined}
            title="Get on Android"
            icon={<PlayIcon className="w-4 h-4" />}
            defaultOpen={true}
            stretchOpen
            className="border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950"
          >
            <div className="font-sans text-xs text-emerald-800 dark:text-emerald-300 space-y-0.5">
              <InstalledHereBadge show={current === 'android'} />
              <p className="font-semibold">Now available on Android</p>
              <p>The full KJB with offline reading, straight from Google Play.</p>
            </div>
            <div className="w-full rounded-xl border border-emerald-200 dark:border-emerald-800/60 bg-white/70 dark:bg-emerald-950/40 px-3 py-2.5">
              <p className="font-sans text-xs font-semibold text-emerald-900 dark:text-emerald-200 mb-2">Features on Android</p>
              <ul className="space-y-1.5 font-sans text-xs text-emerald-800 dark:text-emerald-300 leading-relaxed list-disc pl-4 text-left">
                <li>All 66 books of the Pure Cambridge Edition, available offline.</li>
                <li>Read or listen to the Bible and search for verses by keyword or reference.</li>
                <li>Save and highlight verses to return to later.</li>
                <li>Adjust text size, typeface and reading layout, including accessibility fonts.</li>
                <li>Gospel, Resources and Bible export options.</li>
              </ul>
            </div>
            <div className="w-full flex-1 flex flex-col rounded-xl border border-emerald-200 dark:border-emerald-800/60 bg-white/70 dark:bg-emerald-950/40 px-3 py-2.5">
              <p className="font-sans text-xs font-semibold text-emerald-900 dark:text-emerald-200 mb-2">
                Look up verses from any app
              </p>
              <ul className="space-y-2 font-sans text-xs text-emerald-800 dark:text-emerald-300 leading-relaxed list-disc pl-4 text-left">
                <li>
                  Highlight any word, phrase or verse in another app and{' '}
                  <span className="notranslate" translate="no">KJB Reader</span> can appear right in the selection
                  menu to search for it.
                </li>
                <li>
                  On some phones this needs a one-time toggle: check your phone's{' '}
                  <strong>Settings → text selection menu / app actions</strong> (naming varies by manufacturer)
                  and enable <strong><span className="notranslate" translate="no">KJB Reader</span></strong>.
                </li>
                <li>
                  Don't see that option? It may already work automatically. Play Store version only.
                </li>
              </ul>
              <div className="kjb-android-spare">
                <div className="h-full flex flex-col justify-evenly text-left font-sans text-xs leading-relaxed text-emerald-800 dark:text-emerald-300">
                  <div className="kjb-android-tip border-t border-emerald-200 dark:border-emerald-800/60 pt-2">
                    <p className="font-semibold">Find a passage quickly</p>
                    <p>Try a reference such as John 3:16, or search for a word when you cannot remember where it appears.</p>
                  </div>
                  <div className="kjb-android-tip border-t border-emerald-200 dark:border-emerald-800/60 pt-2">
                    <p className="font-semibold">Keep verses close at hand</p>
                    <p>Save and highlight passages you want to revisit during personal study or church services.</p>
                  </div>
                  <div className="kjb-android-tip border-t border-emerald-200 dark:border-emerald-800/60 pt-2">
                    <p className="font-semibold">Read comfortably</p>
                    <p>Adjust the typeface, text size and reading layout to suit smaller phones or larger tablets.</p>
                  </div>
                  <div className="kjb-android-tip border-t border-emerald-200 dark:border-emerald-800/60 pt-2">
                    <p className="font-semibold">Take the Bible with you</p>
                    <p>Read all 66 books offline, whether travelling, studying or away from an internet connection.</p>
                  </div>
                </div>
              </div>
            </div>
            <StoreLinkRow
              href={PLAY_STORE_URL}
              fullLabel="Get it on Google Play"
              shortLabel="Google Play"
              icon={<ExternalLink className="w-4 h-4" />}
              buttonClass="bg-emerald-600 text-white hover:bg-emerald-700"
              actionClass="border-emerald-300 dark:border-emerald-700 bg-white/70 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50"
              shareText="KJB Reader on Google Play"
              compact={storeActions}
            />
          </OptionCard>
  );

  const appleRowsId = useId();
  const appleRowKey = `kjb-getapp-${wizardMode ? 'setup-' : ''}apple-active-row`;
  const [activeAppleRow, setActiveAppleRow] = useState(() => {
    try {
      const saved = localStorage.getItem(appleRowKey);
      if (saved !== null) return saved;
    } catch {}
    return wizardMode ? '' : 'ios';
  });
  const toggleAppleRow = (id) => {
    const next = activeAppleRow === id ? '' : id;
    setActiveAppleRow(next);
    try { localStorage.setItem(appleRowKey, next); } catch {}
  };

  const appleRows = [
    {
      id: 'ios',
      title: 'iPhone, iPad & Mac',
      Icon: AppleIcon,
      content: (
        <>
          <div className="font-sans text-xs text-sky-800 dark:text-sky-300 space-y-2 leading-relaxed">
              <InstalledHereBadge show={current === 'ios' || current === 'mac'} />
              <p className="font-semibold">Now available on iPhone, iPad &amp; Mac</p>
              <p>
                The full KJB with offline reading, straight from the App Store.
              </p>
              <p className="text-sky-700/80 dark:text-sky-300/80">
                The Mac version needs an Apple silicon Mac on macOS 12 or later.
              </p>
            </div>
            <div className="w-full rounded-xl border border-sky-200 dark:border-sky-800/60 bg-white/70 dark:bg-sky-950/40 px-3 py-2.5">
              <p className="font-sans text-xs font-semibold text-sky-900 dark:text-sky-200 mb-2">Features on iPhone, iPad &amp; Mac</p>
              <ul className="space-y-2.5 font-sans text-xs text-sky-800 dark:text-sky-300 leading-relaxed list-disc pl-4 text-left">
                <li>Read the full Pure Cambridge Edition offline, search by keyword or reference, and listen to the Bible.</li>
                <li>Save verses with highlights and customise fonts, text size and reading layout.</li>
                <li>Share, copy and print passages; export the Bible to PDF, Word, RTF or plain text.</li>
                <li>Access Gospel, Resources and Bible defence materials.</li>
              </ul>
            </div>
            <div className="w-full flex-1 flex flex-col rounded-xl border border-sky-200 dark:border-sky-800/60 bg-white/70 dark:bg-sky-950/40 px-3 py-2.5">
              <p className="font-sans text-xs font-semibold text-sky-900 dark:text-sky-200 mb-2">
                Look up verses from any app
              </p>
              <ul className="space-y-2 font-sans text-xs text-sky-800 dark:text-sky-300 leading-relaxed list-disc pl-4 text-left">
                <li>
                  Highlight a verse reference (like{' '}
                  <span className="notranslate" translate="no">Romans 3:25</span>) or any word in another app,
                  such as Notes, Safari or Messages.
                </li>
                <li>
                  In the selection menu tap <strong>Share…</strong>, then the{' '}
                  <strong><span className="notranslate" translate="no">KJB Reader</span></strong> icon, then{' '}
                  <strong>Look Up</strong>.
                </li>
                <li>
                  Don't see the <span className="notranslate" translate="no">KJB Reader</span> icon? Scroll the
                  row of apps to the end, tap <strong>More</strong>, and switch on{' '}
                  <strong><span className="notranslate" translate="no">KJB Reader</span></strong>.
                </li>
              </ul>
            </div>
        </>
      ),
    },
    ...(storeActions ? [
            {
              id: 'watch', title: 'Get on Apple Watch', Icon: Watch, device: 'Apple Watch',
              description: 'Read, search and listen to the King James Bible on your wrist.',
              features: [
                'All 66 books of the Pure Cambridge Edition, available offline.',
                'Book and chapter navigation, with a saved reading position.',
                'Read title pages, Psalm superscriptions, stanza headings and Pauline colophons.',
                'Bible search with testament and whole-word filters; tap a result to read the passage.',
                'Save verses with coloured highlights and return to them from Saved Verses.',
                'Listen from a selected verse using the watch’s built-in voice, with playback highlighting.',
                'Play, pause, change speed, navigate chapters or enable automatic chapter continuation.',
                'Adjust app size and typeface, access the reader’s More menu, Gospel and Resources.',
              ],
            },
            {
              id: 'vision', title: 'Get on Apple Vision Pro', Icon: Glasses, device: 'Apple Vision Pro',
              description: 'Read, search and listen to the King James Bible in visionOS.',
              features: [
                'All 66 books of the Pure Cambridge Edition, available offline.',
                'Native spatial reading interface with book and chapter navigation.',
                'Read Testament title pages, Psalm superscriptions, stanza headings and Pauline colophons.',
                'Bible search with a built-in keyboard, dedicated Search key, testament and whole-word filters.',
                'View-only search results, with matching passages available to open in the reader.',
                'Listen using the device’s built-in voice, with playback highlighting and automatic scrolling.',
                'Adjust playback speed and choose whether to continue automatically to the next chapter.',
                'Adjust app size and typefaces, preview reading settings, and access Gospel and Resources.',
              ],
            },
          ].map(({ id, Icon, device, description, features }) => ({
      id, title: device, Icon,
      content: (
        <>
          <div className="font-sans text-xs text-sky-800 dark:text-sky-300 space-y-2 leading-relaxed">
            <p className="font-semibold">Now available on {device}</p>
            <p>{description}</p>
          </div>
          <div className="w-full rounded-xl border border-sky-200 dark:border-sky-800/60 bg-white/70 dark:bg-sky-950/40 px-3 py-2.5">
            <p className="font-sans text-xs font-semibold text-sky-900 dark:text-sky-200 mb-2">Features on {device}</p>
            <ul className="space-y-2.5 font-sans text-xs text-sky-800 dark:text-sky-300 leading-relaxed list-disc pl-4 text-left">
              {features.map(feature => <li key={feature}>{feature}</li>)}
            </ul>
          </div>
        </>
      ),
    })) : []),
  ];

  const appleCard = (
    <OptionCard
      id="apple-platforms"
      storageScope={wizardMode ? 'setup' : undefined}
      title="Get on Apple"
      icon={<AppleIcon className="w-4 h-4" />}
      defaultOpen={true}
      stretchOpen
      className="border-sky-300 dark:border-sky-800 bg-sky-50 dark:bg-sky-950"
    >
      <div className="font-sans text-xs text-sky-800 dark:text-sky-300 space-y-0.5">
        <p className="font-semibold">Available on Apple devices</p>
        <p>Read the full Pure Cambridge Edition offline. Choose your device to see the features available in its version of KJB Reader.</p>
      </div>
      <div className="w-full rounded-xl border border-sky-200 dark:border-sky-800/60 bg-white/50 dark:bg-sky-950/40 divide-y divide-sky-200 dark:divide-sky-800/60 overflow-hidden">
        {appleRows.map(({ id, title, Icon, content }) => {
          const expanded = activeAppleRow === id;
          const panelId = `${appleRowsId}-${id}`;
          return (
            <div key={id}>
              <button
                type="button"
                aria-expanded={expanded}
                aria-controls={panelId}
                onClick={() => toggleAppleRow(id)}
                className="w-full min-h-12 flex items-center gap-2 px-3 py-2.5 text-left touch-manipulation hover:bg-sky-100/70 dark:hover:bg-sky-900/40 transition-colors"
              >
                <Icon className="w-4 h-4 shrink-0 text-sky-700 dark:text-sky-300" />
                <span className="flex-1 font-sans text-xs font-semibold text-foreground">{title}</span>
                <ChevronDown className={`w-4 h-4 shrink-0 text-muted-foreground transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`} />
              </button>
              <div id={panelId} hidden={!expanded}>
                {expanded && (
                  <div className="px-3 pt-3 pb-4 flex flex-col items-center text-center gap-4">
                    {content}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
      {!activeAppleRow && (
        <>
          <div className="w-full rounded-xl border border-sky-200 dark:border-sky-800/60 bg-white/70 dark:bg-sky-950/40 px-3 py-2.5">
            <p className="font-sans text-xs font-semibold text-sky-900 dark:text-sky-200 mb-2">Across Apple devices</p>
            <ul className="space-y-1.5 font-sans text-xs text-sky-800 dark:text-sky-300 leading-relaxed list-disc pl-4 text-left">
              <li>Offline access to all 66 books of the Pure Cambridge Edition.</li>
              <li>Book and chapter navigation, Bible search and listening.</li>
              <li>Adjustable typography for comfortable reading.</li>
              <li>Gospel and Resources in each native app.</li>
            </ul>
          </div>
          {storeActions && (
            <div className="w-full rounded-xl border border-sky-200 dark:border-sky-800/60 bg-white/70 dark:bg-sky-950/40 px-3 py-2.5">
              <p className="font-sans text-xs font-semibold text-sky-900 dark:text-sky-200 mb-2">Choose your Apple device</p>
              <ul className="space-y-2 font-sans text-xs text-sky-800 dark:text-sky-300 leading-relaxed list-disc pl-4 text-left">
                <li><strong>iPhone, iPad &amp; Mac:</strong> full reading and study tools, passage sharing, printing and Bible export.</li>
                <li><strong>Apple Watch:</strong> quick verse lookup, saved highlights and on-wrist listening.</li>
                <li><strong>Apple Vision Pro:</strong> spatial reading, a built-in search keyboard and adjustable listening controls.</li>
              </ul>
              <p className="mt-2 font-sans text-xs text-sky-800 dark:text-sky-300 leading-relaxed">Expand a device above for its full features. All three versions are available through the same App Store listing.</p>
            </div>
          )}
        </>
      )}
      <StoreLinkRow
        href={APP_STORE_URL}
        fullLabel="Download on the App Store"
        shortLabel="App Store"
        icon={<AppleIcon className="w-4 h-4" />}
        buttonClass="bg-black text-white hover:bg-neutral-800"
        actionClass="border-sky-300 dark:border-sky-700 bg-white/70 dark:bg-sky-950/40 text-sky-800 dark:text-sky-300 hover:bg-sky-100 dark:hover:bg-sky-900/50"
        shareText="KJB Reader on the App Store"
        compact={storeActions}
      />
    </OptionCard>
  );

  return (
    <div className="space-y-3">
      {/* Web App (PWA) */}
      {!playOnly && (
        <OptionCard
          id="web"
          title="Web App"
          icon={<Globe className="w-4 h-4 text-primary" />}
          defaultOpen={true}
          className="border-border bg-card"
        >
          {current === 'web' && isInstalled ? (
            <div className="flex items-center gap-1.5 font-sans text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="w-4 h-4" />
              Installed
            </div>
          ) : current === 'web' ? (
            <button
              onClick={handleWebInstall}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-primary text-primary-foreground font-sans text-sm font-medium hover:opacity-90 transition-opacity"
            >
              <Smartphone className="w-4 h-4" />
              Add to Home Screen
            </button>
          ) : (
            <p className="font-sans text-xs text-muted-foreground">
              Open <strong>kingjamesbiblereader.com</strong> in Chrome, Edge or Safari on a computer to install the
              web app as a separate desktop app.
            </p>
          )}
        </OptionCard>
      )}

      {showStores && (
        <div className={`grid items-start gap-3 ${hideAndroid ? '' : 'grid-cols-[repeat(auto-fit,minmax(min(100%,15rem),1fr))]'}`}>
          {androidCard}
          {appleCard}
        </div>
      )}
    </div>
  );
}

// Shared Apple App Store listing — used everywhere the App Store option appears.
export const APP_STORE_URL = 'https://apps.apple.com/us/app/kjb-reader/id6813352869';

export function AppleIcon({ className = '' }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
      <path d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701" />
    </svg>
  );
}

export function PlayIcon({ className = '' }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path fill="#34A853" d="M3.6 1.8 13.8 12 3.6 22.2c-.4-.2-.6-.6-.6-1.1V2.9c0-.5.2-.9.6-1.1Z" />
      <path fill="#FBBC04" d="m17.3 8.5-3.5 3.5 3.5 3.5 3.9-2.2c.8-.5.8-1.6 0-2.1l-3.9-2.7Z" />
      <path fill="#4285F4" d="M3.6 1.8c.3-.2.8-.2 1.2 0l12.5 6.7-3.5 3.5L3.6 1.8Z" />
      <path fill="#EA4335" d="M3.6 22.2 13.8 12l3.5 3.5-12.5 6.7c-.4.2-.9.2-1.2 0Z" />
    </svg>
  );
}