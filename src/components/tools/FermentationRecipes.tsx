import {sflItemIcon} from '../../lib/item-icons';
import {optimizerBuyPrice} from '../../lib/farm-optimizer';
import ProductionPeriodSummary from './ProductionPeriodSummary';
import {useResourceEconomics} from './ResourceEconomics';
import BoostScopePicker from './BoostScopePicker';
import {booleanOrRankChanges,isInBoostScope,type BoostScope} from '../../lib/mechanic-relevance';
import { useFarmSetting } from '../FarmCalculatorContext';
import { agingFromFarm } from '../../lib/farm-presets';
import { useMemo,useState } from 'react';
import './FishCatalog.css';
import './FermentationRecipes.css';
import { FlowerAmount } from '../ResourceIcon';
import BoostPanel, { countSelectedBoosts } from '../BoostPanel';
import { Check, RankSelect } from './FoodBoostPanels';
import { SELLABLES } from '../../lib/coinRate';
import { rankValues } from '../../lib/composter';
import {
  BAIT_SECONDS,
  NO_AGING_BOOSTS,
  baitRows,
  formatDuration,
  recipeRows,
  type AgingBoosts,
  type BaitRow,
  type RecipeRow,
} from '../../lib/fermentation';
import { ASTROLABE_DOUBLE_CHANCE, BAIT_FAMILIES } from '../../lib/fermentationData.generated';

const ICONS: Record<string, string> = {
  ...Object.fromEntries(SELLABLES.map((s) => [s.name, s.icon])),
  Salt: '/sprites/resources/salt.webp',
  'Refined Salt': '/sprites/resources/refined_salt.webp',
  'Salt Lick': '/sprites/food/salt_lick.webp',
  'Honey Treat': '/sprites/food/honey_treat.webp',
  'Greenhouse Glow': '/sprites/icons/greenhouse_glow.webp',
  'Greenhouse Goodie': '/sprites/icons/greenhouse_goodie.webp',
  'Sproutroot Surprise': '/sprites/icons/sproutroot_surprise.webp',
  'Turbofruit Mix': '/sprites/icons/turbofruit_mix.webp',
  'Sprout Mix': '/sprites/composters/sprout_mix.png',
  'Rapid Root': '/sprites/composters/rapid_root.png',
  'Fruitful Blend': '/sprites/composters/fruitful_blend.png',
  'Capsule Bait': '/sprites/fish/bait/capsule_bait.webp',
  'Umbrella Bait': '/sprites/fish/bait/umbrella_bait.webp',
  'Crimson Baitfish': '/sprites/fish/bait/crimson_baitfish.webp',
  ...Object.fromEntries(
    ['Radish', 'Zucchini', 'Tomato', 'Broccoli', 'Onion', 'Pepper', 'Cabbage'].map((n) => [
      `Pickled ${n}`,
      `/sprites/pickled_crops/pickled_${n.toLowerCase()}.webp`,
    ]),
  ),
};

const slug = (s: string) => s.toLowerCase().replace(/ /g, '-');
const agedIcon = (fish: string) => `/sprites/fish/aged/generated/aged-${slug(fish)}.webp`;

function Icon({ name, size = 18 }: { name: string; size?: number }) {
  const src = sflItemIcon(name,'inventory') ?? ICONS[name];
  if (!src) return null;
  return <img src={src} alt="" className="ref-fish-icon" style={{ width: size, height: size }} />;
}

const num = (n: number) => n.toLocaleString('ru-RU', { maximumFractionDigits: 2 });

function Price({ value }: { value: number | null }) {
  return value == null ? <span className="ref-price-hint">нет цены</span> : <FlowerAmount compact value={value} />;
}

