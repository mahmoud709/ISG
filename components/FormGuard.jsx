'use client';

// Attaches inline validation to every form marked data-validate on the page.
// Rules live on the inputs themselves (data-v="email", data-min="8", ...) so a
// server-rendered form needs no rewrite to get per-field messages.
import { useEffect } from 'react';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const FOLDER_BAD = /[\/\\:*?"<>|]/;

function rule(name, value, el) {
  const v = String(value || '').trim();
  const min = Number(el.dataset.min || 6);
  switch (name) {
    case 'email':
      if (!v) return 'Enter an email address.';
      if (!EMAIL_RE.test(v)) return 'Enter a valid email, like name@isg.ae.';
      return null;
    case 'name':
      if (!v) return 'Enter a full name.';
      if (v.length < 2) return 'That is too short.';
      return null;
    case 'password':
      if (!v) return 'Enter a password.';
      if (v.length < min) return `Use at least ${min} characters.`;
      return null;
    case 'folder':
      if (!v) return 'Enter a folder name.';
      if (v.length < 2) return 'That is too short.';
      if (FOLDER_BAD.test(v)) return 'A folder name cannot contain / \\ : * ? " < > |';
      return null;
    case 'filename':
      if (!v) return 'Enter a file name.';
      if (FOLDER_BAD.test(v)) return 'A file name cannot contain / \\ : * ? " < > |';
      return null;
    case 'match': {
      const other = el.dataset.match ? document.querySelector(el.dataset.match) : null;
      if (!v) return 'Repeat the password.';
      if (other && other.value !== value) return 'The two passwords do not match.';
      return null;
    }
    default:
      if (!v) return 'This field is required.';
      return null;
  }
}

function errorSlot(el) {
  const field = el.closest('.field');
  let slot = field ? field.querySelector(':scope > .field-err') : null;
  if (!slot) {
    const host = field || el.closest('.ws-input') || el;
    slot = host.nextElementSibling && host.nextElementSibling.classList.contains('field-err')
      ? host.nextElementSibling
      : null;
    if (!slot) {
      slot = document.createElement('div');
      slot.className = 'field-err';
      if (field) field.append(slot);
      else host.insertAdjacentElement('afterend', slot);
    }
  }
  return slot;
}

export default function FormGuard() {
  useEffect(() => {
    const cleanups = [];
    const forms = Array.from(document.querySelectorAll('form[data-validate]'));

    forms.forEach((form) => {
      const fields = Array.from(form.querySelectorAll('[data-v]'));
      if (!fields.length) return;
      const button = form.querySelector('button[type="submit"]');
      const touched = new Set();

      const show = (el, message) => {
        const slot = errorSlot(el);
        slot.textContent = message || '';
        if (message) {
          el.setAttribute('aria-invalid', 'true');
          el.classList.add('invalid');
        } else {
          el.removeAttribute('aria-invalid');
          el.classList.remove('invalid');
        }
      };

      const check = (el) => {
        const message = rule(el.dataset.v, el.value, el);
        show(el, message);
        return !message;
      };

      const allValid = () => fields.every((el) => !rule(el.dataset.v, el.value, el));

      const refreshButton = () => {
        if (!button) return;
        const dirty = touched.size > 0;
        button.disabled = dirty ? !allValid() : false;
        button.setAttribute('aria-disabled', button.disabled ? 'true' : 'false');
      };

      fields.forEach((el) => {
        const onInput = () => {
          touched.add(el);
          check(el);
          refreshButton();
        };
        const onBlur = () => {
          touched.add(el);
          check(el);
          refreshButton();
        };
        el.addEventListener('input', onInput);
        el.addEventListener('blur', onBlur);
        el.addEventListener('change', onInput);
        cleanups.push(() => {
          el.removeEventListener('input', onInput);
          el.removeEventListener('blur', onBlur);
          el.removeEventListener('change', onInput);
        });
      });

      const onSubmit = (event) => {
        let firstBad = null;
        fields.forEach((el) => {
          touched.add(el);
          if (!check(el) && !firstBad) firstBad = el;
        });
        refreshButton();
        if (firstBad) {
          event.preventDefault();
          firstBad.focus();
        }
      };
      form.addEventListener('submit', onSubmit);
      cleanups.push(() => form.removeEventListener('submit', onSubmit));
    });

    return () => cleanups.forEach((fn) => fn());
  }, []);

  return null;
}
