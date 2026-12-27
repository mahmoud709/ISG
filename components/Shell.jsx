import Link from 'next/link';
import Icon from './icons';
import SignOutButton from './SignOutButton';

import SidebarToggle from './SidebarToggle';
import BackButton from './BackButton';

import NotificationBell from './NotificationBell';
import SidebarFolderTree from './SidebarFolderTree';
import { initials } from '../lib/format';

const ADMIN_NAV = [
  { href: '/admin', label: 'Dashboard', icon: 'dashboard', key: 'dashboard' },
  { href: '/admin/users', label: 'Users', icon: 'users', key: 'users' },
  { href: '/admin/folders', label: 'Folders and permissions', icon: 'folder', key: 'folders' },
  { href: '/admin/requests', label: 'Access requests', icon: 'lock', key: 'requests' },
  { href: '/admin/files', label: 'All files', icon: 'files', key: 'files' },
  { href: '/admin/activity', label: 'Activity log', icon: 'activity', key: 'activity' },
  { href: '/admin/settings', label: 'Settings and identity', icon: 'settings', key: 'settings' },
  { href: '/account', label: 'My account', icon: 'user', key: 'account' },
  { href: '/admin/google', label: 'Connect Google Drive', icon: 'cloud', key: 'google' },
];

const EMPLOYEE_NAV = [
  { href: '/files', label: 'My files', icon: 'folder', key: 'files' },
  { href: '/files?view=recent', label: 'Recent files', icon: 'files', key: 'recent' },
  { href: '/activity', label: 'My activity', icon: 'activity', key: 'activity' },
  { href: '/account', label: 'My account', icon: 'user', key: 'account' },
];

export default async function Shell({ user, branding, active, title, subtitle, actions, children, sidebarFolders = [], folderId = null, directUpload = false, backHref }) {
  const nav = user.role === 'admin' ? ADMIN_NAV : EMPLOYEE_NAV;
  const logo = branding?.logo || '/logo-placeholder.svg';
  const accent = branding?.accent || '#c9a34d';
  const fallbackBackHref = backHref || (user.role === 'admin' ? '/admin' : '/files');
  const isLandingPage = user.role === 'admin' ? active === 'dashboard' : active === 'files';
  const showFallbackBack = Boolean(backHref) || !isLandingPage;

  return (
    <div className="shell" style={{ '--gold': accent, '--gold-2': accent }}>
      <aside id="workspace-sidebar" className="sidebar" style={{ background: `linear-gradient(180deg, #06172c, ${branding?.navy || '#0b2545'} 60%, #0e2c52)` }}>
        <div className="sidebar-logo">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={logo} alt={branding?.companyName || 'logo'} />
        </div>
        <div className="nav-label">{user.role === 'admin' ? 'Admin' : 'Workspace'}</div>
        {nav.map((item) => (
          <Link key={item.key} href={item.href} className={`nav-item ${active === item.key ? 'active' : ''}`}>
            <Icon name={item.icon} />
            <span>{item.label}</span>
          </Link>
        ))}
        {user.role !== 'admin' && sidebarFolders.length ? (
          <>
            <div className="nav-label employee-nav-label">Document library</div>
            <SidebarFolderTree folders={sidebarFolders} folderId={folderId} directUpload={directUpload} />
          </>
        ) : null}
        {user.role === 'admin' ? (
          <Link href="/files" className={`nav-item ${active === 'browse' ? 'active' : ''}`}>
            <Icon name="home" />
            <span>View as employee</span>
          </Link>
        ) : null}
        <div className="sidebar-foot">
          <div className="who">
            <div className="avatar">{initials(user.name || user.email)}</div>
            <div>
              <div className="name">{user.name || user.email}</div>
              <div className="role">{user.role === 'admin' ? 'Administrator' : user.jobTitle || 'employee'}</div>
            </div>
          </div>
          <SignOutButton />
        </div>
      </aside>
      <main className="main">
        <div className="mobile-shell-brand">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={logo} alt={branding?.companyName || 'logo'} />
        </div>
        <div className="topbar">
          <div className="topbar-title-group">
            <BackButton fallbackHref={fallbackBackHref} showFallback={showFallbackBack} />
            <div className="topbar-title-copy">
              <h1>{title}</h1>
              {subtitle ? <div className="sub">{subtitle}</div> : null}
            </div>
          </div>
          <div className="topbar-actions">
            <SidebarToggle />
            {actions}
            <NotificationBell unreadCount={0} initialItems={[]} />
          </div>
        </div>
        {children}
      </main>
    </div>
  );
}
