// Link_Writer: browser I/O only. Builds no DOM and holds no state.

export function writeShareHash(hash) {
  history.replaceState(null, '', '#' + hash);
}

export async function copyCurrentUrl() {
  try {
    await navigator.clipboard.writeText(location.href);
    return true;
  } catch {
    return false;
  }
}
