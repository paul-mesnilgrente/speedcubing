import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { PAIR_SLOTS, type PairSlot } from '../algs/catalog.ts';
import { Segmented } from './ui.tsx';

/** The F2L slot being looked at. It is kept in the address, so that links and the back button keep it. */
export function useSlot(): [PairSlot, (slot: PairSlot) => void] {
  const [params, setParams] = useSearchParams();
  const slot = PAIR_SLOTS.find((s) => s === params.get('slot')) ?? 'fr';
  return [slot, (s) => setParams(s === 'fr' ? {} : { slot: s }, { replace: true })];
}
export const slotQuery = (slot: PairSlot) => (slot === 'fr' ? '' : `?slot=${slot}`);

export function SlotPicker({ value, onChange }: { value: PairSlot; onChange: (slot: PairSlot) => void }) {
  const { t } = useTranslation();
  return (
    <div className="slot-picker">
      <span className="label">{t('slots.where')}</span>
      <Segmented label={t('slots.where')} value={value} onChange={onChange}
        options={PAIR_SLOTS.map((s) => ({ value: s, label: t(`slots.names.${s}`) }))} />
    </div>
  );
}
