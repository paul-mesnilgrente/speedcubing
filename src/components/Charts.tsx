import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { rolling, type Bin } from '../lib/stats.ts';
import { formatTime } from '../lib/time.ts';

function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    if (!ref.current) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.floor(entry!.contentRect.width)));
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

const short = (ms: number) => formatTime(ms, ms % 1000 ? 1 : 0);
function ticks(low: number, high: number): number[] {
  const steps = [500, 1000, 2000, 5000, 10_000, 15_000, 30_000, 60_000, 120_000, 300_000, 600_000, 1_800_000];
  const step = steps.find((s) => (high - low) / s <= 5) ?? 3_600_000;
  const out: number[] = [];
  for (let v = Math.ceil(low / step) * step; v <= high; v += step) out.push(v);
  return out;
}

const HEIGHT = 260;
const PAD = { top: 12, right: 12, bottom: 26, left: 46 };

/** Every solve as a dot, with the average of 5 and of 12 as lines. */
export function ProgressChart({ times, goal }: { times: number[]; goal: number | null }) {
  const { t } = useTranslation();
  const [ref, width] = useWidth();
  const [hover, setHover] = useState<number | null>(null);
  const series = [{ n: 5, values: rolling(times, 5) }, { n: 12, values: rolling(times, 12) }];
  const finite = times.filter(Number.isFinite).sort((a, b) => a - b);
  if (!finite.length) return null;

  // One very slow solve must not flatten all the others.
  const usual = finite[Math.floor((finite.length - 1) * 0.95)]!;
  const top = Math.min(finite.at(-1)!, usual * 1.35);
  const bottom = Math.min(finite[0]!, goal ?? Infinity);
  const margin = Math.max(300, (Math.max(top, goal ?? 0) - bottom) * 0.08);
  const low = Math.max(0, bottom - margin);
  const high = Math.max(top, goal ?? 0) + margin;
  const w = width - PAD.left - PAD.right;
  const h = HEIGHT - PAD.top - PAD.bottom;
  const x = (i: number) => PAD.left + (times.length < 2 ? w / 2 : (i / (times.length - 1)) * w);
  const y = (v: number) => PAD.top + h - ((Math.min(v, high) - low) / (high - low)) * h;
  const path = (values: (number | null)[]) => {
    let d = '';
    let pen = false;
    values.forEach((v, i) => {
      if (v === null || !Number.isFinite(v)) {
        pen = false;
        return;
      }
      d += `${pen ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
      pen = true;
    });
    return d;
  };
  const move = (e: PointerEvent<SVGSVGElement>) => {
    const at = e.clientX - e.currentTarget.getBoundingClientRect().left - PAD.left;
    setHover(Math.max(0, Math.min(times.length - 1, Math.round((at / w) * (times.length - 1)) || 0)));
  };

  return (
    <figure className="chart" ref={ref}>
      <figcaption className="legend">
        <span><i className="key-dot" /> {t('stats.single')}</span>
        {series.map((s) => <span key={s.n}><i className={`key-line line-${s.n}`} /> ao{s.n}</span>)}
        {goal !== null && <span><i className="key-goal" /> {t('stats.goal')}</span>}
      </figcaption>
      {width > 0 && (
        <svg width={width} height={HEIGHT} role="img" aria-label={t('stats.progressLabel')} onPointerMove={move} onPointerDown={move} onPointerLeave={() => setHover(null)}>
          {ticks(low, high).map((v) => (
            <g key={v}>
              <line x1={PAD.left} x2={width - PAD.right} y1={y(v)} y2={y(v)} className="grid" />
              <text x={PAD.left - 8} y={y(v)} dy="0.32em" textAnchor="end">{short(v)}</text>
            </g>
          ))}
          <text x={PAD.left} y={HEIGHT - 6}>1</text>
          {times.length > 1 && <text x={width - PAD.right} y={HEIGHT - 6} textAnchor="end">{times.length}</text>}
          {goal !== null && <line x1={PAD.left} x2={width - PAD.right} y1={y(goal)} y2={y(goal)} className="goal" />}
          <g className="dots">
            {times.map((v, i) => (Number.isFinite(v) ? <circle key={i} cx={x(i)} cy={y(v)} r={times.length > 300 ? 1.5 : 2.5} /> : null))}
          </g>
          {series.map((s) => <path key={s.n} d={path(s.values)} className={`line line-${s.n}`} />)}
          {hover !== null && (
            <>
              <line x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={PAD.top + h} className="cross" />
              {series.map((s) => {
                const v = s.values[hover];
                return v != null && Number.isFinite(v) ? <circle key={s.n} cx={x(hover)} cy={y(v)} r={4.5} className={`mark line-${s.n}`} /> : null;
              })}
            </>
          )}
        </svg>
      )}
      {hover !== null && times[hover] !== undefined && (
        <div className="tip" style={{ left: Math.max(70, Math.min(width - 70, x(hover))) }}>
          <span className="muted">{t('stats.solveNumber', { n: hover + 1 })}</span>
          <strong>{formatTime(times[hover])}</strong>
          {series.map((s) => <span key={s.n}>ao{s.n} {formatTime(s.values[hover])}</span>)}
        </div>
      )}
    </figure>
  );
}

export function Histogram({ bins }: { bins: Bin[] }) {
  const { t } = useTranslation();
  const [ref, width] = useWidth();
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...bins.map((b) => b.count));
  const h = 180;
  const slot = width / Math.max(1, bins.length);
  const bar = Math.min(slot - 2, 56);
  return (
    <figure className="chart" ref={ref}>
      {width > 0 && (
        <svg width={width} height={h + 24} role="img" aria-label={t('stats.spread')} onPointerLeave={() => setHover(null)}>
          <line x1={0} x2={width} y1={h} y2={h} className="grid" />
          {bins.map((b, i) => {
            const size = (b.count / max) * (h - 24);
            const left = i * slot + (slot - bar) / 2;
            const r = Math.min(4, size, bar / 2);
            return (
              <g key={b.from} onPointerEnter={() => setHover(i)} onPointerDown={() => setHover(i)}>
                <rect x={i * slot} y={0} width={slot} height={h + 24} fill="transparent" />
                {b.count > 0 && <path className={`column${hover === i ? ' is-hover' : ''}`} d={`M${left},${h}v${r - size}q0,${-r} ${r},${-r}h${bar - 2 * r}q${r},0 ${r},${r}v${size - r}z`} />}
                {(hover === i || (hover === null && b.count === max)) && b.count > 0 && (
                  <text x={left + bar / 2} y={h - size - 7} textAnchor="middle" className="value">{b.count}</text>
                )}
                {(slot > 42 || i % Math.ceil(42 / slot) === 0) && <text x={i * slot + slot / 2} y={h + 17} textAnchor="middle">{short(b.from)}</text>}
              </g>
            );
          })}
        </svg>
      )}
      {hover !== null && bins[hover] && (
        <div className="tip" style={{ left: Math.max(80, Math.min(width - 80, (hover + 0.5) * slot)) }}>
          <span className="muted">{t('stats.range', { from: short(bins[hover].from), to: short(bins[hover].to) })}</span>
          <strong>{t('stats.solveCount', { count: bins[hover].count })}</strong>
        </div>
      )}
    </figure>
  );
}
