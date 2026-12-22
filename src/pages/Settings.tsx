import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { LANGUAGES } from '../i18n.ts';
import { Segmented } from '../components/ui.tsx';
import { download, exportBackup, importBackup } from '../lib/backup.ts';
import { parseCsTimer, toCsTimer } from '../lib/cstimer.ts';
import { db } from '../lib/db.ts';
import { useSettings, type Theme } from '../lib/settings.ts';

export function SettingsPage() {
  const { t, i18n } = useTranslation();
  const s = useSettings();
  return (
    <div className="page narrow settings">
      <h1>{t('settings.title')}</h1>
      <section className="panel">
        <h2>{t('settings.display')}</h2>
        <Field label={t('settings.language')}>
          <select aria-label={t('settings.language')} value={i18n.language} onChange={(e) => s.set({ language: e.target.value })}>
            {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}
          </select>
        </Field>
        <Field label={t('settings.theme')}>
          <Segmented<Theme> label={t('settings.theme')} value={s.theme} onChange={(theme) => s.set({ theme })}
            options={(['system', 'light', 'dark'] as const).map((v) => ({ value: v, label: t(`settings.themes.${v}`) }))} />
        </Field>
      </section>
      <section className="panel">
        <h2>{t('nav.coach')}</h2>
        <NumberField label={t('settings.newPerDay')} value={s.newPerDay} min={0} max={20} onChange={(newPerDay) => s.set({ newPerDay })} />
        <NumberField label={t('settings.solvesPerDay')} value={s.solvesPerDay} min={0} max={500} onChange={(solvesPerDay) => s.set({ solvesPerDay })} />
      </section>
      <section className="panel">
        <h2>{t('nav.timer')}</h2>
        <Toggle label={t('settings.inspection')} value={s.inspection} onChange={(inspection) => s.set({ inspection })} />
        <Toggle label={t('settings.inspectionSound')} value={s.inspectionSound} onChange={(inspectionSound) => s.set({ inspectionSound })} />
        <Toggle label={t('settings.hideTime')} value={s.hideTime} onChange={(hideTime) => s.set({ hideTime })} />
        <Field label={t('settings.hold')}>
          <select aria-label={t('settings.hold')} value={s.holdMs} onChange={(e) => s.set({ holdMs: Number(e.target.value) })}>
            {[0, 300, 550, 1000].map((ms) => <option key={ms} value={ms}>{new Intl.NumberFormat(i18n.language, { style: 'unit', unit: 'second' }).format(ms / 1000)}</option>)}
          </select>
        </Field>
      </section>
      <DataSection />
      <p className="muted small">{t('settings.credits')}</p>
    </div>
  );
}

function DataSection() {
  const { t } = useTranslation();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const day = () => new Date().toISOString().slice(0, 10);

  const read = async (file: File | undefined, use: (text: string) => Promise<string>) => {
    if (!file) return;
    setMessage(null);
    try {
      setMessage({ ok: true, text: await use(await file.text()) });
    } catch {
      setMessage({ ok: false, text: t('settings.badFile') });
    }
  };
  const fromCsTimer = async (text: string) => {
    const { sessions, solves, skipped } = parseCsTimer(text);
    await db.transaction('rw', db.sessions, db.solves, async () => {
      await db.sessions.bulkPut(sessions);
      await db.solves.bulkPut(solves);
    });
    return [t('settings.imported', { count: solves.length }), skipped.length > 0 && t('settings.skipped', { names: skipped.join(', ') })].filter(Boolean).join(' ');
  };

  return (
    <section className="panel">
      <h2>{t('settings.data')}</h2>
      <p className="muted">{t('settings.dataText')}</p>
      <div className="row">
        <button type="button" className="button" onClick={async () => download(`speedcubing-${day()}.json`, await exportBackup())}>{t('settings.backup')}</button>
        <FileButton label={t('settings.restore')} onFile={(f) => void read(f, async (text) => t('settings.restored', { count: await importBackup(text) }))} />
      </div>
      <h3>csTimer</h3>
      <p className="muted">{t('settings.csTimerText')}</p>
      <div className="row">
        <FileButton label={t('settings.csTimerImport')} onFile={(f) => void read(f, fromCsTimer)} />
        <button type="button" className="button" onClick={async () => download(`cstimer-${day()}.txt`, toCsTimer(await db.sessions.toArray(), await db.solves.toArray()))}>{t('settings.csTimerExport')}</button>
      </div>
      <p role="status" className={message?.ok ? 'good' : 'bad'}>{message?.text}</p>
    </section>
  );
}

function FileButton({ label, onFile }: { label: string; onFile: (file: File | undefined) => void }) {
  return (
    <label className="button file">
      {label}
      <input type="file" accept=".json,.txt,application/json,text/plain" onChange={(e) => {
        onFile(e.target.files?.[0]);
        e.target.value = '';
      }} />
    </label>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <div className="setting"><span>{label}</span>{children}</div>;
}
function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return <label className="setting"><span>{label}</span><input type="checkbox" role="switch" checked={value} onChange={(e) => onChange(e.target.checked)} /></label>;
}
function NumberField({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  return (
    <label className="setting"><span>{label}</span>
      <input type="number" key={value} defaultValue={value} min={min} max={max} onBlur={(e) => {
        const n = Math.round(Number(e.target.value));
        const next = e.target.value === '' || !Number.isFinite(n) ? value : Math.max(min, Math.min(max, n));
        e.target.value = String(next);
        onChange(next);
      }} />
    </label>
  );
}
