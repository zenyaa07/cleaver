// Import-related DOM: Area tag, Source note, Re-estimate button. Builds DOM from the data it is given.
// No state and no listeners: the click on the Re-estimate button is handled in events-import.js.
import {
  AREA_LABELS, SOURCE_NOTE, REESTIMATE_BUTTON, SOURCE_KEYS, SOURCE_LABELS, SOURCE_GROUP_LABEL,
  KIRO_TEXTAREA_LABEL, KIRO_UNFINISHED_LABEL, KIRO_BUTTON,
} from './data.js';
import { $, el, ensure } from './render-util.js';
// True while at least one task came from an import.
function hasImportedRow(crew) {
  return Boolean(crew?.origins?.some((origin) => origin.kind === 'imported'));
}
// Puts the Area name next to the task name, or removes it. The text comes only from AREA_LABELS,
// never from the row's own title or labels.
export function renderAreaTag(cell, origin) {
  cell.querySelector?.('.area-tag')?.remove?.();
  const label = origin?.kind === 'imported' ? AREA_LABELS[origin.area] : undefined;
  if (label) cell.append(el('span', 'area-tag', label));
}
// One fixed line above the table, shown only while the crew holds an imported row.
export function renderSourceNote(show) {
  const note = ensure(
    'source-note',
    () => el('p', 'source-note', SOURCE_NOTE),
    (node) => {
      const wrap = $('hours')?.querySelector?.('.table-wrap') ?? $('hours-table');
      if (wrap?.parentNode) wrap.parentNode.insertBefore(node, wrap);
      else $('hours')?.append(node);
    },
  );
  note.hidden = !show;
  return note;
}
// "Re-estimate hours" next to "Reset to sample", shown only while the crew holds an imported row.
export function renderReestimateButton(show) {
  const button = ensure(
    'reestimate-btn',
    () => {
      const node = el('button', 'btn btn-secondary reestimate-btn', REESTIMATE_BUTTON);
      node.type = 'button';
      node.dataset.action = 'reestimate';
      return node;
    },
    (node) => {
      const reset = $('reset-btn');
      if (reset) reset.after(node);
      else $('hours')?.append(node);
    },
  );
  button.hidden = !show;
  return button;
}
// Two buttons above the import forms: GitHub issues or Kiro tasks.md. The chosen one has aria-pressed="true".
// Built once; setSourceChosen keeps the pressed state and the shown form in step with ui.source.
export function renderSourceControl() {
  return ensure(
    'source-control',
    () => {
      const wrap = el('div', 'source-control');
      const group = el('div', 'source-choices');
      group.setAttribute('role', 'group');
      group.setAttribute('aria-label', SOURCE_GROUP_LABEL);
      for (const key of SOURCE_KEYS) {
        const button = el('button', 'source-choice');
        button.type = 'button';
        button.dataset.source = key;
        button.append(el('span', 'source-choice-label', SOURCE_LABELS[key]), el('span', 'source-choice-state', ''));
        group.append(button);
      }
      wrap.append(group);
      return wrap;
    },
    (node) => {
      const form = $('import-form');
      if (form?.parentNode) form.parentNode.insertBefore(node, form);
      else $('hours')?.append(node);
    },
  );
}
// Shows the chosen source's form and hides the other. Typed text in either form is not touched.
export function setSourceChosen(source) {
  const control = $('source-control');
  control?.querySelectorAll?.('.source-choice')?.forEach((button) => {
    const on = button.dataset.source === source;
    button.setAttribute('aria-pressed', String(on));
    button.querySelector('.source-choice-state').textContent = on ? 'Selected' : '';
  });
  const github = $('import-form');
  const kiro = $('kiro-form');
  if (github) github.hidden = source !== 'github';
  if (kiro) kiro.hidden = source !== 'kiro';
}
// Labelled textarea, labelled checkbox (on by default) and the "Import tasks" button. Built once, so typed text stays.
export function renderKiroForm() {
  return ensure(
    'kiro-form',
    () => {
      const form = el('form', 'import-form kiro-form');
      form.noValidate = true;
      const label = el('label', 'import-label', KIRO_TEXTAREA_LABEL);
      label.htmlFor = 'kiro-textarea';
      const area = el('textarea', 'import-input kiro-input');
      area.id = 'kiro-textarea';
      area.rows = 6;
      area.spellcheck = false;
      area.autocomplete = 'off';
      const check = el('label', 'kiro-check');
      const box = el('input', 'kiro-checkbox');
      box.id = 'kiro-unfinished';
      box.type = 'checkbox';
      box.checked = true;
      check.append(box, el('span', undefined, KIRO_UNFINISHED_LABEL));
      const button = el('button', 'btn btn-secondary import-btn', KIRO_BUTTON);
      button.id = 'kiro-btn';
      button.type = 'submit';
      const message = el('p', 'import-message');
      message.id = 'kiro-message';
      message.hidden = true;
      area.setAttribute('aria-describedby', message.id);
      form.append(label, area, check, button, message);
      return form;
    },
    (node) => {
      const github = $('import-form');
      if (github) github.after(node);
      else $('hours')?.append(node);
    },
  );
}
// Shows `text` in the Kiro form's message line; an empty text hides it.
export function setKiroMessage(text) {
  const message = $('kiro-message');
  if (!message) return;
  message.textContent = text ?? '';
  message.hidden = !text;
}
// Everything in this file that depends on the crew or the chosen source, in one call.
export function renderImportControls(crew, source = 'github') {
  const show = hasImportedRow(crew);
  renderSourceNote(show);
  renderReestimateButton(show);
  renderSourceControl();
  renderKiroForm();
  setSourceChosen(source);
}
