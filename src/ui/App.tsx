import { useState } from 'react';
import { currentSession, signOut } from '../core/store.ts';
import { Board } from './Board.tsx';
import { Login } from './Login.tsx';

export function App() {
  const [session, setSession] = useState(currentSession);
  if (!session) return <Login onSignIn={setSession} />;
  return (
    <Board
      key={session.id}
      session={session}
      onSignOut={() => {
        signOut();
        setSession(null);
      }}
    />
  );
}
