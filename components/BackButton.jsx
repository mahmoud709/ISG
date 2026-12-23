'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import Icon from './icons';

const ROUTE_STACK_KEY = 'workspace-route-stack';

export default function BackButton({ fallbackHref = '/files', showFallback = false }) {
  const router = useRouter();
  const pathname = usePathname();
  const [canGoBack, setCanGoBack] = useState(false);
  const routeStack = useRef([]);
  const browserBackPending = useRef(false);

  useEffect(() => {
    const markBrowserBack = () => { browserBackPending.current = true; };
    window.addEventListener('popstate', markBrowserBack);
    return () => window.removeEventListener('popstate', markBrowserBack);
  }, []);

  useEffect(() => {
    try {
      const saved = JSON.parse(window.sessionStorage.getItem(ROUTE_STACK_KEY) || '[]');
      routeStack.current = Array.isArray(saved) ? saved.filter((route) => typeof route === 'string') : [];
    } catch {
      routeStack.current = [];
    }

    if (routeStack.current.at(-1) !== pathname) {
      if (browserBackPending.current) {
        const previousIndex = routeStack.current.lastIndexOf(pathname);
        if (previousIndex >= 0) routeStack.current = routeStack.current.slice(0, previousIndex + 1);
        else routeStack.current.push(pathname);
      } else {
        routeStack.current.push(pathname);
      }
    }
    browserBackPending.current = false;
    routeStack.current = routeStack.current.slice(-30);
    window.sessionStorage.setItem(ROUTE_STACK_KEY, JSON.stringify(routeStack.current));
    setCanGoBack(routeStack.current.length > 1);
  }, [pathname]);

  const goBack = useCallback(() => {
    if (canGoBack) router.back();
    else router.push(fallbackHref);
  }, [canGoBack, fallbackHref, router]);

  if (!canGoBack && !showFallback) return null;

  return (
    <button type="button" className="workspace-back btn btn-ghost btn-sm" onClick={goBack}>
      <Icon name="chevronLeft" size={16} /> Back
    </button>
  );
}
