import React from 'react';

export default function MobileFooterStrip({ onOpen }) {
  return (
    <nav
      data-kjb-bottom-nav
      aria-label="Navigation collapsed"
      className="print:hidden sm:hidden fixed inset-x-0 bottom-0 z-50 border-t border-border/50 bg-card"
      style={{ height: 'calc(12px + env(safe-area-inset-bottom, 0px))' }}
    >
      {/* A visible handle above the system gesture band. Only its centre hit
          target extends upward; no extra blank footer height is reserved. */}
      <button
        type="button"
        aria-label="Expand navigation"
        aria-expanded="false"
        onClick={(event) => { event.preventDefault(); event.stopPropagation(); onOpen(); }}
        className="absolute left-1/2 -translate-x-1/2 h-[44px] w-16 rounded-none bg-transparent cursor-pointer touch-manipulation focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"
        style={{ bottom: 'env(safe-area-inset-bottom, 0px)' }}
      >
        <span aria-hidden="true" className="absolute bottom-[5px] left-1/2 -translate-x-1/2 h-[3px] w-8 rounded-full bg-muted-foreground/60" />
      </button>
    </nav>
  );
}