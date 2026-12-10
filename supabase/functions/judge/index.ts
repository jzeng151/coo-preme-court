import { handle } from './judge.ts';

// Supabase Edge Runtime supplies this global (plain Deno does not).
declare const Supabase: {
  ai: {
    Session: new (
      model: 'gte-small',
    ) => { run(text: string, options: { mean_pool: true; normalize: true }): Promise<unknown> };
  };
};
let session: InstanceType<typeof Supabase.ai.Session> | undefined;
Deno.serve((request) =>
  handle(request, {
    secret: Deno.env.get('JUDGE_WEBHOOK_SECRET'),
    dbUrl: Deno.env.get('SUPABASE_URL') ?? '',
    dbKey: Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    openaiKey: Deno.env.get('OPENAI_API_KEY'),
    http: fetch,
    embed: async (body) => {
      session ??= new Supabase.ai.Session('gte-small');
      return await session.run(body, { mean_pool: true, normalize: true });
    },
  })
);
