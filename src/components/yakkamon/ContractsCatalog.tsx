// Contract browser: 219 orders with search, sorting by payout, and a filter for
// what the player can actually supply right now.
//
// Asks come in three kinds — resource, food and charm — so the "what it wants"
// column is rendered per-kind rather than as a plain id.

import { useMemo, useState } from 'react';
import { type YkLang, useYkLang, yk } from './useYkLang';
import { LangToggle, TypeChip } from './ui';
import { YkIcon } from './icons';
import { recipeCost, type Recipe } from '../../lib/yakkamon-production';

export interface ContractAsk {
  kind: string;
  resource: string | null;
  food: string | null;
  type: string | null;
  rarity: string | null;
  amount: number | null;
}
export interface Contract {
  id: string;
  name: string;
  nameRu: string | null;
  description: string;
  descriptionRu: string | null;
  asks: ContractAsk[];
  rewardCoins: number;
}

export interface ContractsProps {
  contracts: Contract[];
  rotation: { authored: string[]; poolRef: string }[];
  resourceLabels: Record<string, { en: string; ru: string | null }>;
  foodLabels: Record<string, { en: string; ru: string | null }>;
  rarityLabels: Record<string, { en: string; ru: string | null }>;
  typeLabels: Record<string, { en: string; ru: string | null }>;
  recipeInputs: Record<string, Record<string, number>>;
  recipes: Record<string,Recipe>;
}

type SortKey = 'reward-desc' | 'reward-asc' | 'name' | 'size' | 'profit';

