import { useLayoutEffect, useState } from 'react';
import { createPortal } from 'react-dom';

// Move the same host between toolbar slots without remounting its audio player.
export default function PersistentReaderPlayer({ target, children }) {
  const [host] = useState(() => {
    const element = document.createElement('div');
    element.style.display = 'contents';
    return element;
  });
  useLayoutEffect(() => {
    target?.appendChild(host);
    return () => host.remove();
  }, [target, host]);
  return createPortal(children, host);
}