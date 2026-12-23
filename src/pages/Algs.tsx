import { Trans, useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router';
import { getSet, inSlot, SETS, type AlgCase, type AlgSet, type SetId } from '../algs/catalog.ts';
import { CaseView } from '../components/CubeView.tsx';
import { isPair, readingLesson, SolveAlg } from '../components/SolveAlg.tsx';
import { SlotPicker, slotQuery, useSlot } from '../components/SlotPicker.tsx';
import { Bar, MasteryTag, Segmented, useCaseName } from '../components/ui.tsx';
import { db } from '../lib/db.ts';
import { alreadyKnown, MASTERED_DAYS, masteryOf } from '../lib/review.ts';
import { useSettings } from '../lib/settings.ts';
import { algFor, useChoices, useProgress } from '../lib/useData.ts';

/** The steps of the beginner method of the skewb, whose algorithms were searched for this site. */
const COMPUTED: SetId[] = ['skewb-top', 'skewb-sides', 'skewb-face'];

export function AlgsPage() {
  const { t } = useTranslation();
  const { puzzle } = useSettings();
  const { setId } = useParams();
  const navigate = useNavigate();
  const progress = useProgress();
  const choices = useChoices();
  const name = useCaseName();
  const [askedSlot, setSlot] = useSlot();
  const sets = SETS.filter((s) => s.puzzle === puzzle);
  const asked = getSet(setId);
  const set = asked?.puzzle === puzzle ? asked : sets[0]!;
  if (!progress || !choices) return null;

  const groups = new Map<string, AlgCase[]>();
  for (const c of set.cases) groups.set(c.group, [...(groups.get(c.group) ?? []), c]);
  const paired = set.cases.some((c) => c.slots);
  const slot = paired ? askedSlot : 'fr';
  const learned = set.cases.filter((c) => progress.has(c.id)).length;
  const mastered = set.cases.filter((c) => masteryOf(progress.get(c.id)) === 'mastered').length;

  return (
    <div className="page">
      <Segmented label={t('algs.sets')} value={set.id} onChange={(id) => navigate(`/algs/${id}`, { replace: true })}
        options={sets.map((s) => ({ value: s.id, label: t(`sets.${s.id}.short`) }))} />
      <header className="set-head">
        <div>
          <h1>{t(`sets.${set.id}.title`)}</h1>
          <p className="lead">{t(`sets.${set.id}.text`)}</p>
          <p className="small"><Link to={readingLesson(set.puzzle)}>{t('read.how')}</Link></p>
          <p className="muted small">
            {COMPUTED.includes(set.id) ? t('algs.computed') : <Trans i18nKey="algs.source" components={{ a: <a href="https://speedcubedb.com/" target="_blank" rel="noreferrer" /> }} />}
          </p>
        </div>
        <div className="set-progress">
          <Bar value={learned} mastered={mastered} total={set.cases.length} label={t(`sets.${set.id}.title`)} />
          <span className="muted small">{t('roadmap.learned', { n: learned, total: set.cases.length })}{learned > 0 && `, ${t('algs.ofWhichMastered', { count: mastered })}`}</span>
          <Link to={`/train?set=${set.id}&pick=all`} className="button">{t('algs.train')}</Link>
          <Link to={`/train/quiz?set=${set.id}`} className="button">{t('algs.quiz')}</Link>
          {learned < set.cases.length && (
            <button type="button" className="link" onClick={() => void markAllKnown(set, new Set(progress.keys()), t('algs.confirmKnown', { count: set.cases.length - learned }))}>
              {t('algs.allKnown')}
            </button>
          )}
        </div>
      </header>
      {paired && <SlotPicker value={slot} onChange={setSlot} />}
      {learned > 0 && <p className="muted small">{t('algs.masteryHelp', { days: MASTERED_DAYS })}</p>}
      {[...groups].map(([group, cases]) => (
        <section key={group}>
          <h2>{t(`groups.${group}`)}</h2>
          <ul className="cases">
            {cases.map((c) => {
              const mastery = masteryOf(progress.get(c.id));
              return (
                <li key={c.id}>
                  <Link to={`/algs/${set.id}/${c.id}${slotQuery(slot)}`} className="panel case">
                    <CaseView c={inSlot(c, slot)} />
                    <span className="case-text">
                      <span className="case-name">
                        <strong>{name(c)}</strong>
                        {mastery !== 'new' && <MasteryTag mastery={mastery} />}
                      </span>
                      <SolveAlg text={algFor(inSlot(c, slot), choices)} pair={isPair(c)} puzzle={c.puzzle} />
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

async function markAllKnown(set: AlgSet, known: Set<string>, question: string) {
  if (!confirm(question)) return;
  const missing = set.cases.filter((c) => !known.has(c.id));
  await db.cases.bulkPut(missing.map((c, i) => alreadyKnown(c.id, c.puzzle, Date.now(), i)));
}
