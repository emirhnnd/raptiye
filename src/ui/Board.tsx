import { useCallback, useEffect, useRef, useState } from 'react';
import { accepted, plan, type Proposal } from '../core/apply.ts';
import { decide, proxyReady, type Mode } from '../core/engine.ts';
import { ERROR_TEXT, IntentError } from '../core/gemini.ts';
import { placeBox, type Rect } from '../core/layout.ts';
import { fold } from '../core/rules.ts';
import { toLocalIso, type Box, type Widget } from '../core/schema.ts';
import { finished, removeBox, ring, tie, tied, untie } from '../core/ties.ts';
import { loadApiKey, loadKept, loadWall, saveApiKey, saveKept, saveWall, wallKey, type Session } from '../core/store.ts';
import { Composer } from './Composer.tsx';
import { Settings } from './Settings.tsx';
import { Wall } from './Wall.tsx';

const YES = /^(evet|olur|tamam|sakla|kaydet|as)( .{0,12})?[.!]?$/;
const NO = /^(hayir|vazgec|istemiyorum|istemem|olmaz|iptal)( .{0,12})?[.!]?$/;

type Failure = { text: string; retry?: string };

const onlyLeaving = (p: Proposal) => {
  const s = Object.values(p.states);
  return s.length > 0 && s.every((x) => x === 'gidiyor');
};
/** Önizlemede tek kutu varsa yeni söz ondan söz ediyordur. */
const soleFocus = (p: Proposal) => {
  const ids = Object.keys(p.states);
  return ids.length === 1 ? ids[0] : undefined;
};

