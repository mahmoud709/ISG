'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';

function urlForAnchorIsDownload(anchor) {
  try { return new URL(anchor.href, window.location.href).pathname.startsWith('/api/files/') && new URL(anchor.href, window.location.href).pathname.endsWith('/download'); }
  catch { return false; }
}

function addSpinner(button) {
  if (!button || button.dataset.loading === 'true') return;
  button.dataset.loading = 'true';
  button.setAttribute('aria-busy', 'true');
  button.disabled = true;
  const spinner = document.createElement('span');
  spinner.className = 'button-spinner';
  spinner.setAttribute('aria-hidden', 'true');
  button.prepend(spinner);
}

export default function LoadingFeedback() {
  const pathname = usePathname();
  const [navigating, setNavigating] = useState(false);
  const showTimer = useRef(null);
  const fallbackTimer = useRef(null);

  useEffect(() => {
    window.clearTimeout(showTimer.current);
    window.clearTimeout(fallbackTimer.current);
    setNavigating(false);
  }, [pathname]);

  useEffect(() => {
    const onSubmit = (event) => {
      const form = event.target;
      if (!(form instanceof HTMLFormElement) || (form.method || 'get').toLowerCase() === 'get') return;
      const button = event.submitter || form.querySelector('button[type="submit"],button:not([type])');
      window.setTimeout(() => {
        if (event.defaultPrevented || !form.isConnected || !button || button.disabled) return;
        addSpinner(button);
        form.setAttribute('aria-busy', 'true');
      }, 0);
    };
    const onClick = (event) => {
      const anchor = event.target instanceof Element ? event.target.closest('a[href]') : null;
      if (!anchor || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      if (anchor.target || anchor.hasAttribute('download')) return;
      if (urlForAnchorIsDownload(anchor)) return;
      const url = new URL(anchor.href, window.location.href);
      if (url.origin !== window.location.origin || url.pathname === window.location.pathname) return;
      window.clearTimeout(showTimer.current);
      window.clearTimeout(fallbackTimer.current);
      showTimer.current = window.setTimeout(() => setNavigating(true), 180);
      fallbackTimer.current = window.setTimeout(() => setNavigating(false), 12000);
    };
    const onPageShow = () => {
      window.clearTimeout(showTimer.current);
      window.clearTimeout(fallbackTimer.current);
      setNavigating(false);
    };
    document.addEventListener('submit', onSubmit, true);
    document.addEventListener('click', onClick, true);
    window.addEventListener('pageshow', onPageShow);
    return () => {
      document.removeEventListener('submit', onSubmit, true);
      document.removeEventListener('click', onClick, true);
      window.removeEventListener('pageshow', onPageShow);
      window.clearTimeout(showTimer.current);
      window.clearTimeout(fallbackTimer.current);
    };
  }, []);

  return navigating ? <div className="route-progress" role="status" aria-label="Loading page"><span /></div> : null;
}