import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { countTurns, type AlgCase } from '../algs/catalog.ts';
import { formatAlg } from '../cube/engine.ts';
import { kitOf } from '../cube/kit.ts';
import { checkAlg, type AlgCheck } from '../cube/goals.ts';
import { db } from '../lib/db.ts';
import { isPair, SolveAlg } from './SolveAlg.tsx';

/** Lets the user pick their algorithm for a case or type their own, which is checked on a virtual cube. */
export function AlgChooser({ c, current }: { c: AlgCase; current: string }) {
  const { t } = useTranslation();
  const [text, setText] = useState('');
  const [check, setCheck] = useState<AlgCheck | null>(null);
  const algs = c.algs.includes(current) ? c.algs : [...c.algs, current];
  const choose = (alg: string) =>
    alg === c.algs[0] ? db.choices.delete(c.id) : db.choices.put({ caseId: c.id, alg });

  return (
    <div className="chooser">
      <fieldset>
        <legend className="sr-only">{t('alg.choose')}</legend>
        {algs.map((alg) => (
          <label key={alg} className="choice">
            <input type="radio" name={`alg-${c.id}`} checked={alg === current} onChange={() => void choose(alg)} />
            <SolveAlg text={alg} pair={isPair(c)} puzzle={c.puzzle} />
            <span className="muted small">{t('alg.turns', { count: countTurns(alg, c.puzzle) })}</span>
          </label>
        ))}
      </fieldset>
      <form
        className="own"
        onSubmit={(e) => {
          e.preventDefault();
          const result = checkAlg(c.state, text, c.goal);
          setCheck(result);
          if (result !== 'ok') return;
          void choose(formatAlg(kitOf(c.puzzle).parse(text)!));
          setText('');
        }}
      >
        <label htmlFor={`own-${c.id}`}>{t('alg.own')}</label>
        <div className="row">
          <input
            id={`own-${c.id}`} value={text} placeholder={c.puzzle === 'skewb' ? "R' F R F'" : "R U R' U'"} autoComplete="off" autoCapitalize="off" spellCheck={false}
            onChange={(e) => {
              setText(e.target.value);
              setCheck(null);
            }}
          />
          <button type="submit" className="button">{t('alg.check')}</button>
        </div>
        {check && <p role="status" className={check === 'ok' ? 'good' : 'bad'}>{t(check === 'invalid' && c.puzzle === 'skewb' ? 'alg.result.invalidSkewb' : `alg.result.${check}`)}</p>}
      </form>
    </div>
  );
}
