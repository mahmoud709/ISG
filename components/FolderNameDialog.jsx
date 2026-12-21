'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { checkFolderName } from '../lib/validate';
import Icon from './icons';

export default function FolderNameDialog({
  title,
  description = 'Enter a name for this workspace folder.',
  initialName = '',
  submitLabel,
  onConfirm,
  onClose,
}) {
  const [name, setName] = useState(initialName);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [mounted, setMounted] = useState(false);
  const inputRef = useRef(null);
  const closeRef = useRef(onClose);
  const busyRef = useRef(busy);
  closeRef.current = onClose;
  busyRef.current = busy;

  useEffect(() => {
    setMounted(true);
    const previousOverflow = document.body.style.overflow;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !busyRef.current) closeRef.current();
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  useEffect(() => {
    if (mounted) inputRef.current?.focus();
  }, [mounted]);

  async function submit(event) {
    event.preventDefault();
    const nextName = name.trim();
    const validationError = checkFolderName(nextName);
    if (validationError) {
      setError(validationError);
      return;
    }
    if (nextName === initialName.trim()) {
      onClose();
      return;
    }

    setBusy(true);
    setError('');
    try {
      await onConfirm(nextName);
      onClose();
    } catch (submitError) {
      setError(String(submitError.message || 'Could not save this folder.'));
    } finally {
      setBusy(false);
    }
  }

  if (!mounted) return null;

  return createPortal(
    <div
      className="folder-name-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onClose();
      }}
    >
      <section className="folder-name-dialog" role="dialog" aria-modal="true" aria-labelledby="folder-name-title">
        <div className="folder-name-dialog-heading">
          <span><Icon name="folder" size={18} /></span>
          <div>
            <h2 id="folder-name-title">{title}</h2>
            <p>{description}</p>
          </div>
        </div>
        <form onSubmit={submit}>
          <label htmlFor="folder-name-input">Folder name</label>
          <input
            ref={inputRef}
            id="folder-name-input"
            value={name}
            onChange={(event) => { setName(event.target.value); setError(''); }}
            maxLength={80}
            autoComplete="off"
            disabled={busy}
          />
          {error ? <div className="folder-name-error" role="alert">{error}</div> : null}
          <div className="folder-name-actions">
            <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} disabled={busy}>Cancel</button>
            <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
              {busy ? <span className="button-spinner" /> : submitLabel}
            </button>
          </div>
        </form>
      </section>
    </div>,
    document.body,
  );
}
