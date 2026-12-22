import React from 'react';
import { useBackToSite } from '@/hooks/useBackToSite';
import { Shield, ArrowLeft } from 'lucide-react';
import { isAppleStoreApp } from '@/lib/isAppleStoreApp';

// Owner 2026-12-22: the store review asked for a policy that clearly details data
// collection and use, and could not read this page at all because it is drawn by
// JavaScript. public/privacy.html carries the same policy as plain HTML at a URL
// that needs no JavaScript; keep the two in step when either changes.
const LAST_UPDATED = 'December 22nd, 2026';

function AIDisclaimer() {
  return (
    <div className="bg-amber-50 dark:bg-amber-900/15 border border-amber-200 dark:border-amber-900/40 rounded-2xl p-4 mb-6 flex items-start gap-3">
      <span className="text-lg shrink-0 leading-none mt-0.5">⚠️</span>
      <p className="font-sans text-xs text-amber-700 dark:text-amber-400 leading-relaxed">
        <strong className="font-semibold">AI-Generated Notice:</strong> This Privacy Policy was
        generated with the assistance of artificial intelligence (AI) and may contain errors or
        omissions. It is not a substitute for professional legal advice. If you have specific
        privacy or legal concerns, please consult a qualified professional.
      </p>
    </div>
  );
}

function Section({ title, children }) {
  return (
    <div className="bg-gradient-to-br from-card via-card to-accent/15 border border-accent/25 backdrop-blur-xl rounded-2xl p-6 sm:p-7 mb-5 shadow-lg shadow-black/[0.03]">
      <h2 className="font-serif text-xl sm:text-2xl font-semibold text-foreground mb-3">{title}</h2>
      <div className="font-sans text-sm text-foreground/85 leading-relaxed space-y-3">
        {children}
      </div>
    </div>
  );
}

