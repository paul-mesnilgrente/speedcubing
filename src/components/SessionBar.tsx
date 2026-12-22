import { useLiveQuery } from 'dexie-react-hooks';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { Puzzle } from '../algs/catalog.ts';
import { db, deleteSession, ensureSession, newId, solvesOfSession, type Session } from '../lib/db.ts';
import { useSettings } from '../lib/settings.ts';

export function useSessionLabel() {
  const { t } = useTranslation();
  return (s: Session) => (/^\d+$/.test(s.name) ? t('sessions.numbered', { n: s.name }) : s.name);
}
export const useSessions = (puzzle: Puzzle) => useLiveQuery(() => db.sessions.where({ puzzle }).sortBy('createdAt'), [puzzle]);

export function SessionBar({ puzzle }: { puzzle: Puzzle }) {
  const { t } = useTranslation();
  const label = useSessionLabel();
  const { session, setFor } = useSettings();
  const sessions = useSessions(puzzle);
  const current = sessions?.find((s) => s.id === session[puzzle]);
  if (!sessions) return null;

  const add = async () => {
    const id = newId();
    const highest = Math.max(0, ...sessions.map((s) => Number(s.name) || 0));
    await db.sessions.add({ id, puzzle, name: String(highest + 1), createdAt: Date.now() });
    setFor('session', puzzle, id);
  };
  const rename = () => {
    if (!current) return;
    const name = prompt(t('sessions.newName'), label(current))?.trim();
    if (name && name !== label(current)) void db.sessions.update(current.id, { name });
  };
  const remove = async () => {
    if (!current) return;
    const count = (await solvesOfSession(current.id)).length;
    if (!confirm(t('sessions.confirmDelete', { name: label(current), count }))) return;
    await deleteSession(current.id);
    await ensureSession(puzzle);
    const left = await db.sessions.where({ puzzle }).sortBy('createdAt');
    setFor('session', puzzle, left.at(-1)!.id);
  };

  return (
    <div className="session-bar">
      <select aria-label={t('sessions.label')} value={current?.id ?? ''} onChange={(e) => setFor('session', puzzle, e.target.value)}>
        {!current && <option value="" />}
        {sessions.map((s) => <option key={s.id} value={s.id}>{label(s)}</option>)}
      </select>
      <button type="button" className="icon-button" onClick={() => void add()} aria-label={t('sessions.add')} title={t('sessions.add')}><Plus size={18} /></button>
      <button type="button" className="icon-button" onClick={rename} aria-label={t('sessions.rename')} title={t('sessions.rename')}><Pencil size={18} /></button>
      <button type="button" className="icon-button" onClick={() => void remove()} aria-label={t('sessions.delete')} title={t('sessions.delete')}><Trash2 size={18} /></button>
    </div>
  );
}
