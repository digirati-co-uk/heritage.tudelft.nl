const memoryStorage = new Map<string, string>();

export function createSeed() {
  return Math.floor((Date.now() + Math.random() * 1000) % 2147483647) || 1;
}

export function getSessionJSON<T>(key: string) {
  const value = getSessionValue(key);
  if (!value) return undefined;

  try {
    return JSON.parse(value) as T;
  } catch {
    return undefined;
  }
}

export function setSessionJSON(key: string, value: unknown) {
  setSessionValue(key, JSON.stringify(value));
}

function getSessionValue(key: string) {
  const fallbackValue = memoryStorage.get(key);

  try {
    if (typeof sessionStorage === "undefined") return fallbackValue;
    return sessionStorage.getItem(key) || fallbackValue;
  } catch {
    return fallbackValue;
  }
}

function setSessionValue(key: string, value: string) {
  memoryStorage.set(key, value);

  try {
    if (typeof sessionStorage === "undefined") return;
    sessionStorage.setItem(key, value);
  } catch {
    // Ignore storage quota and private-mode failures.
  }
}
