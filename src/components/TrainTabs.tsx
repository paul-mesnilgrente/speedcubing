import { useTranslation } from 'react-i18next';
import { Link, useLocation, useSearchParams } from 'react-router';
import type { Puzzle } from '../algs/catalog.ts';
import { useSettings } from '../lib/settings.ts';

/** The kinds of training. Labels are in the translations under "trainTabs". */
const TABS: { to: string; key: string; only?: Puzzle }[] = [
  { to: '/train', key: 'algs' },
  { to: '/train/quiz', key: 'quiz' },
  { to: '/train/cross', key: 'cross', only: '333' },
  { to: '/train/f2l', key: 'f2l', only: '333' },
  { to: '/train/lookahead', key: 'lookahead', only: '333' },
];

/** The chosen set of algorithms is kept from one kind to the other. */
export function TrainTabs() {
  const { t } = useTranslation();
  const { puzzle } = useSettings();
  // A page opened directly has a slash at the end of its address.
  const here = useLocation().pathname.replace(/\/$/, '');
  const [params] = useSearchParams();
  const set = params.get('set');
  return (
    <nav className="segmented hide-solving" aria-label={t('trainTabs.label')}>
      {TABS.filter((tab) => !tab.only || tab.only === puzzle).map(({ to, key }) => (
        <Link key={to} to={set ? `${to}?set=${set}` : to} aria-current={here === to ? 'page' : undefined}>{t(`trainTabs.${key}`)}</Link>
      ))}
    </nav>
  );
}
