import React from 'react';
import { Check, AlertCircle, Loader2 } from 'lucide-react';

export default function ReaderPushNotice({feedback,onDismiss}){
  if(!feedback)return null;
  const pending=feedback.phase==='pending',success=feedback.phase==='success';
  const Icon=pending?Loader2:success?Check:AlertCircle;
  return <div className={'flex items-start gap-1.5 rounded-md px-2 py-1.5 text-xs '+(success?'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300':pending?'bg-muted text-muted-foreground':'bg-destructive/10 text-destructive')} role={feedback.phase==='error'?'alert':'status'} aria-live="polite">
    <Icon aria-hidden="true" className={'mt-0.5 h-3.5 w-3.5 shrink-0 '+(pending?'animate-spin':'')}/>
    <span className="flex-1">{feedback.message}</span>
    {!pending&&<button type="button" onClick={onDismiss} className="shrink-0 underline" aria-label="Dismiss reader publication status">Dismiss</button>}
  </div>;
}
