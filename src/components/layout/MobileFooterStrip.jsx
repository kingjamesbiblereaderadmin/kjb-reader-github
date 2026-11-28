import React from 'react';

export default function MobileFooterStrip({ onOpen }) {
  return (
    <nav
      data-kjb-bottom-nav
      aria-label="Navigation collapsed"
      className="print:hidden sm:hidden fixed inset-x-0 bottom-0 z-50 h-[6px] border-t border-border/50 bg-card"
    >
      {/* The hit area overlays the page; it must not make the strip taller.
          It reaches above the home indicator without reserving a padded block. */}
      <button
        type="button"
        aria-label="Expand navigation"
        aria-expanded="false"
        onClick={(event) => { event.preventDefault(); event.stopPropagation(); onOpen(); }}
        className="absolute bottom-0 left-1/2 -translate-x-1/2 w-16 rounded-none bg-transparent cursor-pointer touch-manipulation focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"
        style={{ height: 'calc(44px + env(safe-area-inset-bottom, 0px))' }}
      >
        <span aria-hidden="true" className="absolute bottom-[2px] left-1/2 -translate-x-1/2 h-[2px] w-8 rounded-full bg-muted-foreground/60" />
      </button>
    </nav>
  );
}