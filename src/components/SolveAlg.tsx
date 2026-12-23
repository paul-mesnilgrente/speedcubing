import { Fragment, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router';
import type { AlgCase, Puzzle } from '../algs/catalog.ts';
import { groupAlg, groupSkewb, type Group } from '../cube/groups.ts';
import { Alg } from './ui.tsx';

const read = (text: string, puzzle: Puzzle, pair?: boolean) => (puzzle === 'skewb' ? groupSkewb(text) : groupAlg(text, pair));

const SIGNS: Partial<Record<Group['kind'], [string, string]>> = { setup: ['(', ')'], basic: ['[', ']'] };
export const isPair = (c: AlgCase) => c.goal === 'f2l';

/** Long runs to memorise are spaced out by three to five, like a phone number. The other groups stay whole: a Sune is one move. */
function split({ kind, moves }: Group): string[][] {
  if (kind !== 'custom' || moves.length < 6) return [moves];
  const parts = Math.round(moves.length / 4);
  return Array.from({ length: parts }, (_, i) =>
    moves.slice(Math.round((i * moves.length) / parts), Math.round(((i + 1) * moves.length) / parts)));
}

/** The moves of a group, or of one block of it, with its signs. */
function Moves({ kind, moves }: { kind: Group['kind']; moves: string[] }) {
  const [open, close] = SIGNS[kind] ?? ['', ''];
  return moves.map((m, i) => (
    <Fragment key={i}>
      {i > 0 && ' '}
      <span className="move">{i === 0 && open}{m}{i === moves.length - 1 && close}</span>
    </Fragment>
  ));
}

function useMeaning() {
  const { t } = useTranslation();
  return (group: Group, pair: boolean): string => {
    if (group.kind !== 'basic') return t(`read.${group.kind === 'setup' && pair ? 'setupPair' : group.kind}`);
    const name = t(`read.basics.${pair && group.name === 'insert' ? 'insertPair' : group.name}`);
    const side = [group.left && t('read.left'), group.back && t('read.back')].filter(Boolean).join(', ');
    return side ? `${name} (${side})` : name;
  };
}

/**
 * An algorithm that solves something, cut into groups: (set-up), [basic move], bold for the rest.
 * Scrambles have no groups and use `Alg`. With `pair`, it inserts an F2L pair.
 * With `explain`, each group says what it is when it is pointed at or pressed. It cannot be used inside
 * a link or a button.
 */
export function SolveAlg({ text, puzzle, pair = false, big, explain = big }: { text: string; puzzle: Puzzle; pair?: boolean; big?: boolean; explain?: boolean }) {
  const groups = useMemo(() => read(text, puzzle, pair), [text, puzzle, pair]);
  if (!groups) return <Alg text={text} big={big} />;
  const blocks = groups.flatMap((group) => split(group).map((moves) => ({ group, moves })));
  const className = big ? 'alg alg-groups alg-big' : 'alg alg-groups';
  if (explain) return <Explained key={text} puzzle={puzzle} blocks={blocks} pair={pair} className={className} />;
  return (
    <span className={className} translate="no">
      {blocks.map(({ group, moves }, i) => (
        <Fragment key={i}><span className={`group group-${group.kind}`}><Moves kind={group.kind} moves={moves} /></span> </Fragment>
      ))}
    </span>
  );
}

const CLOSE_DELAY = 200;
const EDGE = 8;

function Explained({ blocks, puzzle, pair, className }: { puzzle: Puzzle; blocks: { group: Group; moves: string[] }[]; pair: boolean; className: string }) {
  const { t } = useTranslation();
  const meaning = useMeaning();
  const { pathname } = useLocation();
  const lesson = readingLesson(puzzle);
  const id = useId();
  const root = useRef<HTMLSpanElement>(null);
  const tip = useRef<HTMLSpanElement>(null);
  const timer = useRef(0);
  /** Pointing at a group opens its note for as long as the mouse is there; pressing it keeps the note. */
  const [open, setOpen] = useState<{ index: number; kept: boolean } | null>(null);
  const index = open?.index;

  const stay = () => clearTimeout(timer.current);
  const leave = () => {
    stay();
    timer.current = window.setTimeout(() => setOpen((o) => (o?.kept ? o : null)), CLOSE_DELAY);
  };
  useEffect(() => stay, []);

  // Below its group and inside the window, or above when the phone menu would cover it.
  useLayoutEffect(() => {
    const [note, box] = [tip.current, root.current];
    const group = box?.querySelector('[aria-expanded="true"]');
    if (index === undefined || !note || !box || !group) return;
    const [at, from] = [group.getBoundingClientRect(), box.getBoundingClientRect()];
    const { offsetWidth: width, offsetHeight: height } = note;
    const right = document.documentElement.clientWidth - EDGE - width;
    const menu = document.querySelector('.nav')?.getBoundingClientRect();
    const bottom = menu && menu.top > window.innerHeight / 2 ? menu.top : window.innerHeight;
    const above = at.bottom + height > bottom && at.top - height > 60;
    note.style.left = `${Math.max(EDGE, Math.min(at.left, right)) - from.left}px`;
    note.style.top = `${(above ? at.top - height : at.bottom) - from.top}px`;
  }, [index]);

  useEffect(() => {
    if (index === undefined) return;
    const outside = (e: PointerEvent) => !root.current?.contains(e.target as Node) && setOpen(null);
    const escape = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(null);
    const close = () => setOpen(null);
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
      window.removeEventListener('resize', close);
    };
  }, [index]);

  // Space and Enter also start the timer and grade a review, so those pressed here must not get there.
  const keep = (e: ReactKeyboardEvent) => (e.key === ' ' || e.key === 'Enter') && e.stopPropagation();

  return (
    <span className={`${className} alg-explained`} translate="no" ref={root} onKeyDown={keep} onKeyUp={keep}
      onBlur={(e) => e.relatedTarget && !root.current?.contains(e.relatedTarget) && setOpen(null)}>
      {blocks.map(({ group, moves }, i) => (
        <Fragment key={i}>
          <button
            type="button" className={`group group-${group.kind}`} aria-expanded={index === i} aria-controls={index === i ? id : undefined}
            onPointerEnter={(e) => {
              if (e.pointerType !== 'mouse') return;
              stay();
              if (index !== i) setOpen({ index: i, kept: false });
            }}
            onPointerLeave={(e) => e.pointerType === 'mouse' && leave()}
            onClick={() => setOpen(index === i && open?.kept ? null : { index: i, kept: true })}
          >
            <Moves kind={group.kind} moves={moves} />
          </button>{' '}
          {index === i && (
            <span className="group-tip" id={id} ref={tip} translate="yes" onPointerEnter={stay} onPointerLeave={(e) => e.pointerType === 'mouse' && leave()}>
              <span className="group-note">
                {meaning(group, pair)}
                {pathname !== lesson && <Link to={lesson}>{t('read.more')}</Link>}
              </span>
            </span>
          )}
        </Fragment>
      ))}
    </span>
  );
}

/** An algorithm of a lesson. Groups are only shown when it has a basic move, so that `F2` stays `F2`. */
export function LessonAlg({ text, puzzle, pair, big }: { text: string; puzzle: Puzzle; pair?: boolean; big?: boolean }) {
  const known = useMemo(() => read(text, puzzle, pair)?.some((g) => g.kind === 'basic'), [text, puzzle, pair]);
  return known ? <SolveAlg text={text} puzzle={puzzle} pair={pair} big={big} explain /> : <Alg text={text} big={big} />;
}

const LESSONS: Record<Puzzle, string> = { '333': '/learn/reading', '222': '/learn/reading-2x2', skewb: '/learn/skewb-moves' };
export const readingLesson = (puzzle: Puzzle) => LESSONS[puzzle];
