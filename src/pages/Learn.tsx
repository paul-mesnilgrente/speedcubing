import './learn.css';
import { ArrowRight, Check } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { PUZZLE_NAMES } from '../algs/catalog.ts';
import { Bar } from '../components/ui.tsx';
import { COURSE_LEVELS, lessonsOf, nextLesson } from '../courses/courses.ts';
import { useCourseText } from '../courses/useCourseText.ts';
import { startLevel } from '../lib/coach.ts';
import { useSettings } from '../lib/settings.ts';

export default function LearnPage() {
  const { t } = useTranslation();
  const text = useCourseText();
  const { puzzle, lessonsDone, startStage } = useSettings();
  if (!text) return null;
  const lessons = lessonsOf(puzzle);
  const from = COURSE_LEVELS.indexOf(startLevel(puzzle, startStage[puzzle]));
  const next = COURSE_LEVELS.slice(from).map((l) => nextLesson(puzzle, lessonsDone, l)).find(Boolean);

  return (
    <div className="page narrow">
      <h1>{t('course.title', { puzzle: PUZZLE_NAMES[puzzle] })}</h1>
      <p className="lead">{t('course.lead')}</p>
      {next && (
        <Link to={`/learn/${next.id}`} className="button primary large next-lesson">
          <span>{t(lessonsDone.some((id) => lessons.some((l) => l.id === id)) ? 'course.continue' : 'course.start')} {text(`${next.id}.title`)}</span>
          <ArrowRight size={20} aria-hidden="true" />
        </Link>
      )}
      {COURSE_LEVELS.map((level) => {
        const inLevel = lessons.filter((l) => l.level === level);
        const done = inLevel.filter((l) => lessonsDone.includes(l.id)).length;
        return (
          <section key={level} className="course">
            <h2>{t(`course.levels.${level}`)}</h2>
            <p className="muted">{t(`course.about.${puzzle}.${level}`)}</p>
            <Bar value={done} total={inLevel.length} label={t(`course.levels.${level}`)} />
            <ol>
              {inLevel.map((l, i) => {
                const isDone = lessonsDone.includes(l.id);
                return (
                  <li key={l.id}>
                    <Link to={`/learn/${l.id}`}>
                      <span className={isDone ? 'number is-done' : 'number'}>{isDone ? <Check size={16} aria-label={t('course.finished')} /> : i + 1}</span>
                      <span className="lesson-line">
                        <strong>{text(`${l.id}.title`)}</strong>
                        <span className="muted small">{text(`${l.id}.summary`)}</span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ol>
          </section>
        );
      })}
    </div>
  );
}
