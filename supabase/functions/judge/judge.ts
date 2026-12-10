import { court, type Precedent } from './court.ts';
import { askJudge } from './model.ts';

const canned = [
  'Stand clear of the closing doors for six to eight weeks. Coo.',
  'The bodega owes you exactly one unsalted bagel. Coo.',
  'Court adjourned to a fifth-floor walk-up with no laundry. Coo.',
];

export type Options = {
  secret?: string;
  dbUrl: string;
  dbKey: string;
  openaiKey?: string;
  embed: (body: string) => Promise<unknown>;
  http: typeof fetch;
};

async function authenticated(expected: string, received: string | null) {
  if (!received) return false;
  const digest = (s: string) => crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  const [a, b] = await Promise.all([digest(expected), digest(received)]);
  const x = new Uint8Array(a), y = new Uint8Array(b);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

export async function handle(req: Request, options: Options): Promise<Response> {
  if (req.method !== 'POST') {
    return new Response('POST required', { status: 405, headers: { Allow: 'POST' } });
  }
  if (!options.secret?.trim()) return new Response('judge not configured', { status: 503 });
  if (!await authenticated(options.secret, req.headers.get('x-judge-secret'))) {
    return new Response('unauthorized', { status: 401 });
  }
  const event = await req.json().catch(() => null);
  if (
    event?.type !== 'UPDATE' || event.schema !== 'public' || event.table !== 'takes' ||
    !Number.isSafeInteger(event.record?.id) || event.record.id < 1
  ) return new Response('expected public.takes UPDATE', { status: 400 });
  const skip = () => new Response(null, { status: 204 });
  if (event.record.status !== 'deliberating' || event.old_record?.status === 'deliberating') {
    return skip();
  }
  if (!options.dbUrl || !options.dbKey) {
    return new Response('database not configured', { status: 503 });
  }
  const db = court(options.dbUrl, options.dbKey, options.http);
  const id: number = event.record.id;
  try {
    const take = await db.read(id);
    if (!take) return skip();
    const [g, a] = await Promise.all([db.count(id, true), db.count(id, false)]);
    let embedding: number[] | null = null, precedent: Precedent | null = null;
    try {
      embedding = await embedWithDeadline(options.embed, take.body);
      if (embedding) precedent = await db.precedent(id, embedding);
    } catch { /* Preserve a valid vector even if the precedent RPC failed. */ }
    let ruling = {
      verdict: g >= a ? 'GUILTY' : 'ACQUITTED',
      sentence: (precedent ? `Citing Case #${precedent.id}: ` : '') +
        canned[Math.floor(Math.random() * canned.length)],
    };
    if (options.openaiKey) {
      try {
        ruling = await askJudge(options.http, options.openaiKey, take.body, g, a, precedent);
      } catch { /* Keep the jury's ruling. */ }
    }
    if (
      !await db.rule(id, {
        ...ruling,
        status: 'ruled',
        ruled_at: new Date().toISOString(),
        embedding,
        precedent_id: precedent?.id ?? null,
      })
    ) return skip();
    try {
      await db.log(id, ruling.verdict, precedent);
    } catch {
      console.warn('judge: ruling saved; clerk log failed');
    }
    return new Response('ruled');
  } catch {
    return new Response('court database unavailable', { status: 503 });
  }
}

async function embedWithDeadline(embed: Options['embed'], body: string) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const value = await Promise.race([
      embed(body),
      new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), 6000);
      }),
    ]);
    const vector = value instanceof Float32Array ? Array.from(value) : value;
    return Array.isArray(vector) && vector.length === 384 && vector.every(Number.isFinite) &&
        vector.some((x) => x !== 0)
      ? vector as number[]
      : null;
  } finally {
    clearTimeout(timer);
  }
}
