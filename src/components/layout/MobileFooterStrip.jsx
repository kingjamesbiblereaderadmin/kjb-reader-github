import React from 'react';

// The full iPhone inset (34px) left a tall empty band under the footer. Cap it:
// 20px still keeps the handle and buttons clear of the home-swipe area.
const GESTURE_INSET = 'min(env(safe-area-inset-bottom, 0px), 20px)';

// Collapsed, the dock is a thin strip and its tap handle reaches up over the
// page (a 44px touch target cannot fit in 12px). Expanded, the nav sits in
// normal flow so the dock takes its REAL height and the page above shrinks by
// that much — the open footer never covers the words or the book's page bar.
export default function MobileFooterStrip({ onOpen, expanded = false, children }) {
  return (
    <div
      data-kjb-footer-dock
      className="print:hidden sm:hidden relative shrink-0 z-50"
      style={{ height: expanded ? 'auto' : `calc(12px + ${GESTURE_INSET})` }}
    >
      <nav
        data-kjb-bottom-nav
        aria-label={expanded ? 'App navigation' : 'Navigation collapsed'}
        className={`${expanded ? 'relative' : 'absolute inset-x-0 bottom-0'} border-t border-border/50 bg-card`}
        style={{ height: expanded ? undefined : '100%', paddingBottom: GESTURE_INSET, paddingLeft: 'env(safe-area-inset-left, 0px)', paddingRight: 'env(safe-area-inset-right, 0px)' }}
      >
        {expanded ? children : (
          <button
            type="button"
            aria-label="Expand navigation"
            aria-expanded="false"
            onClick={(event) => { event.preventDefault(); event.stopPropagation(); onOpen(); }}
            className="absolute left-1/2 -translate-x-1/2 h-[44px] w-16 rounded-none bg-transparent cursor-pointer touch-manipulation focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"
            style={{ bottom: GESTURE_INSET }}
          >
            <span aria-hidden="true" className="absolute bottom-[5px] left-1/2 -translate-x-1/2 h-[3px] w-8 rounded-full bg-muted-foreground/60" />
          </button>
        )}
      </nav>
    </div>
  );
}