function RecipeCard({ row }: { row: RecipeRow }) {
  const { recipe, output, cost } = row;
  const boosted = row.output_ !== row.baseOutput;
  return (
    <li className="ref-ferm-row">
      <span className="ref-ferm-name">
        <Icon name={output} size={28}/>
        <span>
          {recipe.name}
          <span className="ref-ferm-sub">
            {formatDuration(recipe.seconds)} · даёт {boosted ? `≈ ${num(row.output_)}` : num(row.baseOutput)}× {output}
          </span>
        </span>
      </span>
      <span className="ref-bait-ings">
        {cost.ingredients.map((i) => (
          <span className="ref-bait-ing" key={i.name} title={i.source === 'recipe' ? 'Цена — себестоимость по рецепту' : i.source === 'compost' ? 'Цена — по затратам на запуск компостера' : undefined}>
            <Icon name={i.name} />
            {num(i.amount)}× {i.name}
            {i.unit != null && (
              <span className="ref-ferm-ing-price">
                {' '}
                {i.source === 'recipe' || i.source === 'compost' ? '≈ ' : ''}
                <FlowerAmount compact value={i.unit} />
              </span>
            )}
          </span>
        ))}
      </span>
      <span className="ref-ferm-price">
        <small>За запуск</small>
        <strong>
          <Price value={cost.total} />
        </strong>
        {row.unitCost != null && (
          <span className="ref-price-hint">
            1 шт ≈ <FlowerAmount compact value={row.unitCost} />
          </span>
        )}
      </span>
    </li>
  );
}

const TIER_LABEL: Record<string, string> = { basic: 'обычная', advanced: 'продвинутая', expert: 'эксперт' };

function BaitCard({ row }: { row: BaitRow }) {
  const fam = BAIT_FAMILIES.find((f) => f.bait === row.bait)!;
  return (
    <li className="ref-ferm-row">
      <span className="ref-ferm-name">
        <img src={ICONS[row.bait]} alt="" />
        <span>
          {row.bait} ({row.pickle.replace('Pickled ', '')})
          <span className="ref-ferm-sub">
            {formatDuration(BAIT_SECONDS)} · Aged: {num(row.outputAged)}× · Prime Aged: {num(row.outputPrime)}×
          </span>
        </span>
      </span>
      <span className="ref-bait-ings">
        <span className="ref-bait-ing">
          <img src={agedIcon(row.fish)} alt="" className="ref-fish-icon" style={{ width: 18, height: 18 }} />
          Aged / Prime Aged рыба ({TIER_LABEL[fam.fishTier]})
          <span className="ref-ferm-ing-price">
            {' '}
            самая дешёвая — {row.fish}
            {row.agedFishCost != null && (
              <>
                {' '}
                ≈ <FlowerAmount compact value={row.agedFishCost} />
              </>
            )}
          </span>
        </span>
        <span className="ref-bait-ing">
          <Icon name={row.pickle} />1× {row.pickle}
          {row.pickleCost != null && (
            <span className="ref-ferm-ing-price">
              {' '}
              ≈ <FlowerAmount compact value={row.pickleCost} />
            </span>
          )}
        </span>
      </span>
      <span className="ref-ferm-price">
        <small>За запуск</small>
        <strong>
          <Price value={row.jobTotal} />
        </strong>
        {row.unitAged != null && (
          <span className="ref-price-hint">
            1 шт ≈ <FlowerAmount compact value={row.unitAged} /> (Aged)
            {row.unitPrime != null && (
              <>
                {' · '}
                <FlowerAmount compact value={row.unitPrime} /> (Prime)
              </>
            )}
          </span>
        )}
      </span>
    </li>
  );
}

const rankHint = (skill: string, fmt: (v: number) => string) =>
  rankValues(skill)
    .map((v) => fmt(v))
    .join(' / ');

