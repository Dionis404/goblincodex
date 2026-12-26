import { useFarmCalculator,useFarmSetting } from '../components/FarmCalculatorContext';
import { coinsFromFarm } from './farm-presets';
import { useItemPrices } from './useItemPrices';
import { NO_COIN_SELL_BOOSTS, SELLABLE_PRICE_NAMES, coinRateRows, coinRateSummary, type CoinRateSummary } from './coinRate';

/**
 * Рыночный курс монет (среднее «монет за 1 Flower» по 3 самым выгодным
 * предметам у Бетти —
 * без личных бустов в ручном режиме; в режиме фермы — выбранный пресет Coin Swindler) — общий для всех калькуляторов, где цена в монетах
 * пересчитывается во Flower. Тот же набор имён, что у раздела «Курс монет»,
 * поэтому запрос цен общий (useItemPrices кэширует по набору имён).
 *
 * undefined — цены ещё грузятся; null — посчитать не из чего.
 */
export function useCoinRate(): { rate: number | null | undefined; summary: CoinRateSummary | null } {
  const farm=useFarmCalculator();
  const [boosts]=useFarmSetting('coin-rate',NO_COIN_SELL_BOOSTS,coinsFromFarm);
  const prices = useItemPrices(SELLABLE_PRICE_NAMES);
  if (prices == null) return { rate: undefined, summary: null };
  const summary = coinRateSummary(coinRateRows(prices, farm?.selection.mode==='farm'&&farm.snapshot?boosts:NO_COIN_SELL_BOOSTS));
  return { rate: summary.rate, summary };
}
