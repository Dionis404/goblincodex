import {sflItemIcon} from '../../lib/item-icons';
import { FlowerAmount } from '../ResourceIcon';
import FishingBoostsWidget from './FishingBoostsWidget';
import {useResourceEconomics} from './ResourceEconomics';
import {optimizerBuyPrice} from '../../lib/farm-optimizer';
import {useFarmSetting} from '../FarmCalculatorContext';
import {NO_COMPOSTER_BOOSTS} from '../../lib/composter';
import {compostFromFarm} from '../../lib/farm-presets';
import {fishingEconomics} from '../../lib/fishing-economics';
import { TOOL_PRICE_NAMES } from '../../lib/toolCosts';
import { CHUM_PRICE_NAMES, crustaceanIcon } from '../../lib/crustaceans';
import { SEASON_INFO, fishIcon } from '../../lib/fishCatalog';
import { BAIT_RECIPES } from '../../lib/fishData.generated';
import {
  CRUSTACEAN_POT,
  SEASON_NAMES,
  baitCosts,
  type BaitCost,
  type BaitName,
  type IngredientCost,
} from '../../lib/baitCosts';
import type { FishingBoosts } from '../../lib/fishYield';

/** Нужны цены ресурсов удочки (Wood, Stone) и ловушек/приманок ракообразных — рыба на рынке не торгуется. */
export const BAIT_RECIPE_PRICE_NAMES = [...new Set([...CHUM_PRICE_NAMES, ...TOOL_PRICE_NAMES])];

function formatTime(seconds: number): string {
  return `${seconds / 3600} ч`;
}

const INGREDIENT_TITLES: Record<IngredientCost['kind'], string> = {
  fish: 'Себестоимость рыбы: заброс удочки ÷ рыбы за заброс с вашими бустами',
  crustacean: 'Себестоимость из таблицы ловушек (самый дешёвый способ)',
  treasure: 'Выпадает при раскопках и как мусор при рыбалке, не торгуется — оценён по цене продажи в монетах',
  unknown: 'Нет цены',
};

function IngredientChip({ item }: { item: IngredientCost }) {
  const icon = sflItemIcon(item.name,'inventory') ?? fishIcon(item.name) ?? (item.kind === 'crustacean' ? crustaceanIcon(item.name) : null);
  return (
    <span className={`ref-bait-ing ref-bait-ing--${item.kind}`} title={INGREDIENT_TITLES[item.kind]}>
      {icon ? <img src={icon} alt="" className="ref-fish-icon" style={{ width: 18, height: 18 }} /> : <span aria-hidden="true">🦀</span>}
      {item.amount}× {item.name}
    </span>
  );
}

function SeasonRow({ cost }: { cost: BaitCost }) {
  const info = SEASON_INFO[cost.season];
  return (
    <li className="ref-bait-season-row">
      <span className="ref-bait-season" title={info.label}>
        {info.emoji} <span className="ref-bait-season-name">{info.label}</span>
      </span>
      <span className="ref-bait-ings">
        {cost.ingredients.map((i) => <IngredientChip key={i.name} item={i} />)}
      </span>
      <span className="ref-bait-cost">
        {cost.total == null ? (
          <span className="ref-price-hint" title={`Нет цены: ${cost.missing.join(', ')}`}>нет цены</span>
        ) : (
          <>
            <span className="ref-price-hint">≈ </span>
            <FlowerAmount compact value={cost.total} />
          </>
        )}
      </span>
    </li>
  );
}

export default function BaitRecipes({
  bait,
  fishing,
  onFishingChange,
}: {
  bait: BaitName;
  fishing: FishingBoosts;
  onFishingChange: (next: FishingBoosts) => void;
}) {
  const econ=useResourceEconomics();
  const prices=econ.loading?null:Object.fromEntries(Object.keys(econ.market).map(n=>[n,optimizerBuyPrice(econ.market,n,econ.options.saleMode)]));
  const coinRate=econ.options.coinRate,[compost]=useFarmSetting('compost',NO_COMPOSTER_BOOSTS,compostFromFarm);
  const recipe=BAIT_RECIPES[bait];
  const costs=prices?baitCosts(prices,coinRate,fishing,(t,s)=>fishingEconomics(t,s,prices,coinRate,fishing,compost).unit)[bait]:null;
  const seasonCost = (season: BaitCost['season']): BaitCost => {
    if (costs) return costs[season];
    const ingredients = Object.entries({ ...recipe.base, ...recipe.seasonal[season] }).map(([name, amount]): IngredientCost => ({
      name, amount, unit: null, total: null,
      kind: CRUSTACEAN_POT.has(name) ? 'crustacean' : name === 'Crab' ? 'treasure' : 'fish',
    }));
    return { bait, season, seconds: recipe.seconds, ingredients, total: null, missing: ingredients.map(i => i.name) };
  };

  return (
    <div className="ref-bait-recipes-wrap">
      <FishingBoostsWidget boosts={fishing} onChange={onFishingChange} prices={prices} coinRate={coinRate} />
      <div className="ref-bait-card ref-bait-recipe">
        <div className="ref-bait-header">
          <h3 className="ref-bait-name">Рецепт {bait}</h3>
          <span className="ref-bait-tier">изготовление {formatTime(recipe.seconds)}</span>
        </div>
        <ul className="ref-bait-season-list">
          {SEASON_NAMES.map((season) => <SeasonRow key={season} cost={seasonCost(season)} />)}
        </ul>
      </div>
      <p className="ref-section-desc">
        Рыба не торгуется: считаем удочку и червя с вашими бонусами и ценами из общих настроек.
        Цена червя — полная себестоимость компостера на средний выход червей (консервативная оценка). Ракообразные — из
        таблицы ловушек ниже, Crab (находка с раскопок и мусор при рыбалке) — по цене продажи в
        15 монет. Это оценка стоимости рыбы по рангу, не гарантия улова конкретного вида. Набор ингредиентов зависит от сезона года в игре.
      </p>
    </div>
  );
}
