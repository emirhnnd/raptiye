import { useEffect, useRef, useState } from 'react';
import type { Mode } from '../core/engine.ts';
import { MODEL } from '../core/gemini.ts';

const STATUS: Record<Mode, string> = {
  sunucu: 'Yapay zekâ açık. İsteklerin sitenin kendi sunucusu üzerinden Gemini’ye gidiyor.',
  anahtar: 'Yapay zekâ açık. İsteklerin kendi anahtarınla doğrudan Gemini’ye gidiyor.',
  kural: 'Yapay zekâ kapalı. İsteklerini basit kurallarla anlamaya çalışıyorum; serbest cümleler için bir Gemini anahtarı ekle.',
};

export function Settings(p: { mode: Mode; proxy: boolean; apiKey: string; onSave: (key: string) => void; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [key, setKey] = useState(p.apiKey);
  useEffect(() => ref.current?.showModal(), []);

  return (
    <dialog ref={ref} className="ayar" onClose={p.onClose} aria-labelledby="ayar-baslik">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          p.onSave(key.trim());
        }}
      >
        <h2 id="ayar-baslik">Yapay zekâ</h2>
        <p>{STATUS[p.mode]}</p>
        <label>
          Gemini anahtarın{p.proxy && ' (isteğe bağlı)'}
          <input type="password" value={key} onChange={(e) => setKey(e.target.value)} autoComplete="off" spellCheck={false} />
        </label>
        <small>
          Anahtar yalnızca bu tarayıcıda saklanır. Ücretsiz anahtarı{' '}
          <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">
            Google AI Studio
          </a>
          ’dan alabilirsin. Kullanılan model: {MODEL}. Yapay zekâ açıkken duvarındaki kutular isteğinle birlikte Gemini’ye gönderilir.
        </small>
        <div className="sira">
          <button className="dugme dolu">Kaydet</button>
          <button type="button" className="dugme" onClick={p.onClose}>
            Vazgeç
          </button>
        </div>
      </form>
    </dialog>
  );
}
