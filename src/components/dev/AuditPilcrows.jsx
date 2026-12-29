import React from 'react';

// A paragraph marker is a non-word, so it never enters the timed or clickable
// spans. Use the reader's pilcrow styling and leave space around the symbol.
export default function AuditPilcrows({text}){
  return text.split('¶').map((part,i)=> <React.Fragment key={i}>{i>0&&<>{' '}<span className="pilcrow audit-pilcrow inline-flex align-top leading-tight" aria-hidden="true">¶</span>{' '}</>}{part}</React.Fragment>);
}
