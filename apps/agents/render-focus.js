// Focus keeping across table re-renders. Reads and moves focus only; no listeners.

// Records which table field (or count button) has focus, with its caret, before a re-render.
// Returns null when focus is elsewhere.
export function captureFieldFocus() {
  const active = document.activeElement;
  if (!active?.dataset) return null;
  if (active.matches?.('input[data-kind]')) {
    let start = null;
    let end = null;
    try {
      start = active.selectionStart;
      end = active.selectionEnd;
    } catch {
      // number inputs have no selection API
    }
    const { kind, task, agent } = active.dataset;
    return { selector: 'input', kind, task, agent, start, end };
  }
  if (active.matches?.('select[data-kind]')) return { selector: 'select', kind: active.dataset.kind, agent: active.dataset.agent };
  if (active.classList?.contains('count-choice')) return { selector: 'count', count: active.dataset.count };
  return null;
}

// Puts focus (and caret) back on the matching recreated control.
export function restoreFieldFocus(saved) {
  if (!saved) return;
  let target = null;
  if (saved.selector === 'count') {
    target = document.querySelector(`.count-choice[data-count="${saved.count}"]`);
  } else if (saved.selector === 'select') {
    target = [...document.querySelectorAll('select[data-kind]')].find(
      (node) => node.dataset.kind === saved.kind && node.dataset.agent === saved.agent,
    );
  } else {
    target = [...document.querySelectorAll('input[data-kind]')].find(
      (node) =>
        node.dataset.kind === saved.kind && node.dataset.task === saved.task && node.dataset.agent === saved.agent,
    );
  }
  if (!target) return;
  target.focus();
  if (saved.start !== null && saved.start !== undefined) {
    try {
      target.setSelectionRange(saved.start, saved.end);
    } catch {
      // not supported for this input type
    }
  }
}

// After a row is removed and the table re-rendered: focus the name input now at `index`
// (the next row), else the previous row's, else "+ Add task". Returns the focused node.
export function focusAfterRemove(index) {
  const names = [...document.querySelectorAll('#hours-body input[data-kind="task-name"]')];
  const target = names[index] ?? names[index - 1] ?? document.querySelector('.add-task');
  target?.focus();
  return target ?? null;
}

// After a row is added: back to "+ Add task" so repeated adds stay on the keyboard path.
// At the limit the button is disabled, so the new (last) row's name input gets focus instead.
export function focusAfterAdd() {
  const add = document.querySelector('.add-task');
  if (add && !add.disabled) {
    add.focus();
    return add;
  }
  const names = [...document.querySelectorAll('#hours-body input[data-kind="task-name"]')];
  const last = names[names.length - 1];
  last?.focus();
  return last ?? null;
}
