import { Component, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import type { Proposal } from '../core/apply.ts';
import { clampRect, wallRows, type Rect } from '../core/layout.ts';
import { COLS, TYPE_NAME, type Box, type Widget } from '../core/schema.ts';
import { pairKey, pairs, tempo } from '../core/ties.ts';
import { WidgetView } from './widgets.tsx';

const GAP = 16;
const ROW = 92;
const STACK_BELOW = 760;

interface Props {
  boxes: Box[];
  proposal: Proposal | null;
  selectedId: string | undefined;
  pinned: string[];
  now: Date;
  onPlace: (id: string, r: Rect) => void;
  onChange: (id: string, w: Widget) => void;
  onImprove: (id: string) => void;
  onRemove: (id: string) => void;
  onDrop: (id: string) => void;
  onString: (a: string, b: string) => void;
  onUntie: (id: string) => void;
  onTimerDone: (id: string) => void;
}

/** Sürüklenen kutunun ya da çekilen ipin anlık konumu */
type Live = { id: string; dx: number; dy: number; dw: number } | null;
type Pull = { from: string; x: number; y: number; over: string | null } | null;

export function Wall(p: Props) {
  const ref = useRef<HTMLElement>(null);
  const [width, setWidth] = useState(0);
  const [ghost, setGhost] = useState<Rect | null>(null);
  const [live, setLive] = useState<Live>(null);
  const [pull, setPull] = useState<Pull>(null);

  useLayoutEffect(() => {
    const el = ref.current!;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    setWidth(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  const focus = p.proposal ? Object.keys(p.proposal.states).at(-1) : undefined;
  useEffect(() => {
    if (focus) document.getElementById(`kutu-${focus}`)?.scrollIntoView({
        block: 'center',
        behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
      });
  }, [focus, p.proposal?.say]);

  const stacked = width < STACK_BELOW;
  const col = (width - GAP * (COLS - 1)) / COLS;
  const multi = p.proposal ? Object.values(p.proposal.states).filter((s) => s === 'yeni').length > 1 : false;
  // Yatay ölçüler yüzdedir: pencere boyutu değişince kutular geçiş oynatmadan uyum sağlar.
  const across = (n: number) => `${n} * (100% + ${GAP}px) / ${COLS}`;
  const px = (r: Rect) => ({
    left: `calc(${across(r.x)})`,
    top: r.y * (ROW + GAP),
    width: `calc(${across(r.w)} - ${GAP}px)`,
    height: r.h * (ROW + GAP) - GAP,
  });
  const pinAt = (b: Box) => {
    const l = live?.id === b.id ? live : { dx: 0, dy: 0, dw: 0 };
    return { x: b.x * (col + GAP) + (b.w * (col + GAP) - GAP + l.dw) / 2 + l.dx, y: b.y * (ROW + GAP) + 2 + l.dy };
  };
  const find = (id: string) => p.boxes.find((b) => b.id === id)!;

  function startPull(id: string, e: PointerEvent) {
    e.stopPropagation();
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    movePull(id, e);
  }
  function movePull(id: string, e: PointerEvent) {
    const r = ref.current!.getBoundingClientRect();
    const hit = document.elementsFromPoint(e.clientX, e.clientY).map((el) => el.closest<HTMLElement>('.kutu')?.dataset.id);
    setPull({ from: id, x: e.clientX - r.left, y: e.clientY - r.top, over: hit.find((h) => h && h !== id) ?? null });
  }
  function endPull() {
    if (pull?.over) p.onString(pull.from, pull.over);
    setPull(null);
  }

  const ordered = stacked ? [...p.boxes].sort((a, b) => a.y - b.y || a.x - b.x) : p.boxes;
  const rows = Math.max(wallRows(p.boxes), ghost ? ghost.y + ghost.h : 0);

  return (
    <main ref={ref} className={stacked ? 'duvar dizili' : 'duvar'} aria-label="Duvarın" style={stacked ? undefined : { height: rows * (ROW + GAP) }}>
      <p id="kutu-yardim" className="gizli">
        Ok tuşları taşır, Shift ile ok tuşları boyutlandırır, Delete siler.
      </p>
      {ghost && !stacked && <div className="golge-yer" style={px(ghost)} />}
      {!stacked && width > 0 && (
        <svg className={live || pull ? 'ipler canli' : 'ipler'} aria-hidden="true">
          {pairs(p.boxes).map(([a, b]) => (
            <RedString key={pairKey(a, b)} a={pinAt(find(a))} b={pinAt(find(b))} />
          ))}
          {pull && <RedString a={pinAt(find(pull.from))} b={pull.over ? pinAt(find(pull.over)) : pull} />}
        </svg>
      )}
      {width > 0 &&
        ordered.map((b) => (
          <Frame
            key={b.id}
            box={b}
            style={stacked ? { height: b.h * (ROW + GAP) - GAP } : px(b)}
            step={stacked ? null : { x: col + GAP, y: ROW + GAP }}
            state={{ yeni: 'onizleme', degisti: 'onizleme', gidiyor: 'gidiyor', yok: p.selectedId === b.id || pull?.over === b.id ? 'secili' : '' }[p.proposal?.states[b.id] ?? 'yok']}
            justPinned={p.pinned.includes(b.id)}
            droppable={multi && p.proposal?.states[b.id] === 'yeni'}
            hints={tempo(p.boxes, b.id, p.now)}
            tiedTo={pairs(p.boxes).filter((x) => x.includes(b.id)).map(([x, y]) => find(x === b.id ? y : x).widget.title)}
            onLive={setLive}
            onPull={startPull}
            onPullMove={(id, e) => pull && movePull(id, e)}
            onPullEnd={endPull}
            locked={p.proposal !== null}
            onGhost={setGhost}
            {...p}
          />
        ))}
    </main>
  );
}

/** İki raptiye arasında kendi ağırlığıyla sarkan ip. */
function RedString({ a, b }: { a: { x: number; y: number }; b: { x: number; y: number } }) {
  const sag = Math.min(26, 4 + Math.hypot(b.x - a.x, b.y - a.y) * 0.05);
  const n = (v: number) => v.toFixed(1);
  const d = `M ${n(a.x)} ${n(a.y)} Q ${n((a.x + b.x) / 2)} ${n((a.y + b.y) / 2 + sag * 2)} ${n(b.x)} ${n(b.y)}`;
  const style = { d: `path("${d}")` } as React.CSSProperties;
  return (
    <g className="ip">
      <path className="ip-golge" d={d} style={style} />
      <path className="ip-tel" d={d} style={style} />
    </g>
  );
}

interface FrameProps extends Omit<Props, 'boxes' | 'proposal' | 'selectedId' | 'pinned' | 'now' | 'onString'> {
  droppable: boolean;
  hints: string[];
  tiedTo: string[];
  onLive: (l: Live) => void;
  onPull: (id: string, e: PointerEvent) => void;
  onPullMove: (id: string, e: PointerEvent) => void;
  onPullEnd: () => void;
  box: Box;
  style: React.CSSProperties;
  step: { x: number; y: number } | null;
  state: string;
  justPinned: boolean;
  locked: boolean;
  onGhost: (r: Rect | null) => void;
}

type Drag = { mode: 'tasi' | 'boyut'; px: number; py: number; dx: number; dy: number; on: boolean };

function Frame(f: FrameProps) {
  const { box, style, step, state, justPinned, locked, onGhost, onLive, onPlace, onChange, onImprove, onRemove } = f;
  const [drag, setDrag] = useState<Drag | null>(null);
  const name = `${box.widget.title}, ${TYPE_NAME[box.widget.type]}${f.tiedTo.length ? `, iple bağlı: ${f.tiedTo.join(', ')}` : ''}`;

  const target = (d: Drag): Rect => {
    const cx = Math.round(d.dx / step!.x);
    const cy = Math.round(d.dy / step!.y);
    return d.mode === 'tasi'
      ? clampRect({ ...box, x: box.x + cx, y: box.y + cy })
      : clampRect({ ...box, w: Math.min(COLS - box.x, box.w + cx), h: box.h + cy });
  };

  function down(e: PointerEvent, mode: Drag['mode']) {
    if (!step || e.button !== 0) return;
    if (mode === 'tasi' && (e.target as Element).closest('button, input, a, label, textarea')) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDrag({ mode, px: e.pageX, py: e.pageY, dx: 0, dy: 0, on: false });
  }
  function move(e: PointerEvent) {
    if (!drag) return;
    const dx = e.pageX - drag.px;
    const dy = e.pageY - drag.py;
    const next = { ...drag, dx, dy, on: drag.on || Math.hypot(dx, dy) > 4 };
    setDrag(next);
    if (next.on) {
      onGhost(target(next));
      onLive(next.mode === 'tasi' ? { id: box.id, dx, dy, dw: 0 } : { id: box.id, dx: 0, dy: 0, dw: dx });
    }
  }
  function up() {
    if (drag?.on) onPlace(box.id, target(drag));
    setDrag(null);
    onGhost(null);
    onLive(null);
  }
  function cancel() {
    setDrag(null);
    onGhost(null);
    onLive(null);
  }

  function key(e: KeyboardEvent) {
    if (e.target !== e.currentTarget) return;
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (d && step) {
      e.preventDefault();
      const [x, y] = d as [number, number];
      onPlace(box.id, e.shiftKey ? { ...box, w: Math.min(COLS - box.x, box.w + x), h: box.h + y } : { ...box, x: box.x + x, y: box.y + y });
    } else if (e.key === 'Delete' && !locked) onRemove(box.id);
  }

  const live: React.CSSProperties = { ...style };
  if (drag?.on && drag.mode === 'tasi') live.translate = `${drag.dx}px ${drag.dy}px`;
  if (drag?.on && drag.mode === 'boyut') {
    live.width = `max(120px, ${style.width} + ${drag.dx}px)`;
    live.height = Math.max(100, (style.height as number) + drag.dy);
  }

  return (
    <article
      id={`kutu-${box.id}`}
      data-id={box.id}
      className={`kutu ${state} ${drag?.on ? 'tutuldu' : ''} ${justPinned ? 'yeni' : ''}`}
      data-tur={box.widget.type}
      data-renk={box.widget.color}
      style={live}
      tabIndex={0}
      aria-label={name}
      aria-roledescription="kutu"
      aria-describedby="kutu-yardim"
      onKeyDown={key}
      onPointerDown={(e) => down(e, 'tasi')}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={cancel}
    >
      <span
        className="raptiye"
        aria-hidden="true"
        title={step ? 'Başka bir kutuya ip çek' : undefined}
        onPointerDown={(e) => step && e.button === 0 && f.onPull(box.id, e)}
        onPointerMove={(e) => f.onPullMove(box.id, e)}
        onPointerUp={f.onPullEnd}
        onPointerCancel={f.onPullEnd}
      />
      <Guard key={box.widget.type}>
        <WidgetView widget={box.widget} onChange={(w) => onChange(box.id, w)} hints={f.hints} onDone={() => f.onTimerDone(box.id)} />
      </Guard>
      {f.droppable && (
        <div className="kutu-dugmeler acik">
          <button onClick={() => f.onDrop(box.id)} aria-label={`${box.widget.title}: bunu asma`}>
            Bunu asma
          </button>
        </div>
      )}
      {!locked && (
        <div className="kutu-dugmeler">
          <button onClick={() => onImprove(box.id)} aria-label={`${box.widget.title}: iyileştir`}>
            İyileştir
          </button>
          {f.tiedTo.length > 0 && (
            <button onClick={() => f.onUntie(box.id)} aria-label={`${box.widget.title}: ipi çöz`}>
              İpi çöz
            </button>
          )}
          <button onClick={() => onRemove(box.id)} aria-label={`${box.widget.title}: sil`}>
            Sil
          </button>
        </div>
      )}
      {step && (
        <span className="kose" aria-hidden="true" title="Boyutlandır" onPointerDown={(e) => down(e, 'boyut')} onPointerMove={move} onPointerUp={up} onPointerCancel={cancel} />
      )}
    </article>
  );
}

/** Tek bir kutunun hatası duvarın geri kalanını çökertmez. */
class Guard extends Component<{ children: ReactNode }, { broken: boolean }> {
  override state = { broken: false };
  static getDerivedStateFromError() {
    return { broken: true };
  }
  override render() {
    return this.state.broken ? <p className="kutu-bos">Bu kutu çizilemedi. Silip yeniden isteyebilirsin.</p> : this.props.children;
  }
}
