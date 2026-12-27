'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';

function relativeDirectoryFor(file) {
  const relativePath = String(file.webkitRelativePath || '');
  return relativePath.split('/').slice(0, -1).join('/');
}

function readDirectoryEntries(reader) {
  return new Promise((resolve, reject) => {
    const entries = [];
    const readNext = () => reader.readEntries((batch) => {
      if (!batch.length) {
        resolve(entries);
        return;
      }
      entries.push(...batch);
      readNext();
    }, reject);
    readNext();
  });
}

async function readDroppedEntry(entry, parents = []) {
  if (entry.isFile) {
    const file = await new Promise((resolve, reject) => entry.file(resolve, reject));
    return { items: [{ file, relativeDirectory: parents.join('/') }], directories: [] };
  }
  if (!entry.isDirectory) return { items: [], directories: [] };

  const currentPath = [...parents, entry.name];
  const children = await readDirectoryEntries(entry.createReader());
  const nested = await Promise.all(children.map((child) => readDroppedEntry(child, currentPath)));
  return {
    items: nested.flatMap((result) => result.items),
    directories: [currentPath.join('/'), ...nested.flatMap((result) => result.directories)],
  };
}

async function readDirectoryHandle(handle, parents = []) {
  const currentPath = [...parents, handle.name];
  const relativeDirectory = currentPath.join('/');
  const items = [];
  const directories = [relativeDirectory];
  for await (const child of handle.values()) {
    if (child.kind === 'file') {
      items.push({ file: await child.getFile(), relativeDirectory });
    } else if (child.kind === 'directory') {
      const nested = await readDirectoryHandle(child, currentPath);
      items.push(...nested.items);
      directories.push(...nested.directories);
    }
  }
  return { items, directories };
}
export default function UploadBox({ folderId, directUpload = false, compact = false, onActivityChange }) {
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [uploadPosition, setUploadPosition] = useState({ current: 0, total: 0 });
  const [message, setMessage] = useState(null);
  const [drag, setDrag] = useState(false);
  const [queuedItems, setQueuedItems] = useState([]);
  const [queuedDirectories, setQueuedDirectories] = useState([]);
  const inputRef = useRef(null);
  const folderInputRef = useRef(null);
  const router = useRouter();

  useEffect(() => {
    onActivityChange?.({ busy, hasQueuedItems: queuedItems.length > 0 || queuedDirectories.length > 0 });
  }, [busy, onActivityChange, queuedItems.length, queuedDirectories.length]);

  useEffect(() => {
    const choose = () => { if (!busy) inputRef.current?.click(); };
    window.addEventListener('isg:choose-upload', choose);
    return () => window.removeEventListener('isg:choose-upload', choose);
  }, [busy]);

  useEffect(() => {
    const input = folderInputRef.current;
    if (!input) return;
    input.setAttribute('webkitdirectory', '');
    input.setAttribute('directory', '');
  }, []);

  async function chooseFolder(event) {
    event.stopPropagation();
    if (busy) return;

    if (typeof window.showDirectoryPicker === 'function') {
      try {
        const directory = await window.showDirectoryPicker({ mode: 'read' });
        const selection = await readDirectoryHandle(directory);
        enqueue(selection.items, selection.directories);
      } catch (error) {
        if (error?.name !== 'AbortError') setMessage({ ok: false, text: String(error.message || 'Could not read this folder.') });
      }
      return;
    }

    const input = folderInputRef.current;
    if (!input) return;
    input.setAttribute('webkitdirectory', '');
    input.setAttribute('directory', '');
    input.multiple = true;
    input.click();
  }

  function uploadViaServer(file, relativeDirectory, onProgress) {
    return new Promise((resolve, reject) => {
      const form = new FormData();
      form.append('folderId', folderId);
      form.append('relativeDirectory', relativeDirectory);
      form.append('file', file);
      const xhr = new XMLHttpRequest();
      xhr.open('POST', '/api/upload');
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable) onProgress(Math.min(100, Math.round((event.loaded / event.total) * 100)));
      };
      xhr.onload = () => (xhr.status === 200 ? resolve() : reject(new Error(xhr.responseText || 'Upload failed')));
      xhr.onerror = () => reject(new Error('Could not reach the server'));
      xhr.send(form);
    });
  }

  async function uploadDirectToDrive(file, relativeDirectory, onProgress) {
    if (!file.size) throw new Error('Empty files cannot be uploaded.');

    const sessionRes = await fetch('/api/drive/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ folderId, name: file.name, mimeType: file.type, size: file.size, relativeDirectory }),
    });
    const sessionBody = await sessionRes.json().catch(() => ({}));
    if (!sessionRes.ok) throw new Error(sessionBody.detail || sessionBody.error || 'Could not prepare the upload');
    const { uploadToken, chunkSize, folderId: targetFolderId } = sessionBody;
    if (!uploadToken || !targetFolderId || !Number.isSafeInteger(chunkSize) || chunkSize <= 0) throw new Error('The server returned an invalid upload session.');

    let uploaded = null;
    for (let start = 0; start < file.size; start += chunkSize) {
      const end = Math.min(file.size, start + chunkSize);
      const chunk = file.slice(start, end);
      const result = await new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('POST', '/api/drive/chunk');
        xhr.timeout = 120000;
        xhr.setRequestHeader('Content-Type', 'application/octet-stream');
        xhr.setRequestHeader('X-Upload-Token', uploadToken);
        xhr.setRequestHeader('X-Chunk-Start', String(start));
        xhr.setRequestHeader('X-File-Size', String(file.size));
        xhr.upload.onprogress = (event) => {
          if (event.lengthComputable) {
            const current = start + Math.min(event.loaded, chunk.size);
            onProgress(Math.min(99, Math.round((current / file.size) * 100)));
          }
        };
        xhr.onload = () => {
          let body;
          try { body = JSON.parse(xhr.responseText || '{}'); }
          catch { reject(new Error('The upload server returned an unreadable response.')); return; }
          if (xhr.status < 200 || xhr.status >= 300) {
            reject(new Error(body.detail || body.error || `Upload failed (${xhr.status})`));
            return;
          }
          resolve(body);
        };
        xhr.onerror = () => reject(new Error('Could not reach the upload server. Check your connection and retry.'));
        xhr.ontimeout = () => reject(new Error('Upload timed out. Check your connection and retry.'));
        xhr.send(chunk);
      });
      if (end === file.size) {
        if (!result.complete || !result.file?.id) throw new Error('Google Drive did not confirm the completed upload.');
        uploaded = result.file;
      } else if (result.complete) {
        throw new Error('Google Drive completed the upload earlier than expected.');
      }
    }

    const doneRes = await fetch('/api/drive/complete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        uploadToken,
        folderId: targetFolderId,
        driveFileId: uploaded.id,
        name: uploaded.name || file.name,
        mimeType: file.type,
        size: Number(uploaded.size || file.size),
      }),
    });
    const doneBody = await doneRes.json().catch(() => ({}));
    if (!doneRes.ok) throw new Error(doneBody.error || 'The file was uploaded but its record could not be saved.');
  }

  function enqueue(fileList, directories = []) {
    const items = Array.from(fileList || []).map((item) => item?.file
      ? item
      : { file: item, relativeDirectory: relativeDirectoryFor(item) });
    if ((!items.length && !directories.length) || busy) return;

    const allDirectories = new Set();
    for (const path of [...directories, ...items.map((item) => item.relativeDirectory)]) {
      const parts = String(path || '').split('/').filter(Boolean);
      let current = '';
      for (const part of parts) {
        current = current ? `${current}/${part}` : part;
        allDirectories.add(current);
      }
    }
    setQueuedItems((current) => [...current, ...items]);
    setQueuedDirectories((current) => Array.from(new Set([...current, ...allDirectories])));
    setMessage(null);
  }

  async function send() {
    if ((!queuedItems.length && !queuedDirectories.length) || busy) return;

    const items = queuedItems;
    const directories = queuedDirectories;
    setBusy(true);
    setMessage(null);
    setProgress(0);
    setUploadPosition({ current: 0, total: items.length });
    const totalBytes = items.reduce((sum, item) => sum + item.file.size, 0);
    let completedBytes = 0;
    let completedCount = 0;

    try {
      if (directories.length) {
        const response = await fetch('/api/upload/directories', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ folderId, relativeDirectories: directories }),
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.error || 'Could not create the selected folders.');
      }

      for (const [index, item] of items.entries()) {
        const { file, relativeDirectory } = item;
        setUploadPosition({ current: index + 1, total: items.length });
        const updateFileProgress = (filePercent) => {
          const overall = totalBytes
            ? Math.round(((completedBytes + file.size * filePercent / 100) / totalBytes) * 100)
            : Math.round(((index + filePercent / 100) / items.length) * 100);
          setProgress(Math.min(100, overall));
        };
        if (directUpload) await uploadDirectToDrive(file, relativeDirectory, updateFileProgress);
        else await uploadViaServer(file, relativeDirectory, updateFileProgress);
        completedBytes += file.size;
        completedCount += 1;
        setQueuedItems((current) => current.slice(1));
        setProgress(totalBytes
          ? Math.round((completedBytes / totalBytes) * 100)
          : Math.round(((index + 1) / items.length) * 100));
      }
      setProgress(100);
      setQueuedDirectories([]);
      setMessage({ ok: true, text: items.length ? `${items.length} file(s) uploaded and ${directories.length} folder(s) created or confirmed` : `${directories.length} folder(s) created or confirmed` });
    } catch (err) {
      let detail = String(err.message || 'Upload failed');
      try {
        const body = JSON.parse(detail);
        detail = body.detail || body.error || detail;
      } catch {}
      if (detail === 'GOOGLE_REAUTH_REQUIRED') {
        detail = 'Google Drive authorization expired or was revoked. Ask an administrator to reconnect the company account in Admin / Connect Google Drive, then retry.';
      }
      setMessage({
        ok: false,
        text: completedCount
          ? `${completedCount} file(s) uploaded; the remaining files and folders are still queued. ${detail}`
          : detail,
      });
    } finally {
      setBusy(false);
      if (completedCount || directories.length) router.refresh();
    }
  }

  async function handleDrop(event) {
    event.preventDefault();
    setDrag(false);
    if (busy) return;

    const entries = Array.from(event.dataTransfer.items || [])
      .map((item) => item.webkitGetAsEntry?.())
      .filter(Boolean);
    if (!entries.length) {
      enqueue(event.dataTransfer.files);
      return;
    }

    try {
      const dropped = await Promise.all(entries.map((entry) => readDroppedEntry(entry)));
      enqueue(dropped.flatMap((result) => result.items), dropped.flatMap((result) => result.directories));
    } catch (error) {
      setMessage({ ok: false, text: String(error.message || 'Could not read the dropped files or folder.') });
    }
  }

  const queuedFolderNames = Array.from(new Set([
    ...queuedDirectories.map((path) => String(path).split('/')[0]),
    ...queuedItems.map((item) => String(item.relativeDirectory || '').split('/')[0]),
  ].filter(Boolean)));
  return (
    <div>
      <div
        className={`dropzone ${drag ? 'drag' : ''}`}
        onDragOver={(event) => {
          event.preventDefault();
          if (!busy) setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={handleDrop}
        onClick={() => { if (!busy) inputRef.current?.click(); }}
        style={{ cursor: busy ? 'progress' : 'pointer' }}
        aria-busy={busy}
      >
        <input ref={inputRef} type="file" multiple hidden disabled={busy} onChange={(event) => { enqueue(event.target.files); event.target.value = ''; }} />
        <input ref={folderInputRef} type="file" multiple hidden disabled={busy} onChange={(event) => { enqueue(event.target.files); event.target.value = ''; }} />
        <strong>{busy ? `Uploading file ${uploadPosition.current} of ${uploadPosition.total} - ${progress}%` : 'Add files and folders to upload'}</strong>
        <div>
          {compact
            ? 'Add files and folders to the queue. Add folders repeatedly; nested structure is preserved.'
            : directUpload
              ? 'Secure upload to Google Drive with progress shown'
              : 'PDF, Word, Excel, images, CAD files'}
        </div>
        {!busy ? (
          <div className="upload-actions">
            <button type="button" className="btn btn-ghost btn-sm" onClick={(event) => { event.stopPropagation(); inputRef.current?.click(); }}>Add files</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={chooseFolder}>Add folder</button>
            <button type="button" className="btn btn-primary btn-sm" disabled={!queuedItems.length && !queuedDirectories.length} onClick={(event) => { event.stopPropagation(); send(); }}>
              Upload selection ({queuedItems.length} files, {queuedDirectories.length} folders)
            </button>
            {queuedItems.length || queuedDirectories.length ? (
              <button type="button" className="btn btn-ghost btn-sm" onClick={(event) => { event.stopPropagation(); setQueuedItems([]); setQueuedDirectories([]); setMessage(null); }}>Clear queue</button>
            ) : null}
          </div>
        ) : null}
        {queuedItems.length || queuedDirectories.length ? (
          <div className="upload-queue" aria-live="polite">
            {queuedItems.length} file(s), {queuedDirectories.length} folder(s) queued{queuedFolderNames.length ? ` from ${queuedFolderNames.length} top-level folder(s)` : ''}
          </div>
        ) : null}
        {busy ? (
          <div
            className="bar"
            role="progressbar"
            aria-label="File upload progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progress}
            style={{ maxWidth: 320, margin: '12px auto 0' }}
          >
            <span style={{ width: `${progress}%` }} />
          </div>
        ) : null}
      </div>
      {message ? (
        <div className={`alert ${message.ok ? 'alert-ok' : 'alert-error'}`} style={{ marginTop: 10, marginBottom: 0 }} role="status">
          {message.text}
        </div>
      ) : null}
    </div>
  );
}
