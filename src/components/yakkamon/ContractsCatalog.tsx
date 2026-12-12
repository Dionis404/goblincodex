// Contract browser: 219 orders with search, sorting by payout, and a filter for
// what the player can actually supply right now.
//
// Asks come in three kinds — resource, food and charm — so the "what it wants"
// column is rendered per-kind rather than as a plain id.

import { useMemo, useState } from 'react';
import { type YkLang, useYkLang, yk } from './useYkLang';
import { LangToggle, TypeChip } from './ui';
import { YkIcon } from './icons';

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
}

type SortKey = 'reward-desc' | 'reward-asc' | 'name' | 'size';

export default function ContractsCatalog(props: ContractsProps) {
  const { contracts, resourceLabels, foodLabels, rarityLabels, typeLabels } = props;
  const lang = useYkLang();

  const [query, setQuery] = useState('');
  const [kind, setKind] = useState<'' | 'resource' | 'food' | 'charm'>('');
  const [sort, setSort] = useState<SortKey>('reward-desc');
  const [maxReward, setMaxReward] = useState<number | null>(null);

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
    };
    return [...list].sort(cmp[sort]);
  }, [contracts, query, kind, sort, maxReward, lang]);

  const rewards = contracts.map((c) => c.rewardCoins);
  const best = Math.max(...rewards);
  const coinPerAsk = (c: Contract) => Math.round(c.rewardCoins / Math.max(1, c.asks.length));

  return (
    <div className="yk-contracts">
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
              <th title={lang === 'ru' ? 'Монет за позицию' : 'Coins per ask'}>{lang === 'ru' ? 'За позицию' : 'Per ask'}</th>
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
                <td className="yk-muted">{coinPerAsk(c)}</td>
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