export default function ContractsCatalog(props: ContractsProps) {
  const { contracts, resourceLabels, foodLabels, rarityLabels, typeLabels } = props;
  const lang = useYkLang();

  const [query, setQuery] = useState('');
  const [kind, setKind] = useState<'' | 'resource' | 'food' | 'charm'>('');
  const [sort, setSort] = useState<SortKey>('reward-desc');
  const [maxReward, setMaxReward] = useState<number | null>(null);
  const [prices,setPrices]=useState<Record<string,number>>({});

  const resLabel = (r: string) => yk(lang, resourceLabels[r]?.ru, resourceLabels[r]?.en ?? r);
  const foodLabel = (f: string) => yk(lang, foodLabels[f]?.ru, foodLabels[f]?.en ?? f);
  const rarLabel = (r: string) => yk(lang, rarityLabels[r]?.ru, rarityLabels[r]?.en ?? r);
  const typeLabel = (t: string) => yk(lang, typeLabels[t]?.ru, typeLabels[t]?.en ?? t);
  const nameOf = (c: Contract) => yk(lang, c.nameRu, c.name) || c.id;

  const askText = (a: ContractAsk): string => {
    if (a.resource) return `${resLabel(a.resource)} ×${a.amount}`;
    if (a.food) return `${foodLabel(a.food)} ×${a.amount}`;
    if (a.kind === 'charm') {
      const parts = [a.type ? typeLabel(a.type) : (lang === 'ru' ? 'любой тип' : 'any type'), a.rarity ? rarLabel(a.rarity) : null].filter(Boolean);
      return `${lang === 'ru' ? 'амулет' : 'charm'}: ${parts.join(', ')} ×${a.amount}`;
    }
    return `×${a.amount}`;
  };

  const priceKey = (a:ContractAsk) => a.resource || a.food || `charm:${a.type??'any'}.${a.rarity??'any'}`;
  const directRecipes = Object.fromEntries(Object.values(props.recipes).flatMap(r=>r.output.resource?[[r.output.resource,r.id]]:r.output.food?[[r.output.food,r.id]]:[]));
  const costOf=(c:Contract)=>{let coins=0;const requirements:Record<string,number>={};
    const require=(id:string,q:number)=>{requirements[id]=(requirements[id]??0)+q};
    for(const a of c.asks){const key=priceKey(a),q=a.amount??0;if(!q)return null;
      if(Object.hasOwn(prices,key)){require(key,q);continue;}
      if(directRecipes[key]){const costs=recipeCost(props.recipes,[{id:directRecipes[key],quantity:q}],true);coins+=costs.coins;for(const [r,n] of Object.entries(costs.inputs))require(r,n);}
      else require(key,q);
    }
    if(Object.keys(requirements).some(k=>!Object.hasOwn(prices,k)))return null;
    return coins+Object.entries(requirements).reduce((n,[k,q])=>n+prices[k]*q,0);
  };
  const priceFields=useMemo(()=>[...new Set([...Object.keys(resourceLabels),...Object.keys(foodLabels),...contracts.flatMap(c=>c.asks.filter(a=>a.kind==='charm').map(priceKey))])],[contracts,resourceLabels,foodLabels]);
  const priceLabel=(id:string)=>id.startsWith('charm:')?`${lang==='ru'?'Амулет':'Charm'} ${typeLabel(id.slice(6).split('.')[0])} · ${rarLabel(id.split('.')[1])}`:resourceLabels[id]?resLabel(id):foodLabel(id);
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = contracts.filter((c) => {
      if (kind && !c.asks.some((a) => a.kind === kind)) return false;
      if (maxReward !== null && c.rewardCoins > maxReward) return false;
      if (!q) return true;
      const hay = [c.id, c.name, c.nameRu ?? '', c.description, c.descriptionRu ?? '', ...c.asks.map(askText)].join(' ').toLowerCase();
      return hay.includes(q);
    });
    const cmp: Record<SortKey, (a: Contract, b: Contract) => number> = {
      'reward-desc': (a, b) => b.rewardCoins - a.rewardCoins,
      'reward-asc': (a, b) => a.rewardCoins - b.rewardCoins,
      name: (a, b) => nameOf(a).localeCompare(nameOf(b), 'ru'),
      size: (a, b) => b.asks.length - a.asks.length || b.rewardCoins - a.rewardCoins,
      profit: (a,b) => {const ac=costOf(a),bc=costOf(b);return ac===null?(bc===null?0:1):bc===null?-1:(b.rewardCoins-bc)-(a.rewardCoins-ac);},
    };
    return [...list].sort(cmp[sort]);
  }, [contracts, query, kind, sort, maxReward, lang, prices]);

  const rewards = contracts.map((c) => c.rewardCoins);
  const best = Math.max(...rewards);


  return (
    <div className="yk-contracts">
      <details className="yk-ideal-card"><summary>{lang==='ru'?'Рассчитать выгодность контрактов':'Estimate contract profitability'}</summary><p className="yk-ideal-note">{lang==='ru'?'Укажи свою оценку единицы ресурса в игровых монетах. Если цена готового материала не указана, учитываются входящие сырьё и монеты крафта. Пустая цена означает неизвестно, а не бесплатно. Это не курс FLOWER и не рыночные котировки.':'Use your own estimates in game coins. Missing values are unknown, not zero.'}</p><div className="yk-ideal-fields">{priceFields.map(id=><label key={id}>{priceLabel(id)}<input className="yk-select" type="number" min="0" step="any" placeholder="—" value={prices[id]??''} onChange={e=>{const v=e.target.value;setPrices(old=>{const next={...old};if(v===''||!Number.isFinite(+v)||+v<0)delete next[id];else next[id]=+v;return next})}}/></label>)}</div><button className="yk-nav-link" type="button" onClick={()=>setPrices({})}>{lang==='ru'?'Сбросить цены':'Reset prices'}</button></details>
      <div className="yk-toolbar">
        <label className="yk-search">
          <YkIcon name="search" size={16} />
          <input
            type="search"
            value={query}
            placeholder={lang === 'ru' ? 'Найти контракт или ресурс…' : 'Find a contract or resource…'}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Поиск"
          />
        </label>
        <select className="yk-select" value={sort} onChange={(e) => setSort(e.target.value as SortKey)} aria-label="Сортировка">
          <option value="reward-desc">{lang === 'ru' ? 'Дорогие сначала' : 'Richest first'}</option>
          <option value="reward-asc">{lang === 'ru' ? 'Дешёвые сначала' : 'Cheapest first'}</option>
          <option value="name">{lang === 'ru' ? 'По имени' : 'By name'}</option>
          <option value="profit">{lang==='ru'?'По расчётной прибыли':'Estimated profit'}</option>
          <option value="size">{lang === 'ru' ? 'По числу позиций' : 'By ask count'}</option>
        </select>
        <LangToggle lang={lang} onPick={pickLang} />
      </div>

      <div className="yk-typerow">
        {([['', lang === 'ru' ? 'Все' : 'All'], ['resource', lang === 'ru' ? 'Ресурсы' : 'Resources'], ['food', lang === 'ru' ? 'Корм' : 'Feed'], ['charm', lang === 'ru' ? 'Амулеты' : 'Charms']] as const).map(([v, label]) => (
          <button key={v || 'all'} type="button" className={`yk-type-btn${kind === v ? ' is-on' : ''}`}
            style={{ '--chip': 'var(--yk-accent)' } as React.CSSProperties}
            onClick={() => setKind(v as typeof kind)} aria-pressed={kind === v}>
            {label}
          </button>
        ))}
        <label className="yk-check">
          {lang === 'ru' ? 'Награда до' : 'Reward up to'}
          <input type="range" min={20} max={best} step={20} value={maxReward ?? best}
            onChange={(e) => setMaxReward(Number(e.target.value))} className="yk-range" />
          <b className="yk-range-val">{maxReward ?? best}</b>
        </label>
        {(kind || query || maxReward !== null) && (
          <button type="button" className="yk-clear" onClick={() => { setKind(''); setQuery(''); setMaxReward(null); }}>
            {lang === 'ru' ? 'Сбросить' : 'Reset'}
          </button>
        )}
      </div>

      <div className="yk-count">
        {lang === 'ru' ? `Показано: ${visible.length} из ${contracts.length}` : `Showing ${visible.length} of ${contracts.length}`}
      </div>

      <div className="yk-tablewrap">
        <table className="yk-table">
          <thead>
            <tr>
              <th>{lang === 'ru' ? 'Контракт' : 'Contract'}</th>
              <th>{lang === 'ru' ? 'Что нужно' : 'Wants'}</th>
              <th>{lang === 'ru' ? 'Награда' : 'Reward'}</th>
              <th>{lang === 'ru' ? 'Расчётная прибыль' : 'Estimated profit'}</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((c) => (
              <tr key={c.id}>
                <td>
                  <b>{nameOf(c)}</b>
                  <span className="yk-contract-desc">{lang === 'ru' ? c.descriptionRu : c.description}</span>
                </td>
                <td className="yk-asks">
                  {c.asks.map((a, i) => (
                    <span key={i} className={`yk-ask yk-ask--${a.kind}`}>
                      {a.kind === 'charm' && a.type ? <TypeChip type={a.type} label={askText(a)} small /> : askText(a)}
                    </span>
                  ))}
                </td>
                <td className="yk-reward">{c.rewardCoins}</td>
                <td className="yk-muted">{costOf(c)===null?'—':Math.round((c.rewardCoins-costOf(c)!)*100)/100}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {visible.length === 0 && <p className="yk-empty">{lang === 'ru' ? 'Ничего не нашлось.' : 'Nothing matched.'}</p>}
    </div>
  );
}

function pickLang(l: YkLang) {
  window.localStorage.setItem('gc-yk-lang', l);
  window.dispatchEvent(new CustomEvent('gc:yk-lang-change', { detail: l }));
}
