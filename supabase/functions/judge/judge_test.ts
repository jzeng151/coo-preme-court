import assert from 'node:assert/strict';
import { handle, type Options } from './judge.ts';

// Simulate only the external transports; exercise the complete HTTP handler.
const vector = Array.from({ length: 384 }, (_, i) => i === 0 ? 1 : 0);
function fixture(
  settings: {
    winner?: boolean;
    active?: boolean;
    rpc?: number;
    voteError?: boolean;
    badCount?: boolean;
    ai?: unknown;
    failRpc?: boolean;
    embed?: Options['embed'];
    aiStatus?: number;
    logError?: boolean;
  } = {},
) {
  const writes: Record<string, unknown>[] = [],
    logs: unknown[] = [],
    embedded: string[] = [],
    prompts: string[] = [];
  const contacted: string[] = [];
  const respond = (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input)), p = url.searchParams;
    contacted.push(url.pathname);
    if (url.host === 'api.openai.com') {
      prompts.push(String(init?.body));
      return Response.json({ choices: [{ message: { content: JSON.stringify(settings.ai) } }] }, {
        status: settings.aiStatus || 200,
      });
    }
    assert.equal(url.host, 'db.test');
    assert.equal(new Headers(init?.headers).get('apikey'), 'service-test-only');
    if (url.pathname === '/rest/v1/takes') {
      assert.equal(p.get('id'), 'eq.7');
      assert.equal(p.get('status'), 'eq.deliberating');
      if (init?.method === 'PATCH') {
        assert.equal(new Headers(init.headers).get('prefer'), 'return=representation');
        writes.push(JSON.parse(String(init.body)));
        return Response.json(settings.winner === false ? [] : [{ id: 7 }]);
      }
      return Response.json(
        settings.active === false ? [] : [{ id: 7, body: 'Pizza deserves pineapple.' }],
      );
    }
    if (url.pathname === '/rest/v1/votes') {
      assert.equal(init?.method, 'HEAD');
      assert.equal(p.get('take_id'), 'eq.7');
      assert.equal(new Headers(init.headers).get('prefer'), 'count=exact');
      return new Response(null, {
        status: settings.voteError ? 503 : 200,
        headers: {
          'content-range': settings.badCount
            ? '*/*'
            : (p.get('guilty') === 'eq.true' ? '0-999/1150' : '0-999/1200'),
        },
      });
    }
    if (url.pathname.endsWith('/rpc/find_precedent')) {
      assert.deepEqual(JSON.parse(String(init?.body)), { query: vector, exclude: 7 });
      return Response.json([{
        id: 5,
        body: 'Pineapple pie forever.',
        verdict: 'ACQUITTED',
        similarity: settings.rpc ?? 0.95,
      }], { status: settings.failRpc ? 500 : 200 });
    }
    assert.equal(url.pathname, '/rest/v1/court_log');
    logs.push(...JSON.parse(String(init?.body)));
    return new Response(null, { status: settings.logError ? 500 : 201 });
  };
  const options: Options = {
    secret,
    dbUrl: 'https://db.test',
    dbKey: 'service-test-only',
    http: (input, init) => Promise.resolve(respond(input, init)),
    openaiKey: settings.ai !== undefined ? 'local-fixture' : undefined,
    embed: settings.embed ?? ((body) => {
      embedded.push(body);
      return Promise.resolve(vector);
    }),
  };
  return { options, contacted, writes, logs, embedded, prompts };
}

