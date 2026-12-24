import { RESPONSE_SCHEMA, SYSTEM, buildUserMessage, type IntentRequest } from './prompt.ts';

/** Sabit model + sıcaklık 0 + sabit tohum: aynı istek, olabildiğince aynı karar. */
export const MODEL = 'gemini-3.5-flash-lite';
const ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models';

export type ErrorCode = 'timeout' | 'network' | 'key' | 'quota' | 'busy' | 'bad-output' | 'server';

export const ERROR_TEXT: Record<ErrorCode, string> = {
  timeout: 'Yapay zekâ zamanında yanıt vermedi.',
  network: 'Yapay zekâya ulaşılamadı. İnternet bağlantını kontrol et.',
  key: 'Gemini anahtarı kabul edilmedi. Ayarlardan anahtarını kontrol et.',
  quota: 'Yapay zekânın istek sınırı doldu. Bir dakika sonra yeniden dene.',
  busy: 'Yapay zekâ şu an yoğun. Birazdan yeniden dene.',
  'bad-output': 'Yapay zekâ anlaşılır bir kutu tarifi veremedi. İsteğini başka türlü söylemeyi dene.',
  server: 'Yapay zekâ beklenmedik bir hata verdi.',
};

export class IntentError extends Error {
  code: ErrorCode;
  detail: string;
  constructor(code: ErrorCode, detail = '') {
    super(ERROR_TEXT[code]);
    this.code = code;
    this.detail = detail;
  }
}

export function codeForStatus(status: number, body = ''): ErrorCode {
  if (status === 401 || status === 403 || (status === 400 && /api.?key/i.test(body))) return 'key';
  if (status === 429) return 'quota';
  if (status === 503) return 'busy';
  if (status === 504 || status === 408) return 'timeout';
  return 'server';
}

/** Ham JSON döndürür; doğrulama çağıranın işidir (parseDecision). */
export async function callGemini(key: string, req: IntentRequest, timeoutMs = 20_000, doFetch: typeof fetch = fetch) {
  try {
    return await callOnce(key, req, timeoutMs, doFetch);
  } catch (e) {
    // "Model yoğun" hatası çoğu kez bir an sürer: bir kez daha denenir.
    if (!(e instanceof IntentError) || e.code !== 'busy') throw e;
    await new Promise((r) => setTimeout(r, 1200));
    return callOnce(key, req, timeoutMs, doFetch);
  }
}

async function callOnce(key: string, req: IntentRequest, timeoutMs: number, doFetch: typeof fetch) {
  let res: Response;
  let body: string;
  try {
    res = await doFetch(`${ENDPOINT}/${MODEL}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM }] },
        contents: [{ role: 'user', parts: [{ text: buildUserMessage(req) }] }],
        generationConfig: {
          temperature: 0,
          seed: 301,
          responseMimeType: 'application/json',
          responseSchema: RESPONSE_SCHEMA,
        },
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    body = await res.text();
  } catch (e) {
    throw new IntentError((e as Error).name === 'TimeoutError' ? 'timeout' : 'network', String(e));
  }
  if (!res.ok) throw new IntentError(codeForStatus(res.status, body), `HTTP ${res.status}`);
  try {
    const json = JSON.parse(body);
    const out = (json.candidates?.[0]?.content?.parts ?? []).map((p: { text?: string }) => p.text ?? '').join('');
    return { raw: JSON.parse(out) as unknown, usage: json.usageMetadata as { promptTokenCount?: number; candidatesTokenCount?: number } | undefined };
  } catch {
    throw new IntentError('bad-output', 'JSON okunamadı');
  }
}
