import { useEffect, useState } from 'react';

// Dev-tools-only switch: shows the on-device PhoneticReader option in the
// reader's Listen bar. Off for everyone unless turned on in Dev Tools.
const KEY = 'kjb-devtool-phonetic-reader';
const EVENT = 'kjb-devtool-phonetic-reader-change';

export function isDevPhoneticReaderOn() {
  try {
    return localStorage.getItem(KEY) === 'true';
  } catch {
    return false;
  }
}

export function setDevPhoneticReader(on) {
  try {
    localStorage.setItem(KEY, on ? 'true' : 'false');
    window.dispatchEvent(new Event(EVENT));
  } catch {}
}

export function useDevPhoneticReader() {
  const [on, setOn] = useState(() => isDevPhoneticReaderOn());

  useEffect(() => {
    const sync = () => setOn(isDevPhoneticReaderOn());
    window.addEventListener(EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  return on;
}