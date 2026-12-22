import { useTranslation } from 'react-i18next';
import { NavLink } from 'react-router';
import type { Puzzle } from '../algs/catalog.ts';
import { useSettings } from '../lib/settings.ts';

/** The kinds of training. Labels are in the translations under "trainTabs". */
const TABS: { to: string; key: string; only?: Puzzle }[] = [
  { to: '/train', key: 'algs' },
  { to: '/train/cross', key: 'cross', only: '333' },
  { to: '/train/f2l', key: 'f2l', only: '333' },
  { to: '/train/lookahead', key: 'lookahead', only: '333' },
];

export function TrainTabs() {
  const { t } = useTranslation();
  const { puzzle } = useSettings();
  const tabs = TABS.filter((tab) => !tab.only || tab.only === puzzle);
  if (tabs.length < 2) return null;
  return (
    <nav className="tabs hide-solving" aria-label={t('trainTabs.label')}>
      {tabs.map(({ to, key }) => <NavLink key={to} to={to} end>{t(`trainTabs.${key}`)}</NavLink>)}
    </nav>
  );
}
