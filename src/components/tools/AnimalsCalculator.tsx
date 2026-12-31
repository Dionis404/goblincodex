import PigStockEconomics from './PigStockEconomics';
import {pigStockPlan} from '../../lib/pig-feed-stock';
import {pigDisposition} from '../../lib/pig-disposition';
import {pigFishingEconomics,type FishCostRange} from '../../lib/pig-fishing-economics';
import {NO_FISHING_BOOSTS} from '../../lib/fishYield';
import {NO_COMPOSTER_BOOSTS} from '../../lib/composter';
import type {SeasonName} from '../../lib/baitCosts';
import {sflItemIcon} from '../../lib/item-icons';
import {optimizerBuyPrice} from '../../lib/farm-optimizer';
import {useResourceEconomics} from './ResourceEconomics';
import AnimalFeedEconomics from './AnimalFeedEconomics';
import {plannedCycles,optimizerSalePrice} from '../../lib/farm-optimizer';
import {scheduledAnimalLoves} from '../../lib/farm-schedule';
import BoostScopePicker from './BoostScopePicker';
import {booleanOrRankChanges,isInBoostScope,type BoostScope} from '../../lib/mechanic-relevance';
import { useFarmSetting,useFarmCalculator } from '../FarmCalculatorContext';
import { animalsFromFarm, fishingFromFarm, compostFromFarm } from '../../lib/farm-presets';
import { Fragment, useId, useMemo, useState } from 'react';
import '../SortableTable.css';
import './FishCatalog.css';
import './AnimalsCalculator.css';
import { FlowerAmount, CoinsIcon } from '../ResourceIcon';
import BoostPanel from '../BoostPanel';
import { NO_AGING_BOOSTS, createPricer } from '../../lib/fermentation';
import {DEFAULT_RESTOCK} from '../../lib/farm-restock';
import { DEFAULT_GEM_PACK, FLOWER_PAYMENT_DISCOUNT, GEM_PACKS, gemUsd } from '../../lib/gemPacks';
import { pluralRu } from '../../lib/formatRelativeTime';
import {
  ANIMALS,
  ANIMAL_LABEL,
  BUD_AURA,
  DIET_SKILLS,
  ITEM_BOOSTS,
  MAX_LEVEL,
  MUD_PER_APPLICATION,
  NO_ANIMAL_BOOSTS,
  averageLoveXp,
  buffHarvests,
  canEatOmnifeed,
  cycleRow,
  cheapestAnimalCycle,
  sleepHours,
  pigBristles,
  skillRanks,
  type AnimalBoosts,
  type AnimalType,
  type BudAura,
  type CycleRow,
  type FeedBuff,
  type ItemBoost,
  type Rank,
  type SkillName,
} from '../../lib/animals';
import {
  ANIMAL_BUILDING,
  ANIMAL_COINS,
  ANIMAL_ICONS,
  LOVE_ITEM_XP,
  REQUIRED_FOOD_QTY,
} from '../../lib/animalData.generated';

const ICONS = ANIMAL_ICONS as unknown as Record<string, string>;

function Icon({ name, size = 18 }: { name: string; size?: number }) {
  const src = sflItemIcon(name,'inventory') ?? ICONS[name];
  if (!src) return null;
  return <img src={src} alt="" className="ref-fish-icon" style={{ width: size, height: size }} />;
}

const num = (n: number, digits = 2) => n.toLocaleString('ru-RU', { maximumFractionDigits: digits });
const hours = (h: number) => {
  const whole = Math.floor(h);
  const min = Math.round((h - whole) * 60);
  return min ? `${whole} ч ${min} мин` : `${whole} ч`;
};
const fmtRanks = (vals: number[], prefix = '') => vals.map((v) => `${prefix}${num(v, 3)}`).join(' / ');

function Price({ value, loading }: { value: number | null; loading?: boolean }) {
  if (loading) return <span className="ref-price-hint">…</span>;
  return value == null ? <span className="ref-price-hint">нет цены</span> : <FlowerAmount compact value={value} />;
}

function RangePrice({value,loading}:{value:FishCostRange|null;loading?:boolean}){
  if(!value||Math.abs(value.max-value.min)<1e-8)return <Price value={value?.min??null} loading={loading}/>;
  return <span><FlowerAmount compact value={value.min} /> – <FlowerAmount compact value={value.max}/></span>;
}

/** Подпись буста-предмета: что именно он делает. */
function itemEffect(b: ItemBoost): string {
  switch (b.kind) {
    case 'produce':
      return b.name === 'Bale'
        ? '+0,1 яиц (с Bale Economy — ещё шерсть и молоко)'
        : `+${num(b.value)} ${b.resource ?? 'ко всей продукции'}`;
    case 'feed':
      return b.temporary ? `корм ×${num(b.value)}, сон ×0,75 (пока стоит)` : `корм ×${num(b.value)}`;
    case 'free':
      return 'кормление бесплатно';
    case 'xp':
      return `опыт за корм ×${num(b.value)}`;
    case 'love':
      return `+${b.value} опыта за поглаживание`;
    case 'sleep':
      return `сон ×${num(b.value, 3)}`;
    case 'sleepHours':
      return `сон −${b.value} ч`;
    case 'buffDuration':
      return 'лакомства и грязь держатся ×2';
  }
}

interface SkillLine {
  name: SkillName;
  label: string;
}

