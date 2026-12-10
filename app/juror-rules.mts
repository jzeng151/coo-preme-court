export function ballotSeconds(end: string | null, now: number) {
  const remaining = end ? Date.parse(end) - now : 0;
  return Number.isFinite(remaining) ? Math.max(0, Math.ceil(remaining / 1000)) : 0;
}

export function takeLength(text: string) {
  return Array.from(text).length;
}
