'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import Icon from './icons';
import { fileKind, formatBytes, formatDate, timeAgo, ACTION_LABEL } from '../lib/format';

function fileType(name = '') {
  const extension = name.split('.').pop().toLowerCase();
  if (['pdf'].includes(extension)) return 'PDF';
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

export default function EmployeeFileTable({ files = [], folders = [], lastActs = {}, folderId = null, isRecent = false }) {
  const [filter, setFilter] = useState('All types');
  const [details, setDetails] = useState(true);
  const filteredFiles = useMemo(() => filter === 'All types' ? files : files.filter((file) => fileType(file.name) === filter), [files, filter]);

  return (
    <section className="employee-table-card">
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
        </div>
      </div>

      <div className="employee-table-scroll">
        <table className="employee-file-table">
          <thead><tr><th>Name</th><th>Modified</th><th>Modified by</th><th>File size</th><th>Sharing</th><th>Actions</th></tr></thead>
          <tbody>
            {folders.map((folder) => (
              <tr key={`folder-${folder._id}`}>
                <td>
                  <Link className="employee-name-cell" href={`/files?folder=${folder._id}`}>
                    <span className="employee-file-type folder"><Icon name="folder" size={15} /></span>
                    <span>{folder.name}<small>{folder.description || 'Folder'}</small></span>
                  </Link>
                </td>
                <td>{formatDate(folder.updatedAt || folder.createdAt)}</td>
                <td>?</td>
                <td>{folder.size ? formatBytes(folder.size) : '?'}</td>
                <td><span className="employee-sharing">{folder.allowed ? 'Available' : 'Request access'}</span></td>
                <td><Link className="btn btn-ghost btn-sm" href={`/files?folder=${folder._id}`}>{folder.allowed ? 'Open folder' : 'Request access'} <Icon name="chevronRight" size={13} /></Link></td>
              </tr>
            ))}
            {filteredFiles.map((file) => {
              const kind = fileKind(file.name, file.mimeType);
              const last = lastActs[file._id];
              return (
                <tr key={file._id}>
                  <td>
                    <Link className="employee-name-cell" href={`/files/${file._id}`}>
                      <span className={`employee-file-type ${kind.cls}`}>{kind.label}</span>
                      <span>{file.name}{details ? <small>{file.folderName || 'Workspace file'}{last ? ` ? ${ACTION_LABEL[last.action] || last.action} by ${last.actorName}` : ''}</small> : null}</span>
                    </Link>
                  </td>
                  <td>{formatDate(file.updatedAt || file.createdAt)}{details && last ? <small className="employee-cell-sub">{timeAgo(last.at)}</small> : null}</td>
                  <td>{file.updatedByName || file.uploadedByName || '?'}</td>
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
    </section>
  );
}
