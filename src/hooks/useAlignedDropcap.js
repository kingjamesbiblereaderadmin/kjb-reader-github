import { useEffect, useLayoutEffect, useRef } from 'react';
import alignDropcaps from '@/lib/dropcapAlignment';

export default function useAlignedDropcap(enabled) {
  const ref = useRef(null);
  // The markup can be replaced by a saved colour or a selection. Reapply the
  // same geometry before paint, without changing any highlight surface.
  useLayoutEffect(() => { if (enabled) alignDropcaps(ref.current); });
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    const update = () => { if (alive) alignDropcaps(ref.current); };
    document.fonts?.ready.then(update);
    document.fonts?.addEventListener?.('loadingdone', update);
    return () => { alive = false; document.fonts?.removeEventListener?.('loadingdone', update); };
  }, [enabled]);
  return ref;
}