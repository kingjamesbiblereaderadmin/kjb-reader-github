import {clipUrl} from './offlineAudio';
import {lookupRecordedVerse} from './recordedVerseLookup';
import {createRecordingPreloader} from './auditRecordingPreload';

// Share current-clip lookups between the player and automatic IPA detector.
// A navigation abort does not cancel another consumer's pending lookup;
// the shared request itself has a finite deadline.
const saved=createRecordingPreloader(async ref=>{
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),12000);
  try{return await lookupRecordedVerse(ref,{buildUrl:clipUrl,signal:controller.signal});}
  finally{clearTimeout(timer);}
});
export const getSavedAuditRecording=saved.get;
export const invalidateSavedAuditRecording=saved.invalidate;
