/** Vekil sunucu: anahtar yalnızca sunucuda durur, tarayıcıya hiç gitmez. */
import { z } from 'zod';
import { IntentError, callGemini } from './gemini.ts';
import { MAX_UTTERANCE } from './prompt.ts';
import { BoxSchema } from './schema.ts';

const Body = z.object({
  utterance: z.string().trim().min(1).max(MAX_UTTERANCE),
  boxes: z.array(BoxSchema).max(60),
  selectedId: z.string().max(40).optional(),
  previous: z.object({ utterance: z.string().max(MAX_UTTERANCE * 2), say: z.string().max(300) }).optional(),
  now: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/),
});

const LIMIT = 20;
const hits = new Map<string, { n: number; reset: number }>();

/** IP başına dakikada 20 istek. Sunucu örneği başına tutulur; ücretsiz kotayı korumaya yeter. */
function limited(ip: string, now: number): boolean {
  const h = hits.get(ip);
  if (!h || h.reset < now) {
    if (hits.size > 5000) hits.clear();
    hits.set(ip, { n: 1, reset: now + 60_000 });
    return false;
  }
  return ++h.n > LIMIT;
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

export function handleStatus(key: string | undefined): Response {
  return json({ ready: Boolean(key) });
}

export async function handleIntent(req: Request, key: string | undefined, doFetch: typeof fetch = fetch): Promise<Response> {
  if (!key) return json({ error: 'server' }, 501);
  if (limited(req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'yerel', Date.now())) return json({ error: 'quota' }, 429);
  const raw = await req.text();
  if (raw.length > 60_000) return json({ error: 'server' }, 413);
  let body: z.infer<typeof Body>;
  try {
    body = Body.parse(JSON.parse(raw));
  } catch {
    return json({ error: 'server' }, 400);
  }
  try {
    const { raw: decision } = await callGemini(key, body, 20_000, doFetch);
    return json({ decision });
  } catch (e) {
    const code = e instanceof IntentError ? e.code : 'server';
    // Sunucu anahtarı bozuksa ayrıntı sızdırma; kullanıcı kendi anahtarını girebilir.
    return json({ error: code }, 502);
  }
}
