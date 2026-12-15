'use client';

import { useEffect, useState } from 'react';
import Icon from './icons';

const STORAGE_KEY = 'isg-sidebar-collapsed';

export default function SidebarToggle() {
  const [collapsed, setCollapsed] = useState(null);
  const [isMobile, setIsMobile] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    try {
      setCollapsed(window.localStorage.getItem(STORAGE_KEY) === '1');
    } catch {
      setCollapsed(false);
    }
  }, []);

  useEffect(() => {
    const media = window.matchMedia('(max-width: 760px)');
    const update = () => {
      setIsMobile(media.matches);
      if (!media.matches) setMobileOpen(false);
    };
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    if (collapsed === null) return;
    document.documentElement.classList.toggle('sidebar-collapsed', collapsed);
    try {
      window.localStorage.setItem(STORAGE_KEY, collapsed ? '1' : '0');
    } catch {
      // The toggle still works for this page when storage is unavailable.
    }
  }, [collapsed]);

  useEffect(() => {
    document.documentElement.classList.toggle('mobile-nav-open', isMobile && mobileOpen);
    if (!isMobile || !mobileOpen) return undefined;

    const closeOnNavigation = (event) => {
      if (event.target instanceof Element && event.target.closest('#workspace-sidebar .nav-item')) {
        setMobileOpen(false);
      }
    };
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setMobileOpen(false);
    };
    document.addEventListener('click', closeOnNavigation);
    window.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('click', closeOnNavigation);
      window.removeEventListener('keydown', closeOnEscape);
    };
  }, [isMobile, mobileOpen]);

  const isCollapsed = collapsed === true;
  const label = isMobile
    ? mobileOpen ? 'Close menu' : 'Open menu'
    : isCollapsed ? 'Open sidebar' : 'Close sidebar';

  return (
    <>
      {isMobile && mobileOpen ? (
        <button
          type="button"
          className="mobile-nav-backdrop"
          aria-label="Close menu"
          onClick={() => setMobileOpen(false)}
        />
      ) : null}
      <button
        type="button"
        className="btn btn-ghost sidebar-toggle"
        aria-label={label}
        aria-controls="workspace-sidebar"
        aria-expanded={isMobile ? mobileOpen : !isCollapsed}
        title={label}
        onClick={() => {
          if (isMobile) setMobileOpen((value) => !value);
          else setCollapsed((value) => !value);
        }}
      >
        <Icon
          name={isMobile ? mobileOpen ? 'close' : 'menu' : isCollapsed ? 'chevronRight' : 'chevronLeft'}
          size={17}
        />
      </button>
    </>
  );
}
