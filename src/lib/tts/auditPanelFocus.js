// Explicit navigation focuses the requested panel without moving the viewport
// when the relevant controls are already visible. No automatic focus during
// IPA analysis or audio time updates.
export function focusAuditPanel(panel,kind){
  if(!panel)return;
  const target=panel.querySelector(kind==='play'?'.audit-header-actions':'.audit-verse-header')||panel;
  target.setAttribute('tabindex','-1');
  target.focus({preventScroll:true});
  const rect=target.getBoundingClientRect();
  const height=target.ownerDocument?.defaultView?.innerHeight||0;
  if(rect.top<0||rect.bottom>height)target.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
}
