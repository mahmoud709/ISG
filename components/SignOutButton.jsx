'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import Icon from './icons';

/** Confirm sign out in a centered, keyboard-dismissable dialog. */
export default function SignOutButton() {
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    if (!confirming) return undefined;
    const previousOverflow = document.body.style.overflow;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setConfirming(false);
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [confirming]);

  const dialog = confirming ? createPortal(
    <div className="signout-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) setConfirming(false); }}>
      <section className="signout-dialog" role="alertdialog" aria-modal="true" aria-labelledby="signout-title" aria-describedby="signout-description">
        <div className="signout-dialog-icon" aria-hidden="true"><Icon name="logout" size={19} /></div>
        <h2 id="signout-title">Sign out?</h2>
        <p id="signout-description">You will need to sign in again to access the workspace.</p>
        <div className="signout-actions">
          <form action="/api/logout" method="post">
            <button type="submit" className="btn btn-danger btn-sm">Sign out</button>
          </form>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setConfirming(false)} autoFocus>
            Cancel
          </button>
        </div>
      </section>
    </div>,
    document.body,
  ) : null;

  return (
    <>
      <button type="button" className="logout" onClick={() => setConfirming(true)}>
        <Icon name="logout" size={15} />
        Sign out
      </button>
      {dialog}
    </>
  );
}
