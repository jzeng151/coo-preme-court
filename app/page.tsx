'use client';

import { useRef, useState } from 'react';
import { useCourt } from '@/lib/useCourt';
import { getClient } from '@/lib/client';
import { JudgeSeal, Skyline } from '@/components/juror-art';
import { CaseCard } from '@/components/juror-ballot';
import { Filing } from '@/components/juror-filing';
import './juror.css';

export default function Page() {
  const c = useCourt('phone');
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const disabled = !c.userId || !c.ready || Boolean(c.error) || busy;
  async function gallery(action: '🍅' | '🐦' | 'link') {
    if (disabled || lock.current) return;
    lock.current = true; setBusy(true); setNotice('');
    try {
      if (action === 'link') {
        const db = getClient();
        if (!db) throw new Error('Authentication is unavailable.');
        const { error } = await db.auth.linkIdentity({ provider: 'github', options: { redirectTo: `${location.origin}/` } });
        if (error) throw error;
        c.refresh();
      } else {
        await c.throwItem(action);
        setNotice(action === '🍅' ? 'Tomato thrown!' : 'Pigeon released!');
      }
    } catch (e) { setNotice(e && typeof e === 'object' && 'message' in e ? String(e.message) : 'The gallery is unavailable. Try again.'); }
    finally { lock.current = false; setBusy(false); }
  }
  return <main className="juror"><div className="jr-wrap">
    <header className="jr-header">
      <div className="jr-mast"><span className="jr-signal"/>NEW YORK CITY<span className="jr-edition">JUROR EDITION</span></div>
      <div className="jr-hero"><JudgeSeal/><div><h1>COO-PREME<br/>COURT</h1><div className="jr-caption">Office of the Pigeon Judge</div></div></div>
      <Skyline/>
    </header>
    <div className="jr-id"><span aria-hidden="true">🪪</span><span>{c.userId && c.alias ? `${c.alias}${c.esq ? ', Esq.' : ''}` : 'Juror pass pending'}</span></div>
    <CaseCard court={c}/>
    <Filing key={c.userId ?? 'anonymous'} court={c}/>
    <section className="jr-card" aria-labelledby="jr-gallery-title"><h2 className="jr-tab" id="jr-gallery-title">03 / THE GALLERY</h2><div className="jr-card-inner">
      <h3>From the back row</h3><p>Toss a reaction onto the big screen.</p>
      <div className="jr-actions"><button className="jr-button" disabled={disabled} onClick={() => gallery('🍅')}><span aria-hidden="true">🍅 </span>TOMATO</button><button className="jr-button" disabled={disabled} onClick={() => gallery('🐦')}><span aria-hidden="true">🐦 </span>PIGEON</button></div>
      <div className="jr-bar"><h3>Pass the bar</h3><p>{c.esq ? 'Your GitHub identity is linked. Counsel is recognized.' : 'Link GitHub to add “Esq.” to your juror badge.'}</p>{!c.esq && <button className="jr-button jr-link" disabled={disabled} onClick={() => gallery('link')}>LINK GITHUB ↗</button>}</div>
      <div role="status" className="jr-gallery-notice">{notice}</div>
    </div></section>
    <footer>✦ &nbsp; END OF JUROR COPY &nbsp; ✦</footer>
  </div></main>;
}
