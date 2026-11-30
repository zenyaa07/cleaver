// Send_Section DOM: Token_Input, Send_Button, Status_Line, and the Agent_Label tag on agent rows.
// Click and input listeners live in events-assign.js. Text is set with textContent only.
import { SEND_SECTION_TITLE, TOKEN_LABEL, TOKEN_HELP, SEND_BUTTON } from './data.js';
import { $, el, ensure } from './render-util.js';

const ROWS = '#fair-agents .agent-row';
const TAG = 'agent-label-tag';

// Built once and left alone on later renders (ensure), so the token field keeps its value and focus.
export function renderSendSection() {
  return ensure(
    'send-section',
    () => {
      const section = el('section', 'send-section');
      section.hidden = true;
      const title = el('h2', 'send-title', SEND_SECTION_TITLE);
      const label = el('label', 'send-token-label', TOKEN_LABEL);
      label.htmlFor = 'send-token';
      const input = el('input', 'send-token-input');
      input.id = 'send-token';
      input.type = 'password';
      input.name = 'token';
      input.autocomplete = 'off';
      input.spellcheck = false;
      const help = el('p', 'send-token-help', TOKEN_HELP);
      help.id = 'send-token-help';
      input.setAttribute('aria-describedby', help.id);
      const button = el('button', 'btn btn-secondary send-btn', SEND_BUTTON);
      button.id = 'send-btn';
      button.type = 'button';
      button.disabled = true;
      const status = el('p', 'send-status');
      status.id = 'send-status';
      status.setAttribute('role', 'status');
      status.setAttribute('aria-live', 'polite');
      section.append(title, label, input, help, button, status);
      return section;
    },
    (node) => {
      const anchor = $('link-field-wrap') ?? $('link-copied-note') ?? $('copy-link-reason') ?? $('copy-link-btn');
      if (anchor) anchor.after(node);
      else $('hours')?.append(node);
    },
  );
}

export function setSendVisible(show) {
  const section = $('send-section');
  if (section) section.hidden = !show;
}

export function setSendEnabled(enabled) {
  const button = $('send-btn');
  if (button) button.disabled = !enabled;
}

// Fixed text only, never raw GitHub error text. Empty text clears the line.
export function setSendStatus(text) {
  const status = $('send-status');
  if (status) status.textContent = text ?? '';
}

export function clearSendToken() {
  const input = $('send-token');
  if (input) input.value = '';
}

// Adds a small tag with the agent's label to each agent row's .agent-body.
// `labelsByAgentIndex[i]` is the text for the row with data-agent="i"; a missing entry removes that row's tag.
export function showAgentLabelTags(labelsByAgentIndex) {
  document.querySelectorAll(ROWS).forEach((row) => {
    const label = labelsByAgentIndex?.[Number(row.dataset.agent)];
    let tag = row.querySelector(`.${TAG}`);
    if (!label) {
      tag?.remove();
      return;
    }
    if (!tag) {
      const body = row.querySelector('.agent-body');
      if (!body) return;
      tag = el('span', TAG);
      body.append(tag);
    }
    tag.textContent = label;
  });
}

export function clearAgentLabelTags() {
  document.querySelectorAll(`.${TAG}`).forEach((tag) => tag.remove());
}
