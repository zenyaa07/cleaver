// Import form and share link DOM: import form, copy-link button, link field. No listeners:
// the submit and copy-link clicks are handled by delegated listeners in events.js.
import {
  IMPORT_LABEL,
  IMPORT_PLACEHOLDER,
  IMPORT_BUTTON,
  IMPORT_BUTTON_LOADING,
  COPY_LINK_BUTTON,
  MSG_LINK_COPIED,
} from './data.js';
import { $, el, ensure } from './render-util.js';
const LINK_FIELD_LABEL = 'Share link';
// Placed once and left alone on later renders (ensure), so the form keeps its typed value and focus.
export function renderImportAndShare() {
  renderImportForm();
  renderCopyLinkControls();
}


// The import form above the table: label, repo input, submit button and the Import_Message.
// Events.js listens for the submit. Idempotent: an existing form is reused.
export function renderImportForm() {
  const form = ensure(
    'import-form',
    () => {
      const node = el('form', 'import-form');
      node.noValidate = true;
      const label = el('label', 'import-label', IMPORT_LABEL);
      label.htmlFor = 'import-repo';
      const input = el('input', 'import-input');
      input.id = 'import-repo';
      input.type = 'text';
      input.name = 'repo';
      input.placeholder = IMPORT_PLACEHOLDER;
      input.autocomplete = 'off';
      input.spellcheck = false;
      const button = el('button', 'btn btn-secondary import-btn', IMPORT_BUTTON);
      button.id = 'import-btn';
      button.type = 'submit';
      const message = el('p', 'import-message');
      message.id = 'import-message';
      message.hidden = true;
      input.setAttribute('aria-describedby', message.id);
      node.append(label, input, button, message);
      return node;
    },
    (node) => {
      const host = $('hours');
      const wrap = host?.querySelector('.table-wrap') ?? $('hours-table');
      if (wrap?.parentNode) wrap.parentNode.insertBefore(node, wrap);
      else host?.append(node);
    },
  );
  return form;
}

// While loading the button is disabled and reads "Importing..."; otherwise it is restored.
export function setImportLoading(isLoading) {
  const button = $('import-btn');
  if (!button) return;
  button.disabled = Boolean(isLoading);
  button.textContent = isLoading ? IMPORT_BUTTON_LOADING : IMPORT_BUTTON;
  if (isLoading) button.setAttribute('aria-busy', 'true');
  else button.removeAttribute('aria-busy');
}

// Shows `text` in the Import_Message; an empty text hides it.
export function setImportMessage(text) {
  const message = $('import-message');
  if (!message) return;
  message.textContent = text ?? '';
  message.hidden = !text;
}

// "Copy link" button next to "Reset to sample". Events.js listens for data-action="copy-link".
export function renderCopyLinkControls() {
  return ensure(
    'copy-link-btn',
    () => {
      const button = el('button', 'btn btn-secondary', COPY_LINK_BUTTON);
      button.type = 'button';
      button.dataset.action = 'copy-link';
      return button;
    },
    (button) => {
      const reset = $('reset-btn');
      if (reset) reset.after(button);
      else $('hours')?.append(button);
    },
  );
}

// Same pattern as setDealEnabled: disabled when invalid, with the reason as text.
export function setCopyLinkEnabled(valid, reason = '') {
  const button = $('copy-link-btn');
  if (!button) return;
  button.disabled = !valid;
  const note = ensure(
    'copy-link-reason',
    () => el('p', 'copy-link-reason'),
    (node) => button.after(node),
  );
  note.textContent = valid ? '' : reason;
  note.hidden = valid || !reason;
  if (!valid && reason) button.setAttribute('aria-describedby', 'copy-link-reason');
  else button.removeAttribute('aria-describedby');
}

// A labelled read-only field that holds the full URL, so it can be copied by hand.
export function showLinkField(url) {
  const wrap = ensure(
    'link-field-wrap',
    () => {
      const node = el('div', 'link-field');
      const label = el('label', 'link-field-label', LINK_FIELD_LABEL);
      label.htmlFor = 'link-field';
      const input = el('input', 'link-field-input');
      input.id = 'link-field';
      input.type = 'text';
      input.readOnly = true;
      node.append(label, input);
      return node;
    },
    (node) => {
      const anchor = $('copy-link-reason') ?? $('copy-link-btn');
      if (anchor) anchor.after(node);
      else $('hours')?.append(node);
    },
  );
  wrap.querySelector('input').value = url;
  wrap.hidden = false;
  return wrap;
}

export function hideLinkField() {
  const wrap = $('link-field-wrap');
  if (!wrap) return;
  wrap.hidden = true;
  wrap.querySelector('input').value = '';
}

// Visible "Link copied." note next to the Copy link button. Not a live region: the one
// announcement comes from the shared live region in events.js.
export function showLinkCopied() {
  const note = ensure(
    'link-copied-note',
    () => el('span', 'link-copied-note'),
    (node) => {
      const button = $('copy-link-btn');
      if (button) button.after(node);
      else $('hours')?.append(node);
    },
  );
  note.textContent = MSG_LINK_COPIED;
  note.hidden = false;
  return note;
}
export function hideLinkCopied() {
  const note = $('link-copied-note');
  if (!note) return;
  note.textContent = '';
  note.hidden = true;
}
