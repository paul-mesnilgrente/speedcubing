import { Copy, RefreshCw, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import type { Puzzle } from '../algs/catalog.ts';
import { NetView } from '../components/CubeView.tsx';
import { SessionBar } from '../components/SessionBar.tsx';
import { TimerPad } from '../components/TimerPad.tsx';
import { Alg } from '../components/ui.tsx';
import { SOLVED } from '../cube/engine.ts';
import { kitOf } from '../cube/kit.ts';
import { db, ensureSession, newId, solvesOfSession, type Solve } from '../lib/db.ts';
import { nextScramble } from '../lib/scramble.ts';
import { useSettings } from '../lib/settings.ts';
import { rolling, summarise } from '../lib/stats.ts';
import { finalTime, formatTime, type Penalty } from '../lib/time.ts';

export function TimerPage() {
  const { puzzle } = useSettings();
  return <SolveTimer key={puzzle} puzzle={puzzle} />;
}

function SolveTimer({ puzzle }: { puzzle: Puzzle }) {
  const { t } = useTranslation();
  const { inspection, session } = useSettings();
  const kit = kitOf(puzzle);
  const sessionId = session[puzzle];
  const solves = useLiveQuery(() => solvesOfSession(sessionId), [sessionId]);
  const [scramble, setScramble] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [copied, setCopied] = useState(false);
  const request = useRef(0);

  useEffect(() => void ensureSession(puzzle), [puzzle]);

  const renew = useCallback(() => {
    const id = ++request.current;
    setScramble(null);
    setFailed(false);
    setCopied(false);
    nextScramble(puzzle).then(
      (s) => request.current === id && setScramble(s),
      () => request.current === id && setFailed(true),
    );
  }, [puzzle]);
  useEffect(() => {
    renew();
    return () => void request.current++;
  }, [renew]);

  const last = solves?.at(-1);
  const summary = useMemo(() => summarise(solves ?? []), [solves]);
  const save = (ms: number, penalty: Penalty) => {
    void db.solves.add({ id: newId(), sessionId, puzzle, at: Date.now(), ms, penalty, scramble: scramble ?? '' });
    renew();
  };

  return (
    <div className="timer-page">
      <section className="timer-main">
        <div className="scramble">
          {failed ? (
            <p>{t('timer.scrambleFailed')}</p>
          ) : scramble ? (
            <Alg text={scramble} big />
          ) : (
            <p className="muted">{t('timer.scrambling')}</p>
          )}
          <div className="row hide-solving">
            <button type="button" className="icon-button" onClick={renew} aria-label={t('timer.newScramble')} title={t('timer.newScramble')}><RefreshCw size={18} /></button>
            <button type="button" className="icon-button" disabled={!scramble} aria-label={t('timer.copy')} title={t('timer.copy')}
              onClick={() => scramble && navigator.clipboard?.writeText(scramble).then(() => setCopied(true), () => {})}><Copy size={18} /></button>
            <span role="status" className="muted small">{copied && t('timer.copied')}</span>
          </div>
        </div>
        <TimerPad inspection={inspection} enabled={Boolean(scramble) || failed} shown={last ? formatTime(finalTime(last)) : formatTime(0)} onStop={save} />
        <div className="last-actions hide-solving">{last && <PenaltyButtons solve={last} />}</div>
      </section>

      <aside className="timer-side hide-solving">
        <SessionBar puzzle={puzzle} />
        <div className="panel">
          <table className="averages">
            <thead><tr><th /><th>{t('stats.current')}</th><th>{t('stats.best')}</th></tr></thead>
            <tbody>
              <tr><th>{t('stats.single')}</th><td>{formatTime(last ? finalTime(last) : null)}</td><td>{formatTime(summary.best)}</td></tr>
              {summary.averages.filter((a) => a.n !== 50).map((a) => (
                <tr key={a.n}><th>ao{a.n}</th><td>{formatTime(a.current)}</td><td>{formatTime(a.best)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
        {scramble && <div className="panel net-panel"><NetView state={kit.apply(SOLVED, kit.readScramble(scramble)!)} puzzle={puzzle} /></div>}
        {solves && solves.length > 0 && <SolveList solves={solves} />}
      </aside>
    </div>
  );
}

function PenaltyButtons({ solve }: { solve: Solve }) {
  const { t } = useTranslation();
  const toggle = (penalty: Penalty) =>
    void db.solves.update(solve.id, { penalty: solve.penalty === penalty ? 'ok' : penalty });
  return (
    <>
      <button type="button" className="button" aria-pressed={solve.penalty === '+2'} onClick={() => toggle('+2')}>+2</button>
      <button type="button" className="button" aria-pressed={solve.penalty === 'dnf'} onClick={() => toggle('dnf')}>DNF</button>
      <button type="button" className="icon-button" aria-label={t('timer.delete')} title={t('timer.delete')}
        onClick={() => confirm(t('timer.confirmDelete', { time: formatTime(finalTime(solve)) })) && void db.solves.delete(solve.id)}><Trash2 size={18} /></button>
    </>
  );
}

function SolveList({ solves }: { solves: Solve[] }) {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState<string | null>(null);
  const [limit, setLimit] = useState(50);
  const ao5 = useMemo(() => rolling(solves.map(finalTime), 5), [solves]);
  const rows = solves.map((s, i) => ({ s, i })).slice(-limit).reverse();
  return (
    <div className="panel">
      <h2 className="label">{t('timer.solves', { count: solves.length })}</h2>
      <ol className="solves">
        {rows.map(({ s, i }) => (
          <li key={s.id}>
            <button type="button" className="solve" aria-expanded={open === s.id} onClick={() => setOpen(open === s.id ? null : s.id)}>
              <span className="muted">{i + 1}</span>
              <strong>{formatTime(finalTime(s))}{s.penalty === '+2' && '+'}</strong>
              <span className="muted">{ao5[i] == null ? '' : `ao5 ${formatTime(ao5[i])}`}</span>
            </button>
            {open === s.id && (
              <div className="solve-details">
                <Alg text={s.scramble} />
                <span className="muted small">{new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeStyle: 'short' }).format(s.at)}</span>
                {s.comment && <p>{s.comment}</p>}
                {s.scramble && <Link to={`/cube?solve=${s.id}`} className="small">{t('timer.replay')}</Link>}
                <div className="row"><PenaltyButtons solve={s} /></div>
              </div>
            )}
          </li>
        ))}
      </ol>
      {solves.length > limit && <button type="button" className="link" onClick={() => setLimit(limit + 200)}>{t('timer.showMore')}</button>}
    </div>
  );
}
