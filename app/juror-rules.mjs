/** @param {string|null} end @param {number} now */
export function ballotSeconds(end, now) {
  const remaining = end ? Date.parse(end) - now : 0;
  return Number.isFinite(remaining) ? Math.max(0, Math.ceil(remaining / 1000)) : 0;
}

/** @param {string} text */
export function takeLength(text) {
  return Array.from(text).length;
}

/** @param {string} author @param {string|null} path */
export function safeEvidencePath(author, path) {
  if (!path || !/^[0-9a-f-]{36}$/i.test(author)) return null;
  const [folder, name, ...extra] = path.split('/');
  return folder === author && !extra.length && /^[\w-]+\.(?:jpe?g|png|webp)$/i.test(name ?? '') ? path : null;
}