function skillLines(a: AnimalType): SkillLine[] {
  const diet = DIET_SKILLS[a];
  const lines: SkillLine[] = [
    { name: 'Efficient Feeding', label: `корм ×${fmtRanks(skillRanks('Efficient Feeding'))}` },
    {
      name: diet,
      label: `корм ${ANIMAL_LABEL[a].toLowerCase()} ×${fmtRanks(skillRanks(diet, 'buff'))}, остальным ×${fmtRanks(skillRanks(diet, 'debuff'))}`,
    },
    ...ANIMALS.filter((x) => x !== a).map((x) => ({
      name: DIET_SKILLS[x],
      label: `корм ${ANIMAL_LABEL[x].toLowerCase()} дешевле, этим животным ×${fmtRanks(skillRanks(DIET_SKILLS[x], 'debuff'))}`,
    })),
    {
      name: 'Chonky Feed',
      label: `опыт за корм ×${fmtRanks(skillRanks('Chonky Feed', 'xp'))}, корм ×${fmtRanks(skillRanks('Chonky Feed', 'feed'))}`,
    },
    { name: 'Heartwarming Instruments', label: `опыт поглаживания +${fmtRanks(skillRanks('Heartwarming Instruments').map((v) => v * 100))}%` },
    { name: 'Restless Animals', label: `сон ×${fmtRanks(skillRanks('Restless Animals'))}` },
  ];
  if (a === 'Chicken' || a === 'Cow' || a === 'Sheep') {
    lines.push({ name: 'Abundant Harvest', label: `+${fmtRanks(skillRanks('Abundant Harvest'))} яиц, шерсти и молока` });
    lines.push({ name: 'Double Bale', label: `Bale ×${fmtRanks(skillRanks('Double Bale'))}` });
  }
  if (a === 'Chicken' || a === 'Cow' || a === 'Sheep') {
    lines.push({ name: 'Fine Fibers', label: `+${fmtRanks(skillRanks('Fine Fibers'))} перьев, мериноса и кожи` });
    const fibres: [SkillName, string][] = [
      ['Featherweight', 'перьев'],
      ['Merino Whisperer', 'мериноса'],
      ['Leathercraft Mastery', 'кожи'],
    ];
    for (const [s, what] of fibres) {
      lines.push({
        name: s,
        label: `+${fmtRanks(skillRanks(s, 'buff'))} ${what}, двум другим −${fmtRanks(skillRanks(s, 'debuff'))}`,
      });
    }
  }
  if (a === 'Pig') {
    lines.push({ name: 'Truffle Yield', label: `трюфели ×${fmtRanks(skillRanks('Truffle Yield').map((v) => 1 + v))}` });
    lines.push({ name: 'Bristle Payout', label: `щетина при сдаче ×${fmtRanks(skillRanks('Bristle Payout').map((v) => 1 + v))}` });
  }
  return lines;
}

const FEED_BUFFS: { key: FeedBuff; label: string }[] = [
  { key: 'none', label: 'без лакомства' },
  { key: 'Honey Treat', label: 'Honey Treat — корм ×0,75' },
  { key: 'Salt Lick', label: 'Salt Lick — продукция ×1,05' },
  { key: 'Truffle Seasoning', label: 'Truffle Seasoning — сон ×0,5' },
];

const packLabel = (gems: number, usd: number) => `${gems.toLocaleString('ru-RU')} за $${usd.toLocaleString('ru-RU')}`;

function ProduceChips({ row }: { row: CycleRow }) {
  return (
    <span className="ref-resource-chips">
      {row.produce.map((p) => (
        <span className="ref-resource-chip" key={p.name} title={p.amount !== p.base ? `без бустов: ${p.base}` : undefined}>
          <Icon name={p.name} />
          {num(p.amount)}× {p.name}
        </span>
      ))}
    </span>
  );
}

function FoodCell({ row, loading, compact = false }: { row: CycleRow; loading: boolean; compact?: boolean }) {
  if (row.free) return <span className="ref-price-hint">бесплатно</span>;
  const [ingName, ingQty] = row.foodUnitPrice.ingredients.length === 1 ? row.foodUnitPrice.ingredients[0] : [null, 0];
  return (
    <span className="ac-food">
      <span>
        <Icon name={row.food} />
        {num(row.foodUnits, 1)}× {row.food}
      </span>
      {!compact && <span className="ref-price-hint">
        {num(row.feeds, 1)} порц. · {num(row.xpPerFeed, 1)} опыта
        {row.food.endsWith('Slop') && ingName && !loading && (
          <>
            {' '}· из {ingQty}× {ingName}
          </>
        )}
        {row.food === 'Omnifeed' && <> · {num(row.foodUnits, 1)} Gem</>}
      </span>}
    </span>
  );
}