export default function PrivacyPolicyPage() {
  const goBack = useBackToSite();
  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-accent/5 to-background">
    <div className="w-full max-w-3xl mx-auto px-5 sm:px-8 lg:px-12 py-10 pb-24">
      {/* Header */}
      <div className="text-center mb-10">
        <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-gradient-to-br from-slate-500 to-slate-700 shadow-lg shadow-slate-500/30 mb-4">
          <Shield className="w-7 h-7 text-white" />
        </div>
        <h1 className="font-serif text-4xl font-bold text-foreground mb-2">App User Policy</h1>
        <p className="font-sans text-sm text-muted-foreground">Last updated: {LAST_UPDATED}</p>
        <div className="mt-4 w-16 h-px bg-accent mx-auto" />
        </div>

        <div className="text-center mb-6">
        <button
        onClick={goBack}
        className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-transparent border border-border text-foreground font-sans text-sm font-medium hover:border-accent transition-all duration-200"
        >
        <ArrowLeft className="w-4 h-4" />
        Back
        </button>
        </div>

        <AIDisclaimer />

        <Section title="In Short">
        <ul className="list-disc pl-5 space-y-1">
          <li>KJB Reader needs no account, and the Bible reads fully without one.</li>
          <li>I do not sell, rent or share your personal information, and there is no advertising or behavioural tracking anywhere in the app.</li>
          <li>Your settings, saved verses and reading position are kept on your own device.</li>
          <li>Nothing is uploaded anywhere unless you choose to create an optional account.</li>
          <li>The browser extension reads the text of the page you are on, on your machine, only to find Bible references. That text is never sent anywhere.</li>
        </ul>
      </Section>

        <Section title="Overview">
        <p>
          KJB Reader is a free, public-domain King James Bible reading app. Your privacy
          matters to me. The App works entirely on your own device — no account is
          required, and no personal information is collected. All your data stays only on
          your device. I do not sell or share your personal information with third parties.
        </p>
      </Section>

      <Section title="Information I Collect">
        <p>
          No account is needed to use the App, and I do not ask for your name, location,
          contacts, device files, or any tracking identifiers. The App is fully functional
          without signing in. No Bible content or reading data is stored on my servers. The
          only personal information ever collected is your email address, and only if you
          choose to sign in with an optional account (see "Optional Sign-In" below).
        </p>
      </Section>

      <Section title="Data Stored On Your Device">
        <p>
          To make the app work offline and remember your preferences, the following are stored
          locally on your own device (using your browser's storage):
        </p>
        <ul className="space-y-2 list-disc pl-5">
          <li>Your settings (theme, fonts, text size, daily verse style).</li>
          <li>Saved verses and reading position.</li>
          <li>An offline copy of the Bible text, if you choose to download it.</li>
          <li>Extension preferences (API configuration) — stored locally via Chrome's storage API if you use the browser extension.</li>
        </ul>
        <p>
          All of this data stays only on your device. You can clear it at any time using the
          "Clear All Data", "Reset All Settings" or "Clear Cache" options in Settings, or by clearing your
          browser data.
        </p>
      </Section>

      <Section title="Optional Sign-In">
        <p>
          No account is needed to read, search, highlight, or save verses — everything works
          without signing in. An optional sign-in exists for administrative use (for example,
          managing content on my behalf). If you do sign in, your email address and
          authentication data are stored by the app's hosting platform (Base44) purely to
          authenticate you — they are not used for marketing or profiling. Signed-in users
          can delete their account and all associated data at any time from
          Settings &rarr; Delete Account.
        </p>
      </Section>

      <Section title="No Cloud Sync">
        <p>
          The core Bible-reading App does not sync your reading data to the cloud. No
          account is required, and nothing you do in the App is uploaded anywhere by default.
          Everything you do in the App — your saved verses, reading progress, settings, and
          preferences — exists only on the device you are using. (The optional Discord bot integration, described below, is
          a separate feature that stores minimal server configuration on my servers.)
        </p>
      </Section>

      <Section title="KJB Reader Discord Bot">
        <p>
          KJB Reader offers an optional Discord bot that server administrators can add to their
          own Discord servers for slash-command Bible lookups and scheduled daily verse delivery.
          This is a separate, opt-in feature from the core reading app described above.
        </p>
        <p>
          When a server administrator installs and configures the bot, I store the following
          minimal server configuration on my servers: the Discord server (guild) ID and name,
          the configured channel name, a Discord webhook URL (used only to post messages to that
          channel), an optional role ID (used only for the daily verse ping), the chosen delivery
          time and timezone, and whether delivery is active. I do not store who configured the
          bot beyond a generic internal label — no personal identifiers of the person running setup
          are stored.
        </p>
        <p>
          The bot does not use Discord's privileged intents and does not collect profile
          information about server members. On servers where the bot is added, it reads message
          text solely to detect Bible references typed in natural language (e.g. "John 3:16") in
          order to reply with the verse — it does not store, log, or retain message content beyond
          the moment needed to generate that reply, and does not use messages for any other
          purpose.
        </p>
        <p>
          This server configuration data is used solely to deliver the scheduled daily verse and
          to respond to bot commands and mentions. It is never sold or shared with third parties.
          Server administrators can disable delivery at any time using the /setup disable command,
          or remove the bot from their server entirely to stop all data use; removing the bot
          deletes the stored configuration for that server.
        </p>
        <p>
          To request removal of a specific server's stored configuration, contact me at{' '}
          <a href="mailto:kingjamesbiblereader@outlook.sg" className="text-primary hover:underline">
            kingjamesbiblereader@outlook.sg
          </a>{' '}
          with the server name.
        </p>
      </Section>

      <Section title="Internet Connection & Updates">
        <p>
          The app connects to the internet to download the Bible text and to automatically apply
          updates, typo corrections, and improvements. These requests deliver content to your
          device and are not used to track or profile you. Standard, non-identifying technical
          information (such as your IP address) may be processed by my hosting provider purely
          to deliver the app, as is normal for any website.
        </p>
      </Section>

      <Section title={isAppleStoreApp() ? 'Native Mobile App' : 'Native Mobile Apps (iOS & Android)'}>
        {isAppleStoreApp() ? (
          <p>
            The KJB Reader app available on the Apple App Store runs this same published
            web app inside a native wrapper. The native app does not add any additional
            data collection — every statement in this Privacy Policy applies equally to
            the mobile app. Apple processes standard installation and delivery
            information (such as your App Store account details) under its own privacy
            policy.
          </p>
        ) : (
          <p>
            The KJB Reader apps available on the Apple App Store and Google Play run this
            same published web app inside a native wrapper. The native apps do not add any
            additional data collection — every statement in this Privacy Policy applies
            equally to the mobile apps. Apple and Google process standard installation and
            delivery information (such as your App Store or Play Store account details) under
            their own privacy policies.
          </p>
        )}
      </Section>

      <Section title="Apple TV App">
        <p>
          The KJB Reader app for Apple TV is a separate native app, and this section applies
          to it. It does not collect, share or sell any personal information. No account is
          needed, and there is no advertising or tracking.
        </p>
        <p>
          The Bible text and fonts are included in the app, so you can read offline. Your
          preferences, such as font, text size, listening speed, last search and reading
          position, are stored on your Apple TV. Deleting the app removes them.
        </p>
        <p>
          Listen uses the speech voices provided by Apple TV. Web addresses shown in the app
          lead to websites with their own privacy practices. Apple handles download and App
          Store account information under its own privacy policy.
        </p>
      </Section>

      <Section title="Apple Watch App">
        <p>
          The KJB Reader app for Apple Watch is a separate native app, and this section applies
          to it. It does not collect, share or sell any personal information. No account is
          needed, and there is no advertising or tracking.
        </p>
        <p>
          The Bible text and fonts are included in the app, so you can read offline. Your
          preferences, such as font, text size, listening speed, last search and reading
          position, are stored on your Apple Watch. Deleting the app removes them.
        </p>
        <p>
          Listen uses the speech voices provided by Apple Watch. Web addresses shown in the app
          lead to websites with their own privacy practices. Apple handles download and App
          Store account information under its own privacy policy.
        </p>
      </Section>

      <Section title="Device Permissions">
        <p>
          The mobile apps do not request access to your camera, microphone, location,
          contacts, photos, or personal files. The only device capabilities used are:
        </p>
        <ul className="space-y-2 list-disc pl-5">
          <li>Network access — to load the app and Bible text and to apply updates (an offline copy can also be downloaded to your device).</li>
          <li>The system share sheet — opened only when you choose Share on a verse or passage; you control what is shared and with whom.</li>
          <li>Screen orientation — to support the Auto Rotate setting while reading.</li>
        </ul>
      </Section>

      <Section title="Cookies & Analytics">
        <p>
          The App does not use cookies to track you. I do not use advertising or third-party
          tracking cookies. Anonymous, aggregated usage statistics (such as the number of times
          a page is viewed) may be collected solely to help me improve the site. These statistics
          are not linked to you or your device and cannot be used to identify anyone personally.
        </p>
      </Section>

      <Section title="Browser Extension">
        <p>
          The KJB Reader Extension (KJB Reader - SidePanel) is a companion browser
          extension available on the Chrome Web Store that provides Bible search, reading, and
          verse lookup from a sidebar panel in your browser. The extension uses these permissions:
          activeTab (detects Bible verse references on web pages), contextMenus (right-click verse
          lookup), sidePanel (displays the reader in Chrome side panel), storage (stores
          preferences locally), and tabs (opens website links in new tabs). No page content is
          collected or transmitted. The extension does not collect personal information and does
          not require an account. It fetches Bible verse data as JSON from the KJB Reader API on
          base44.app. No user data is sent to the server.
        </p>
      </Section>

      <Section title="Third-Party Content & Licences">
        <p>
          The Bible text used is the King James Bible (Pure Cambridge Edition), which is in the
          public domain, and so is the Pure Cambridge Edition text used here. It is reproduced
          unaltered and may be quoted freely.
        </p>
        <p>
          In the United Kingdom the King James Bible is Crown copyright, printed under Letters
          Patent with Cambridge University Press as the King's Printer. This app reproduces the
          Pure Cambridge Edition text, which is freely available, and copies no Cambridge printed
          edition.
        </p>
        <p>
          The Listen voice recordings are pre-generated audio made once from the verse text with
          Microsoft Azure AI Speech, then stored and played back inside the app. The app does not send your reading,
          searches or any personal information to Azure.
        </p>
      </Section>

      <Section title="How Long Data Is Kept">
        <p>
          Data on your device stays until you clear it. If you create an account, your
          email address and saved verses are kept until you ask for them to be deleted,
          and are removed when you do. Search requests are not retained in a form that
          identifies you.
        </p>
      </Section>

      <Section title="Your Choices and Rights">
        <p>
          You can use KJB Reader entirely without an account. You can clear everything
          stored on your device at any time from the browser's site settings or by
          deleting the app. If you have an account, you can ask for a copy of what is
          stored, or ask for it to be corrected or deleted, by emailing the address
          below. I will act on the request and confirm when it is done, and you do not
          need to give a reason.
        </p>
      </Section>

      <Section title="Where Data Is Processed">
        <p>
          Data stored on your device stays in your country. If you create an account, its
          records are held by the hosting provider, which may store them in another
          country and is bound to protect them to the standard described here.
        </p>
      </Section>

      <Section title="Children's Privacy">
        <p>
          KJB Reader does not knowingly collect any personal information from anyone, including children.
          The app is safe for all ages.
        </p>
      </Section>

      <Section title="Changes to This Policy">
        <p>
          I may update this Privacy Policy from time to time. Any changes will appear on this page
          with a revised "Last updated" date.
        </p>
      </Section>

      <Section title="AI Disclaimer">
        <p>
          This app was built with the assistance of artificial intelligence (AI). While great
          care has been taken to ensure accuracy, AI-generated code and content may contain
          errors. The King James Bible text itself is sourced from the Pure Cambridge Edition
          and is not AI-generated. If you notice any issue, please contact me so I can correct it.
        </p>
      </Section>

      <Section title="Contact">
        <p>
          If you have any questions about this Privacy Policy, please contact me at{' '}
          <a href="mailto:kingjamesbiblereader@outlook.sg" className="text-primary hover:underline">
            kingjamesbiblereader@outlook.sg
          </a>.
        </p>
      </Section>

      <div className="text-center mt-8">
        <button
          onClick={goBack}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-transparent border border-border text-foreground font-sans text-sm font-medium hover:border-accent transition-all duration-200"
        >
          <ArrowLeft className="w-4 h-4" />
          Back
        </button>
      </div>
    </div>
    </div>
  );
}