export function Board({ session, onSignOut }: { session: Session; onSignOut: () => void }) {
  const [initial] = useState(() => loadWall(session.id));
  const [boxes, setBoxes] = useState(initial.boxes);
  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [asked, setAsked] = useState<{ utterance: string; say: string } | null>(null);
  const [selectedId, setSelectedId] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(
    initial.dropped ? { text: 'Kayıttaki bozuk kutular atlandı, geri kalanlar yerinde.' } : null,
  );
  const [undo, setUndo] = useState<{ boxes: Box[]; text: string } | null>(null);
  const [pinned, setPinned] = useState<string[]>([]);
  const [kept, setKept] = useState(() => loadKept(session.id));
  const [now, setNow] = useState(() => new Date());
  const [apiKey, setApiKey] = useState(() => loadApiKey(session.id));
  const [proxy, setProxy] = useState<boolean | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const utteranceRef = useRef('');

  useEffect(() => void proxyReady().then(setProxy), []);
  const mode: Mode = apiKey ? 'anahtar' : proxy ? 'sunucu' : 'kural';

  // Aynı duvar başka sekmede değişirse burada da güncellenir.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === wallKey(session.id)) setBoxes(loadWall(session.id).boxes);
    };
    addEventListener('storage', onStorage);
    return () => removeEventListener('storage', onStorage);
  }, [session.id]);

  useEffect(() => {
    if (!undo) return;
    const t = setTimeout(() => setUndo(null), 8000);
    return () => clearTimeout(t);
  }, [undo]);

  // Tempo ve "işi bitti" önerisi dakikada bir tazelenir.
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(t);
  }, []);

  const commit = useCallback(
    (next: Box[]) => {
      setBoxes(next);
      if (!saveWall(session.id, next)) setFailure({ text: 'Tarayıcının deposu dolu, son değişiklik kaydedilemedi.' });
    },
    [session.id],
  );

  // İstek yoldayken kutular oynayabilir; yanıt geldiğinde en güncel duvar kullanılır.
  const latest = useRef({ boxes, proposal });
  latest.current = { boxes, proposal };

  async function send(utterance: string, forced?: Mode) {
    const said = fold(utterance.trim());
    if (proposal && YES.test(said)) return accept();
    if (proposal && NO.test(said)) return reject();
    setBusy(true);
    setFailure(null);
    setUndo(null);
    try {
      const req = {
        utterance,
        boxes: (proposal?.boxes ?? boxes).filter((b) => proposal?.states[b.id] !== 'gidiyor'),
        selectedId: proposal ? soleFocus(proposal) : selectedId,
        previous: proposal ? { utterance: utteranceRef.current, say: proposal.say } : (asked ?? undefined),
        now: toLocalIso(new Date()),
      };
      const raw = await decide(req, forced ?? mode, apiKey);
      const open = latest.current.proposal ?? undefined;
      const r = plan(raw, open?.boxes ?? latest.current.boxes, () => crypto.randomUUID().slice(0, 8), new Date(), open);
      if (!r.ok) throw new IntentError('bad-output', r.reason);
      if ('ask' in r) {
        setAsked({ utterance: asked ? `${asked.utterance} ${utterance}`.slice(0, 900) : utterance, say: r.ask });
        return;
      }
      setAsked(null);
      utteranceRef.current = utterance;
      setProposal(open && !Object.keys(r.proposal.states).length && Object.keys(open.states).length ? null : r.proposal);
      setSelectedId(undefined);
    } catch (e) {
      const text = e instanceof IntentError ? e.message : ERROR_TEXT.server;
      setFailure({ text, retry: utterance });
    } finally {
      setBusy(false);
    }
  }

  function accept() {
    if (!proposal) return;
    const ids = Object.keys(proposal.states);
    setUndo({ boxes, text: onlyLeaving(proposal) ? 'Duvardan indirildi.' : 'Duvara asıldı.' });
    commit(accepted(proposal));
    setPinned(ids);
    setProposal(null);
    setAsked(null);
  }

  function reject() {
    setProposal(null);
    setAsked(null);
  }

  function remove(id: string) {
    setUndo({ boxes, text: 'Duvardan indirildi.' });
    commit(removeBox(boxes, id));
    setSelectedId(undefined);
  }

  /** Birlikte önerilen kutulardan birini öneriden çıkarır. */
  function drop(id: string) {
    if (!proposal) return;
    const { [id]: _, ...states } = proposal.states;
    if (!Object.keys(states).length) return reject();
    setProposal({ ...proposal, states, boxes: removeBox(proposal.boxes, id) });
  }

  function place(id: string, rect: Rect) {
    if (proposal) setProposal({ ...proposal, boxes: placeBox(proposal.boxes, id, rect) });
    else commit(placeBox(boxes, id, rect));
  }

  function change(id: string, widget: Widget) {
    const put = (list: Box[]) => list.map((b) => (b.id === id ? { ...b, widget } : b));
    if (proposal) setProposal({ ...proposal, boxes: put(proposal.boxes) });
    if (proposal?.states[id]) return;
    const blank = (w?: Widget) => w?.type === 'pixel' && w.rows.every((r) => /^\.*$/.test(r));
    if (blank(widget) && !blank(boxes.find((b) => b.id === id)?.widget)) setUndo({ boxes, text: 'Çizim temizlendi.' });
    commit(put(boxes));
  }

  /** Raptiyeden raptiyeye ip çeker; ip zaten varsa keser. */
  function string(a: string, b: string) {
    const flip = (list: Box[]) => (tied(list, a, b) ? untie(list, a, b) : tie(list, a, b));
    if (proposal) return setProposal({ ...proposal, boxes: flip(proposal.boxes) });
    setUndo({ boxes, text: tied(boxes, a, b) ? 'İp çözüldü.' : 'İp çekildi.' });
    commit(flip(boxes));
  }

  function untieAll(id: string) {
    setUndo({ boxes, text: 'İp çözüldü.' });
    commit(boxes.reduce((list, b) => untie(list, id, b.id), boxes));
  }

  function timerDone(id: string) {
    const { boxes: b, proposal: p } = latest.current;
    commit(ring(b, id));
    if (p) setProposal({ ...p, boxes: ring(p.boxes, id) });
  }

  const shown = proposal?.boxes ?? boxes;
  const selected = shown.find((b) => b.id === selectedId);
  const tidy = proposal ? undefined : finished(boxes.filter((b) => !kept.includes(b.id)), now);

  return (
    <>
      <header className="ust">
        <span className="ust-ad">{session.name}</span>
        <button className="ust-dugme" onClick={() => setSettingsOpen(true)}>
          {mode === 'kural' ? 'Yapay zekâ kapalı' : 'Yapay zekâ açık'}
        </button>
        <button className="ust-dugme" onClick={onSignOut}>
          Çıkış
        </button>
      </header>

      <Wall
        boxes={shown}
        proposal={proposal}
        selectedId={selectedId}
        pinned={pinned}
        now={now}
        onPlace={place}
        onChange={change}
        onImprove={(id) => {
          setAsked(null);
          setSelectedId((s) => (s === id ? undefined : id));
          document.getElementById('soz')?.focus();
        }}
        onRemove={remove}
        onDrop={drop}
        onString={string}
        onUntie={untieAll}
        onTimerDone={timerDone}
      />

      <Composer
        busy={busy}
        empty={shown.length === 0}
        say={proposal?.say}
        deleting={proposal !== null && onlyLeaving(proposal)}
        tidy={tidy?.why}
        onTidy={(yes) => {
          if (!tidy) return;
          if (yes) return remove(tidy.box.id);
          const next = [...kept, tidy.box.id];
          setKept(next);
          saveKept(session.id, next);
        }}
        question={asked?.say}
        selectedTitle={selected?.widget.title}
        failure={failure}
        undoText={undo?.text}
        onSend={send}
        onAccept={accept}
        onReject={reject}
        onDismiss={() => {
          setAsked(null);
          setSelectedId(undefined);
          setFailure(null);
        }}
        onRetry={(rules) => failure?.retry && send(failure.retry, rules ? 'kural' : undefined)}
        canUseRules={mode !== 'kural'}
        onUndo={() => {
          if (undo) commit(undo.boxes);
          setUndo(null);
        }}
      />

      {settingsOpen && (
        <Settings
          mode={mode}
          proxy={proxy === true}
          apiKey={apiKey}
          onSave={(k) => {
            saveApiKey(session.id, k);
            setApiKey(k);
            setSettingsOpen(false);
          }}
          onClose={() => setSettingsOpen(false)}
        />
      )}
    </>
  );
}
