import React, { useState, useEffect } from 'react';
import { ChevronUp } from 'lucide-react';
import { useSpeaking } from '@/lib/tts/speaking';

export default function ScrollToTop({ targetId }) {
  const [visible, setVisible] = useState(false);
  const [scrolling, setScrolling] = useState(false);
  const [footerHeight, setFooterHeight] = useState(80);
  // Out of the way while the chapter is being read aloud; back when paused.
  // 'loading' counts too, so it doesn't flash between verses.
  const reading = Boolean(useSpeaking()?.reading);

  useEffect(() => {
    const scroller = (targetId && document.getElementById(targetId)) || document.getElementById('kjb-scroll');
    const target = scroller || window;
    const getY = () => ((document.getElementById(targetId || 'kjb-scroll') || scroller)?.scrollTop ?? window.scrollY);
    // Hidden while the page is moving; it returns once scrolling has settled.
    let settleTimer = 0;
    const handleScroll = () => {
      setVisible(getY() > 300);
      setScrolling(true);
      window.clearTimeout(settleTimer);
      settleTimer = window.setTimeout(() => setScrolling(false), 900);
    };
    setVisible(getY() > 300);
    target.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('scroll', handleScroll, { passive: true, capture: true });

    // Calculate footer height based on nav mode
    const updateFooterHeight = () => {
      try {
        // Measure the real bottom nav (includes safe-area padding) so the
        // button always sits fully inside the reading area, above the footer.
        const nav = document.querySelector('[data-kjb-bottom-nav]');
        const navHeight = nav ? nav.getBoundingClientRect().height : 0;
        setFooterHeight(Math.round(navHeight) + 44);
      } catch {
        setFooterHeight(80);
      }
    };

    updateFooterHeight();
    window.addEventListener('storage', updateFooterHeight);
    
    // Also check periodically in case localStorage changes
    const interval = setInterval(() => {
      updateFooterHeight();
      setVisible(getY() > 300);
    }, 250);

    return () => {
      target.removeEventListener('scroll', handleScroll);
      window.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('storage', updateFooterHeight);
      clearInterval(interval);
      window.clearTimeout(settleTimer);
    };
  }, [targetId]);

  const scrollToTop = () => {
    const scroller = (targetId && document.getElementById(targetId)) || document.getElementById('kjb-scroll');
    if (scroller) scroller.scrollTo({ top: 0, behavior: 'smooth' });
    else window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (!visible || reading) return null;

  return (
    <button
      onClick={scrollToTop}
      className="fixed right-3 sm:right-5 lg:right-8 z-[55] p-1.5 rounded-full bg-sky-600 text-white shadow-lg hover:bg-sky-500 transition-all duration-300 opacity-80 hover:opacity-100 backdrop-blur-sm"
      aria-label="Scroll to top"
      style={{ bottom: `${footerHeight}px` }}
    >
      <ChevronUp className="w-3.5 h-3.5" />
    </button>
  );
}