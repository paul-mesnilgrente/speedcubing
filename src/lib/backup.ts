import { db, TABLES } from './db.ts';
import { useSettings } from './settings.ts';

const FORMAT = 'speedcubing-backup';

export async function exportBackup(): Promise<string> {
  const tables = Object.fromEntries(await Promise.all(TABLES.map(async (t) => [t, await db.table(t).toArray()])));
  return JSON.stringify({ format: FORMAT, version: 1, at: Date.now(), settings: useSettings.getState(), tables });
}

/** Adds the backup to what is already here. Rows with the same id are replaced. */
export async function importBackup(text: string): Promise<number> {
  const data = JSON.parse(text);
  if (data?.format !== FORMAT || typeof data.tables !== 'object') throw new Error('Not a backup');
  let count = 0;
  await db.transaction('rw', TABLES.map((t) => db.table(t)), async () => {
    for (const t of TABLES) {
      const rows = data.tables[t];
      if (!Array.isArray(rows)) continue;
      await db.table(t).bulkPut(rows);
      count += rows.length;
    }
  });
  if (data.settings && typeof data.settings === 'object') {
    const current = useSettings.getState();
    const known = Object.keys(current).filter((k) => typeof current[k as 'set'] !== 'function');
    current.set(Object.fromEntries(known.filter((k) => k in data.settings).map((k) => [k, data.settings[k]])));
  }
  return count;
}

export function download(name: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
