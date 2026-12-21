'use client';

import { createPortal } from 'react-dom';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import Icon from './icons';
import FolderNameDialog from './FolderNameDialog';
import UploadBox from './UploadBox';
import { createWorkspaceFolder } from '../lib/folder-client';

export default function SidebarFolderTree({ folders = [], folderId = null, directUpload = false }) {
  const router = useRouter();
  const [contextMenu, setContextMenu] = useState(null);
  const [folderToCreateIn, setFolderToCreateIn] = useState(null);
  const [folderToUploadTo, setFolderToUploadTo] = useState(null);
  const [uploadActivity, setUploadActivity] = useState({ busy: false, hasQueuedItems: false });
  const menuRef = useRef(null);
  const uploadActive = uploadActivity.busy || uploadActivity.hasQueuedItems;
  const updateUploadActivity = useCallback((nextActivity) => {
    setUploadActivity((current) => (
      current.busy === nextActivity.busy && current.hasQueuedItems === nextActivity.hasQueuedItems
        ? current
        : nextActivity
    ));
  }, []);

  useEffect(() => {
    if (!contextMenu) return undefined;
    const close = () => setContextMenu(null);
    const onKeyDown = (event) => {
      if (event.key === 'Escape') close();
    };
    window.addEventListener('click', close);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('click', close);
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [contextMenu]);

  useEffect(() => {
    if (!contextMenu) return;
    const bounds = menuRef.current?.getBoundingClientRect();
    if (!bounds) return;

    const margin = 8;
    const gap = 10;
    let left = contextMenu.anchorX + gap;
    let top = contextMenu.anchorY + gap;
    if (left + bounds.width > window.innerWidth - margin) left = contextMenu.anchorX - bounds.width - gap;
    if (top + bounds.height > window.innerHeight - margin) top = contextMenu.anchorY - bounds.height - gap;
    left = Math.max(margin, Math.min(left, window.innerWidth - bounds.width - margin));
    top = Math.max(margin, Math.min(top, window.innerHeight - bounds.height - margin));

    setContextMenu((current) => {
      if (!current || current.anchorX !== contextMenu.anchorX || current.anchorY !== contextMenu.anchorY) return current;
      if (current.positioned && current.left === left && current.top === top) return current;
      return { ...current, left, top, positioned: true };
    });
  }, [contextMenu?.anchorX, contextMenu?.anchorY, contextMenu?.folder._id]);

  useEffect(() => {
    if (!folderToUploadTo) return undefined;
    const previousOverflow = document.body.style.overflow;
    const onKeyDown = (event) => {
      if (event.key === 'Escape' && !uploadActive) setFolderToUploadTo(null);
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [folderToUploadTo, uploadActive]);

  function openContextMenu(event, folder) {
    event.preventDefault();
    event.stopPropagation();
    setContextMenu({
      folder,
      anchorX: event.clientX,
      anchorY: event.clientY,
      left: event.clientX + 10,
      top: event.clientY + 10,
      positioned: false,
    });
  }

  async function createChildFolder(name) {
    const parentId = folderToCreateIn?._id;
    if (!parentId) throw new Error('Choose a folder before creating a subfolder.');
    await createWorkspaceFolder(name, parentId);
    router.refresh();
  }

  function openUpload(folder) {
    setContextMenu(null);
    setUploadActivity({ busy: false, hasQueuedItems: false });
    setFolderToUploadTo(folder);
  }

  return (
    <>
      {folders.map((folder) => (
        <Link
          key={folder._id}
          href={`/files?folder=${encodeURIComponent(folder._id)}`}
          className={`nav-item nav-folder ${folderId === folder._id ? 'active' : ''} ${folder.allowed ? '' : 'restricted'}`}
          style={{ paddingInlineStart: 15 + Math.min(folder.depth || 0, 3) * 12 }}
          title={folder.name}
          onContextMenu={(event) => openContextMenu(event, folder)}
        >
          <Icon name="folder" />
          <span className="nav-folder-name">{folder.name}</span>
          <span className="nav-folder-meta">
            {!folder.allowed ? <Icon name="lockSmall" className="nav-folder-lock" size={12} /> : null}
            {folder.count ? <span className="nav-folder-count">{folder.count}</span> : null}
          </span>
        </Link>
      ))}
      {contextMenu ? createPortal(
        <div
          ref={menuRef}
          className="employee-context-menu sidebar-folder-context-menu"
          style={{ left: contextMenu.left, top: contextMenu.top, visibility: contextMenu.positioned ? 'visible' : 'hidden' }}
          role="menu"
          onClick={(event) => event.stopPropagation()}
          onContextMenu={(event) => { event.preventDefault(); event.stopPropagation(); }}
        >
          <div className="employee-context-heading">{contextMenu.folder.name}</div>
          {contextMenu.folder.canManage ? (
            <button type="button" role="menuitem" onClick={() => { setContextMenu(null); setFolderToCreateIn(contextMenu.folder); }}>
              <Icon name="folder" size={15} /> Create folder inside
            </button>
          ) : null}
          {contextMenu.folder.canUpload ? (
            <button type="button" role="menuitem" onClick={() => openUpload(contextMenu.folder)}>
              <Icon name="download" size={15} /> Upload here
            </button>
          ) : null}
          {!contextMenu.folder.canManage && !contextMenu.folder.canUpload ? <p>You do not have permission to manage or upload to this folder.</p> : null}
        </div>,
        document.body,
      ) : null}
      {folderToCreateIn ? (
        <FolderNameDialog
          title={`Create folder in ${folderToCreateIn.name}`}
          description="The new folder will be created inside this folder."
          submitLabel="Create folder"
          onConfirm={createChildFolder}
          onClose={() => setFolderToCreateIn(null)}
        />
      ) : null}
      {folderToUploadTo ? createPortal(
        <div
          className="sidebar-upload-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !uploadActive) setFolderToUploadTo(null);
          }}
        >
          <section className="sidebar-upload-dialog" role="dialog" aria-modal="true" aria-labelledby="sidebar-upload-title">
            <div className="sidebar-upload-heading">
              <div>
                <h2 id="sidebar-upload-title">Upload to {folderToUploadTo.name}</h2>
                <p>Add files or folders to this location.</p>
              </div>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setFolderToUploadTo(null)} disabled={uploadActive}>Close</button>
            </div>
            {uploadActive ? <p className="sidebar-upload-hint">Finish the upload or clear the queue before closing.</p> : null}
            <UploadBox
              folderId={folderToUploadTo._id}
              directUpload={directUpload}
              compact
              onActivityChange={updateUploadActivity}
            />
          </section>
        </div>,
        document.body,
      ) : null}
    </>
  );
}
