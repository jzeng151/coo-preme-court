/** @typedef {import('../../lib/contract').Take} Take */
/** @param {Take|null} active @param {Take[]} docket @param {number} now @returns {Take|null} */
export function selectCase(active, docket, now) {
  if (active?.status === 'on_trial' || active?.status === 'deliberating') return active;
  const recent = active?.status === 'ruled' ? active : docket[0];
  return recent?.ruled_at && Date.parse(recent.ruled_at) + 10_000 > now ? recent : null;
}

/** @param {Take|null} take */
export function judgePose(take) {
  if (take?.status === 'on_trial') return 'listening';
  if (take?.status === 'deliberating') return 'skeptical';
  if (take?.status === 'ruled') {
    switch (take.verdict) {
      case 'GUILTY': return 'guilty';
      case 'ACQUITTED': return 'not_guilty';
      case 'CONTEMPT OF COURT': return 'angry';
      case 'MISTRIAL': return 'shocked';
    }
  }
  return 'neutral';
}

/** @param {string|null|undefined} deadline @param {number} now */
export function secondsLeft(deadline, now) {
  if (!deadline || !Number.isFinite(Date.parse(deadline))) return null;
  return Math.max(0, Math.ceil((Date.parse(deadline) - now) / 1000));
}

/** @param {string|null} verdict @param {number} guilty @param {number} acquitted */
export function verdictSounds(verdict, guilty, acquitted) {
  /** @type {('gavel'|'gasp'|'cheer'|'boo')[]} */
  const sounds = ['gavel'];
  if (verdict === 'CONTEMPT OF COURT' || (verdict === 'ACQUITTED' && guilty > acquitted) ||
      (verdict === 'GUILTY' && acquitted > guilty)) sounds.push('gasp');
  if (verdict === 'ACQUITTED') sounds.push('cheer');
  if (verdict === 'GUILTY') sounds.push('boo');
  return sounds;
}
