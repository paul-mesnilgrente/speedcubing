import { useTranslation } from 'react-i18next';
import { Fragment, type ReactNode } from 'react';
import type { AlgCase } from '../algs/catalog.ts';
import type { Mastery } from '../lib/review.ts';

export function useCaseName() {
  const { t, i18n } = useTranslation();
  return (c: AlgCase): string => {
    if (i18n.exists(`caseNames.${c.name}`)) return t(`caseNames.${c.name}`);
    // Computed 2x2 cases are called "group number".
    const [, group, n] = /^([a-z]+) (\d+)$/.exec(c.name) ?? [];
    return group ? `${t(`caseNames.${group}`)} ${n}` : c.name;
  };
}

/** An algorithm, with moves kept whole when the line wraps. */
export function Alg({ text, big }: { text: string; big?: boolean }) {
  return (
    <span className={big ? 'alg alg-big' : 'alg'} translate="no">
      {text.split(' ').map((m, i) => (
        <Fragment key={i}><span>{m}</span> </Fragment>
      ))}
    </span>
  );
}

export function MasteryTag({ mastery }: { mastery: Mastery }) {
  const { t } = useTranslation();
  return <span className={`tag tag-${mastery}`}>{t(`mastery.${mastery}`)}</span>;
}

export function Bar({ value, total, label }: { value: number; total: number; label: string }) {
  return (
    <div className="bar" role="progressbar" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={total}>
      <span style={{ width: `${total ? (100 * value) / total : 0}%` }} />
    </div>
  );
}

export function Segmented<T extends string>({ label, value, options, onChange }: {
  label: string;
  value: T;
  options: { value: T; label: ReactNode }[];
  onChange: (value: T) => void;
}) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
