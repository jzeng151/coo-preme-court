import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { getClient } from '@/lib/client';
import type { CourtState } from '@/lib/contract';

export function TypeLine({text, delay=0}: {text:string; delay?:number}) {
  const [length, setLength] = useState(0);
  useEffect(() => {
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const t = performance.now() + delay;
    const step = () => {
      const count = motion.matches ? text.length : Math.max(0, Math.floor((performance.now()-t)/18));
      setLength(Math.min(count,text.length));
      return count >= text.length;
    };
    if (step()) return;
    const id = window.setInterval(() => { if (step()) clearInterval(id); },32);
    return () => clearInterval(id);
  }, [text,delay]);
  return <><span aria-hidden="true">{text.slice(0,length)}<i className="stage-cursor"/></span><span className="stage-reader">{text}</span></>;
}

export function Evidence({path}: {path:string}) {
  const [broken,setBroken] = useState(false);
  const url = getClient()?.storage.from('evidence').getPublicUrl(path).data.publicUrl;
  if (!url || broken) return null;
  return <figure className="stage-exhibit"><img src={url} alt="Evidence filed with this case" onError={()=>setBroken(true)}/><figcaption>EXHIBIT A</figcaption></figure>;
}

export function JuryCode() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [host,setHost] = useState('');
  useEffect(() => {
    setHost(location.host);
    if (canvas.current) void QRCode.toCanvas(canvas.current,new URL('/',location.origin).href,
      {margin:4,scale:6,errorCorrectionLevel:'M',color:{dark:'#1a1c2c',light:'#ffffff'}}).catch(()=>{});
  }, []);
  return <a href="/" className="stage-qr"><canvas ref={canvas} aria-label="QR code to join the jury"/><span><b>SCAN FOR<br/>JURY DUTY</b><small>{host}</small></span></a>;
}

export function Tally({guilty,acquitted,known}: {guilty:number;acquitted:number;known:boolean}) {
  const sum = guilty + acquitted;
  return <div className="stage-tally" aria-label="Jury vote tally">{([['GUILTY',guilty],['ACQUITTED',acquitted]] as const).map(([label,count]) =>
    <div key={label}><div className="stage-bar-label"><b>{label}</b><span>{known ? count : '—'}</span></div>
      <div className="stage-bar" aria-hidden="true"><i style={{width:`${known && sum ? Math.round(count/sum*100) : 0}%`}}/></div></div>)}</div>;
}

export function Records({docket,offenders}: Pick<CourtState,'docket'|'offenders'>) {
  return <aside className="stage-records" aria-label="Court records">
    <section><div className="stage-rubric"><span>COURT RECORDS</span><span>01 / 02</span></div><h2>The docket</h2>
      {docket.length ? <ol>{docket.slice(0,5).map(t=><li className="stage-docket-row" key={t.id} title={t.body}><b>#{t.id}</b><span>{t.body}</span><em>{t.verdict}</em></li>)}</ol> : <p>Awaiting the first ruling.</p>}
    </section>
    <section><div className="stage-rubric"><span>JURY REGISTER</span><span>02 / 02</span></div><h2>Repeat offenders</h2>
      {offenders.length ? <ol>{offenders.slice(0,5).map(o=><li key={o.alias}><span>{o.alias}</span> <b title={`${o.convictions} convictions in ${o.cases} cases`}>{o.convictions}/{o.cases}</b></li>)}</ol> : <p>No convictions on record.</p>}
      {!!offenders.length && <small>Convictions / cases</small>}
    </section>
  </aside>;
}

export function ClerkLog({logs}: Pick<CourtState,'logs'>) {
  type Entry = CourtState['logs'][number];
  const [entry,setEntry] = useState<Entry|null>(null);
  // Keep payloads, not indexes: a pending ticker item can age out of the query.
  const queue = useRef<Entry[]>([]), latest = useRef<number|null>(null);
  useEffect(() => {
    const entries = [...logs].sort((a,b)=>a.id-b.id);
    if (!entries.length) return;
    const newest = entries[entries.length-1].id;
    if (latest.current === null) setEntry(entries[entries.length-1]);
    else queue.current.push(...entries.filter(x=>x.id > latest.current!));
    latest.current = newest;
  },[logs]);
  useEffect(()=>{
    const tick = setInterval(()=>{const n=queue.current.shift(); if(n) setEntry(n);},2000);
    return ()=>clearInterval(tick);
  },[]);
  return <section className="stage-log"><h2>CLERK’S LOG</h2><div className="stage-feed" role="log"><p key={entry?.id}>{entry ? <><b>[{entry.feature.toUpperCase()}]</b> {entry.message}</> : 'Waiting for court activity.'}</p></div></section>;
}
