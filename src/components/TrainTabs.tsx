import { useTranslation } from 'react-i18next';
import { Link, useLocation, useSearchParams } from 'react-router';

const TABS = [
  { to: '/train', key: 'algs' },
  { to: '/train/quiz', key: 'quiz' },
];

/** The kinds of practice. The chosen set of algorithms is kept from one to the other. */
export function TrainTabs() {
  const { t } = useTranslation();
  // A page opened directly has a slash at the end of its address.
  const here = useLocation().pathname.replace(/\/$/, '');
  const [params] = useSearchParams();
  const set = params.get('set');
  return (
    <nav className="segmented" aria-label={t('trainTabs.label')}>
      {TABS.map(({ to, key }) => (
        <Link key={to} to={set ? `${to}?set=${set}` : to} aria-current={here === to ? 'page' : undefined}>{t(`trainTabs.${key}`)}</Link>
      ))}
    </nav>
  );
}
