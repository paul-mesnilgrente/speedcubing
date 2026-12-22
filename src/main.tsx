import '@fontsource-variable/rubik/wght.css';
import './styles.css';
import './i18n.ts';
import { lazy, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router';
import { Shell } from './components/Shell.tsx';
import { db } from './lib/db.ts';
import { watchForUpdates } from './lib/update.ts';
import { AlgsPage } from './pages/Algs.tsx';
import { CasePage } from './pages/Case.tsx';
import { CoachPage } from './pages/Coach.tsx';
import { CubePage } from './pages/Cube.tsx';
import { NotFoundPage } from './pages/NotFound.tsx';
import { QuizPage } from './pages/Quiz.tsx';
import { SessionPage } from './pages/Session.tsx';
import { SettingsPage } from './pages/Settings.tsx';
import { StatsPage } from './pages/Stats.tsx';
import { CrossPage, F2lPage, LookaheadPage } from './pages/Steps.tsx';
import { TimerPage } from './pages/Timer.tsx';
import { TrainPage } from './pages/Train.tsx';

const LearnPage = lazy(() => import('./pages/Learn.tsx'));
const LessonPage = lazy(() => import('./pages/LessonPage.tsx'));

// Asks the browser not to clear the user's times when it runs low on space.
void db.solves.count().then((n) => n > 0 && navigator.storage?.persist?.()).catch(() => {});

watchForUpdates();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '')}>
      <Routes>
        <Route element={<Shell />}>
          <Route index element={<CoachPage />} />
          <Route path="timer" element={<TimerPage />} />
          <Route path="algs/:setId?" element={<AlgsPage />} />
          <Route path="algs/:setId/:caseId" element={<CasePage />} />
          <Route path="learn" element={<LearnPage />} />
          <Route path="learn/:lessonId" element={<LessonPage />} />
          <Route path="train" element={<TrainPage />} />
          <Route path="train/quiz" element={<QuizPage />} />
          <Route path="train/cross" element={<CrossPage />} />
          <Route path="train/f2l" element={<F2lPage />} />
          <Route path="train/lookahead" element={<LookaheadPage />} />
          <Route path="session" element={<SessionPage />} />
          <Route path="stats" element={<StatsPage />} />
          <Route path="cube" element={<CubePage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  </StrictMode>,
);
