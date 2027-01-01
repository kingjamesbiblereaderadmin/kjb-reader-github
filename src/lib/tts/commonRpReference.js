// References are suggestions, never persisted decisions or automatic edits.
export function commonRpTarget(entry, key) {
  return entry?.targets?.[key] || entry?.ipa || '';
}
export function commonRpDraft(entry,key,hasSavedOrExplicit) {
  if(hasSavedOrExplicit || (entry?.protectedApproval && entry.kind!=='context_verified')) return '';
  return commonRpTarget(entry,key);
}
export function commonRpLabel(entry) {
  return ({direct_rp:'RP / UK reference',existing_uk_reference:'British reference',common_reference:'Common reference',derived:'Derived British IPA',context_verified:'Context reference',context:'Context check needed',retain_original:'Retain British original',absent:'Not in text'})[entry?.kind] || '';
}
