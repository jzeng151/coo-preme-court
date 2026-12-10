import type { Take } from '../../lib/contract';

export function selectCase(active: Take | null, docket: Take[], now: number): Take | null {
  if (active?.status === 'on_trial' || active?.status === 'deliberating') return active;
  const recent = active?.status === 'ruled' ? active : docket[0];
  return recent?.ruled_at && Date.parse(recent.ruled_at) + 10_000 > now ? recent : null;
}

export function secondsLeft(deadline: string | null | undefined, now: number) {
  if (!deadline || !Number.isFinite(Date.parse(deadline))) return null;
  return Math.max(0, Math.ceil((Date.parse(deadline) - now) / 1000));
}

export function verdictSounds(verdict: string | null, guilty: number, acquitted: number) {
  const sounds: ('gavel' | 'gasp' | 'cheer' | 'boo')[] = ['gavel'];
  if (verdict === 'CONTEMPT OF COURT' || (verdict === 'ACQUITTED' && guilty > acquitted) ||
      (verdict === 'GUILTY' && acquitted > guilty)) sounds.push('gasp');
  if (verdict === 'ACQUITTED') sounds.push('cheer');
  if (verdict === 'GUILTY') sounds.push('boo');
  return sounds;
}
