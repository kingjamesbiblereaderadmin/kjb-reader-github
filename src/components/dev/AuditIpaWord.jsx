import React from 'react';

// The lower line is an instruction/reference, not an acoustic transcription.
export default function AuditIpaWord({reading,children}){
  return <span className="inline-flex flex-col align-top items-start leading-tight">
    {children}
    <span className="font-sans text-[10px] leading-tight text-muted-foreground" title={reading?.source||'IPA reference unavailable'} aria-label={(reading?.ipa?reading.ipa+' · ':'')+(reading?.source||'IPA reference unavailable')}>{reading?.ipa?(reading.acoustic?'['+reading.ipa+']':'/'+reading.ipa+'/'):'—'}</span>
  </span>;
}
