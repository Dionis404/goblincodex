import { useFarmCalculator } from './FarmCalculatorContext';
import { farmRefLink } from '../lib/farm-calculator-data';
/**
 * Подпись под суммами, где монеты переведены во Flower по курсу монет
 * (useCoinRate) — со ссылкой на раздел «Курс монет». Ссылка относительная:
 * на основном домене /codex уводит на sfl.* (middleware), там она своя.
 */
export default function CoinRateNote({
  rate,
  className = 'ref-coin-note',
}: {
  rate: number | null | undefined;
  /** ref-coin-note — в справочнике; на /tools/* — gc-calc-note из calculator.css. */
  className?: string;
}) {
  const farm=useFarmCalculator();
  if (rate === undefined) return null;
  return (
    <p className={className}>
      {rate
        ? <>Монеты переведены во Flower по курсу монет <strong>1 Flower ≈ {Math.round(rate).toLocaleString('ru-RU')} монет</strong> (через урожай у Бетти). </>
        : <>Курс монет сейчас недоступен — монеты во Flower не переведены. </>}
      <a href={farm?.selection.mode==='farm'&&farm.selection.id?farmRefLink(farm.selection.id,'coins'):'/codex?tab=mechanics&ref=coins'}>Курс монет</a>
    </p>
  );
}
