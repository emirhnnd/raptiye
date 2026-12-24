import { useEffect, useRef, useState, type FormEvent } from 'react';
import { MAX_UTTERANCE } from '../core/prompt.ts';

interface Props {
  busy: boolean;
  empty: boolean;
  /** Açık önizlemenin açıklaması */
  say: string | undefined;
  deleting: boolean;
  /** Duvarın indirmeyi önerdiği, işi bitmiş kutu */
  tidy: string | undefined;
  onTidy: (yes: boolean) => void;
  question: string | undefined;
  selectedTitle: string | undefined;
  failure: { text: string; retry?: string } | null;
  undoText: string | undefined;
  canUseRules: boolean;
  onSend: (text: string) => void;
  onAccept: () => void;
  onReject: () => void;
  onDismiss: () => void;
  onRetry: (rules: boolean) => void;
  onUndo: () => void;
}

interface Recognition {
  lang: string;
  interimResults: boolean;
  start(): void;
  stop(): void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
}
const SpeechApi = ((globalThis as Record<string, unknown>).SpeechRecognition ??
  (globalThis as Record<string, unknown>).webkitSpeechRecognition) as (new () => Recognition) | undefined;

export function Composer(p: Props) {
  const [text, setText] = useState('');
  const [listening, setListening] = useState(false);
  const [micError, setMicError] = useState('');
  const rec = useRef<Recognition | null>(null);
  const yes = useRef<HTMLButtonElement>(null);

  // Önizleme gelince klavye odağı onay düğmesine geçer: Enter saklar.
  useEffect(() => {
    if (p.say !== undefined) yes.current?.focus({ preventScroll: true });
  }, [p.say]);
  useEffect(() => () => rec.current?.stop(), []);

  function submit(value: string) {
    const v = value.trim();
    if (!v || p.busy) return;
    setMicError('');
    setText('');
    p.onSend(v);
  }

  function listen() {
    if (listening) return rec.current?.stop();
    const r = new SpeechApi!();
    rec.current = r;
    r.lang = 'tr-TR';
    r.interimResults = true;
    let final = '';
    r.onresult = (e) => {
      const last = e.results[e.results.length - 1]!;
      setText(last[0]!.transcript);
      if (last.isFinal) final = last[0]!.transcript;
    };
    r.onerror = (e) => setMicError(e.error === 'not-allowed' ? 'Mikrofona izin verilmedi.' : 'Sesini alamadım, yazarak dene.');
    r.onend = () => {
      setListening(false);
      if (final) submit(final);
    };
    setMicError('');
    setListening(true);
    r.start();
  }

  const placeholder = p.say !== undefined
    ? 'Ya da neyi değiştireyim, söyle'
    : p.question
      ? 'Yanıtını yaz'
      : p.selectedTitle
        ? 'Örneğin: büyüt, mavi yap, şunu ekle'
        : p.empty
          ? 'Örneğin: final sınavıma geri sayım koy'
          : 'Yeni bir kutu iste ya da birini değiştir';

  return (
    <div className="soz-alani">
      <div aria-live="polite" className="durum">
        {p.busy ? (
          <p className="serit">Kutunu hazırlıyorum…</p>
        ) : p.failure || micError ? (
          <div className="serit hatali" role="alert">
            <p>{p.failure?.text ?? micError}</p>
            {p.failure?.retry && (
              <>
                <button className="dugme" onClick={() => p.onRetry(false)}>
                  Yeniden dene
                </button>
                {p.canUseRules && (
                  <button className="dugme" onClick={() => p.onRetry(true)}>
                    Basit kurallarla dene
                  </button>
                )}
              </>
            )}
            <button className="dugme" onClick={() => (setMicError(''), p.onDismiss())}>
              Kapat
            </button>
          </div>
        ) : p.say !== undefined ? (
          <div className="serit onay">
            <p>
              {p.question ?? p.say} <strong>{p.deleting ? 'Sileyim mi?' : 'Saklayayım mı?'}</strong>
            </p>
            <button ref={yes} className="dugme dolu" onClick={p.onAccept}>
              {p.deleting ? 'Evet, sil' : 'Evet, sakla'}
            </button>
            <button className="dugme" onClick={p.onReject}>
              Hayır
            </button>
          </div>
        ) : p.question ? (
          <div className="serit">
            <p>{p.question}</p>
            <button className="dugme" onClick={p.onDismiss}>
              Vazgeç
            </button>
          </div>
        ) : p.selectedTitle ? (
          <div className="serit">
            <p>“{p.selectedTitle}” kutusunda ne değişsin?</p>
            <button className="dugme" onClick={p.onDismiss}>
              Vazgeç
            </button>
          </div>
        ) : p.undoText ? (
          <div className="serit">
            <p>{p.undoText}</p>
            <button className="dugme" onClick={p.onUndo}>
              Geri al
            </button>
          </div>
        ) : p.tidy ? (
          <div className="serit">
            <p>
              {p.tidy} <strong>Duvardan indireyim mi?</strong>
            </p>
            <button className="dugme" onClick={() => p.onTidy(true)}>
              Evet, indir
            </button>
            <button className="dugme" onClick={() => p.onTidy(false)}>
              Kalsın
            </button>
          </div>
        ) : null}
      </div>
      <form
        className="soz"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          submit(text);
        }}
      >
        <label className="gizli" htmlFor="soz">
          Ne asalım?
        </label>
        <input
          id="soz"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={listening ? 'Dinliyorum…' : placeholder}
          maxLength={MAX_UTTERANCE}
          autoComplete="off"
          autoFocus
        />
        {SpeechApi && (
          <button type="button" className="mikrofon" aria-pressed={listening} aria-label={listening ? 'Dinlemeyi durdur' : 'Sesle söyle'} onClick={listen}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <rect x="9" y="3" width="6" height="11" rx="3" />
              <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
            </svg>
          </button>
        )}
        <button className="dugme dolu" disabled={p.busy || !text.trim()}>
          Söyle
        </button>
      </form>
    </div>
  );
}
