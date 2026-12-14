'use client';

import { useEffect, useState } from 'react';
import Icon from './icons';

const STORAGE_KEY = 'isg-sidebar-collapsed';

export default function SidebarToggle() {
  const [collapsed, setCollapsed] = useState(null);

  useEffect(() => {
    try {
      setCollapsed(window.localStorage.getItem(STORAGE_KEY) === '1');
    } catch {
      setCollapsed(false);
    }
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

  const isCollapsed = collapsed === true;
  const label = isCollapsed ? 'Open sidebar' : 'Close sidebar';

  return (
    <button
      type="button"
      className="btn btn-ghost sidebar-toggle"
      aria-label={label}
      aria-controls="workspace-sidebar"
      aria-expanded={!isCollapsed}
      title={label}
      onClick={() => setCollapsed((value) => !value)}
    >
      <Icon name={isCollapsed ? 'chevronRight' : 'chevronLeft'} size={17} />
    </button>
  );
}
