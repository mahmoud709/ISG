'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';

export default function UploadBox({ folderId, directUpload = false, compact = false }) {
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [uploadPosition, setUploadPosition] = useState({ current: 0, total: 0 });
  const [message, setMessage] = useState(null);
  const [drag, setDrag] = useState(false);
  const inputRef = useRef(null);
  const router = useRouter();

  useEffect(() => {
    const choose = () => { if (!busy) inputRef.current?.click(); };
    window.addEventListener('isg:choose-upload', choose);
    return () => window.removeEventListener('isg:choose-upload', choose);
  }, [busy]);

  function uploadViaServer(file, onProgress) {
    return new Promise((resolve, reject) => {
      const form = new FormData();
      form.append('folderId', folderId);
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

  async function uploadDirectToDrive(file, onProgress) {
    if (!file.size) throw new Error('Empty files cannot be uploaded.');

    const sessionRes = await fetch('/api/drive/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ folderId, name: file.name, mimeType: file.type, size: file.size }),
    });
    const sessionBody = await sessionRes.json().catch(() => ({}));
    if (!sessionRes.ok) throw new Error(sessionBody.detail || sessionBody.error || 'Could not prepare the upload');
    const { uploadToken, chunkSize } = sessionBody;
    if (!uploadToken || !Number.isSafeInteger(chunkSize) || chunkSize <= 0) throw new Error('The server returned an invalid upload session.');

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
        folderId,
        driveFileId: uploaded.id,
        name: uploaded.name || file.name,
        mimeType: file.type,
        size: Number(uploaded.size || file.size),
      }),
    });
    const doneBody = await doneRes.json().catch(() => ({}));
    if (!doneRes.ok) throw new Error(doneBody.error || 'The file was uploaded but its record could not be saved.');
  }

  async function send(fileList) {
    const files = Array.from(fileList || []);
    if (!files.length || busy) return;

    setBusy(true);
    setMessage(null);
    setProgress(0);
    setUploadPosition({ current: 0, total: files.length });
    const totalBytes = files.reduce((sum, file) => sum + file.size, 0);
    let completedBytes = 0;

    try {
      for (const [index, file] of files.entries()) {
        setUploadPosition({ current: index + 1, total: files.length });
        const updateFileProgress = (filePercent) => {
          const overall = totalBytes
            ? Math.round(((completedBytes + file.size * filePercent / 100) / totalBytes) * 100)
            : Math.round(((index + filePercent / 100) / files.length) * 100);
          setProgress(Math.min(100, overall));
        };
        if (directUpload) await uploadDirectToDrive(file, updateFileProgress);
        else await uploadViaServer(file, updateFileProgress);
        completedBytes += file.size;
        setProgress(totalBytes
          ? Math.round((completedBytes / totalBytes) * 100)
          : Math.round(((index + 1) / files.length) * 100));
      }
      setProgress(100);
      setMessage({ ok: true, text: `${files.length} file(s) uploaded` });
      if (inputRef.current) inputRef.current.value = '';
      router.refresh();
    } catch (err) {
      setMessage({ ok: false, text: String(err.message || 'Upload failed') });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div
        className={`dropzone ${drag ? 'drag' : ''}`}
        onDragOver={(event) => {
          event.preventDefault();
          if (!busy) setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDrag(false);
          if (!busy) send(event.dataTransfer.files);
        }}
        onClick={() => { if (!busy) inputRef.current?.click(); }}
        style={{ cursor: busy ? 'progress' : 'pointer' }}
        aria-busy={busy}
      >
        <input ref={inputRef} type="file" multiple hidden disabled={busy} onChange={(event) => send(event.target.files)} />
        <strong>{busy ? `Uploading file ${uploadPosition.current} of ${uploadPosition.total} - ${progress}%` : 'Drag files here, or click to choose'}</strong>
        {compact ? 'You can select more than one file at a time' : directUpload ? 'Secure upload to Google Drive with progress shown' : 'PDF, Word, Excel, images, CAD files'}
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
