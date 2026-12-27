'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Icon from './icons';
import RenameFolderButton from './RenameFolderButton';
import FolderNameDialog from './FolderNameDialog';
import { createWorkspaceFolder } from '../lib/folder-client';
import { fileKind, formatBytes, formatDate, timeAgo, ACTION_LABEL } from '../lib/format';

const CLIPBOARD_KEY = 'isg-workspace-clipboard';

function fileType(name = '') {
  const extension = name.split('.').pop().toLowerCase();
  if (extension === 'pdf') return 'PDF';
  if (['doc', 'docx', 'odt', 'rtf'].includes(extension)) return 'Word';
  if (['xls', 'xlsx', 'csv'].includes(extension)) return 'Excel';
  if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg'].includes(extension)) return 'Images';
  return 'Other';
}

function exportCsv(rows) {
  const quote = (value) => `"${String(value ?? '').replaceAll('"', '""')}"`;
  const content = [
    ['Name', 'Type', 'Modified', 'Modified by', 'Size', 'Folder'],
    ...rows.map((row) => [row.name, fileType(row.name), row.updatedAt || row.createdAt, row.updatedByName || row.uploadedByName || '', row.size || 0, row.folderName || '']),
  ].map((line) => line.map(quote).join(',')).join('\r\n');
  const blob = new Blob([`\ufeff${content}`], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = 'workspace-files.csv';
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function EmployeeFileTable({
  files = [], folders = [], lastActs = {}, folderId = null, isRecent = false,
  canManageFolder = false, canUploadFolder = false, canDownloadFolder = false,
}) {
  const router = useRouter();
  const [filter, setFilter] = useState('All types');
  const [details, setDetails] = useState(true);
  const [clipboard, setClipboard] = useState(null);
  const [contextMenu, setContextMenu] = useState(null);
  const contextMenuRef = useRef(null);
  const [folderDialogOpen, setFolderDialogOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [zipBusy, setZipBusy] = useState(false);
  const filteredFiles = useMemo(() => filter === 'All types' ? files : files.filter((file) => fileType(file.name) === filter), [files, filter]);

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(CLIPBOARD_KEY);
      if (saved) setClipboard(JSON.parse(saved));
    } catch { setClipboard(null); }
  }, []);

  useEffect(() => {
    if (!contextMenu) return undefined;
    const close = () => setContextMenu(null);
    const keydown = (event) => { if (event.key === 'Escape') close(); };
    window.addEventListener('click', close);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    window.addEventListener('keydown', keydown);
    return () => {
      window.removeEventListener('click', close);
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
      window.removeEventListener('keydown', keydown);
    };
  }, [contextMenu]);

  useEffect(() => {
    if (!contextMenu) return;
    const bounds = contextMenuRef.current?.getBoundingClientRect();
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
  }, [contextMenu?.anchorX, contextMenu?.anchorY, contextMenu?.item?.id]);

  function showContext(event, item = null) {
    event.preventDefault();
    event.stopPropagation();
    setMessage('');
    setContextMenu({
      anchorX: event.clientX,
      anchorY: event.clientY,
      left: event.clientX + 10,
      top: event.clientY + 10,
      positioned: false,
      item,
    });
  }

  async function downloadFolderZip(targetFolderId) {
    if (!targetFolderId || zipBusy) return;
    setZipBusy(true);
    setMessage('Checking folder size?');
    const url = `/api/folders/${encodeURIComponent(targetFolderId)}/download`;
    try {
      const response = await fetch(`${url}?preflight=1`, { headers: { Accept: 'application/json' } });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        const messages = {
          ZIP_LIMIT_EXCEEDED: 'This folder is too large for one ZIP download. Download a smaller subfolder or individual files.',
          NO_PERMISSION: 'You do not have permission to download this folder.',
          FOLDER_CONTAINS_FILES_WITHOUT_DOWNLOAD_ACCESS: 'This folder contains files you cannot download.',
          FOLDER_NOT_FOUND: 'This folder no longer exists.',
        };
        throw new Error(messages[result.error] || result.message || 'Could not prepare this folder download.');
      }
      window.location.assign(url);
      setMessage('Folder ZIP download started.');
    } catch (error) {
      setMessage(String(error.message || 'Could not prepare this folder download.'));
    } finally {
      setZipBusy(false);
    }
  }

  function setClipboardItem(action, item) {
    const next = { action, kind: item.kind, id: item.id, name: item.name };
    setClipboard(next);
    try { sessionStorage.setItem(CLIPBOARD_KEY, JSON.stringify(next)); } catch {}
    setMessage(action === 'cut' ? `Ready to move: ${item.name}` : `Copied: ${item.name}`);
    setContextMenu(null);
  }

  async function paste(destinationFolderId) {
    if (!clipboard || !destinationFolderId || busy) return;
    setBusy(true);
    setMessage('');
    try {
      const response = await fetch('/api/workspace/clipboard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ action: clipboard.action, kind: clipboard.kind, id: clipboard.id, destinationFolderId }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        const messages = { NO_PERMISSION: 'You do not have permission to do that here.', DESTINATION_NOT_FOUND: 'The destination folder no longer exists.', FILE_NOT_FOUND: 'The source file no longer exists.', FOLDER_NOT_FOUND: 'The source folder no longer exists.', CANNOT_MOVE_FOLDER_INSIDE_ITSELF: 'A folder cannot be moved into itself or one of its subfolders.', ALREADY_IN_THIS_FOLDER: 'This file is already in that folder.' };
        throw new Error(messages[result.error] || result.error || 'Could not paste this item');
      }
      const completed = clipboard;
      if (completed.action === 'cut') {
        setClipboard(null);
        try { sessionStorage.removeItem(CLIPBOARD_KEY); } catch {}
      }
      setMessage(`${completed.action === 'cut' ? 'Moved' : 'Copied'}: ${completed.name}`);
      setContextMenu(null);
      router.refresh();
    } catch (error) {
      setMessage(String(error.message || 'Clipboard action failed'));
    } finally {
      setBusy(false);
    }
  }

  async function createNewFolder(name) {
    const newFolder = await createWorkspaceFolder(name, folderId);
    setMessage(`Folder created: ${newFolder.name}`);
    setContextMenu(null);
    router.refresh();
  }

  function chooseUpload() {
    setContextMenu(null);
    window.dispatchEvent(new CustomEvent('isg:choose-upload'));
  }

  function openFolder(folderIdToOpen) {
    router.push(`/files?folder=${encodeURIComponent(folderIdToOpen)}`);
  }

  function folderMenuItem(folder) {
    return { id: folder._id, name: folder.name, kind: 'folder', canManage: folder.canManage, canCopy: folder.canManage, canCut: folder.canManage, canPaste: clipboard?.kind === 'file' ? folder.canUpload : folder.canManage };
  }

  function fileMenuItem(file) {
    return { id: file._id, name: file.name, kind: 'file', canCopy: file.canDownload, canCut: file.canEdit, canPaste: file.canUploadParent, parentId: file.folderId };
  }

  const menuItem = contextMenu?.item;

  return (
    <section className="employee-table-card" onContextMenu={(event) => showContext(event)}>
      <div className="employee-table-toolbar">
        <div className="employee-table-title">
          <span className="employee-folder-icon"><Icon name="folder" size={17} /></span>
          <div>
            <strong>{isRecent ? 'Recent files' : folderId ? 'Folder contents' : 'Document library'}</strong>
            <span>{folders.length + filteredFiles.length} items shown</span>
          </div>
        </div>
        <div className="employee-table-actions">
          <label className="employee-filter">
            <Icon name="activity" size={14} />
            <select aria-label="Filter files by type" value={filter} onChange={(event) => setFilter(event.target.value)}>
              {['All types', 'PDF', 'Word', 'Excel', 'Images', 'Other'].map((type) => <option key={type}>{type}</option>)}
            </select>
          </label>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => exportCsv(filteredFiles)} disabled={!filteredFiles.length}>
            <Icon name="download" size={14} /> Export CSV
          </button>
          <button type="button" className={`btn btn-ghost btn-sm ${details ? 'selected' : ''}`} onClick={() => setDetails((value) => !value)} aria-pressed={details}>
            <Icon name="files" size={14} /> {details ? 'Details on' : 'Details off'}
          </button>
          {folderId && !isRecent && canDownloadFolder ? (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => downloadFolderZip(folderId)} disabled={zipBusy} title="Download this folder as ZIP">
              <Icon name="download" size={14} /> {zipBusy ? 'Preparing ZIP?' : 'Download ZIP'}
            </button>
          ) : null}
          {clipboard && folderId ? <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => paste(folderId)}>{busy ? <span className="button-spinner" /> : 'Paste here'}</button> : null}
        </div>
      </div>

      {message ? <div className={`employee-context-status ${/failed|could not|permission|not found/i.test(message) ? 'error' : ''}`} role="status">{message}</div> : null}
      {clipboard ? <div className="employee-clipboard-note"><Icon name={clipboard.action === 'cut' ? 'files' : 'check'} size={14} /> {clipboard.action === 'cut' ? 'Cut' : 'Copied'}: <strong>{clipboard.name}</strong> <button type="button" onClick={() => { setClipboard(null); sessionStorage.removeItem(CLIPBOARD_KEY); }}>Clear</button></div> : null}

      <div className="employee-table-scroll">
        <table className="employee-file-table">
          <thead><tr><th>Name</th><th>Modified</th><th>Modified by</th><th>File size</th><th>Sharing</th><th>Actions</th></tr></thead>
          <tbody>
            {folders.map((folder) => {
              const menuItemForFolder = folderMenuItem(folder);
              return (
                <tr key={`folder-${folder._id}`} onContextMenu={(event) => showContext(event, menuItemForFolder)} onDoubleClick={() => openFolder(folder._id)} className={clipboard?.kind === 'folder' && clipboard.id === folder._id && clipboard.action === 'cut' ? 'employee-cut-row' : ''}>
                  <td>
                    <button className="employee-name-cell employee-folder-open" type="button" onClick={() => openFolder(folder._id)} aria-label={`Open folder ${folder.name}`}>
                      <span className="employee-file-type folder"><Icon name="folder" size={15} /></span>
                      <span>{folder.name}<small>{folder.driveMissing ? 'Not currently found in Google Drive. It will return here if restored.' : folder.description || 'Folder'}</small></span>
                    </button>
                  </td>
                  <td>{formatDate(folder.updatedAt || folder.createdAt)}</td>
                  <td>-</td>
                  <td>{folder.size ? formatBytes(folder.size) : '-'}</td>
                  <td><span className="employee-sharing">{folder.allowed ? 'Available' : 'Request access'}</span></td>
                  <td className="employee-row-actions">
                    {folder.canDownload ? (
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => downloadFolderZip(folder._id)} disabled={zipBusy} title={`Download ${folder.name} as ZIP`} aria-label={`Download ${folder.name} as ZIP`}>
                        <Icon name="download" size={14} />
                      </button>
                    ) : null}
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => openFolder(folder._id)}>{folder.allowed ? 'Open folder' : 'Request access'} <Icon name="chevronRight" size={13} /></button>
                  </td>
                </tr>
              );
            })}
            {filteredFiles.map((file) => {
              const kind = fileKind(file.name, file.mimeType);
              const last = lastActs[file._id];
              const item = fileMenuItem(file);
              return (
                <tr key={file._id} onContextMenu={(event) => showContext(event, item)} className={clipboard?.kind === 'file' && clipboard.id === file._id && clipboard.action === 'cut' ? 'employee-cut-row' : ''}>
                  <td>
                    <Link className="employee-name-cell" href={`/files/${file._id}`}>
                      <span className={`employee-file-type ${kind.cls}`}>{kind.label}</span>
                      <span>{file.name}{details ? <small>{file.driveMissing ? 'Not currently found in Google Drive. It will return here if restored.' : file.folderName || 'Workspace file'}{last ? ` - ${ACTION_LABEL[last.action] || last.action} by ${last.actorName}` : ''}</small> : null}</span>
                    </Link>
                  </td>
                  <td>{formatDate(file.updatedAt || file.createdAt)}{details && last ? <small className="employee-cell-sub">{timeAgo(last.at)}</small> : null}</td>
                  <td>{file.updatedByName || file.uploadedByName || '-'}</td>
                  <td>{formatBytes(file.size)}</td>
                  <td><span className="employee-sharing">{file.canDownload ? 'Shared' : 'View only'}</span></td>
                  <td className="employee-row-actions">
                    <Link className="btn btn-ghost btn-sm" href={`/files/${file._id}`} title="View file details"><Icon name="activity" size={14} /> Details</Link>
                    {file.canDownload ? <a className="btn btn-ghost btn-sm" href={`/api/files/${file._id}/download`} title="Download file"><Icon name="download" size={14} /></a> : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!folders.length && !filteredFiles.length ? (
          <div className="employee-empty"><span><Icon name="folder" size={22} /></span>{files.length ? 'No files match this type.' : isRecent ? 'There are no recent files in the folders you can access.' : folderId ? 'This folder is empty.' : 'No files are available to you yet.'}</div>
        ) : null}
      </div>

      {contextMenu ? createPortal(
        <div ref={contextMenuRef} className="employee-context-menu" style={{ left: contextMenu.left, top: contextMenu.top, visibility: contextMenu.positioned ? 'visible' : 'hidden' }} role="menu" onClick={(event) => event.stopPropagation()} onContextMenu={(event) => { event.preventDefault(); event.stopPropagation(); }}>
          {menuItem ? <div className="employee-context-heading">{menuItem.name}</div> : <div className="employee-context-heading">{folderId ? 'This folder' : 'Workspace'}</div>}
          {menuItem?.kind === 'folder' ? <button type="button" role="menuitem" onClick={() => { openFolder(menuItem.id); setContextMenu(null); }}><Icon name="folder" size={15} /> Open folder</button> : null}
          {menuItem?.kind === 'folder' && menuItem.canManage ? <RenameFolderButton folderId={menuItem.id} name={menuItem.name} className="context-menu-button" onStart={() => setContextMenu(null)} /> : null}
          {menuItem?.kind === 'file' ? <Link role="menuitem" href={`/files/${menuItem.id}`} onClick={() => setContextMenu(null)}><Icon name="files" size={15} /> File details</Link> : null}
          {menuItem?.canCopy ? <button type="button" role="menuitem" onClick={() => setClipboardItem('copy', menuItem)}><Icon name="files" size={15} /> Copy</button> : null}
          {menuItem?.canCut ? <button type="button" role="menuitem" onClick={() => setClipboardItem('cut', menuItem)}><Icon name="files" size={15} /> Cut</button> : null}
          {menuItem?.kind === 'file' && menuItem.canCopy ? <button type="button" role="menuitem" onClick={() => { window.location.assign(`/api/files/${menuItem.id}/download`); setContextMenu(null); }}><Icon name="download" size={15} /> Download</button> : null}
          {menuItem && clipboard && menuItem.canPaste && <button type="button" role="menuitem" disabled={busy} onClick={() => paste(menuItem.kind === 'folder' ? menuItem.id : menuItem.parentId)}><Icon name="files" size={15} /> Paste here</button>}
          {canManageFolder ? <button type="button" role="menuitem" onClick={() => { setContextMenu(null); setFolderDialogOpen(true); }}><Icon name="folder" size={15} /> New folder</button> : null}
          {canUploadFolder ? <button type="button" role="menuitem" onClick={chooseUpload}><Icon name="download" size={15} /> Upload files</button> : null}
          {clipboard && folderId ? <button type="button" role="menuitem" disabled={busy} onClick={() => paste(folderId)}>{busy ? <span className="button-spinner" /> : <Icon name="files" size={15} />} Paste here</button> : null}
          {!menuItem && !canManageFolder && !canUploadFolder && !(clipboard && folderId) ? <p>No actions are available in this location.</p> : null}
        </div>,
        document.body,
      ) : null}
      {folderDialogOpen ? (
        <FolderNameDialog
          title="New folder"
          submitLabel="Create folder"
          onConfirm={createNewFolder}
          onClose={() => setFolderDialogOpen(false)}
        />
      ) : null}
    </section>
  );
}
