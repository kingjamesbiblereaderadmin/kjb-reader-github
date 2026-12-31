import React from 'react';

// Separate dictionary/override references from uncertain acoustic estimates.
export default function AuditIpaWord({reading,children}){
  return <span className="inline-flex flex-col align-top items-start leading-tight gap-0.5 mb-1">
    {reading?.override?<span className={'audit-override-word audit-override-'+reading.override.provenance} title={reading.override.description}>{children}</span>:children}
    <span className="inline-flex flex-wrap items-baseline gap-x-1 font-sans text-[11px] leading-tight">
      {reading?.acoustic&&reading.uncertain&&reading.referenceIpa&&<span className="text-muted-foreground" title={reading.referenceSource||'IPA reference'}>/{reading.referenceIpa}/</span>}
      <span className={reading?.acoustic?(reading.uncertain?'text-amber-700 dark:text-amber-300':'text-teal-700 dark:text-teal-300'):'text-muted-foreground'} title={reading?.source||'IPA reference unavailable'} aria-label={(reading?.ipa?reading.ipa+' · ':'')+(reading?.source||'IPA reference unavailable')}>{reading?.ipa?(reading.acoustic?'['+reading.ipa+']'+(reading.uncertain?'?':''):'/'+reading.ipa+'/'):'—'}</span>
    </span>
    {reading?.override&&<span className={"audit-override-tag audit-override-"+reading.override.provenance} title={reading.override.description} aria-label={reading.override.description}>{reading.override.provenance==='recorded'?reading.override.kind+' saved':reading.override.provenance==='trial'?reading.override.kind+' trial':reading.override.kind+' audit'}</span>}
    {reading?.reviewLater&&<span className="audit-override-tag audit-review-later-tag" title="This word occurrence is marked for later review">Review later</span>}
  </span>;
}