export default function FermentationRecipes() {
  const [scope,setScope]=useState<BoostScope>('relevant');
  const [rack, setRack] = useState<'fermentation' | 'spice'>('fermentation');
  const [queries, setQueries] = useState({ fermentation: '', spice: '' });
  const econ=useResourceEconomics();
  const prices=useMemo(()=>Object.keys(econ.market).length?Object.fromEntries(Object.entries(econ.market).map(([n])=>[n,optimizerBuyPrice(econ.market,n,econ.options.saleMode)])):null,[econ.market,econ.options.saleMode]);
  const rate=econ.options.coinRate;
  const [scenario,setScenario]=useState<Record<string,string>>({});
  const [slots,setSlots]=useFarmSetting('aging-slots-'+rack,1,s=>s.buildingLevels.agingShed??(s.buildingCounts['Aging Shed']??0));
  const [boosts, setBoosts] = useFarmSetting('aging',NO_AGING_BOOSTS,agingFromFarm);
  const set = <K extends keyof AgingBoosts>(key: K, value: AgingBoosts[K]) => setBoosts((b) => ({ ...b, [key]: value }));
  const changed = JSON.stringify(boosts) !== JSON.stringify(NO_AGING_BOOSTS);

  const p = prices != null && rate !== undefined ? prices : null;
  const query = queries[rack].trim().toLocaleLowerCase();
  const matches = (values: string[]) => !query || values.some((name) => name.toLocaleLowerCase().includes(query));
  const recipeMatches = (row: RecipeRow) => matches([row.recipe.name, row.output, ...Object.keys(row.recipe.ingredients)]);
  const ferm = recipeRows('fermentation', p, rate, boosts).filter(recipeMatches);
  const spice = recipeRows('spice', p, rate, boosts).filter(recipeMatches);
  const baits = baitRows(p, rate, boosts).filter((row) => matches([row.bait, row.pickle, row.fish]));
  const count = rack === 'spice' ? spice.length : ferm.length + baits.length;
  const candidates=(rack==='spice'?spice:ferm).filter(r=>r.recipe.seconds>0),selected=candidates.find(r=>r.recipe.name===scenario[rack])??candidates[0];
  const measure=(b:AgingBoosts)=>[...recipeRows(rack,p,rate,b).filter(recipeMatches).map(r=>[r.output_,r.cost.total,r.unitCost]),...(rack==='fermentation'?baitRows(p,rate,b).filter(row=>matches([row.bait,row.pickle,row.fish])):[])];
  const visible=(key:keyof AgingBoosts)=>isInBoostScope(scope,booleanOrRankChanges(boosts,key,measure),Boolean(boosts[key]));
  const visibleCount=(Object.keys(boosts) as (keyof AgingBoosts)[]).filter(k=>visible(k)&&boosts[k]).length;

  const groups: { title: string; rows: RecipeRow[] }[] = [
    { title: 'Маринады', rows: ferm.filter((r) => r.recipe.name.startsWith('Pickled')) },
    { title: 'Теплица: Greenhouse Glow и Goodie', rows: ferm.filter((r) => r.recipe.name.startsWith('Greenhouse')) },
    { title: 'Смеси для грядок', rows: ferm.filter((r) => r.output === 'Sproutroot Surprise' || r.output === 'Turbofruit Mix') },
    { title: 'Соль из отходов', rows: ferm.filter((r) => r.recipe.name.startsWith('Salt from')) },
  ];

  return (
    <div className="ref-ferm">
      <div className="gc-ref-switch-row" data-sfl-glide="" role="group" aria-label="Стойка">
        <button type="button" aria-pressed={rack === 'fermentation'} onClick={() => setRack('fermentation')}>Ферментация</button>
        <button type="button" aria-pressed={rack === 'spice'} onClick={() => setRack('spice')}>Специи</button>
      </div>
      <div className="gc-ref-fields ref-ferm-search">
        <label>Поиск рецепта
          <input type="search" value={queries[rack]} placeholder="Название или ингредиент"
            onChange={(event) => {
              const value = event.target.value;
              setQueries((current) => ({ ...current, [rack]: value }));
            }} />
        </label>
        {query && <span role="status">Найдено: {count}</span>}
      </div>
      {selected&&<ProductionPeriodSummary state={econ} runs={[{name:selected.recipe.name,count:slots,hours:selected.recipe.seconds/3600,outputs:{[selected.output]:selected.output_},cost:selected.cost.total}]} note="Прогноз выбранного рецепта на всех указанных слотах. В режиме фермы количество автоматически взято из уровня Aging Shed. Мгновенные рецепты остаются в таблице ниже."><label className="gcm-field"><span>Рецепт для прогноза</span><select value={selected.recipe.name} onChange={e=>setScenario(v=>({...v,[rack]:e.target.value}))}>{candidates.map(r=><option key={r.recipe.name}>{r.recipe.name}</option>)}</select></label><label className="gcm-field"><span>Слотов стойки</span><input type="number" min={0} max={6} value={slots} onChange={e=>setSlots(Math.min(6,Math.max(0,Math.floor(Number(e.target.value)||0))))}/></label></ProductionPeriodSummary>}
      <BoostPanel title="Бусты сарая выдержки" count={visibleCount} controls={<BoostScopePicker scope={scope} setScope={setScope} label={rack==='spice'?'Для стойки специй':'Для ферментации'}/>}>
        <div className="ref-marvel-boost-widget ref-fishing-boosts">
          <div className="ref-food-boost-checks">
            {visible('astrolabe')&&(<Check
              label={`Astrolabe — ${ASTROLABE_DOUBLE_CHANCE}% шанс удвоить выход`}
              icon="Astrolabe"
              checked={boosts.astrolabe}
              onChange={(v) => set('astrolabe', v)}
            />)}
            {visible('saltBottleOnesie')&&(<Check
              label="Salt Bottle Onesie — +1 на стойке специй"
              icon="Salt Bottle Onesie"
              checked={boosts.saltBottleOnesie}
              onChange={(v) => set('saltBottleOnesie', v)}
            />)}
          </div>
          <div className="ref-food-boost-selects">
            {visible('ager')&&(<RankSelect
              label={`Ager — выход и расход ×${rankHint('Ager', (v) => String(v))}`}
              icon="Ager"
              value={boosts.ager}
              onChange={(v) => set('ager', v as AgingBoosts['ager'])}
            />)}
            {visible('refiner')&&(<RankSelect
              label={`Refiner — шанс +1 Refined Salt ${rankHint('Refiner', (v) => `${v}%`)}`}
              icon="Refiner"
              value={boosts.refiner}
              onChange={(v) => set('refiner', v as AgingBoosts['refiner'])}
            />)}
            {visible('bacalhau')&&(<RankSelect
              label={`Bacalhau — к наживке +${rankHint('Bacalhau', (v) => String(v))}`}
              icon="Bacalhau"
              value={boosts.bacalhau}
              onChange={(v) => set('bacalhau', v as AgingBoosts['bacalhau'])}
            />)}
          </div>
          {changed && (
            <p className="ref-fishing-boosts-sum">
              <button type="button" className="gc-btn-secondary ref-fish-reset" onClick={() => setBoosts(NO_AGING_BOOSTS)}>
                Сбросить бусты
              </button>
            </p>
          )}
        </div>
      </BoostPanel>

      {count === 0 && <p className="ref-section-desc">Подходящих рецептов нет.</p>}
      {rack === 'fermentation' && groups.filter((g) => g.rows.length > 0).map((g) => (
        <details key={g.title} className="gc-ref-explainer ref-ferm-group" open={Boolean(query)}>
          <summary><span>{g.title}</span><small>{g.rows.length}</small></summary>
          <ul className="ref-ferm-list">
            {g.rows.map((r) => (
              <RecipeCard key={r.recipe.name} row={r} />
            ))}
          </ul>
        </details>
      ))}

      {rack === 'fermentation' && baits.length > 0 && <details className="gc-ref-explainer ref-ferm-group" open={Boolean(query)}>
        <summary><span>Наживки из выдержанной рыбы</span><small>{baits.length}</small></summary>
        <ul className="ref-ferm-list">
          {baits.map((r) => (
            <BaitCard key={`${r.bait}-${r.pickle}`} row={r} />
          ))}
        </ul>
      </details>}

      {rack === 'spice' && spice.length > 0 && <section>
        <h3>Стойка специй</h3>
        <ul className="ref-ferm-list">
          {spice.map((r) => (
            <RecipeCard key={r.recipe.name} row={r} />
          ))}
        </ul>
      </section>}
    </div>
  );
}
