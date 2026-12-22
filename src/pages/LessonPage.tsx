import './learn.css';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router';
import { PUZZLE_NAMES } from '../algs/catalog.ts';
import { CourseBlock } from '../components/CourseBlocks.tsx';
import { getLesson, lessonsOf } from '../courses/courses.ts';
import { useCourseText } from '../courses/useCourseText.ts';
import { ROADMAP } from '../lib/coach.ts';
import { useSettings } from '../lib/settings.ts';
import { NotFoundPage } from './NotFound.tsx';

export default function LessonPage() {
  const { t } = useTranslation();
  const text = useCourseText();
  const navigate = useNavigate();
  const lesson = getLesson(useParams().lessonId);
  const { lessonsDone, startStage, set, setFor } = useSettings();
  const title = lesson && text?.(`${lesson.id}.title`);
  useEffect(() => {
    if (title) document.title = `${title} · Speedcubing`;
  }, [title]);
  // The rest of the site follows the cube of the lesson.
  useEffect(() => {
    if (lesson) set({ puzzle: lesson.puzzle });
  }, [lesson, set]);
  if (!lesson) return <NotFoundPage />;
  if (!text) return null;

  const all = lessonsOf(lesson.puzzle);
  const index = all.indexOf(lesson);
  const [before, after] = [all[index - 1], all[index + 1]];
  const sameLevel = all.filter((l) => l.level === lesson.level);

  const finish = () => {
    const done = [...new Set([...lessonsDone, lesson.id])];
    set({ lessonsDone: done });
    // Once the first solve is learnt, the coach moves on to the next stage.
    const stages = ROADMAP[lesson.puzzle];
    if (lesson.level === 'beginner' && startStage[lesson.puzzle] === stages[0]!.id && sameLevel.every((l) => done.includes(l.id)))
      setFor('startStage', lesson.puzzle, stages[1]!.id);
    void navigate(after ? `/learn/${after.id}` : '/learn');
  };

  return (
    <article key={lesson.id} className="page narrow course-lesson">
      <Link to="/learn" className="back"><ArrowLeft size={18} aria-hidden="true" /> {t('course.back')}</Link>
      <header>
        <p className="muted small">
          {t('course.place', { puzzle: PUZZLE_NAMES[lesson.puzzle], level: t(`course.levels.${lesson.level}`), n: sameLevel.indexOf(lesson) + 1, total: sameLevel.length })}
        </p>
        <h1>{title}</h1>
        <p className="lead">{text(`${lesson.id}.summary`)}</p>
      </header>
      {lesson.blocks.map((block, i) => (
        <CourseBlock key={i} block={block} puzzle={lesson.puzzle} text={(id) => text(`${lesson.id}.${id}`)} />
      ))}
      <nav className="lesson-end" aria-label={t('course.nav')}>
        <button type="button" className="button primary large" onClick={finish}>
          <span>{t(after ? 'course.next' : 'course.end')}</span> <ArrowRight size={20} aria-hidden="true" />
        </button>
        {before && <Link to={`/learn/${before.id}`} className="button quiet">{t('course.previous')}</Link>}
      </nav>
    </article>
  );
}
