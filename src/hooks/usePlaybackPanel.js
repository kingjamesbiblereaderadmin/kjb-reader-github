import { useCallback, useEffect, useRef } from 'react';

// Dismiss once when audio actually starts, not on a timer or every verse.
// Reopening the controls during playback leaves them available to the reader.
export default function usePlaybackPanel({ status, active, onHide }) {
  const pendingRef = useRef(true);
  useEffect(() => {
    if (!active) pendingRef.current = true;
  }, [active]);
  useEffect(() => {
    if (status !== 'playing' || !pendingRef.current) return;
    pendingRef.current = false;
    onHide();
  }, [status, onHide]);
  return useCallback(() => { pendingRef.current = true; }, []);
}