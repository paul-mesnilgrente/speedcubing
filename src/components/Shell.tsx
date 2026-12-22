import { BookOpen, Box, ChartLine, Compass, Dumbbell, GraduationCap, Settings, Timer } from 'lucide-react';
import { Suspense, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, NavLink, Outlet, useLocation } from 'react-router';
import { PUZZLE_NAMES, PUZZLES } from '../algs/catalog.ts';
import { useSettings } from '../lib/settings.ts';
import { PREVIEW } from '../lib/preview.ts';
import { updateReady } from '../lib/update.ts';
import { Segmented } from './ui.tsx';

const NAV = [
  { to: '/', key: 'coach', Icon: Compass },
  { to: '/learn', key: 'learn', Icon: GraduationCap },
  { to: '/timer', key: 'timer', Icon: Timer },
  { to: '/algs', key: 'algs', Icon: BookOpen },
  { to: '/train', key: 'train', Icon: Dumbbell },
  { to: '/stats', key: 'stats', Icon: ChartLine },
];

export function Shell() {
  const { t } = useTranslation();
  const { puzzle, theme, set } = useSettings();
  const { pathname } = useLocation();

  useEffect(() => {
    if (theme === 'system') delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = theme;
  }, [theme]);
  // A new version waits for the user to change page, so that it never cuts a solve or a quiz short.
  const shown = useRef(pathname);
  useEffect(() => {
    if (shown.current !== pathname && updateReady()) window.location.reload();
    shown.current = pathname;
  }, [pathname]);
  useEffect(() => {
    window.scrollTo(0, 0);
    const page = NAV.find((n) => (n.to === '/' ? pathname === '/' : pathname.startsWith(n.to)));
    const name = page ? t(`nav.${page.key}`) : pathname.startsWith('/cube') ? t('cube.title') : null;
    document.title = name ? `${name} · Speedcubing` : 'Speedcubing';
  }, [pathname, t]);

  return (
    <>
      <header className="top">
        <Link to="/" className="brand">
          <svg viewBox="0 0 20 20" width="24" height="24" aria-hidden="true">
            {['green', 'yellow', 'yellow', 'yellow', 'yellow', 'orange', 'blue', 'yellow', 'red'].map((c, i) => (
              <rect key={i} x={(i % 3) * 7} y={Math.floor(i / 3) * 7} width="6" height="6" rx="1.2" fill={`var(--sticker-${c})`} />
            ))}
          </svg>
          <span>Speedcubing</span>
        </Link>
        <nav className="nav" aria-label={t('nav.label')}>
          {NAV.map(({ to, key, Icon }) => (
            <NavLink key={to} to={to} end={to === '/'}>
              <Icon size={20} aria-hidden="true" />
              <span>{t(`nav.${key}`)}</span>
            </NavLink>
          ))}
        </nav>
        <Segmented
          label={t('nav.puzzle')} value={puzzle} onChange={(p) => set({ puzzle: p })}
          options={PUZZLES.map((p) => ({ value: p, label: PUZZLE_NAMES[p] }))}
        />
        <NavLink to="/cube" className="icon-button" aria-label={t('cube.title')} title={t('cube.title')}>
          <Box size={20} aria-hidden="true" />
        </NavLink>
        <NavLink to="/settings" className="icon-button" aria-label={t('nav.settings')}>
          <Settings size={20} aria-hidden="true" />
        </NavLink>
      </header>
      {PREVIEW && (
        <p className="preview">
          {t('preview.label', { number: PREVIEW })} <a href={import.meta.env.BASE_URL.replace(/pr-.*/, '')}>{t('preview.leave')}</a>
        </p>
      )}
      <main>
        <Suspense>
          <Outlet />
        </Suspense>
      </main>
    </>
  );
}
