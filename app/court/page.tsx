"use client";
import { useEffect, useRef, useState } from 'react';
import { useCourt } from '@/lib/useCourt';
import { getClient } from '@/lib/client';
import { Courtroom } from '@/components/stage/Courtroom';
import { Sprite } from '@/components/stage/Sprite';
import { ClerkLog, Evidence, JuryCode, Records, Tally, TypeLine } from '@/components/stage/Readout';
import { Reactions, useThrows } from '@/components/stage/Reactions';
import { judgePose, secondsLeft, selectCase, verdictSounds } from '@/components/stage/model.mjs';
import { StageSound } from '@/components/stage/sound';
import './stage.css';

export default function CourtPage() {
  const throws = useThrows();
  const court = useCourt('screen',throws.receive);
  const mixer = useRef<StageSound|null>(null);
  const [started, setStarted] = useState(false), [muted,setMuted] = useState(false);
  const [now,setNow] = useState(0), [busy,setBusy] = useState(false), [hostMessage,setHostMessage] = useState('');
  useEffect(()=>{
    setNow(Date.now());
    const id = setInterval(()=>setNow(Date.now()),250);
    return ()=>{clearInterval(id); mixer.current?.close(); mixer.current = null;};
  },[]);
  function start() {
    if (mixer.current) return;
    mixer.current = new StageSound(); mixer.current.start(); setStarted(true);
  }
  const take = selectCase(court.active,court.docket,now);
  const trial = take?.status==='on_trial', ruled = take?.status==='ruled';
  const seconds = trial ? secondsLeft(take.trial_ends_at,now) : null;
  const verdict = ruled ? take.verdict ?? 'RULING' : null;
  const speaking = ruled ? 'JUDGE PIGEON:' : take ? `CASE #${take.id} — PEOPLE v. ${take.alias || 'A JUROR'}` : 'FROM THE BENCH';
  const line = ruled ? take.sentence ?? 'The ruling is on record.' : take?.body ?? (court.error ? 'Court feed unavailable.' : court.ready ? 'The bench is open. File a hot take to call the next case.' : 'Connecting to the courtroom…');
  const clock = seconds === null ? '–:––' : `${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')}`;
  // useCourt counts the active trial or, between trials, the latest verdict.
  const {guilty:g,acquitted:a} = court;
  const cues = useRef({g,a});
  useEffect(()=>{cues.current = {g,a};},[g,a]);
  useEffect(()=>{
    if (!started || !take) return;
    if (trial) {mixer.current?.play('flutter'); return;}
    if (!ruled) return;
    const clips=verdictSounds(verdict,cues.current.g,cues.current.a);
    const ids=clips.map((clip,i)=>window.setTimeout(()=>mixer.current?.play(clip),i*120));
    ids.push(window.setTimeout(()=>mixer.current?.play('coo'),400));
    return ()=>ids.forEach(clearTimeout);
  },[started,take?.id,trial,ruled,verdict]);
  useEffect(()=>{if(started && seconds!==null && seconds>0 && seconds<=5) mixer.current?.tone(880);},[started,take?.id,seconds]);
  const priorVote=useRef({id:0,total:0});
  useEffect(()=>{
    const id=take?.id ?? 0, total=g+a;
    if(started && trial && priorVote.current.id===id && total>priorVote.current.total) mixer.current?.tone(660);
    priorVote.current={id,total};
  },[started,trial,take?.id,g,a]);
  async function advance() {
    const db=getClient(); if (!db || busy) return;
    setBusy(true); setHostMessage(''); mixer.current?.play('order');
    try {
      const {error}=await db.rpc('advance_court'); if (error) throw error;
      await court.refresh(); setHostMessage('Docket checked.');
    } catch(e) {setHostMessage(e && typeof e==='object' && 'message' in e ? String(e.message) : 'Could not advance the court.');}
    finally {setBusy(false);}
  }
  return <main className="stage-shell">
    <header className="stage-mast"><div className="stage-brand"><Sprite kind="scales"/><h1>COO-PREME COURT <small>OF NEW YORK</small></h1></div>
      <div className="stage-presence"><Sprite kind="pigeon"/><span><b>{court.ready && !court.error ? court.jurors : '—'}</b> JURORS IN SESSION</span></div></header>
    <div className="stage-grid"><article className="stage-board" aria-label="Current case">
      <div className="stage-slug"><span>COURTROOM • NY</span><strong>{court.error ? 'FEED OFFLINE' : !court.ready ? 'CONNECTING' : ruled ? 'VERDICT' : trial ? 'ON TRIAL' : take ? 'DELIBERATING' : 'IN RECESS'}</strong></div>
      <div className={started && ruled?'stage-shake':''} key={`${take?.id}:${ruled}`}><Courtroom pose={started && court.ready && !court.error ? judgePose(take) : null} ruling={started ? verdict : null} clock={clock}>
        {started && verdict && <div className={`stage-stamp ${verdict==='ACQUITTED'?'acquitted':''}`}>{verdict}</div>}
        <Reactions flights={throws.flights} done={throws.done} splat={()=>mixer.current?.play('splat')}/>
      </Courtroom></div>
      <div className="stage-dialog" aria-live="polite">
        {!started ? <div className="stage-start"><div><b>THE HONORABLE JUDGE PIGEON</b><p>Court is about to convene.</p></div><button onClick={start}>🔊 ALL RISE</button></div> : <>
          {take?.evidence_path && <Evidence key={take.evidence_path} path={take.evidence_path}/>}
          <b className="stage-speaker">{speaking}</b><p key={`${take?.id}/${line}`}><TypeLine text={line} delay={ruled?440:0}/></p>
          {ruled && take.precedent_id!=null && <b className="stage-citation">📜 CITING CASE #{take.precedent_id}</b>}
        </>}
      </div>
      <Tally guilty={g} acquitted={a} known={!!take && court.ready}/>
    </article><Records docket={court.docket} offenders={court.offenders}/></div>
    <footer className="stage-footer"><JuryCode/><ClerkLog logs={court.logs}/><div className="stage-controls">
      {started && <button onClick={()=>{mixer.current?.mute(!muted); setMuted(!muted);}} aria-pressed={muted}>{muted?'UNMUTE':'MUTE'}</button>}
      <button onClick={advance} disabled={!started || !getClient() || busy}>{busy?'CALLING…':'NEXT CASE'}</button>
    </div></footer>
    {(court.error || hostMessage) && <div className="stage-notice" role="status">{hostMessage || court.error}</div>}
  </main>;
}