export default function AnimalsCalculator() {
  const farm=useFarmCalculator();
  const [level, setLevel] = useState('all');
  const [expandedRow, setExpandedRow] = useState<string | null>(null);
  const rowId = useId();
  const [animal, setAnimal] = useState<AnimalType>('Chicken');
  const [rawBoosts, setBoosts] = useFarmSetting('animals',NO_ANIMAL_BOOSTS,animalsFromFarm);
  const econ=useResourceEconomics();
  const [fishing]=useFarmSetting('fishing',NO_FISHING_BOOSTS,fishingFromFarm);
  const [compost]=useFarmSetting('compost',NO_COMPOSTER_BOOSTS,compostFromFarm);
  const boosts=useMemo(()=>({...rawBoosts,loves:econ.options.animalLoves as 0|1|2}),[rawBoosts,econ.options.animalLoves]);
  const prices=useMemo(()=>Object.keys(econ.market).length?Object.fromEntries(Object.entries(econ.market).map(([n])=>[n,optimizerBuyPrice(econ.market,n,econ.options.saleMode)])):null,[econ.market,econ.options.saleMode]);
  const rate=econ.options.coinRate;
  const flowerUsd=econ.fx?.usdPerFlower??null;
  const gemPack=econ.options.restock?.gemPack??DEFAULT_GEM_PACK,payFlower=econ.options.restock?.payFlower??true;
  const setGemPack=(v:number)=>econ.update('restock',{...(econ.options.restock??DEFAULT_RESTOCK),gemPack:v});
  const setPayFlower=(v:boolean)=>econ.update('restock',{...(econ.options.restock??DEFAULT_RESTOCK),payFlower:v});
  const pack = GEM_PACKS.find((p) => p.gems === gemPack)!;
  const gemFlower = flowerUsd ? gemUsd(gemPack, payFlower) / flowerUsd : null;
  const loading = econ.loading;

  const set = <K extends keyof AnimalBoosts>(key: K, value: AnimalBoosts[K]) => setBoosts((b) => ({ ...b, [key]: value, ...(key==='bud'?{importedBudYields:undefined}:{}) }));
  const setItem = (name: string, on: boolean) => setBoosts((b) => ({ ...b, items: { ...b.items, [name]: on } }));
  const setSkill = (name: SkillName, r: Rank) => setBoosts((b) => ({ ...b, skills: { ...b.skills, [name]: r } }));
  const setBud = (patch: Partial<AnimalBoosts['bud']>) => setBoosts((b) => ({ ...b, bud: { ...b.bud, ...patch },importedBudYields:undefined }));

  const actualLoves=(b:AnimalBoosts)=>econ.options.schedule?scheduledAnimalLoves(sleepHours(animal,b),econ.options.visits,econ.options.schedule,b.loves):b.loves;
  const calculate=(l:number,b:AnimalBoosts)=>econ.options.animalFeedMode==='best'&&!b.omnifeed?cheapestAnimalCycle(animal,l,b,prices??{},actualLoves(b)):cycleRow(animal,l,b,prices??{},gemFlower,undefined,actualLoves(b));
  const rows=useMemo(()=>Array.from({length:MAX_LEVEL+1},(_,l)=>calculate(l,boosts)),[animal,boosts,prices,gemFlower,econ.options.schedule,econ.options.visits,econ.options.animalFeedMode]);
  const sold=(row:CycleRow)=>{const values=row.produce.map(p=>{const price=optimizerSalePrice(econ.market,p.name,econ.options.saleMode);return price===null?null:price*p.amount;});return econ.options.fee===null||values.some(v=>v===null)?null:values.reduce<number>((a,v)=>a+v!,0)*(1-econ.options.fee);};

  // Лакомство из стойки специй: себестоимость по рецепту / число сборов, которое оно держится.
  const treat = useMemo(() => {
    if (boosts.feedBuff === 'none' || !prices) return null;
    const unit = createPricer(prices, rate, NO_AGING_BOOSTS).unitPrice(boosts.feedBuff).unit;
    const harvests = buffHarvests(boosts.feedBuff, boosts);
    return { unit, harvests, perCycle: unit == null ? null : unit / harvests };
  }, [boosts, prices, rate]);

  const levelChoice = Number(level);
  const summaryLevel = level === 'all' || !Number.isInteger(levelChoice) || !rows[levelChoice] ? MAX_LEVEL : levelChoice;
  const max = rows[summaryLevel];
  const treatCost = boosts.feedBuff === 'none' ? 0 : (treat?.perCycle ?? null);
  const maxCost = max.feedCost == null || treatCost == null ? null : max.feedCost + treatCost;
  const maxRevenue=sold(max);
  const maxProfit = maxRevenue == null || maxCost == null || (animal==='Pig'&&boosts.mud) ? null : maxRevenue - maxCost;
  const perDay = plannedCycles(max.sleepHours,econ.options);
  const love = averageLoveXp(animal, summaryLevel, boosts);
  const regularBoosts={...boosts,omnifeed:false};
  const favorite=cycleRow(animal,summaryLevel,regularBoosts,prices??{},null,undefined,actualLoves(regularBoosts));
  const cheapest=cheapestAnimalCycle(animal,summaryLevel,regularBoosts,prices??{},actualLoves(regularBoosts));
  const herd=Object.entries(econ.snapshot?.animalLevels[animal]??{}).flatMap(([l,count])=>rows[Number(l)]?[{row:rows[Number(l)],count}]:[]);
  const pigStock=animal==='Pig'&&econ.snapshot&&(!econ.snapshot.animalCounts.Pig||herd.reduce((a,g)=>a+g.count,0)===econ.snapshot.animalCounts.Pig)?pigStockPlan(herd.length?herd.map(({row,count})=>({level:row.level,count})):[{level:summaryLevel,count:1}],regularBoosts,prices??{},econ.snapshot.stocks,actualLoves(regularBoosts),econ.options.animalFeedMode):null;

  // Compare exactly the single animal/level shown above. The separate herd
  // plan below allocates the same inventory across all pigs, without duplication.
  const stockCycle=animal==='Pig'&&econ.snapshot
    ?pigStockPlan([{level:summaryLevel,count:1}],regularBoosts,prices??{},econ.snapshot.stocks,actualLoves(regularBoosts),econ.options.animalFeedMode):null;
  const stockRow=stockCycle?.rows[0]?.row;
  const stockCost=stockCycle?.cost??null;
  const stockProfit=stockCost===null||treatCost===null||maxRevenue===null||boosts.mud?null:maxRevenue-stockCost-treatCost;

  const fishBudget=maxRevenue===null||treatCost===null||boosts.mud?null:maxRevenue-treatCost;
  const fishScenario=animal==='Pig'?pigFishingEconomics(favorite,econ.options.season as SeasonName,prices??{},rate,fishing,compost,fishBudget):null;
  const fishNet=(cost:FishCostRange|null):FishCostRange|null=>cost===null||fishBudget===null?null:{min:fishBudget-cost.max,max:fishBudget-cost.min};
  const fishingNet=fishNet(fishScenario?.ownWorms??null);
  const numberRange=(value:FishCostRange)=>Math.abs(value.max-value.min)<1e-8?num(value.min,2):num(value.min,2)+' – '+num(value.max,2);

  const pigSale=animal==='Pig'?pigDisposition(summaryLevel,boosts,optimizerSalePrice(econ.market,'Pig Bristles',econ.options.saleMode),econ.options.fee,econ.snapshot?.operations?.bounties):null;
  const [scope,setScope]=useState<BoostScope>('relevant');
  const measure=(b:AnimalBoosts)=>{
    const selectedLevels=level==='all'?Array.from({length:MAX_LEVEL+1},(_,i)=>i):[summaryLevel];
    return [selectedLevels.map(l=>{const r=calculate(l,b);return [r.foodUnits,r.feeds,r.free,r.xpPerFeed,r.loveXp,r.sleepHours,r.produce.map(p=>p.amount)];}),b.feedBuff!=='none'?buffHarvests(b.feedBuff,b):null,animal==='Pig'&&b.mud?buffHarvests('Mud',b):null];
  };
  const relevantItem=(name:string)=>booleanOrRankChanges({...boosts.items,[name]:!!boosts.items[name]},name,items=>measure({...boosts,items}));
  const items = ITEM_BOOSTS.filter(b=>isInBoostScope(scope,b.animals.includes(animal)&&relevantItem(b.name),!!boosts.items[b.name]));
  const allSkillLines=[...new Map([...ANIMALS.filter(a=>a!==animal).flatMap(skillLines),...skillLines(animal)].map(x=>[x.name,x])).values()];
  const skills=allSkillLines.filter(x=>isInBoostScope(scope,booleanOrRankChanges({...boosts.skills,[x.name]:boosts.skills[x.name]??0},x.name,skills=>measure({...boosts,skills})),!!boosts.skills[x.name]));
  const baleVisible=isInBoostScope(scope,booleanOrRankChanges(boosts,'baleEconomy',measure),boosts.baleEconomy);

  const changed = JSON.stringify(boosts) !== JSON.stringify(NO_ANIMAL_BOOSTS);

  return (
    <div className="ac">
      <div className="ac-tabs" data-sfl-glide="" role="group" aria-label="Вид животного">
        {ANIMALS.map((a) => (
          <button
            key={a}
            type="button"
            aria-pressed={a === animal}
            className={`ac-tab${a === animal ? ' ac-tab--active' : ''}`}
            onClick={() => setAnimal(a)}
          >
            <Icon name={a} size={26} />
            {ANIMAL_LABEL[a]}{farm?.selection.mode==='farm'&&farm.snapshot&&<small className="ref-price-hint"> · {farm.snapshot.animalCounts[a]??0}</small>}
          </button>
        ))}
      </div>

      {farm?.selection.mode==='farm'&&farm.snapshot?.animalLevels[animal]&&<p className="ref-section-desc">На выбранной ферме: {Object.entries(farm.snapshot.animalLevels[animal]).map(([lvl,count])=>count+' шт. ур. '+lvl).join(' · ')}</p>}
      <p className="ref-section-desc ac-facts">
        Живут в здании <strong>{ANIMAL_BUILDING[animal]}</strong>, покупка — {ANIMAL_COINS[animal]} монет. Порция корма —{' '}
        {REQUIRED_FOOD_QTY[animal]} шт. {animal === 'Pig' ? 'Едят только помои (Slop) четырёх уровней; ' : 'Едят Kernel Blend, Hay, NutriBarley, Mixed Grain и Omnifeed; '}
        любимый корм меняется на 3, 6 и 10 уровнях.
      </p>

      <div className="gc-ref-fields"><label>Уровень животного
        <select aria-label="Уровень животного" value={level} onChange={e => setLevel(e.target.value)}>
          <option value="all">Все уровни</option>
          {rows.map(r => <option key={r.level} value={r.level}>{r.level}</option>)}
        </select>
      </label></div>
      <p className="gcm-muted">Среднее число поглаживаний по графику: {num(actualLoves(boosts),2)} из {boosts.loves}. Доход после комиссии, дополнительные затраты на грязь не оценены.</p>
      <div className="ac-summary gc-card">
        <div className="ac-summary-head">
          <Icon name={animal} size={36} />
          <div>
            <strong>{summaryLevel === MAX_LEVEL ? `Максимальный уровень (${MAX_LEVEL})` : `Уровень ${summaryLevel}`} · один цикл</strong>
            <span className="ref-price-hint">
              сон {hours(max.sleepHours)} · ≈ {num(perDay, 2)} цикла в сутки · поглаживание в среднем {num(love.xp, 1)} опыта (
              {love.chances.map(([item, p]) => `${item} ${Math.round(p * 100)}%`).join(', ')})
            </span>
          </div>
        </div>
        <div className={'ac-summary-grid'+(animal==='Pig'?' ac-pig-summary-grid':'')}>
          <div className={animal==='Pig'?'ac-pig-production':undefined}>
            <span className="ac-summary-label">Продукция</span>
            <ProduceChips row={max} />
            <Price value={maxRevenue} loading={loading} />
          </div>
          {animal==='Pig'?<>
            <div className="ac-pig-stock">
              <strong>Из запасов рыбы</strong>
              {stockCycle&&stockRow?<>
                <FoodCell row={stockRow} loading={false} compact/>
                <span className="ref-price-hint">{stockCycle.fishUsed>0?<>Из инвентаря: {num(stockCycle.fishUsed,2)} рыбы</>:<>Рыба для этого корма не использована</>}</span>
                {Object.keys(stockCycle.buy).length>0&&<span className="ref-price-hint">Докупить: {Object.entries(stockCycle.buy).map(([name,q])=>num(q,2)+'× '+name).join(', ')}</span>}
                {stockCycle.unpriced>0&&<span className="ref-price-hint">Не оценено {num(stockCycle.unpriced,2)} ед. корма</span>}
                <span className="ac-summary-label">Доп. затраты на корм</span>
                <Price value={stockCost} loading={stockCost===null&&loading}/>
                <span className="ac-summary-label">Итог за ближайший цикл</span>
                <strong className={stockProfit!=null&&stockProfit<0?'ac-neg':'ac-pos'}><Price value={stockProfit} loading={loading}/></strong>
              </>:<span className="ref-price-hint">{econ.snapshot?'Запасы рыбы неизвестны. Обнови данные фермы.':'Выбери ферму, чтобы учесть запасы.'}</span>}
            </div>
            <div className="ac-pig-fishing">
              <strong>Поймать рыбу</strong>
              {fishScenario?<>
                <span><Icon name={fishScenario.food}/>{num(fishScenario.fish,2)}× {fishScenario.food}</span>
                {fishScenario.fish===0?<span className="ref-price-hint">Корм не требуется</span>:<>
                  <span className="ref-price-hint">Черви уже есть · без прикормки</span>
                  {fishScenario.casts&&<span className="ref-price-hint">≈ {numberRange(fishScenario.casts)} успешных заброса</span>}
                  <span className="ac-summary-label">Затраты на удочки</span>
                  {fishScenario.yieldRange?<RangePrice value={fishScenario.ownWorms} loading={loading}/>:<span className="ref-price-hint">Доля подходящей рыбы неизвестна</span>}
                  <span className="ac-summary-label">Итог за цикл (оценка)</span>
                  <strong className={fishingNet&&fishingNet.max<0?'ac-neg':'ac-pos'}><RangePrice value={fishingNet} loading={loading}/></strong>
                </>}
              </>:<span className="ref-price-hint">Любимый корм этого уровня не готовится из рыбы.</span>}
            </div>
            <div className="ac-pig-market">
              <strong>Покупное сырьё</strong>
              <FoodCell row={max} loading={loading} />
              <span className="ac-summary-label">Затраты на корм</span>
              <Price value={max.feedCost} loading={loading} />
              <span className="ac-summary-label">Итог за цикл</span>
              <strong className={maxProfit!=null&&maxProfit<0?'ac-neg':'ac-pos'}><Price value={maxProfit} loading={loading}/></strong>
              {maxProfit!=null&&summaryLevel===MAX_LEVEL&&<span className="ref-price-hint">за {econ.period} ч ≈ <FlowerAmount compact value={maxProfit*perDay*econ.period/24}/></span>}
            </div>
          </>:<div>
            <span className="ac-summary-label">Корм</span>
            <FoodCell row={max} loading={loading} />
            <Price value={max.feedCost} loading={loading} />
          </div>}
          {boosts.feedBuff !== 'none' && (
            <div className={animal==='Pig'?'ac-pig-treat':undefined}>
              <span className="ac-summary-label">Лакомство</span>
              <span>
                <Icon name={boosts.feedBuff} />
                {boosts.feedBuff}: 1 шт на {treat?.harvests ?? buffHarvests(boosts.feedBuff, boosts)}{' '}
                {boosts.feedBuff === 'Truffle Seasoning' ? 'сон' : 'сбора'}
              </span>
              <Price value={treat?.perCycle ?? null} loading={loading} />
            </div>
          )}
          {animal!=='Pig'&&<div>
            <span className="ac-summary-label">Итог за цикл</span>
            <strong className={maxProfit != null && maxProfit < 0 ? 'ac-neg' : 'ac-pos'}>
              <Price value={maxProfit} loading={loading} />
            </strong>
            {maxProfit != null && summaryLevel===MAX_LEVEL && (
              <span className="ref-price-hint">
                за {econ.period} ч ≈ <FlowerAmount compact value={maxProfit * perDay*econ.period/24} />
              </span>
            )}
          </div>}
        </div>
        {animal==='Pig'&&<>
          {fishScenario&&fishScenario.fish>0&&<div className="ac-pig-fishing-details">
            {fishScenario.rodBreakEven!==null&&fishScenario.rodBreakEven>0&&
              <div className="ac-pig-break-even"><span>Для окупаемости рыбалки</span><strong>≈ {num(fishScenario.rodBreakEven,2)} подходящей рыбы за заброс</strong><small>Даже если черви уже есть</small></div>}
            {fishScenario.rod===0&&<p className="ref-price-hint">Ancient Rod: удочки не расходуются, наживка всё равно нужна.</p>}
            {fishBudget!==null&&fishBudget<=0&&<p className="ref-price-hint">Учтённые расходы на уход уже превышают или равны доходу.</p>}
            <details className="ac-fish-details">
              <summary>Подробно: если ещё и производить наживку</summary>
              <div className="ac-fish-bait-grid">
                {fishScenario.baits.map(b=><div key={b.name}><strong><Icon name={b.name}/>{b.name}</strong><span>Червь <Price value={b.perWorm} loading={loading}/></span><span>Расходы на цикл <RangePrice value={b.withWormProduction} loading={loading}/></span><span>Итог <b className={fishNet(b.withWormProduction)&&fishNet(b.withWormProduction)!.max<0?'ac-neg':'ac-pos'}><RangePrice value={fishNet(b.withWormProduction)} loading={loading}/></b></span></div>)}
              </div>
              <p className="ref-price-hint">Если весь компостер запускается ради червей. Если компост нужен сам по себе, черви считаются попутным продуктом.</p>
              <p className="ref-price-hint">Удочка: <Price value={fishScenario.rod} loading={loading}/> за заброс (ресурсы и монеты в эквиваленте FLOWER). {fishScenario.yieldRange?<>Средний улов за успешный заброс: {numberRange(fishScenario.yieldRange)} подходящей рыбы по постоянным бонусам.</>:'Точные шансы поймать нужный ранг рыбы неизвестны.'} Без прикормки, случайных дополнительных рыб, временных событий, пропусков и платных повторов.</p>
              {fishScenario.fishBreakEven!==null&&<p className="ref-price-hint">Предельная цена одной подходящей рыбы: <FlowerAmount value={fishScenario.fishBreakEven} compact digits={4}/> (после учтённых расходов на уход).</p>}
            </details>
          </div>}
          <p className="ref-price-hint ac-stock-note">Рыба из запасов не требует новой покупки, но её будущий улов и другие способы использования не оценены. Рыбалка — оценка при успешных забросах, не гарантированный улов. Лакомства учтены во всех итогах; грязь не оценена.</p>
        </>}
      </div>

      {pigSale&&<section className="ac-pig-disposition gc-card" aria-label="Разовая сдача свинки">
        <div className="ac-summary-head"><Icon name="Pig Bristles" size={30}/><div>
          <strong>Сдать свинку · уровень {summaryLevel}</strong>
          <span className="ref-price-hint">Разовая награда, не входит в доход за цикл</span>
        </div></div>
        <div className="ac-pig-disposition-grid">
          <div className="ac-pig-disposition-option">
            <strong>Обменять на щетину</strong>
            <span className="ref-price-hint">В свинарнике, без заказа</span>
            {pigSale.bristles>0?<><span className="ac-pig-disposition-amount"><Icon name="Pig Bristles" size={24}/>{num(pigSale.bristles,2)} щетины</span>
              <span className="ac-summary-label">При продаже щетины после комиссии</span>
              <strong><Price value={pigSale.bristleValue} loading={loading}/></strong></>:<span className="ref-price-hint">Доступно с 3-го уровня</span>}
          </div>
          <div className="ac-pig-disposition-option">
            <strong>Продать по заказу за монеты</strong>
            {pigSale.best?<><span className="ref-price-hint">Лучший открытый заказ · от ур. {pigSale.best.level}</span>
              <span className="ac-pig-disposition-amount"><CoinsIcon/>{num(pigSale.best.reward.coins!,0)} монет</span>
              {pigSale.bristles>0&&<span className="ac-pig-disposition-extra"><Icon name="Pig Bristles"/>{num(pigSale.bristles,2)} щетины дополнительно · <Price value={pigSale.bristleValue} loading={loading}/></span>}
              <span className="ref-price-hint">{pigSale.best.eligibleHealthy==null?'Готовность проверь в игре':pigSale.best.eligibleHealthy>0?'Подходящих здоровых животных по снимку: '+pigSale.best.eligibleHealthy:pigSale.best.eligibleSick?'Есть больные животные; награда будет меньше':'По снимку подходящие свинки пока не готовы'}</span>
              {(pigSale.offers?.length??0)>1&&<details className="ac-pig-bounty-details"><summary>Все заказы за монеты для этого уровня ({pigSale.offers!.length})</summary>
                {pigSale.offers!.map((offer,i)=><div key={i}><span>от ур. {offer.level}</span><b><CoinsIcon/> {num(offer.reward.coins!,0)}</b></div>)}
              </details>}
            </>:<span className="ref-price-hint">{pigSale.offers===null?'Выбери ферму с данными заказов, чтобы увидеть награду.':'Нет открытого заказа за монеты для этого уровня.'}</span>}
          </div>
        </div>
        <p className="ref-price-hint ac-stock-note">Расчёт для здоровой свинки по выбранным бонусам. При болезни щетина и награда уменьшаются на 25%; сон и несобранная продукция могут влиять на сдачу. Свинка исчезает; покупка новой стоит {ANIMAL_COINS.Pig} монет, выращивание заново не учтено. Монеты не складываются с FLOWER.</p>
      </section>}

      <BoostPanel title="Корм и уход">
      <div className="ac-settings">
        <label className="ref-marvel-boost-check">
          <Icon name="Music Box" />
          <span>Поглаживаний за сон</span>
          <strong>{boosts.loves} · в общих условиях</strong>
        </label>
        <label className="ref-marvel-boost-check">
          <Icon name={boosts.feedBuff === 'none' ? 'Honey Treat' : boosts.feedBuff} />
          <span>Лакомство</span>
          <select value={boosts.feedBuff} onChange={(e) => set('feedBuff', e.target.value as FeedBuff)} className="ref-food-rank-select">
            {FEED_BUFFS.map((f) => (
              <option key={f.key} value={f.key}>
                {f.label}
              </option>
            ))}
          </select>
        </label>
        {canEatOmnifeed(animal) && (
          <label className="ref-marvel-boost-check">
            <Icon name={boosts.omnifeed ? 'Omnifeed' : 'Mixed Grain'} />
            <span>Корм</span>
            <select value={boosts.omnifeed ? 'omni' : 'fav'} onChange={(e) => set('omnifeed', e.target.value === 'omni')} className="ref-food-rank-select">
              <option value="fav">любимый корм уровня</option>
              <option value="omni">Omnifeed (1 Gem за штуку)</option>
            </select>
          </label>
        )}
        {boosts.omnifeed && canEatOmnifeed(animal) && (
          <>
            <label className="ref-marvel-boost-check">
              <Icon name="Omnifeed" />
              <span>Пак гемов</span>
              <select value={gemPack} onChange={(e) => setGemPack(Number(e.target.value))} className="ref-food-rank-select">
                {GEM_PACKS.map((p) => (
                  <option key={p.gems} value={p.gems}>
                    {packLabel(p.gems, p.usd)}
                    {p.flowerOnly ? ' (только за Flower)' : ''}
                  </option>
                ))}
              </select>
            </label>
            <label className="ref-marvel-boost-check">
              <input
                type="checkbox"
                checked={payFlower || !!pack.flowerOnly}
                disabled={!!pack.flowerOnly}
                onChange={(e) => setPayFlower(e.target.checked)}
              />
              <span>Оплата Flower (−{FLOWER_PAYMENT_DISCOUNT * 100}%)</span>
            </label>
          </>
        )}
        {animal === 'Pig' && (
          <label className="ref-marvel-boost-check">
            <input type="checkbox" checked={boosts.mud} onChange={(e) => set('mud', e.target.checked)} />
            <Icon name="Mud" />
            <span>
              Грязь — опыт за корм ×1,25 ({MUD_PER_APPLICATION} Mud на {buffHarvests('Mud', boosts)} {pluralRu(buffHarvests('Mud', boosts), 'сбор', 'сбора', 'сборов')}, цена не учитывается)
            </span>
          </label>
        )}
      </div>

      </BoostPanel>
      <BoostPanel title={`Бусты: ${ANIMAL_LABEL[animal].toLowerCase()}`} controls={<BoostScopePicker scope={scope} setScope={setScope} label="Для этого животного"/>}>
        <div className="ref-marvel-boost-widget ref-fishing-boosts">
          <div className="ref-food-boost-checks">
            {items.map((b) => (
              <label className="ref-marvel-boost-check" key={b.name}>
                <input type="checkbox" checked={!!boosts.items[b.name]} onChange={(e) => setItem(b.name, e.target.checked)} />
                <Icon name={b.name} />
                <span>
                  {b.name} — {itemEffect(b)}{scope!=='relevant'&&<> · {b.animals.map(a=>ANIMAL_LABEL[a]).join(', ')}</>}
                </span>
              </label>
            ))}
            {baleVisible && (
              <label className="ref-marvel-boost-check">
                <input type="checkbox" checked={boosts.baleEconomy} onChange={(e) => set('baleEconomy', e.target.checked)} />
                <Icon name="Bale" />
                <span>Bale Economy (навык) — Bale даёт ещё шерсть и молоко</span>
              </label>
            )}
          </div>
          <div className="ref-food-boost-selects">
            {skills.map((s) => (
              <label className="ref-marvel-boost-check" key={s.name}>
                <Icon name={s.name} />
                <span>
                  {s.name} — {s.label}
                </span>
                <select
                  value={boosts.skills[s.name] ?? 0}
                  onChange={(e) => setSkill(s.name, Number(e.target.value) as Rank)}
                  className="ref-food-rank-select"
                >
                  <option value={0}>выкл</option>
                  {[1, 2, 3].map((r) => (
                    <option key={r} value={r}>
                      ранг {r}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          <div className="ref-food-boost-selects ac-extra">
            {boosts.importedBudYields&&<p className="ref-section-desc">Из снимка выбран сильнейший Bud для каждого ресурса: яйца +{num(boosts.importedBudYields.egg,4)}, остальная продукция +{num(boosts.importedBudYields.other,4)}. При изменении настроек Bud используется ручной вариант.</p>}
            <label className="ref-marvel-boost-check">
              <input type="checkbox" checked={boosts.bud.retreat} onChange={(e) => setBud({ retreat: e.target.checked })} />
              <span>Бад с типом Retreat — +0,2 ко всей продукции животных × аура</span>
            </label>
            {animal === 'Chicken' && (
              <label className="ref-marvel-boost-check">
                <input type="checkbox" checked={boosts.bud.eggHead} onChange={(e) => setBud({ eggHead: e.target.checked })} />
                <span>Бад со стеблем Egg Head — +0,2 яиц × аура</span>
              </label>
            )}
            <label className="ref-marvel-boost-check">
              <span>Аура бада</span>
              <select value={boosts.bud.aura} onChange={(e) => setBud({ aura: e.target.value as BudAura })} className="ref-food-rank-select">
                {(Object.keys(BUD_AURA) as BudAura[]).map((a) => (
                  <option key={a} value={a}>
                    {a === 'none' ? 'без ауры (×1)' : `${a} (×${num(BUD_AURA[a])})`}
                  </option>
                ))}
              </select>
            </label>
            <label className="ref-marvel-boost-check" title="Шанс бросает сервер игры, в открытом коде его нет — укажите свой">
              <span>Buckaroo (старый навык) — шанс двойного сбора, %</span>
              <input
                type="number"
                min={0}
                max={100}
                step={1}
                value={boosts.buckarooChance}
                onChange={(e) => set('buckarooChance', Math.max(0, Math.min(100, Number(e.target.value) || 0)))}
                className="ref-food-rank-select ac-num-input"
              />
            </label>
          </div>
          {changed && (
            <p className="ref-fishing-boosts-sum">
              <button type="button" className="gc-btn-secondary ref-fish-reset" onClick={() => setBoosts(NO_ANIMAL_BOOSTS)}>
                Сбросить бусты
              </button>
            </p>
          )}
        </div>
      </BoostPanel>

      <AnimalFeedEconomics state={econ} selected={max} favorite={favorite} cheapest={cheapest} herd={herd} treat={boosts.feedBuff} treatCost={treatCost} treatPerCycle={boosts.feedBuff==='none'?0:1/buffHarvests(boosts.feedBuff,boosts)} mudPerCycle={animal==='Pig'&&boosts.mud?MUD_PER_APPLICATION/buffHarvests('Mud',boosts):0}/>
      {pigStock&&<PigStockEconomics plan={pigStock}/>}
      <h3 className="ac-compare-title">Сравнение уровней</h3>
      <p className="ac-compare-hint">Нажми на уровень, чтобы посмотреть детали цикла.</p>
      <div className="ref-table-wrap ac-compare-wrap">
        <table className="ref-table ac-table ac-compare-table" aria-label="Сравнение уровней животных" role="table">
          <thead role="rowgroup">
            <tr role="row">
              <th scope="col" role="columnheader">Уровень</th>
              <th scope="col" role="columnheader">Корм</th>
              <th scope="col" role="columnheader">Продукция</th>
              <th scope="col" role="columnheader">Итог</th>
            </tr>
          </thead>
          <tbody role="rowgroup">
            {rows.filter((r) => level === 'all' || String(r.level) === level).map((r) => {
              const cost = r.feedCost == null || treatCost == null ? null : r.feedCost + treatCost;
              const revenue=sold(r);const profit = revenue == null || cost == null || (animal==='Pig'&&boosts.mud) ? null : revenue - cost;
              const key = `${animal}-${r.level}`;
              const expanded = key === expandedRow;
              const detailId = `${rowId}-${key}`;
              const bristles = animal === 'Pig' ? pigBristles(r.level, boosts) : 0;
              return (
                <Fragment key={key}>
                  <tr className="ac-compare-row" data-expanded={expanded} role="row">
                    <th scope="row" role="rowheader" className="ac-compare-level">
                      <button type="button" aria-expanded={expanded} aria-controls={expanded ? detailId : undefined}
                        aria-label={`Уровень ${r.level}: детали цикла`}
                        onClick={() => setExpandedRow(expanded ? null : key)}>
                        {r.level === MAX_LEVEL ? `${MAX_LEVEL} (круг)` : `${r.level}–${r.level + 1}`}
                        <span aria-hidden="true">{expanded ? '−' : '+'}</span>
                      </button>
                    </th>
                    <td role="cell" data-label="Корм">
                      <FoodCell row={r} loading={loading} compact />
                      <div className="ac-compare-price"><Price value={r.feedCost} loading={loading} /></div>
                    </td>
                    <td role="cell" data-label="Продукция">
                      <ProduceChips row={r} />
                      <div className="ac-compare-price"><Price value={revenue} loading={loading} /></div>
                    </td>
                    <td role="cell" data-label="Итог" className={`ac-compare-profit ${profit != null && profit < 0 ? 'ac-neg' : 'ac-pos'}`}>
                      <Price value={profit} loading={loading} />
                    </td>
                  </tr>
                  {expanded && <tr className="ac-compare-detail-row" role="row">
                    <td role="cell" id={detailId} colSpan={4}>
                      <dl className="ac-compare-details">
                        <div><dt>Опыт за цикл</dt><dd>{num(r.xpNeeded, 0)}</dd></div>
                        <div><dt>Опыт от поглаживаний</dt><dd>{boosts.loves ? num(r.loveXp, 1) : '—'}</dd></div>
                        <div><dt>Порции и опыт за корм</dt><dd><FoodCell row={r} loading={loading} /></dd></div>
                        {boosts.feedBuff !== 'none' && <div><dt>Лакомство за цикл</dt><dd><Price value={treatCost} loading={loading} /></dd></div>}
                        {animal === 'Pig' && <div><dt>Щетина при сдаче</dt><dd>
                          {bristles ? <><Icon name="Pig Bristles" /> {num(bristles)}</> : '—'}
                        </dd></div>}
                      </dl>
                    </td>
                  </tr>}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="ref-price-hint ac-foot">
        Опыт поглаживания: Petting Hand {LOVE_ITEM_XP['Petting Hand']}, Brush {LOVE_ITEM_XP.Brush}, Music Box{' '}
        {LOVE_ITEM_XP['Music Box']}. Порции — в среднем: лишний опыт переходит на следующий цикл.
        Засчитывается один бад — лучший; Buckaroo — в среднем по указанному шансу.
        {gemFlower != null && (
          <>
            {' '}1 Gem ≈ <FlowerAmount compact value={gemFlower} /> (пак {packLabel(pack.gems, pack.usd)}
            {payFlower || pack.flowerOnly ? `, оплата Flower −${FLOWER_PAYMENT_DISCOUNT * 100}%` : ''}).
          </>
        )} «Итог» = выручка по выбранной цене после комиссии − корм{boosts.feedBuff !== 'none' ? ' − лакомство' : ''}.
      </p>
    </div>
  );
}
