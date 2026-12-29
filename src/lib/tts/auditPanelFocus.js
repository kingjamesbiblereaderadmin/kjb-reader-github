// Explicit navigation focuses the requested panel without moving the viewport
// when the relevant controls are already visible. No automatic focus during
// IPA analysis or audio time updates.
export function focusAuditPanel(panel,kind,word,occurrence){
  if(!panel)return;
  const editor=kind==='word'?[...panel.querySelectorAll('[data-review-occurrence]')].find(node=>node.getAttribute('data-review-occurrence')===word+'#'+occurrence):null;
  const target=editor||panel.querySelector(kind==='play'?'.audit-header-actions':'.audit-verse-header')||panel;
  target.setAttribute('tabindex','-1');
  target.focus({preventScroll:true});
  const rect=target.getBoundingClientRect();
  const view=target.ownerDocument?.defaultView;
  const pane=target.closest?.('.audit-review-pane');
  if(pane&&pane.scrollHeight>pane.clientHeight&&/auto|scroll/.test(view?.getComputedStyle?.(pane)?.overflowY||'')){
    const bounds=pane.getBoundingClientRect(),top=bounds.top+pane.clientTop,bottom=top+pane.clientHeight;
    // Focus only inside the right pane. A tall editor already spanning both
    // edges is visible; do not jump the outer page or left control panel.
    const delta=rect.top<top&&rect.bottom>bottom?0:rect.top<top?rect.top-top:rect.bottom>bottom?Math.min(rect.top-top,rect.bottom-bottom):0;
    if(delta)pane.scrollBy({top:delta,behavior:'instant'});
    return;
  }
  const height=view?.innerHeight||0;
  if(rect.top<0||rect.bottom>height)target.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
}

