import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { PUZZLE_NAMES, SETS, type Puzzle } from '../algs/catalog.ts';
import { Histogram, ProgressChart } from '../components/Charts.tsx';
import { useSessionLabel, useSessions } from '../components/SessionBar.tsx';
import { Bar } from '../components/ui.tsx';
import { masteryOf } from '../lib/review.ts';
import { useSettings } from '../lib/settings.ts';
import { histogram, summarise } from '../lib/stats.ts';
import { finalTime, formatTime } from '../lib/time.ts';
import { usePuzzleSolves, useProgress } from '../lib/useData.ts';

export function StatsPage() {
  const { puzzle } = useSettings();
  return <PuzzleStats key={puzzle} puzzle={puzzle} />;
}

function PuzzleStats({ puzzle }: { puzzle: Puzzle }) {
  const { t } = useTranslation();
  const { goal: goals, setFor } = useSettings();
  const label = useSessionLabel();
  const sessions = useSessions(puzzle);
  const solves = usePuzzleSolves(puzzle);
  const progress = useProgress();
  const [scope, setScope] = useState('all');
  const [period, setPeriod] = useState('0');
  const shown = useMemo(
    () => (solves ?? []).filter((s) => (scope === 'all' || s.sessionId === scope) && (period === '0' || s.at >= Date.now() - Number(period) * 86_400_000)),
    [solves, scope, period],
  );
  const summary = useMemo(() => summarise(shown), [shown]);
  const times = useMemo(() => shown.map(finalTime), [shown]);
  if (!solves || !sessions || !progress) return null;
  const goal = goals[puzzle];
  const under = goal ? times.filter((x) => x < goal).length : 0;
  const average = (n: number) => summary.averages.find((a) => a.n === n)!;

  return (
    <div className="page">
      <h1>{t('stats.title', { puzzle: PUZZLE_NAMES[puzzle] })}</h1>
      <div className="filters">
        <label className="field"><span>{t('sessions.label')}</span>
          <select value={scope} onChange={(e) => setScope(e.target.value)}>
            <option value="all">{t('stats.allSessions')}</option>
            {sessions.map((s) => <option key={s.id} value={s.id}>{label(s)}</option>)}
          </select>
        </label>
        <label className="field"><span>{t('stats.period')}</span>
          <select value={period} onChange={(e) => setPeriod(e.target.value)}>
            {['0', '7', '30', '365'].map((d) => <option key={d} value={d}>{t(`stats.periods.${d}`)}</option>)}
          </select>
        </label>
        <GoalField key={goal ?? 'none'} goal={goal} onChange={(v) => setFor('goal', puzzle, v)} />
      </div>

      {shown.length === 0 ? (
        <div className="panel empty">
          <p>{t('stats.empty')}</p>
          <Link to="/timer" className="button primary">{t('today.toTimer')}</Link>
        </div>
      ) : (
        <>
          <dl className="tiles">
            <Tile label={t('stats.bestSingle')} value={formatTime(summary.best)} />
            {[5, 12, 100].map((n) => (
              <Tile key={n} label={t('stats.bestAverage', { n })} value={formatTime(average(n).best)} note={average(n).current !== null ? t('stats.now', { time: formatTime(average(n).current) }) : undefined} />
            ))}
            <Tile label={t('stats.mean')} value={formatTime(summary.mean)} note={summary.deviation !== null ? `± ${formatTime(summary.deviation)}` : undefined} />
            <Tile label={t('stats.count')} value={String(summary.count)} note={summary.count > summary.solved ? t('stats.dnfs', { count: summary.count - summary.solved }) : undefined} />
          </dl>
          {goal && (
            <section className="panel">
              <h2>{t('stats.goalTitle', { time: formatTime(goal) })}</h2>
              <Bar value={under} total={times.length} label={t('stats.goal')} />
              <p className="muted">{t('stats.goalText', { n: under, total: times.length })}</p>
            </section>
          )}
          <section className="panel">
            <h2>{t('stats.progress')}</h2>
            <ProgressChart times={times} goal={goal} />
          </section>
          <section className="panel">
            <h2>{t('stats.spread')}</h2>
            <Histogram bins={histogram(times)} />
          </section>
        </>
      )}

      <section className="panel">
        <h2>{t('stats.algs')}</h2>
        <ul className="set-bars">
          {SETS.filter((s) => s.puzzle === puzzle).map((s) => {
            const learned = s.cases.filter((c) => progress.has(c.id)).length;
            const mastered = s.cases.filter((c) => masteryOf(progress.get(c.id)) === 'mastered').length;
            return (
              <li key={s.id}>
                <Link to={`/algs/${s.id}`}>{t(`sets.${s.id}.title`)}</Link>
                <Bar value={learned} mastered={mastered} total={s.cases.length} label={t(`sets.${s.id}.title`)} />
                <span className="muted small">{t('stats.algsDetail', { learned, total: s.cases.length, mastered })}</span>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}

function Tile({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="panel tile">
      <dt>{label}</dt>
      <dd>{value}{note && <span className="muted small">{note}</span>}</dd>
    </div>
  );
}

function GoalField({ goal, onChange }: { goal: number | null; onChange: (ms: number | null) => void }) {
  const { t } = useTranslation();
  const [text, setText] = useState(goal ? String(goal / 1000) : '');
  const commit = () => {
    const seconds = Number(text.replace(',', '.'));
    onChange(text.trim() && seconds > 0 ? Math.round(seconds * 1000) : null);
  };
  return (
    <label className="field"><span>{t('stats.goalField')}</span>
      <input inputMode="decimal" value={text} placeholder="20" size={6} onChange={(e) => setText(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === 'Enter' && commit()} />
    </label>
  );
}
