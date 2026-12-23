import type { Puzzle } from '../algs/catalog.ts';
import type { Session, Solve } from './db.ts';
import type { Penalty } from './time.ts';

/**
 * csTimer exports one JSON object: session1, session2... hold rows of
 * [[penalty, ms, ...splits], scramble, comment, unix seconds], and properties.sessionData is a
 * JSON text with the name and scramble type of each session.
 */
export interface Imported {
  sessions: Session[];
  solves: Solve[];
  /** Sessions left out because they are for a puzzle we do not have. */
  skipped: string[];
}

const PENALTIES: Record<string, Penalty> = { '0': 'ok', '2000': '+2', '-1': 'dnf' };

/** How csTimer names the scrambles of a session. Without a name, it is a 3x3. */
const SCRAMBLES: Record<Puzzle, { scrType?: string }> = { '333': {}, '222': { scrType: '222so' }, skewb: { scrType: 'skbso' } };

function puzzleOf(type: string | undefined): Puzzle | null {
  if (!type || /^(333|input|pll|oll|zbll|ll|lsll|f2l|edges|corners|easyc|2gen|half|sst)/.test(type)) return '333';
  return /^222/.test(type) ? '222' : /^skb/.test(type) ? 'skewb' : null;
}

/** Same id for the same row, so that importing a file twice does not double the times. */
function rowId(session: string, at: number, ms: number, scramble: string, twin: number): string {
  let h = 5381;
  for (const ch of `${session}|${scramble}`) h = (h * 33 + ch.charCodeAt(0)) >>> 0;
  return `cstimer-${at}-${ms}-${h.toString(36)}${twin ? `-${twin}` : ''}`;
}

export function parseCsTimer(text: string): Imported {
  const data = JSON.parse(text) as Record<string, unknown>;
  let info: Record<string, { name?: string | number; opt?: { scrType?: string } }> = {};
  const raw = (data.properties as { sessionData?: unknown } | undefined)?.sessionData;
  if (typeof raw === 'string') info = JSON.parse(raw);
  else if (raw && typeof raw === 'object') info = raw as typeof info;

  const out: Imported = { sessions: [], solves: [], skipped: [] };
  let known = false;
  for (const [key, rows] of Object.entries(data)) {
    const n = /^session(\d+)$/.exec(key)?.[1];
    if (!n || !Array.isArray(rows)) continue;
    known = true;
    if (!rows.length) continue;
    const name = String(info[n]?.name ?? n);
    const puzzle = puzzleOf(info[n]?.opt?.scrType);
    if (!puzzle) {
      out.skipped.push(name);
      continue;
    }
    const seen = new Map<string, number>();
    const solves: Solve[] = [];
    rows.forEach((row, i) => {
      if (!Array.isArray(row) || !Array.isArray(row[0])) return;
      const [penalty, ms] = row[0] as unknown[];
      if (typeof ms !== 'number' || !Number.isFinite(ms) || ms < 0) return;
      const scramble = typeof row[1] === 'string' ? row[1].trim() : '';
      const at = typeof row[3] === 'number' && row[3] > 0 ? row[3] * 1000 : i;
      const base = rowId(`${name}${n}`, at, ms, scramble, 0);
      const twin = seen.get(base) ?? 0;
      seen.set(base, twin + 1);
      solves.push({
        id: rowId(`${name}${n}`, at, ms, scramble, twin),
        sessionId: `cstimer-${n}-${puzzle}`,
        puzzle, at, ms, scramble,
        penalty: PENALTIES[String(penalty)] ?? (Number(penalty) > 0 ? '+2' : 'ok'),
        ...(typeof row[2] === 'string' && row[2] ? { comment: row[2] } : {}),
      });
    });
    if (!solves.length) continue;
    out.sessions.push({ id: solves[0]!.sessionId, puzzle, name: `csTimer ${name}`, createdAt: solves[0]!.at });
    out.solves.push(...solves);
  }
  if (!known) throw new Error('Not a csTimer export');
  return out;
}

export function toCsTimer(sessions: Session[], solves: Solve[]): string {
  const data: Record<string, unknown> = {};
  const info: Record<string, unknown> = {};
  sessions.forEach((session, i) => {
    const rows = solves.filter((s) => s.sessionId === session.id).sort((a, b) => a.at - b.at);
    data[`session${i + 1}`] = rows.map((s) => [
      [{ ok: 0, '+2': 2000, dnf: -1 }[s.penalty], s.ms], s.scramble, s.comment ?? '', Math.floor(s.at / 1000),
    ]);
    info[i + 1] = { name: session.name, opt: SCRAMBLES[session.puzzle], rank: i + 1 };
  });
  data.properties = { sessionData: JSON.stringify(info), sessionN: sessions.length };
  return JSON.stringify(data);
}
