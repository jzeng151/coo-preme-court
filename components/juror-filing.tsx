import { useRef, useState, type FormEvent } from 'react';
import { getClient } from '@/lib/client';
import type { CourtState } from '@/lib/contract';
import { takeLength } from '@/app/juror-rules.mjs';
import { preparePhoto } from './juror-evidence';

type Exhibit = { file: File; path: string };
function message(e: unknown) {
  return e && typeof e === 'object' && 'message' in e ? String(e.message) : 'Please try again.';
}
export function Filing({ court: c }: { court: CourtState }) {
  const [text, setText] = useState('');
  const [photo, setPhoto] = useState<File | null>(null);
  const [uploaded, setUploaded] = useState<Exhibit | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [receipt, setReceipt] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);
  const lock = useRef(false);
  const length = takeLength(text);
  const valid = takeLength(text.trim()) >= 5 && length <= 140;
  const disabled = !c.ready || !c.userId || Boolean(c.error) || busy;
  async function fileTake(e: FormEvent) {
    e.preventDefault();
    const db = getClient();
    if (!db || disabled || lock.current || !c.userId || !valid) return;
    lock.current = true; setBusy(true); setError(''); setReceipt('');
    try {
      // The DB verifies the object exists. Reuse a successful upload if filing is rate-limited.
      let path = photo && uploaded?.file === photo ? uploaded.path : null;
      if (photo && !path) {
        const blob = await preparePhoto(photo);
        path = `${c.userId}/${Date.now()}.jpg`;
        const { error } = await db.storage.from('evidence').upload(path, blob, { contentType: 'image/jpeg', upsert: false });
        if (error) throw error;
        setUploaded({ file: photo, path });
      }
      const { error } = await db.from('takes').insert({ author: c.userId, body: text.trim(), evidence_path: path });
      if (error) throw error;
      c.refresh(); setUploaded(null); setText(''); setPhoto(null);
      if (fileInput.current) fileInput.current.value = '';
      setReceipt('Filed! Your take is on the docket.');
    } catch (e) {
      setError(message(e));
    } finally { lock.current = false; setBusy(false); }
  }
  return <section className="jr-card" aria-labelledby="jr-file-title"><h2 className="jr-tab" id="jr-file-title">02 / FILING DESK</h2>
    <form className="jr-card-inner" onSubmit={fileTake}>
      <label className="jr-heading" htmlFor="jr-take">File a hot take</label>
      <p id="jr-rules">One take per minute. Make your case in 5–140 characters.</p>
      <textarea id="jr-take" value={text} placeholder="A bagel is just a sandwich…" rows={3} aria-describedby="jr-rules jr-count" disabled={disabled} onChange={e => { setText(Array.from(e.target.value).slice(0,140).join('')); setReceipt(''); }}/>
      <div className="jr-count" id="jr-count">{length} / 140</div>
      <label className="jr-attachment" htmlFor="jr-evidence">+ Attach evidence <span>(optional)</span></label>
      <input type="file" id="jr-evidence" ref={fileInput} accept="image/jpeg" disabled={disabled} aria-describedby="jr-photo-help" onChange={e => { setUploaded(null); setPhoto(e.target.files?.[0] ?? null); setError(''); }} />
      <p className="jr-help" id="jr-photo-help">Public JPEG · up to 4 MB. Filing uploads the photo publicly, even if your take is rejected.</p>
      {error && <p className="jr-error" role="alert"><strong>CLERK’S NOTICE</strong><br/>{error}</p>}
      <button className="jr-button jr-file" type="submit" disabled={disabled || !valid}>{busy ? 'FILING…' : 'FILE IT →'}</button>
      {receipt && <p className="jr-receipt" role="status">{receipt}</p>}
    </form>
  </section>;
}
