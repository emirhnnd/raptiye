import { IntentError, callGemini, codeForStatus, type ErrorCode } from './gemini.ts';
import type { IntentRequest } from './prompt.ts';
import { decideByRules } from './rules.ts';

/** sunucu: vekil üzerinden, anahtar: kullanıcının kendi anahtarı, kural: yapay zekâsız */
export type Mode = 'sunucu' | 'anahtar' | 'kural';

const API = `${import.meta.env?.BASE_URL ?? '/'}api/niyet`;

export async function proxyReady(): Promise<boolean> {
  try {
    const r = await fetch(API, { signal: AbortSignal.timeout(6000) });
    return r.ok && (await r.json()).ready === true;
  } catch {
    return false;
  }
}

async function callProxy(req: IntentRequest): Promise<unknown> {
  let res: Response;
  try {
    res = await fetch(API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(req),
      signal: AbortSignal.timeout(25_000),
    });
  } catch (e) {
    throw new IntentError((e as Error).name === 'TimeoutError' ? 'timeout' : 'network', String(e));
  }
  const body = (await res.json().catch(() => ({}))) as { decision?: unknown; error?: ErrorCode };
  if (!res.ok) throw new IntentError(body.error ?? codeForStatus(res.status));
  return body.decision;
}

/** Niyetin ham kararı. Doğrulama ve önizleme apply.ts içindeki plan() ile yapılır. */
export async function decide(req: IntentRequest, mode: Mode, key: string): Promise<unknown> {
  if (mode === 'sunucu') return callProxy(req);
  if (mode === 'anahtar') return (await callGemini(key, req)).raw;
  return decideByRules(req);
}
