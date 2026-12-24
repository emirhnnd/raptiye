import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { PAINTS, PIXEL_COLS, PIXEL_ROWS, isLocalIso, type Paint, type Widget, type WidgetOf, type WidgetType } from '../core/schema.ts';
import { describe, loadForecast, type Forecast, type Sky } from './weather.ts';

type P<T extends WidgetType> = { w: WidgetOf<T>; onChange: (w: Widget) => void };

/** Katalog: modelin seçebileceği her tür için elle yazılmış bir bileşen. */
export function WidgetView({ widget: w, onChange, hints, onDone }: { widget: Widget; onChange: (w: Widget) => void; hints: string[]; onDone: () => void }) {
  switch (w.type) {
    case 'note': return <Note w={w} onChange={onChange} />;
    case 'todo': return <Todo w={w} onChange={onChange} />;
    case 'countdown': return <Countdown w={w} onChange={onChange} hints={hints} />;
    case 'link': return <Links w={w} onChange={onChange} />;
    case 'clock': return <Clock w={w} onChange={onChange} />;
    case 'weather': return <Weather w={w} onChange={onChange} />;
    case 'chart': return <Chart w={w} onChange={onChange} />;
    case 'counter': return <Counter w={w} onChange={onChange} />;
    case 'timer': return <Timer w={w} onChange={onChange} onDone={onDone} />;
    case 'pixel': return <Pixels w={w} onChange={onChange} />;
  }
}

function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  return now;
}

const num = (n: number) => n.toLocaleString('tr-TR', { maximumFractionDigits: 2 });

function Note({ w, onChange }: P<'note'>) {
  return (
    <div className="ic not">
      <h2>{w.title}</h2>
      <textarea value={w.text} onChange={(e) => onChange({ ...w, text: e.target.value })} aria-label={`${w.title} metni`} maxLength={1000} placeholder="Buraya yaz" />
    </div>
  );
}

function Todo({ w, onChange }: P<'todo'>) {
  const [draft, setDraft] = useState('');
  const left = w.items.filter((i) => !i.done).length;
  return (
    <div className="ic liste">
      <h2>
        {w.title}
        {w.items.length > 0 && <span>{left ? `${left} kaldı` : 'Hepsi bitti'}</span>}
      </h2>
      <ul>
        {w.items.map((it, i) => (
          <li key={i}>
            <label>
              <input
                type="checkbox"
                checked={it.done}
                onChange={() => onChange({ ...w, items: w.items.map((x, j) => (j === i ? { ...x, done: !x.done } : x)) })}
              />
              <span>{it.text}</span>
            </label>
            <button aria-label={`${it.text}: listeden çıkar`} onClick={() => onChange({ ...w, items: w.items.filter((_, j) => j !== i) })}>
              ×
            </button>
          </li>
        ))}
        {w.items.length < 40 && (
          <li>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!draft.trim()) return;
                onChange({ ...w, items: [...w.items, { text: draft.trim(), done: false }] });
                setDraft('');
              }}
            >
              <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Madde ekle" aria-label={`${w.title}: madde ekle`} maxLength={140} />
            </form>
          </li>
        )}
      </ul>
    </div>
  );
}