Deno.test('deliberating case uses stored take, full vote counts and matching precedent without an OpenAI key', async () => {
  const f = fixture();
  const r = await handle(request(), f.options);
  assert.equal(r.status, 200);
  assert.deepEqual(f.embedded, ['Pizza deserves pineapple.']);
  assert.equal(f.writes[0].status, 'ruled');
  assert.equal(f.writes[0].verdict, 'ACQUITTED');
  assert.equal(f.writes[0].precedent_id, 5);
  assert.deepEqual(f.writes[0].embedding, vector);
  assert.match(String(f.writes[0].sentence), /Case #5/);
  assert.ok(!Number.isNaN(Date.parse(String(f.writes[0].ruled_at))));
  assert.equal(f.logs.length, 2);
  assert.equal(f.prompts.length, 0);
});

Deno.test('OpenAI can overrule the jury, and sees only the database case and qualifying precedent', async () => {
  const ruling = { verdict: 'GUILTY', sentence: 'Case #5 got overturned on the Q train. Coo.' };
  const f = fixture({ ai: ruling });
  assert.equal((await handle(request(), f.options)).status, 200);
  assert.equal(f.writes[0].sentence, ruling.sentence);
  assert.equal(f.writes[0].verdict, ruling.verdict);
  assert.match(f.prompts[0], /Pizza deserves pineapple/);
  assert.match(f.prompts[0], /Pineapple pie forever/);
  assert.doesNotMatch(f.prompts[0], /untrusted payload/);
});

const secret = 'local-test-fixture-not-a-deployment-secret';
const event = {
  type: 'UPDATE',
  schema: 'public',
  table: 'takes',
  record: { id: 7, body: 'untrusted payload', status: 'deliberating' },
};
function request(payload: unknown = event, credential: string | null = secret) {
  const headers = new Headers({ 'content-type': 'application/json' });
  if (credential !== null) headers.set('x-judge-secret', credential);
  return new Request('https://judge.test', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
}
Deno.test('irrelevant updates and expired or duplicate deliveries never log a second ruling', async () => {
  const f = fixture();
  for (
    const payload of [{ ...event, record: { ...event.record, status: 'ruled' } }, {
      ...event,
      old_record: { status: 'deliberating' },
    }]
  ) {
    assert.equal((await handle(request(payload), f.options)).status, 204);
  }
  for (
    const payload of [
      null,
      { ...event, schema: 'foreign' },
      { ...event, type: 'INSERT' },
      { ...event, table: 'votes' },
      { ...event, record: { id: '7' } },
      { ...event, record: { id: -7 } },
    ]
  ) {
    assert.equal((await handle(request(payload), f.options)).status, 400);
  }
  assert.deepEqual(f.contacted, []);
  const stale = fixture({ active: false });
  assert.equal((await handle(request(), stale.options)).status, 204);
  assert.deepEqual(stale.contacted, ['/rest/v1/takes']);
  const late = fixture({ winner: false });
  assert.equal((await handle(request(), late.options)).status, 204);
  assert.deepEqual(late.logs, []);
});

Deno.test('vote count failures cannot masquerade as a zero-vote tie', async () => {
  for (const params of [{ voteError: true }, { badCount: true }]) {
    const f = fixture(params);
    assert.equal((await handle(request(), f.options)).status, 503);
    assert.deepEqual(f.writes, []);
  }
});

Deno.test('no made-up embeddings or weak precedent; a failed RPC preserves a valid vector', async () => {
  for (
    const embed of [
      () => Promise.reject(new Error('model unavailable')),
      () => Promise.resolve([1]),
      () => Promise.resolve(Array(384).fill(NaN)),
      () => Promise.resolve(Array(384).fill(0)),
    ]
  ) {
    const f = fixture({ embed });
    assert.equal((await handle(request(), f.options)).status, 200);
    assert.equal(f.writes[0].embedding, null);
    assert.equal(f.writes[0].precedent_id, null);
    assert.ok(!f.contacted.includes('/rest/v1/rpc/find_precedent'));
  }
  for (const params of [{ rpc: 0.85 }, { failRpc: true }]) {
    const f = fixture(params);
    assert.equal((await handle(request(), f.options)).status, 200);
    assert.deepEqual(f.writes[0].embedding, vector);
    assert.equal(f.writes[0].precedent_id, null);
    assert.equal(f.logs.length, 1);
  }
});

Deno.test('invalid or unavailable OpenAI output falls back to the jury; model data cannot supply database fields', async () => {
  const good = {
    verdict: 'CONTEMPT OF COURT',
    sentence: 'Case #5 says cool it, pal. Coo.',
    status: 'pending',
    embedding: [-1],
  };
  for (
    const ai of [null, { ...good, verdict: 'MISTRIAL' }, { ...good, sentence: 'Coo.' }, {
      ...good,
      sentence: 'Case #5. Coo coo.',
    }, { ...good, sentence: 'Case #5 ' + 'subway '.repeat(28) + 'coo.' }]
  ) {
    const f = fixture({ ai });
    assert.equal((await handle(request(), f.options)).status, 200);
    assert.equal(f.writes[0].verdict, 'ACQUITTED');
  }
  const down = fixture({ ai: good, aiStatus: 429 });
  assert.equal((await handle(request(), down.options)).status, 200);
  assert.equal(down.writes[0].verdict, 'ACQUITTED');
  const valid = fixture({ ai: good });
  assert.equal((await handle(request(), valid.options)).status, 200);
  assert.equal(valid.writes[0].verdict, 'CONTEMPT OF COURT');
  assert.equal(valid.writes[0].status, 'ruled');
  assert.deepEqual(valid.writes[0].embedding, vector);
});

Deno.test('public requests cannot reach service-role operations, even when configuration is missing', async () => {
  for (
    const [configured, supplied, status] of [[secret, null, 401], [secret, 'wrong', 401], [
      undefined,
      null,
      503,
    ]] as const
  ) {
    const response = await handle(request(event, supplied), {
      secret: configured,
      dbUrl: '',
      dbKey: '',
      embed: () => Promise.reject(),
      http: () => {
        throw new Error('unexpected network');
      },
    });
    assert.equal(response.status, status);
  }
});
