/** False during SSR and in browsers that block storage (e.g. some private modes). */
export function canUseStorage(): boolean {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
}

/** Stores a setting, or nothing while it is what the visitor would get anyway. */
export function saveUnlessDefault<T>(key: string, value: T, defaults: T): void {
  try {
    const raw = JSON.stringify(value);
    if (raw === JSON.stringify(defaults)) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, raw);
  } catch {
    // Storage can be full or blocked.
  }
}
