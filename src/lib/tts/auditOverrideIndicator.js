// Saved audio metadata is authoritative. A trial correction is specifically
// identified as a trial; audit marks are not proof of historical Azure SSML.
export function auditOverrideIndicator(word,occurrence,decision,evidence,trialCorrections=[]){
  const trial=trialCorrections.find(c=>c.word===word&&c.occurrence===occurrence);
  const overrides=evidence?.overrides;
  const actual=evidence?.metadataAvailable?(overrides?.[word+'#'+occurrence]||overrides?.[word]):null;
  const audit=decision?.result==='fix'?decision.ipa:null;
  const reading=trial?.reading||actual||audit;
  if(typeof reading!=='string'||!reading)return null;
  const provenance=trial?'trial':actual?'recorded':'audit';
  const kind=reading==='original:'?'Original':reading.startsWith('direct:')?'Respell':'IPA';
  const value=kind==='Original'?'Original spelling':kind==='Respell'?reading.slice(7):reading;
  const description=(provenance==='trial'?'Tested in this trial':provenance==='recorded'?'Saved override in this exact recording':'Saved audit decision; recording override not confirmed')+': '+kind+' · '+value;
  return {kind,value,reading,provenance,description};
}
