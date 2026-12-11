import { useEffect, useRef, useState } from 'react';
import type { CourtState, Take } from '@/lib/contract';
import { getClient } from '@/lib/client';
import { ballotSeconds, safeEvidencePath } from '@/app/juror-rules.mjs';

function Exhibit({ trial }: { trial: Take }) {
  const [failed, setFailed] = useState(false);
  const path = safeEvidencePath(trial.author, trial.evidence_path);
  const src = path && getClient()?.storage.from('evidence').getPublicUrl(path).data.publicUrl;
  if (!src) return null;
  return <details className="jr-exhibit"><summary>View evidence photo</summary>{failed ? <p>Photo unavailable.</p> : <img loading="lazy" src={src} alt={`Evidence submitted for case ${trial.id}`} onError={() => setFailed(true)}/>}</details>;
}

export function Ballot({ court: c, trial }: { court: CourtState; trial: Take }) {
  const [now, setNow] = useState(() => Date.now());
  const [sealedHere, setSealedHere] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const lock = useRef(false);
  useEffect(() => {
    if (trial.status !== 'on_trial') return;
    const tick = () => setNow(Date.now());
    const timer = window.setInterval(tick, 250);
    document.addEventListener('visibilitychange', tick);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', tick); };
  }, [trial.status]);
  const seconds = ballotSeconds(trial.trial_ends_at, now);
  const open = trial.status === 'on_trial' && seconds > 0;
  const sealed = c.sealed || sealedHere;
  const disabled = !open || !c.ready || !c.userId || Boolean(c.error) || sealed || pending;
  async function vote(guilty: boolean) {
    const db = getClient();
    if (disabled || !db || lock.current || !ballotSeconds(trial.trial_ends_at, Date.now())) return;
    lock.current = true;
    setPending(true); setError('');
    try {
      const result = await db.from('votes').insert({ take_id: trial.id, voter: c.userId, guilty });
      if (result.error && result.error.code !== '23505') throw result.error;
      setSealedHere(true);
      if (!result.error) navigator.vibrate?.(30);
      c.refresh();
    } catch (e) {
      setError(e && typeof e === 'object' && 'message' in e ? String(e.message) : 'The clerk could not seal your ballot.');
      c.refresh();
    } finally { lock.current = false; setPending(false); }
  }
  return <>
    <div className="jr-meta"><span>CASE #{trial.id}</span><span className="jr-clock" role="timer" aria-label={`${seconds} seconds left`}>{open ? `${seconds}s LEFT` : 'CLOSED'}</span></div>
    <div className="jr-liner">People v. {trial.alias}</div>
    <blockquote>“{trial.body}”</blockquote>
    <Exhibit trial={trial}/>
    <div className="jr-tally"><span>Guilty: {c.guilty}</span><span>Acquitted: {c.acquitted}</span></div>
    <div className="jr-actions"><button className="jr-button jr-guilty" disabled={disabled} onClick={() => vote(true)}>GUILTY</button><button className="jr-button jr-acquitted" disabled={disabled} onClick={() => vote(false)}>ACQUITTED</button></div>
    <p className="jr-ballot-note" role="status">{sealed ? 'YOUR VOTE IS SEALED' : pending ? 'Sealing your vote…' : open ? 'Bad take? Guilty. Correct take? Acquitted.' : 'Voting closed. The judge is deliberating.'}</p>
    {error && <p className="jr-error" role="alert">{error}</p>}
  </>;
}

export function CaseCard({ court: c }: { court: CourtState }) {
  const latest = c.docket[0];
  return <section className="jr-card" aria-labelledby="jr-case-title">
    <h2 className="jr-tab" id="jr-case-title">01 / CURRENT CASE</h2>
    <div className="jr-card-inner">
      {c.error ? <><div className="jr-meta">CLERK’S NOTICE</div><h3>Court unavailable</h3><p className="jr-error" role="alert">{c.error}</p><button type="button" className="jr-button" onClick={() => location.reload()}>RECONNECT</button></> : !c.ready ? <><h3>Taking roll…</h3><p>The clerk is opening your juror file.</p></> : c.active ? <Ballot key={`${c.userId}-${c.active.id}`} court={c} trial={c.active}/> : latest ? <><div className="jr-meta">LAST RULING · CASE #{latest.id}</div><h3 className="jr-stamp">{latest.verdict ?? 'Case closed'}</h3><blockquote>“{latest.body}”</blockquote><p><strong>Judge Pigeon:</strong> {latest.sentence}</p>{latest.precedent_id != null && <p>Citing case #{latest.precedent_id}</p>}</> : <><div className="jr-meta">COURT IN RECESS</div><h3>The bench is clear.</h3><p>File a hot take below. Your ballot opens when the clerk calls a case.</p></>}
    </div>
  </section>;
}
