// PostgREST transport. Only these fixed paths receive service-role credentials.
export function court(url: string, key: string, http: typeof fetch) {
  async function rest(path: string, init: RequestInit = {}) {
    const headers = new Headers(init.headers);
    headers.set('apikey', key);
    headers.set('authorization', `Bearer ${key}`);
    if (init.body) headers.set('content-type', 'application/json');
    const response = await http(`${url}/rest/v1/${path}`, {
      ...init,
      headers,
      redirect: 'error',
      signal: AbortSignal.timeout(3000),
    });
    if (!response.ok) throw new Error('database request failed');
    return response;
  }
  const pending = (id: number) => `takes?id=eq.${id}&status=eq.deliberating`;
  return {
    async read(id: number): Promise<{ id: number; body: string } | undefined> {
      const rows = await (await rest(`${pending(id)}&select=id,body`)).json();
      if (
        !Array.isArray(rows) ||
        (rows.length && (rows[0]?.id !== id || typeof rows[0]?.body !== 'string'))
      ) throw new Error('unexpected take');
      return rows[0];
    },
    async count(id: number, guilty: boolean) {
      const r = await rest(`votes?take_id=eq.${id}&guilty=eq.${guilty}&select=take_id`, {
        method: 'HEAD',
        headers: { prefer: 'count=exact' },
      });
      const match = /\/(\d+)$/.exec(r.headers.get('content-range') ?? '');
      if (!match || !Number.isSafeInteger(Number(match[1]))) {
        throw new Error('missing exact vote count');
      }
      return Number(match[1]);
    },
    async precedent(id: number, embedding: number[]): Promise<Precedent | null> {
      const rows = await (await rest('rpc/find_precedent', {
        method: 'POST',
        body: JSON.stringify({ query: embedding, exclude: id }),
      })).json();
      const p = rows?.[0];
      return p && Number.isSafeInteger(p.id) && p.id > 0 && p.id !== id &&
          typeof p.body === 'string' && typeof p.verdict === 'string' &&
          typeof p.similarity === 'number' && p.similarity > 0.85
        ? { id: p.id, body: p.body, verdict: p.verdict }
        : null;
    },
    async rule(id: number, fields: Record<string, unknown>) {
      const rows = await (await rest(`${pending(id)}&select=id`, {
        method: 'PATCH',
        headers: { prefer: 'return=representation' },
        body: JSON.stringify(fields),
      })).json();
      if (!Array.isArray(rows)) throw new Error('unexpected update result');
      return rows[0]?.id === id;
    },
    async log(id: number, verdict: string, precedent: Precedent | null) {
      const rows = [{ feature: 'Edge Function', message: `Case #${id}: ${verdict}` }];
      if (precedent) {
        rows.push({ feature: 'pgvector', message: `Precedent found: Case #${precedent.id}` });
      }
      await rest('court_log', { method: 'POST', body: JSON.stringify(rows) });
    },
  };
}
export type Precedent = { id: number; body: string; verdict: string };
