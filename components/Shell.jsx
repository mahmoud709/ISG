import Link from 'next/link';
import Icon from './icons';
import SignOutButton from './SignOutButton';
import SidebarToggle from './SidebarToggle';
import NotificationBell from './NotificationBell';
import { initials } from '../lib/format';
import { notificationSummary } from '../lib/repo';

const ADMIN_NAV = [
  { href: '/admin', label: 'Dashboard', icon: 'dashboard', key: 'dashboard' },
  { href: '/admin/users', label: 'Users', icon: 'users', key: 'users' },
  { href: '/admin/folders', label: 'Folders and permissions', icon: 'folder', key: 'folders' },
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

export default async function Shell({ user, branding, active, title, subtitle, actions, children, sidebarFolders = [], folderId = null }) {
  const nav = user.role === 'admin' ? ADMIN_NAV : EMPLOYEE_NAV;
  const logo = branding?.logo || '/logo-placeholder.svg';
  const notificationResult = await notificationSummary(user._id, 8).catch(() => ({ unread: 0, items: [] }));
  const unread = notificationResult.unread;
  const initialNotifications = notificationResult.items.map((item) => ({
    _id: item._id, title: item.title, body: item.body || '', link: item.link || null,
    type: item.type || 'info', read: Boolean(item.read),
    createdAt: item.createdAt ? new Date(item.createdAt).toISOString() : null,
  }));
  const accent = branding?.accent || '#c9a34d';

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
            {item.key === 'notifications' && unread ? <span className="nav-badge">{unread}</span> : null}
          </Link>
        ))}
        {user.role !== 'admin' && sidebarFolders.length ? (
          <>
            <div className="nav-label employee-nav-label">Document library</div>
            {sidebarFolders.map((folder) => (
              <Link
                key={folder._id}
                href={`/files?folder=${folder._id}`}
                className={`nav-item nav-folder ${folderId === folder._id ? 'active' : ''}`}
                style={{ paddingInlineStart: 15 + Math.min(folder.depth || 0, 3) * 12 }}
                title={folder.name}
              >
                <Icon name="folder" />
                <span>{folder.name}</span>
                {folder.count ? <span className="nav-folder-count">{folder.count}</span> : null}
              </Link>
            ))}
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
        <div className="topbar">
          <div>
            <h1>{title}</h1>
            {subtitle ? <div className="sub">{subtitle}</div> : null}
          </div>
          <div className="topbar-actions">
            <SidebarToggle />
            {actions}
            <NotificationBell unreadCount={unread} initialItems={initialNotifications} />
          </div>
        </div>
        {children}
      </main>
    </div>
  );
}
