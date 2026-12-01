export const compareStorageKey = "aroma.compare";

export function readCompareSelection() {
  try {
    const stored = JSON.parse(window.localStorage.getItem(compareStorageKey));
    if (Array.isArray(stored)) {
      const [first, second] = [stored[0], stored[1]].map((id) =>
        typeof id === "string" && id.trim() ? id : null);
      return [first, second === first ? null : second];
    }
  } catch {
    // Start with empty slots if storage is unavailable or invalid.
  }
  return [null, null];
}

export function saveCompareSelection(selection) {
  try {
    window.localStorage.setItem(compareStorageKey, JSON.stringify(selection));
    return true;
  } catch {
    return false;
  }
}
