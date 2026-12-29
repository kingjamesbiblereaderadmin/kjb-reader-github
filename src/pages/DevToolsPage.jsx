import React, { useLayoutEffect, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useAuth } from '@/lib/AuthContext';
import { Wrench, BookOpen, Smartphone, LogOut, Loader2, Puzzle, Volume2, Radio } from 'lucide-react';
import BibleTextEditor from '@/components/dev/BibleTextEditor';
import ManifestEditor from '@/components/dev/ManifestEditor';
import ExtensionLinksEditor from '@/components/dev/ExtensionLinksEditor';
import ExtensionImagesEditor from '@/components/dev/ExtensionImagesEditor';
import DevToolErrorBoundary from '@/components/dev/DevToolErrorBoundary';
import DevToolsSignIn from '@/components/dev/DevToolsSignIn';
import RecordedVerseTester from '@/components/dev/RecordedVerseTester';
import BibleNamePronunciationTester from '@/components/dev/BibleNamePronunciationTester';
import ExternalAudioWorker from '@/components/dev/ExternalAudioWorker';

// NOTE: The page is protected by admin authentication (base44.auth.me() +
// role === 'admin'). Backend saves also require a real admin session.
const TABS = [
  { id: 'text', label: 'Edit Bible Text', icon: BookOpen },
  { id: 'manifest', label: 'Manifest & Icons', icon: Smartphone },
  { id: 'links', label: 'Extension Links', icon: Puzzle },
  { id: 'images', label: 'Extension Images', icon: Puzzle },
  { id: 'recorded-verses', label: 'Recorded Verse Tester', icon: Volume2 },
  { id: 'word-audit', label: 'Word Audit', icon: Volume2 },
  { id: 'audio-worker', label: 'External Audio Worker', icon: Radio },
];

export default function DevToolsPage() {
  const [tab, setTab] = useState('text');
  const [recorderOn, setRecorderOn] = useState(() => {
    try { return localStorage.getItem('kjb-debug-recorder') === 'true'; } catch { return false; }
  });
  const { user, isLoadingAuth } = useAuth();
  const [auditCanvasWidth,setAuditCanvasWidth]=useState(null);
  const auditDesktop=tab==='word-audit'&&auditCanvasWidth!==null;

  // Capture the desktop canvas once per visit, rather than following
  // window.innerWidth as browser zoom changes its CSS-pixel dimensions.
  // A zoom-in can scroll horizontally; a zoom-out simply shrinks the canvas.
  useLayoutEffect(()=>{
    if(tab!=='word-audit'||user?.role!=='admin'||auditCanvasWidth!==null)return;
    const main=document.getElementById('kjb-scroll');
    const width=main?main.clientWidth:window.innerWidth;
    if(window.matchMedia('(any-pointer: fine) and (any-hover: hover)').matches&&width>=980){
      setAuditCanvasWidth(Math.min(1800,width));
    }
  },[tab,user?.role,auditCanvasWidth]);
  useLayoutEffect(()=>{
    if(!auditDesktop)return;
    const main=document.getElementById('kjb-scroll');
    if(main)main.scrollTop=0;
  },[auditDesktop]);

  // Checking auth session.
  if (isLoadingAuth) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-primary/70" />
      </div>
    );
  }

  // Not signed in (or not an admin) → show the inline sign-in form.
  if (!user || user.role !== 'admin') {
    return <DevToolsSignIn />;
  }

  const handleLogout = () => {
    base44.auth.logout('/dev-tools');
  };

  return (
    <div className={"w-full mx-auto px-4 sm:px-8 py-8 pb-24 "+(tab==='word-audit'?'dev-tools-audit-page max-w-[1800px]':'max-w-4xl')} data-audit-desktop={auditDesktop?'true':undefined} style={auditDesktop?{'--audit-canvas-width':auditCanvasWidth+'px'}:undefined}>
      <div className="dev-tools-top">
      <div className="flex items-center justify-between mb-1 gap-4">
        <div className="flex items-center gap-2">
          <Wrench className="w-5 h-5 text-primary" />
          <h1 className="font-serif text-2xl font-bold text-foreground">Dev Tools</h1>
        </div>
        <button
          onClick={handleLogout}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-secondary text-foreground hover:bg-accent/20 text-xs font-medium transition-colors"
        >
          <LogOut className="w-3.5 h-3.5" />
          Sign out
        </button>
      </div>
      <p className="font-sans text-xs text-muted-foreground mb-6">
        Signed in as {user.email || user.full_name || 'admin'} · Private admin utilities.
      </p>

      <div className="flex items-center justify-between gap-4 mb-6 p-3 rounded-xl bg-secondary/60 border border-border">
        <div>
          <p className="font-sans text-sm font-medium text-foreground">Debug Recorder</p>
          <p className="font-sans text-xs text-muted-foreground">
            Shows a floating Rec button in the app. Start it, reproduce the issue, stop it, then copy or download the log to send for analysis.
          </p>
        </div>
        <button
          onClick={() => {
            try {
              const next = localStorage.getItem('kjb-debug-recorder') !== 'true';
              localStorage.setItem('kjb-debug-recorder', String(next));
              window.dispatchEvent(new Event('kjb-debug-recorder-change'));
              setRecorderOn(next);
            } catch {}
          }}
          className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors ${
            recorderOn ? 'bg-primary text-primary-foreground' : 'bg-secondary text-foreground hover:bg-accent/20'
          }`}
        >
          {recorderOn ? 'On' : 'Off'}
        </button>
      </div>

      <div className="flex flex-wrap gap-2 mb-6">
        {TABS.map(t => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button key={t.id} onClick={() => setTab(t.id)}
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-sm font-medium transition-colors ${
                active ? 'bg-primary text-primary-foreground' : 'bg-secondary text-foreground hover:bg-accent/20'
              }`}>
              <Icon className="w-4 h-4" /> {t.label}
            </button>
          );
        })}
      </div>

      </div>
      <DevToolErrorBoundary resetKey={tab}>
        {tab === 'text' && <BibleTextEditor />}
        {tab === 'manifest' && <ManifestEditor />}
        {tab === 'links' && <ExtensionLinksEditor />}
        {tab === 'images' && <ExtensionImagesEditor />}
        {tab === 'recorded-verses' && <RecordedVerseTester />}
        {tab === 'word-audit' && <div className="dev-tools-audit-content"><BibleNamePronunciationTester /></div>}
        {tab === 'audio-worker' && <ExternalAudioWorker />}
      </DevToolErrorBoundary>
    </div>
  );
}

