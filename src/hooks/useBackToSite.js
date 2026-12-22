import { useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

/**
 * Owner 2026-12-22: the pages that stand on their own - /discord, /download,
 * /extension, /contact, the policies - hide the main UI and offer one Back
 * button. A visitor who arrives from Discord, a search result or a shared link
 * has nothing of the site behind them, so the browser's own Back leaves for the
 * blank tab they came from. This goes back through the app when there is an
 * in-app page behind, and to a named page of the site when there is not.
 *
 * React Router's history index is the test, not window.history.length: the
 * length counts other documents and preview frames, which is what made Back
 * leave the site after a link from outside.
 */
export function useBackToSite(fallback = '/') {
  const navigate = useNavigate();
  const location = useLocation();

  return useCallback(() => {
    const idx = window.history.state?.idx;
    const hasInAppPage = typeof idx === 'number' ? idx > 0 : location.key !== 'default';
    if (hasInAppPage) navigate(-1);
    else navigate(fallback, { replace: true });
  }, [navigate, location.key, fallback]);
}

export default useBackToSite;