function Countdown({ w, onChange, hints }: P<'countdown'> & { hints: string[] }) {
  const now = useNow();
  if (!w.target) {
    return (
      <div className="ic yaprak">
        <h2>{w.title}</h2>
        <label className="yaprak-sor">
          Ne zaman?
          <input type="datetime-local" onChange={(e) => isLocalIso(e.target.value) && onChange({ ...w, target: e.target.value })} />
        </label>
      </div>
    );
  }
  const target = new Date(w.target);
  const ms = target.getTime() - now.getTime();
  const min = Math.max(0, Math.floor(ms / 60_000));
  const d = Math.floor(min / 1440);
  const h = Math.floor(min / 60) % 24;
  const m = min % 60;
  const s = Math.floor(ms / 1000) % 60;
  const [big, unit, rest] =
    ms <= 0 ? ['0', 'Vakti geldi', ''] : d > 0 ? [num(d), 'gün', `${h} saat ${m} dakika`] : h > 0 ? [num(h), 'saat', `${m} dakika ${s} saniye`] : [num(m), 'dakika', `${s} saniye`];
  const start = w.start ? new Date(w.start).getTime() : now.getTime();
  const pct = Math.min(100, Math.max(0, ((now.getTime() - start) / Math.max(1, target.getTime() - start)) * 100));
  return (
    <div className="ic yaprak">
      <h2>{w.title}</h2>
      <div className="yaprak-govde">
        <p className="dev">{big}</p>
        <p className="yaprak-birim">
          <strong>{unit}</strong>
          {rest && <span>{rest}</span>}
        </p>
      </div>
      {w.progress && (
        <div className="ilerleme" role="progressbar" aria-label="Geçen süre" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
          <i style={{ width: `${Math.max(2, pct)}%` }} />
          <span>%{Math.floor(pct)} geçti</span>
        </div>
      )}
      {hints.map((h) => (
        <p key={h} className="tempo">
          {h}
        </p>
      ))}
      <p className="yaprak-tarih">{target.toLocaleString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', weekday: 'long', hour: '2-digit', minute: '2-digit' })}</p>
    </div>
  );
}

function Links({ w }: P<'link'>) {
  return (
    <div className="ic baglar">
      <h2>{w.title}</h2>
      <ul>
        {w.links.map((l, i) => (
          <li key={i}>
            <a href={l.url} target="_blank" rel="noopener noreferrer">
              {l.label}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Clock({ w }: P<'clock'>) {
  const now = useNow();
  const parts = new Intl.DateTimeFormat('tr-TR', { timeZone: w.timezone, hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(now);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  const [h, m, s] = [get('hour'), get('minute'), get('second')];
  const two = (n: number) => String(n).padStart(2, '0');
  const hand = (deg: number, len: number, cls: string) => <line className={cls} x1="50" y1="50" x2="50" y2={50 - len} transform={`rotate(${deg} 50 50)`} />;
  return (
    <div className="ic saat">
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r="47" />
        {Array.from({ length: 12 }, (_, i) => (
          <line key={i} className="cizgi" x1="50" y1="7" x2="50" y2={i % 3 ? 11 : 15} transform={`rotate(${i * 30} 50 50)`} />
        ))}
        {hand((h % 12) * 30 + m / 2, 24, 'akrep')}
        {hand(m * 6 + s / 10, 36, 'yelkovan')}
        {w.seconds && hand(s * 6, 39, 'saniye')}
      </svg>
      <h2>{w.title}</h2>
      <p>
        {two(h)}.{two(m)}
        {w.seconds && `.${two(s)}`}
      </p>
    </div>
  );
}

const CLOUD = 'M7 19a4.5 4.5 0 0 1-.4-9A6 6 0 0 1 18 9.6 4.7 4.7 0 0 1 17.5 19z';
function SkyIcon({ sky }: { sky: Sky }) {
  return (
    <svg className={`gok ${sky}`} viewBox="0 0 24 24" aria-hidden="true">
      {(sky === 'gunes' || sky === 'parcali') && <circle className="g" cx={sky === 'gunes' ? 12 : 16.5} cy={sky === 'gunes' ? 12 : 7.5} r={sky === 'gunes' ? 6.5 : 5} />}
      {sky !== 'gunes' && <path className="b" d={CLOUD} transform={sky === 'parcali' || sky === 'bulut' ? undefined : 'translate(0 -4)'} />}
      {sky === 'yagmur' && <path className="y" d="M8 17l-1 4M12.5 17l-1 4M17 17l-1 4" />}
      {sky === 'kar' && <path className="y" d="M8 18v.01M12 20.500v.01M16 18v.01M10 22v.01M14 22v.01" />}
      {sky === 'sis' && <path className="y" d="M5 18h14M7 21h10" />}
      {sky === 'firtina' && <path className="s" d="M13 14l-3 5h3l-1.5 4 4-5.500h-3l1.5-3.500z" />}
    </svg>
  );
}

function Weather({ w }: P<'weather'>) {
  const [state, setState] = useState<{ data?: Forecast; error?: string }>({});
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    setState({});
    loadForecast(w.city).then(
      (data) => live && setState({ data }),
      (e: Error) => live && setState({ error: /bulunamadı|alınamıyor/.test(e.message) ? e.message : 'Hava durumu sunucusuna ulaşılamadı.' }),
    );
    return () => void (live = false);
  }, [w.city, attempt]);

  const { data, error } = state;
  return (
    <div className="ic hava">
      <h2>{w.title}</h2>
      {error ? (
        <div className="kutu-bos">
          <p>{error}</p>
          <button className="dugme" onClick={() => setAttempt((n) => n + 1)}>
            Yeniden dene
          </button>
        </div>
      ) : !data ? (
        <p className="kutu-bos">Gökyüzüne bakılıyor…</p>
      ) : (
        <>
          <div className="hava-simdi">
            <SkyIcon sky={describe(data.code).sky} />
            <p className="dev">{data.temp}°</p>
            <p>{describe(data.code).text}</p>
          </div>
          {w.days > 0 && (
            <ol>
              {data.days.slice(0, w.days).map((d) => (
                <li key={d.date} title={describe(d.code).text}>
                  <span>{new Date(`${d.date}T12:00`).toLocaleDateString('tr-TR', { weekday: 'short' })}</span>
                  <SkyIcon sky={describe(d.code).sky} />
                  <span>
                    <b>{d.max}°</b> {d.min}°
                  </span>
                </li>
              ))}
            </ol>
          )}
        </>
      )}
    </div>
  );
}

function Chart({ w }: P<'chart'>) {
  const max = Math.max(...w.points.map((p) => p.value), 0) || 1;
  const n = w.points.length;
  const at = (i: number) => ((i + 0.5) / n) * 100;
  const peak = w.points.findIndex((p) => p.value === max);
  const label = (v: number) => num(v) + (w.unit ? ` ${w.unit}` : '');
  return (
    <div className="ic grafik">
      <h2>
        {w.title}
        {w.unit && <span>{w.unit}</span>}
      </h2>
      <div className={`cizim ${w.kind}`} aria-hidden="true">
        {w.kind === 'line' && (
          <svg viewBox="0 0 100 100" preserveAspectRatio="none">
            <polyline points={w.points.map((p, i) => `${at(i)},${100 - (p.value / max) * 100}`).join(' ')} />
          </svg>
        )}
        {w.points.map((p, i) => (
          <div key={i} className="dilim" title={`${p.label}: ${label(p.value)}`}>
            <div className="alan">
              <i style={w.kind === 'bar' ? { height: `${(p.value / max) * 100}%` } : { bottom: `${(p.value / max) * 100}%` }}>
                <b className={w.kind === 'line' && i !== peak && i !== n - 1 ? 'ustune-gel' : ''}>{num(p.value)}</b>
              </i>
            </div>
            <span>{p.label}</span>
          </div>
        ))}
      </div>
      <table className="gizli">
        <caption>{w.title}</caption>
        <tbody>
          {w.points.map((p, i) => (
            <tr key={i}>
              <th scope="row">{p.label}</th>
              <td>{label(p.value)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Counter({ w, onChange }: P<'counter'>) {
  const set = (value: number) => onChange({ ...w, value: Math.max(0, Math.round(value * 100) / 100) });
  return (
    <div className="ic sayac">
      <h2>{w.title}</h2>
      <p className="dev">
        {num(w.value)}
        {w.goal !== null && <small> / {num(w.goal)}</small>}
      </p>
      {w.unit && <p className="birim">{w.unit}</p>}
      {w.goal !== null && (
        <div className="ilerleme" role="progressbar" aria-label="Hedefe ilerleme" aria-valuenow={Math.min(w.value, w.goal)} aria-valuemin={0} aria-valuemax={w.goal}>
          <i style={{ width: `${Math.min(100, (w.value / w.goal) * 100)}%` }} />
        </div>
      )}
      <div className="sira">
        <button className="dugme" onClick={() => set(w.value - w.step)} aria-label={`${num(w.step)} azalt`}>
          −
        </button>
        <button className="dugme" onClick={() => set(w.value + w.step)} aria-label={`${num(w.step)} artır`}>
          +
        </button>
      </div>
    </div>
  );
}

function Timer({ w, onDone }: P<'timer'> & { onDone: () => void }) {
  const done = useRef(onDone);
  done.current = onDone;
  const total = Math.round(w.minutes * 60);
  const [left, setLeft] = useState(total);
  const [endsAt, setEndsAt] = useState<number | null>(null);
  useEffect(() => {
    setLeft(total);
    setEndsAt(null);
  }, [total]);
  useEffect(() => {
    if (endsAt === null) return;
    const t = setInterval(() => {
      const l = Math.max(0, Math.round((endsAt - Date.now()) / 1000));
      setLeft(l);
      if (l === 0) {
        clearInterval(t);
        setEndsAt(null);
        done.current();
      }
    }, 250);
    return () => clearInterval(t);
  }, [endsAt]);
  const running = endsAt !== null;
  return (
    <div className="ic sure">
      <h2>{w.title}</h2>
      <p className="dev" role="timer">
        {Math.floor(left / 60)}.{String(left % 60).padStart(2, '0')}
      </p>
      <div className="ilerleme" aria-hidden="true">
        <i style={{ width: `${(1 - left / total) * 100}%` }} />
      </div>
      <div className="sira">
        <button
          className="dugme"
          onClick={() => {
            if (running) return setEndsAt(null);
            const from = left || total;
            setLeft(from);
            setEndsAt(Date.now() + from * 1000);
          }}
        >
          {running ? 'Durdur' : left === 0 ? 'Yeniden' : 'Başlat'}
        </button>
        {left !== total && !running && (
          <button className="dugme" onClick={() => setLeft(total)}>
            Sıfırla
          </button>
        )}
      </div>
    </div>
  );
}

type Cell = { x: number; y: number };

/** İki nokta arasındaki pikseller: fare hızlı giderse çizgide boşluk kalmaz. */
function between(a: Cell, b: Cell): Cell[] {
  const n = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y), 1);
  return Array.from({ length: n + 1 }, (_, i) => ({ x: Math.round(a.x + ((b.x - a.x) * i) / n), y: Math.round(a.y + ((b.y - a.y) * i) / n) }));
}

function Pixels({ w, onChange }: P<'pixel'>) {
  const [paint, setPaint] = useState<Paint | '.'>('k');
  /** Fırça kalkana kadar çizim yalnızca burada durur, sonra bir kez kaydedilir. */
  const [stroke, setStroke] = useState<string[] | null>(null);
  const [cursor, setCursor] = useState<Cell | null>(null);
  const last = useRef<Cell | null>(null);
  const rows = stroke ?? w.rows;

  const put = (from: string[], cells: Cell[]) => {
    const next = from.map((r) => [...r]);
    for (const c of cells) next[c.y]![c.x] = paint;
    return next.map((r) => r.join(''));
  };
  const cellAt = (e: PointerEvent): Cell => {
    const r = e.currentTarget.getBoundingClientRect();
    const at = (v: number, size: number, n: number) => Math.min(n - 1, Math.max(0, Math.floor((v / size) * n)));
    return { x: at(e.clientX - r.left, r.width, PIXEL_COLS), y: at(e.clientY - r.top, r.height, PIXEL_ROWS) };
  };
  const end = () => {
    if (stroke) onChange({ ...w, rows: stroke });
    setStroke(null);
    last.current = null;
  };
  const key = (e: KeyboardEvent) => {
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    const c = cursor ?? { x: 0, y: 0 };
    if (d) setCursor({ x: Math.min(PIXEL_COLS - 1, Math.max(0, c.x + d[0]!)), y: Math.min(PIXEL_ROWS - 1, Math.max(0, c.y + d[1]!)) });
    else if (e.key === ' ') onChange({ ...w, rows: put(w.rows, [c]) });
    else return;
    e.preventDefault();
  };

  return (
    <div className="ic cizim-kutu">
      <div className="cizim-bas">
        <h2>{w.title}</h2>
        <button className="yazili" onClick={() => onChange({ ...w, rows: w.rows.map((r) => '.'.repeat(r.length)) })}>
          Temizle
        </button>
      </div>
      <div
        className="pikseller"
        role="application"
        aria-label={`${w.title}: ${PIXEL_COLS}×${PIXEL_ROWS} boyama alanı. Ok tuşlarıyla gez, boşlukla boya.`}
        tabIndex={0}
        onKeyDown={key}
        onFocus={(e) => e.currentTarget.matches(':focus-visible') && setCursor((c) => c ?? { x: 0, y: 0 })}
        onBlur={() => setCursor(null)}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          e.stopPropagation();
          e.currentTarget.setPointerCapture(e.pointerId);
          last.current = cellAt(e);
          setStroke(put(w.rows, [last.current]));
        }}
        onPointerMove={(e) => {
          if (!stroke || !last.current) return;
          const c = cellAt(e);
          setStroke(put(stroke, between(last.current, c)));
          last.current = c;
        }}
        onPointerUp={end}
        onPointerCancel={end}
      >
        {rows.flatMap((r, y) => [...r].map((c, x) => <i key={`${x}-${y}`} data-boya={c} className={cursor?.x === x && cursor.y === y ? 'imlec' : undefined} />))}
      </div>
      <div className="boyalar">
        {(Object.keys(PAINTS) as Paint[]).map((p) => (
          <button key={p} data-boya={p} aria-label={PAINTS[p]} aria-pressed={paint === p} title={PAINTS[p]} onClick={() => setPaint(p)} />
        ))}
        <button className="yazili" aria-pressed={paint === '.'} onClick={() => setPaint('.')}>
          Silgi
        </button>
      </div>
    </div>
  );
}
