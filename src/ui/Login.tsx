import { useState, type FormEvent } from 'react';
import { personExists, signIn, type Session } from '../core/store.ts';

export function Login({ onSignIn }: { onSignIn: (s: Session) => void }) {
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const known = name.trim() !== '' && personExists(name);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (name.trim().length < 2) return setError('Adın en az 2 harf olmalı.');
    if (password.length < 4) return setError('Parolan en az 4 karakter olmalı.');
    setBusy(true);
    try {
      const s = await signIn(name, password);
      if (s) return onSignIn(s);
      setError('Bu ad kayıtlı ama parola tutmuyor.');
    } catch {
      setError('Tarayıcı kayda izin vermedi. Gizli sekmedeysen normal sekmede dene.');
    }
    setBusy(false);
  }

  return (
    <main className="giris">
      <form className="giris-kagit" onSubmit={submit} noValidate>
        <span className="raptiye" aria-hidden="true" />
        <h1>Raptiye</h1>
        <p>Boş bir duvarın var. Ne istediğini söyle, kutusu hazırlansın, beğenirsen as.</p>
        <label>
          Adın
          <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="username" autoFocus maxLength={40} />
        </label>
        <label>
          Parolan
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={known ? 'current-password' : 'new-password'}
            maxLength={100}
          />
        </label>
        <p className="hata" role="alert">
          {error}
        </p>
        <button className="dugme dolu" disabled={busy}>
          {known ? 'Duvarına gir' : 'Duvarını aç'}
        </button>
        <small>Hesabın ve duvarın yalnızca bu tarayıcıda durur. Başka yerde kullandığın parolayı yazma.</small>
      </form>
    </main>
  );
}
