// Small DOM-building helpers shared by the render modules. No listeners, no state.

export const $ = (id) => document.getElementById(id);

export function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

// Same hour format as the bars and tickets.
export function formatHours(hours) {
  return `${hours} h`;
}

export function prefersReducedMotion() {
  return Boolean(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
}

// Finds an element by id or builds it with `make` and places it with `place`.
export function ensure(id, make, place) {
  let node = $(id);
  if (!node) {
    node = make();
    node.id = id;
    place(node);
  }
  return node;
}
