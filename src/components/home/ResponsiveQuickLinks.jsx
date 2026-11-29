import React, { useLayoutEffect, useRef, useState } from 'react';
import QuickLinkCard from '@/components/home/QuickLinkCard';

export default function ResponsiveQuickLinks({ links, readTo }) {
  const containerRef = useRef(null);
  const scaleRef = useRef(null);
  const [columns, setColumns] = useState(1);

  useLayoutEffect(() => {
    const container = containerRef.current;
    const scale = scaleRef.current;
    const update = () => {
      // Measure the available space AND app zoom, not viewport breakpoints.
      const rem = scale.getBoundingClientRect().height;
      const gap = parseFloat(getComputedStyle(container).columnGap) || 0;
      const minimumCardWidth = 22 * rem;
      setColumns(Math.max(1, Math.min(3, Math.floor((container.clientWidth + gap) / (minimumCardWidth + gap)))));
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(container);
    observer.observe(scale);
    return () => observer.disconnect();
  }, []);

  // Give spare cards their own rows from the top, leaving complete rows below.
  const fullWidthCount = columns === 1 ? links.length : links.length % columns;

  return (
    <div ref={containerRef} className="print:hidden relative grid min-w-0 gap-3 sm:gap-4 mb-6 mt-2" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
      <span ref={scaleRef} aria-hidden="true" className="absolute invisible pointer-events-none h-4 w-0" />
      {links.map((link, index) => (
        <QuickLinkCard
          key={link.path}
          to={link.path === '/read' ? readTo : link.path}
          icon={link.icon}
          label={link.label}
          desc={link.desc}
          iconGradient={link.iconGradient}
          className={index < fullWidthCount ? 'col-span-full w-full min-w-0' : 'w-full min-w-0'}
        />
      ))}
    </div>
  );
}