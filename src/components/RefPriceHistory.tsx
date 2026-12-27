import {sflItemIcon} from '../lib/item-icons';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import RefPriceChart from './RefPriceChart';
import { FlowerAmount } from './ResourceIcon';
import { TOOL_RESOURCE_ICONS } from '../lib/toolCosts';
import { CHUM_ICONS } from '../lib/crustaceans';
import { isMarketResource, isWearableTradeable, petTradeAt, tradeableCollectibleNames } from '../lib/tradeable';
import { TRADE_RESOURCE_LIMITS } from '../lib/tradeableData.generated';
import { WEARABLE_NAMES } from '../lib/wearableNames';
import type { PriceResource } from '../lib/sflApi';
import type { MarketRanking, MarketRankingItem, MarketRankingEntry, MarketPriceMovement, MarketRankingHours } from '../lib/market-ranking';
import './PriceHistory.css';
import './RefPriceHistory.css';

// Окно поиска последней цены для сетки ресурсов: две недели без сделок —
// карточку не показываем (торговля ресурсом при этом определяется кодом игры,
// см. isMarketResource ниже).
const LAST_PRICE_HOURS = 24 * 14;

type Block = 'resources' | 'items' | 'pets' | 'buds';
type MarketTab = 'market' | 'pets' | 'buds';
const MARKET_TABS: {id:MarketTab;label:string;icon:string}[]=[
  {id:'market',label:'Ресурсы и NFT',icon:'/sprites/icons/flower_token.webp'},
  {id:'pets',label:'Питомцы',icon:sflItemIcon('Chewed Bone','inventory')??'/sprites/icons/bee.webp'},
  {id:'buds',label:'Buds',icon:'/sprites/icons/bud_seedling.png'},
];

const BLOCKS: { id: Block; label: string; icon: string }[] = [
  { id: 'resources', label: 'Ресурсы', icon: TOOL_RESOURCE_ICONS.Wood },
  { id: 'items', label: 'NFT предметы', icon: '/sprites/icons/gem.webp' },
];

const RANGE_OPTIONS = [
  { hours: 24, label: '24 часа' },
  { hours: 24 * 7, label: '7 дней' },
  { hours: 24 * 30, label: '30 дней' },
  { hours: 2160, label: '90 дней' },
];

// Торгующиеся ресурсы маркетплейса — весь список из TRADE_LIMITS игры:
// базовые ресурсы, урожай (культуры, фрукты, теплица), продукты животных
// и лесные находки. Используем реальные игровые спрайты. Obsidian — ограниченная
// по неделям торговля, а не обычный ресурс из TRADE_LIMITS.
const RESOURCES: { name: string; icon: string }[] = [
  { name: 'Wood', icon: TOOL_RESOURCE_ICONS.Wood },
  { name: 'Stone', icon: TOOL_RESOURCE_ICONS.Stone },
  { name: 'Iron', icon: TOOL_RESOURCE_ICONS.Iron },
  { name: 'Gold', icon: TOOL_RESOURCE_ICONS.Gold },
  { name: 'Crimstone', icon: TOOL_RESOURCE_ICONS.Crimstone },
  { name: 'Obsidian', icon: '/sprites/resources/obsidian.webp' },
  { name: 'Salt', icon: sflItemIcon('Salt','inventory')! },
  // Урожай — культуры
  { name: 'Sunflower', icon: '/sprites/crops/sunflower/crop.png' },
  { name: 'Potato', icon: '/sprites/crops/potato/crop.png' },
  { name: 'Rhubarb', icon: '/sprites/crops/rhubarb/crop.png' },
  { name: 'Pumpkin', icon: '/sprites/crops/pumpkin/crop.png' },
  { name: 'Zucchini', icon: '/sprites/crops/zucchini/crop.png' },
  { name: 'Carrot', icon: '/sprites/crops/carrot/crop.png' },
  { name: 'Yam', icon: '/sprites/crops/yam/crop.png' },
  { name: 'Cabbage', icon: '/sprites/crops/cabbage/crop.png' },
  { name: 'Broccoli', icon: '/sprites/crops/brocolli/crop.png' },
  { name: 'Soybean', icon: '/sprites/crops/soybean/crop.png' },
  { name: 'Beetroot', icon: '/sprites/crops/beetroot/crop.png' },
  { name: 'Pepper', icon: '/sprites/crops/pepper/crop.png' },
  { name: 'Cauliflower', icon: '/sprites/crops/cauliflower/crop.png' },
  { name: 'Parsnip', icon: '/sprites/crops/parsnip/crop.png' },
  { name: 'Eggplant', icon: '/sprites/crops/eggplant/crop.png' },
  { name: 'Corn', icon: '/sprites/crops/corn/crop.png' },
  { name: 'Onion', icon: '/sprites/crops/onion/crop.png' },
  { name: 'Radish', icon: '/sprites/crops/radish/crop.png' },
  { name: 'Wheat', icon: '/sprites/crops/wheat/crop.png' },
  { name: 'Turnip', icon: '/sprites/crops/turnip/crop.png' },
  { name: 'Kale', icon: '/sprites/crops/kale/crop.png' },
  { name: 'Artichoke', icon: '/sprites/crops/artichoke/crop.png' },
  { name: 'Barley', icon: '/sprites/crops/barley/crop.png' },
  { name: 'Saltwort', icon: '/sprites/crops/saltwort/crop.png' },
  { name: 'Crystal Leaf', icon: sflItemIcon('Crystal Leaf','inventory')! },
  // Урожай — фрукты и теплица
  { name: 'Tomato', icon: '/sprites/fruit/tomato/tomato.webp' },
  { name: 'Apple', icon: sflItemIcon('Apple','inventory')! },
  { name: 'Lemon', icon: sflItemIcon('Lemon','inventory')! },
  { name: 'Blueberry', icon: sflItemIcon('Blueberry','inventory')! },
  { name: 'Orange', icon: sflItemIcon('Orange','inventory')! },
  { name: 'Banana', icon: sflItemIcon('Banana','inventory')! },
  { name: 'Celestine', icon: '/sprites/fruit/celestine/celestine.webp' },
  { name: 'Lunara', icon: '/sprites/fruit/lunara/lunara.webp' },
  { name: 'Duskberry', icon: '/sprites/fruit/duskberry/duskberry.webp' },
  { name: 'Grape', icon: '/sprites/greenhouse/grape.webp' },
  { name: 'Rice', icon: '/sprites/greenhouse/rice.webp' },
  { name: 'Olive', icon: '/sprites/greenhouse/olive.webp' },
  // Продукты животных
  { name: 'Egg', icon: sflItemIcon('Egg','inventory')! },
  { name: 'Feather', icon: TOOL_RESOURCE_ICONS.Feather },
  { name: 'Honey', icon: sflItemIcon('Honey','inventory')! },
  { name: 'Milk', icon: sflItemIcon('Milk','inventory')! },
  { name: 'Leather', icon: TOOL_RESOURCE_ICONS.Leather },
  { name: 'Wool', icon: TOOL_RESOURCE_ICONS.Wool },
  { name: 'Merino Wool', icon: TOOL_RESOURCE_ICONS['Merino Wool'] },
  // Лесные находки
  { name: 'Ruffroot', icon: CHUM_ICONS.Ruffroot },
  { name: 'Chewed Bone', icon: CHUM_ICONS['Chewed Bone'] },
  { name: 'Heart leaf', icon: CHUM_ICONS['Heart leaf'] },
  { name: 'Frost Pebble', icon: CHUM_ICONS['Frost Pebble'] },
  { name: 'Wild Grass', icon: CHUM_ICONS['Wild Grass'] },
  { name: 'Ribbon', icon: CHUM_ICONS.Ribbon },
  { name: 'Dewberry', icon: CHUM_ICONS.Dewberry },
  { name: 'Moonfur', icon: CHUM_ICONS.Moonfur },
];

// The catalog and the market leaderboards use the same resource list.
for (const name of Object.keys(TRADE_RESOURCE_LIMITS)) {
  if (!RESOURCES.some(r=>r.name===name)) RESOURCES.push({name,icon:sflItemIcon(name,'inventory') ?? '◈'});
}

interface Selected {
  key: string;
  name: string;
  icon?: string;
}

type SelectItem = (item: Selected, manual?: boolean) => void;

const CATALOG_PAGE_SIZE = 8;
function useCatalogPage<T>(items:T[], selectedIndex:number, filterKey:string, reveal:number, defaultFilter=filterKey==='') {
  const [page,setPage]=useState(0);
  const pages=Math.max(1,Math.ceil(items.length/CATALOG_PAGE_SIZE));
  const current=Math.min(page,pages-1);
  const previous=useRef({filterKey,reveal,selectedIndex,pendingReveal:false});
  // Search always starts at page one. A ranking click first clears any
  // filters, then reveals its selected item in the full catalog.
  useEffect(()=>{
    const prev=previous.current;
    const filterChanged=prev.filterKey!==filterKey;
    let pendingReveal=prev.pendingReveal||prev.reveal!==reveal;
    if(pendingReveal&&defaultFilter&&selectedIndex>=0){
      setPage(Math.floor(selectedIndex/CATALOG_PAGE_SIZE));pendingReveal=false;
    }else if(filterChanged)setPage(0);
    else if(!pendingReveal&&selectedIndex>=0&&selectedIndex!==prev.selectedIndex)setPage(Math.floor(selectedIndex/CATALOG_PAGE_SIZE));
    previous.current={filterKey,reveal,selectedIndex,pendingReveal};
  },[filterKey,reveal,selectedIndex,defaultFilter]);
  const start=current*CATALOG_PAGE_SIZE;
  return {page:current,pages,setPage,visible:items.slice(start,start+CATALOG_PAGE_SIZE),start,total:items.length};
}
function CatalogPager({page,pages,setPage,start,total}:ReturnType<typeof useCatalogPage>) {
  if(!total)return null;
  return <div className="rph-pager">
    <span className="rph-page-count" aria-live="polite">{start+1}–{Math.min(start+CATALOG_PAGE_SIZE,total)} из {total.toLocaleString('ru-RU')}</span>
    {pages>1&&<div className="rph-page-controls" role="group" aria-label="Страницы каталога">
      <button type="button" disabled={page===0} onClick={()=>setPage(page-1)}>Назад</button>
      <span aria-label={`Страница ${page+1} из ${pages}`}>{page+1} / {pages}</span>
      <button type="button" disabled={page>=pages-1} onClick={()=>setPage(page+1)}>Далее</button>
    </div>}
  </div>;
}

interface ResourceEntry {
  key: string;
  name: string;
  icon: string;
  /** null — ресурс торгуется по коду игры, но сделок на маркетплейсе не было. */
  price: number | null;
}

interface ChartResponse {
  points: { t: string; f: number | null; s: number | null }[];
  summary: {
    first: number | null;
    last: number | null;
    min: number | null;
    max: number | null;
    average?: number | null;
    change: number | null;
    changePct: number | null;
  } | null;
  totalPoints: number;
}

interface NftItem {
  id: number;
  image_url: string;
  title: string;
  subtitle: string;
}

type FetchState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; chart: ChartResponse };

// ─── Ресурсы: сетка с иконками и текущей ценой ──────────────────────────────

function ResourcesGrid({ onSelect, selectedName, reveal }: {
  onSelect: SelectItem;
  selectedName: string | null;
  reveal:number;
}) {
  const [state, setState] = useState<
    | { status: 'loading' }
    | { status: 'error' }
    | { status: 'ready'; entries: ResourceEntry[] }
  >({ status: 'loading' });
  const [search, setSearch] = useState('');
  const selectedRef = useRef(selectedName);
  selectedRef.current = selectedName;
  useEffect(()=>{setSearch('')},[reveal]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const names = RESOURCES.map((r) => r.name);
      const lookupRes = await fetch(`/api/prices/lookup.json?names=${names.map(encodeURIComponent).join(',')}`);
      if (!lookupRes.ok) throw new Error(`HTTP ${lookupRes.status}`);
      const { keys }: { keys: Record<string, string | null> } = await lookupRes.json();

      // Одним запросом на ресурс: последняя известная цена (компактный
      // chart.json — большие ответы истории обрываются на пути к клиенту).
      // Торговля ресурсом определяется кодом игры (обычные и недельные лимиты); цены на
      // маркетплейсе при этом может не быть — карточка показывается с пометкой
      // «нет торгов».
      const entries = (await Promise.all(
        RESOURCES.map(async (r) => {
          // Obsidian торгуется в отдельной недельной категории (цена есть).
          if (!isMarketResource(r.name)) return null;
          const key = keys[r.name];
          if (!key) return { key: '', name: r.name, icon: r.icon, price: null as number | null };
          const res = await fetch(`/api/prices/${encodeURIComponent(key)}/chart.json?hours=${LAST_PRICE_HOURS}`);
          if (!res.ok) return { key, name: r.name, icon: r.icon, price: null as number | null };
          const chart: ChartResponse = await res.json();
          return { key, name: r.name, icon: r.icon, price: chart.summary?.last ?? null };
        }),
      )).filter((e): e is ResourceEntry => e != null);

      if (cancelled) return;
      setState({ status: 'ready', entries });
      if (entries[0] && !selectedRef.current) onSelect({ key: entries[0].key, name: entries[0].name, icon: entries[0].icon });
    })().catch(() => {
      if (!cancelled) setState({ status: 'error' });
    });
    return () => { cancelled = true; };
  }, [onSelect]);

  const q = search.toLowerCase().trim();
  const all=state.status==='ready'?state.entries:[];
  const entries = q ? all.filter((e) => e.name.toLowerCase().includes(q)) : all;
  const pager=useCatalogPage(entries,entries.findIndex(e=>e.name===selectedName),q,reveal);
  if (state.status === 'loading') return <div className="ph-status">Загрузка ресурсов...</div>;
  if (state.status === 'error') return <div className="ph-status ph-status--error">Не удалось загрузить цены ресурсов.</div>;
  if (state.entries.length === 0) return <div className="ph-status">Ни один из ресурсов сейчас не торгуется.</div>;

  return (
    <>
      <div className="rph-toolbar">
        <input
          type="search"
          aria-label="Поиск ресурса"
          className="ph-search rph-search-sm"
          placeholder="Найти ресурс..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          autoComplete="off"
        />
      </div>
      {entries.length === 0 && <p className="ph-select-status" role="status">Ничего не найдено</p>}
      <div className="rph-grid" role="group" aria-label="Ресурсы">
        {pager.visible.map((e) => (
          <button
            key={e.name}
            type="button"
            aria-pressed={selectedName === e.name}
            className={`rph-card${selectedName === e.name ? ' active' : ''}`}
            onClick={() => onSelect({ key: e.key, name: e.name, icon: e.icon },true)}
          >
            {e.icon.startsWith('/')
              ? <img src={e.icon} alt="" className="rph-card-icon" loading="lazy" />
              : <span className="rph-card-emoji">{e.icon}</span>}
            <span className="rph-card-title">{e.name}</span>
            <span className="rph-card-price">
              {e.price != null ? <FlowerAmount compact value={e.price} /> : <span className="rph-progress">нет торгов</span>}
            </span>
          </button>
        ))}
      </div>
      <CatalogPager {...pager}/>
    </>
  );
}

// ─── NFT предметы: коллекционки + одежда, только торгующиеся ────────────────

function ItemsBlock({ onSelect, selected, reveal }: {
  onSelect: SelectItem;
  selected: Selected | null;
  reveal:number;
}) {
  const [listState, setListState] = useState<
    | { status: 'loading' }
    | { status: 'error' }
    | { status: 'ready'; resources: PriceResource[] }
  >({ status: 'loading' });
  const [search, setSearch] = useState('');
  const [kind,setKind]=useState<'all'|'collectibles'|'wearables'>('all');
  useEffect(()=>{setSearch('');setKind('all');},[reveal]);

  // Список строим из кода игры (tradeableData.generated.ts), а не из того,
  // что видит price-service: предмет «торгуется, но мёртв на рынке» должен
  // быть в списке. Ключи истории для коллекционок резолвим через lookup
  // (там, где price-service предмет не знает, ключ будет пустым — график
  // покажет «сделок не было»). Одежда ключ строит сама из WEARABLE_NAMES.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const wearables = Object.entries(WEARABLE_NAMES)
        .map(([id, name]) => ({ item_key: `wearables-${id}`, item_name: name }))
        .filter((r) => isWearableTradeable(r.item_name));

      const collNames = tradeableCollectibleNames().filter(name=>!isMarketResource(name));
      const keyByName = new Map<string, string>();
      for (let i = 0; i < collNames.length; i += 200) {
        const part = collNames.slice(i, i + 200);
        const res = await fetch(`/api/prices/lookup.json?names=${part.map(encodeURIComponent).join(',')}`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const { keys }: { keys: Record<string, string | null> } = await res.json();
        for (const [name, key] of Object.entries(keys)) {
          if (key) keyByName.set(name, key);
        }
      }

      const collectibles = collNames.map((name) => ({
        item_key: keyByName.get(name) ?? '',
        item_name: name,
      }));
      const merged = [...collectibles, ...wearables].sort((a, b) => a.item_name.localeCompare(b.item_name, 'ru'));
      if (!cancelled) setListState({ status: 'ready', resources: merged });
    })().catch(() => {
      if (!cancelled) setListState({ status: 'error' });
    });
    return () => { cancelled = true; };
  }, []);

  const visible = useMemo(() => {
    if (listState.status !== 'ready') return [];
    const q = search.toLowerCase().trim();
    return listState.resources.filter(r=>(kind==='all'||(kind==='wearables')===r.item_key.startsWith('wearables-'))&&(!q||r.item_name.toLowerCase().includes(q)));
  }, [listState, search, kind]);

  const selectedName = selected?.name ?? null;
  const selectedIndex=visible.findIndex(r=>r.item_name===selectedName&&r.item_key===selected?.key);
  const pager=useCatalogPage(visible,selectedIndex,search.trim().toLowerCase()+':'+kind,reveal,!search.trim()&&kind==='all');
  useEffect(() => {
    if (listState.status !== 'ready') return;
    if (selectedName) return;
    if (visible[0]) { const item=visible[0]; onSelect({ key: item.item_key, name: item.item_name, icon:sflItemIcon(item.item_name,item.item_key.startsWith('wearables-')?'wearable':'inventory') }); }
  }, [visible, selectedName, onSelect, listState]);

  return (
    <>
      <div className="rph-filter-row" role="group" aria-label="Тип NFT">
        {([['all','Все'],['collectibles','Предметы'],['wearables','Одежда']] as const).map(([id,label])=><button type="button" key={id} aria-pressed={kind===id} className={kind===id?'active':''} onClick={()=>setKind(id)}>{label}</button>)}
      </div>
      <div className="rph-toolbar">
        <input type="search" aria-label="Поиск предмета" className="ph-search" placeholder="Найти предмет..."
          value={search} onChange={(e) => setSearch(e.target.value)} autoComplete="off" disabled={listState.status !== 'ready'} />
      </div>
      {listState.status === 'loading' && <span className="ph-select-status" role="status">Загрузка списка…</span>}
      {listState.status === 'error' && <span className="ph-select-status ph-select-status--error" role="status">Не удалось загрузить список предметов</span>}
      {listState.status === 'ready' && (
        <>
          {visible.length === 0 && <p className="ph-select-status" role="status">Ничего не найдено</p>}
          <div className="rph-grid" role="group" aria-label="NFT предметы">
            {pager.visible.map(r => {
              const icon=sflItemIcon(r.item_name,r.item_key.startsWith('wearables-')?'wearable':'inventory');
              return <button key={r.item_name+':'+r.item_key} type="button" aria-pressed={selectedName === r.item_name&&selected?.key===r.item_key}
              className={`rph-card${selectedName === r.item_name&&selected?.key===r.item_key ? ' active' : ''}`}
              onClick={() => onSelect({ key: r.item_key, name: r.item_name,icon },true)}>
              {icon?<img className="rph-leader-icon" src={icon} width="28" height="28" alt="" loading="lazy"/>:<span className="rph-card-emoji" aria-hidden="true">◈</span>}
              <span className="rph-card-title">{r.item_name}</span>
              <span className="rph-card-price">{!r.item_key && 'Нет сделок'}</span>
            </button>})}
          </div>
          <CatalogPager {...pager}/>
        </>
      )}
    </>
  );

}

// ─── Питомцы / Buds: сетка минт-NFT с картинками из нашей БД ────────────────

function NftGrid({ category, onSelect, selectedKey, reveal }: {
  category: 'pets' | 'buds';
  onSelect: SelectItem;
  selectedKey: string | null;
  reveal:number;
}) {
  const [state, setState] = useState<
    | { status: 'loading' }
    | { status: 'error' }
    | { status: 'ready'; items: NftItem[]; total: number; checked: number; done: boolean; truncated: boolean }
  >({ status: 'loading' });
  const [filter, setFilter] = useState('');
  useEffect(()=>{setFilter('')},[reveal]);
  const [idLookup, setIdLookup] = useState<
    | { status: 'idle' }
    | { status: 'loading' }
    | { status: 'found'; item: NftItem }
    | { status: 'not-yet'; date: string | null }
    | { status: 'not-found' }
  >({ status: 'idle' });

  // Показываем только предметы со снимками цен за 7 дней — проверка идёт на сервере
  // порциями, доспрашиваем прогресс, пока done.
  useEffect(() => {
    let cancelled = false;
    const poll = () =>
      fetch(`/api/prices/nft.json?category=${category}`)
        .then((res) => {
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          return res.json() as Promise<{ items: NftItem[]; total: number; checked: number; done: boolean; truncated: boolean }>;
        })
        .then((data) => {
          if (cancelled) return;
          setState({ status: 'ready', ...data });
          if (!data.done) {
            setTimeout(() => {
              if (!cancelled) poll().catch(() => { if (!cancelled) setState({ status: 'error' }); });
            }, 4000);
          }
        });
    poll().catch(() => {
      if (!cancelled) setState({ status: 'error' });
    });
    return () => { cancelled = true; };
  }, [category]);

  // Start with a useful chart rather than leaving the right-hand panel empty.
  useEffect(()=>{
    if(state.status!=='ready'||selectedKey||filter.trim()||!state.items.length)return;
    const i=state.items[0];
    onSelect({key:`${category}-${i.id}`,name:`${i.title} · ${i.subtitle}`,icon:i.image_url});
  },[state,selectedKey,filter,category,onSelect]);

  const numericId=/^(?:(?:pet|bud)\s*)?#?\s*(\d+)$/i.exec(filter.trim())?.[1];

  // Ввели чистый номер, которого нет в сетке? Все NFT торгуются по коду
  // игры, просто по нему могло не быть сделок — подтягиваем карточку из БД
  // по id и показываем вне сетки (для питомцев сначала проверяем расписание).
  useEffect(() => {
    setIdLookup({ status: 'idle' });
    if (state.status !== 'ready' || !numericId) return;
    const id = Number(numericId);
    if (id <= 0 || state.items.some((i) => i.id === id)) return;

    if (category === 'pets') {
      const tradeAt = petTradeAt(id);
      if (tradeAt == null || Date.parse(tradeAt) > Date.now()) {
        setIdLookup({ status: 'not-yet', date: tradeAt });
        return;
      }
    }

    let cancelled = false;
    setIdLookup({ status: 'loading' });
    fetch(`/api/${category === 'pets' ? 'pets/nft' : 'buds'}/${id}.json`)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<{ budId?: number; petId?: number; type: string; imageUrl: string }>;
      })
      .then((inst) => {
        if (cancelled) return;
        const foundId = inst.budId ?? inst.petId ?? id;
        setIdLookup({
          status: 'found',
          item: {
            id: foundId,
                        image_url: inst.imageUrl,
            title: category === 'pets' ? `Pet #${foundId}` : `Bud #${foundId}`,
            subtitle: inst.type,
          },
        });
      })
      .catch(() => {
        if (!cancelled) setIdLookup({ status: 'not-found' });
      });
    return () => { cancelled = true; };
  }, [numericId, category, state]);

  const q = filter.toLowerCase().trim();
  const all=state.status==='ready'?state.items:[];
  const items = q
    ? all.filter((i) => numericId ? i.id===Number(numericId) : i.title.toLowerCase().includes(q) || i.subtitle.toLowerCase().includes(q))
    : all;
  const pager=useCatalogPage(items,items.findIndex(i=>selectedKey===`${category}-${i.id}`),q,reveal);
  if (state.status === 'loading') return <div className="ph-status">Загрузка...</div>;
  if (state.status === 'error') return <div className="ph-status ph-status--error">Не удалось загрузить данные.</div>;

  return (
    <>
      <div className="rph-toolbar">
        <input
          type="search"
          aria-label={category === 'pets' ? 'Поиск питомца' : 'Поиск Bud'}
          className="ph-search"
          placeholder={category === 'pets' ? 'Номер питомца или порода...' : 'Номер Bud или тип...'}
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          autoComplete="off"
        />
        <span className="rph-progress">
          {state.done
            ? `Есть история за 7 дней: ${state.items.length}${state.total !== state.items.length ? ` из ${state.total}` : ''}${state.truncated ? ' — показаны первые 150, уточните поиском по номеру' : ''}${category === 'pets' ? ' (питомцы открываются по расписанию глав)' : ''}`
            : `Проверка истории: ${state.checked}/${state.total} — показаны уже проверенные`}
        </span>
      </div>

      {idLookup.status === 'found' && (
        <div className="rph-id-result">
          <span className="rph-progress">Найден по номеру. Откройте график для проверки истории.</span>
          <button
            type="button"
            aria-pressed={selectedKey === `${category}-${idLookup.item.id}`}
            className={`rph-card rph-card--nft${selectedKey === `${category}-${idLookup.item.id}` ? ' active' : ''}`}
            onClick={() => onSelect({ key: `${category}-${idLookup.item.id}`, name: `${idLookup.item.title} · ${idLookup.item.subtitle}`, icon: idLookup.item.image_url },true)}
          >
            <img src={idLookup.item.image_url} alt={idLookup.item.title} className="rph-nft-img" loading="lazy" />
            <span className="rph-card-title">{idLookup.item.title}</span>
            <span className="rph-card-sub">{idLookup.item.subtitle}</span>
          </button>
        </div>
      )}
      {idLookup.status === 'not-yet' && (
        <div className="ph-status">
          {idLookup.date
            ? `Этот питомец откроется для торговли ${new Date(idLookup.date).toLocaleDateString('ru-RU')} — по расписанию глав в коде игры.`
            : 'Этот питомец ещё не открыт для торговли.'}
        </div>
      )}
      {idLookup.status === 'not-found' && (
        <div className="ph-status">Такого номера нет в игре.</div>
      )}
      {items.length === 0 ? (
        idLookup.status==='loading'?<div className="ph-status" role="status">Ищем по номеру…</div>:idLookup.status==='idle'?<div className="ph-status">{q?'Ничего не найдено.':'Пока нет истории торгов.'}</div>:null
      ) : (
        <div className="rph-grid rph-grid--nft">
          {pager.visible.map((i) => (
            <button
              key={i.id}
              type="button"
              aria-pressed={selectedKey === `${category}-${i.id}`}
              className={`rph-card rph-card--nft${selectedKey === `${category}-${i.id}` ? ' active' : ''}`}
              onClick={() => onSelect({ key: `${category}-${i.id}`, name: `${i.title} · ${i.subtitle}`, icon: i.image_url },true)}
            >
              <img src={i.image_url} alt={i.title} className="rph-nft-img" loading="lazy" />
              <span className="rph-card-title">{i.title}</span>
              <span className="rph-card-sub">{i.subtitle}</span>
            </button>
          ))}
        </div>
      )}
      <CatalogPager {...pager}/>
    </>
  );
}

/** Динамика цены за выбранный период — из серверной сводки (по полным
 *  точкам до прореживания, чтобы семплинг не портил цифры). */
function PriceChange({ summary }: { summary: NonNullable<ChartResponse['summary']> }) {
  const { last, change, changePct } = summary;
  if (last == null || change == null) return null;

  const up = change > 0;
  const flat = change === 0;

  return (
    <div className={`rph-change${flat ? ' rph-change--flat' : up ? ' rph-change--up' : ' rph-change--down'}`}>
      <span className="rph-change-price"><FlowerAmount compact value={last} /></span>
      <span className="rph-change-badge">
        {flat ? '—' : up ? '▲' : '▼'} {change > 0 ? '+' : ''}{change.toLocaleString('ru-RU', { maximumFractionDigits: 4 })}
        {changePct != null && ` (${changePct > 0 ? '+' : ''}${changePct.toLocaleString('ru-RU', { maximumFractionDigits: 1 })}%)`}
      </span>
      <span className="rph-progress">за период</span>
    </div>
  );
}

// ─── Реальные сделки по собранным накопительным счётчикам ─────────────────
const rankNumber = (n: number) => n.toLocaleString('ru-RU', {maximumFractionDigits:2});
const rankDate = (date:string) => new Date(date).toLocaleString('ru-RU',{
  timeZone:'UTC',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit',
});

function leaderIcon(entry:MarketRankingItem):string|undefined{
  if(entry.icon)return entry.icon;
  if(entry.category==='resources')return RESOURCES.find(row=>row.name===entry.name)?.icon??sflItemIcon(entry.name,'inventory');
  if(entry.category==='items')return sflItemIcon(entry.name,entry.key.startsWith('wearables-')?'wearable':'inventory');
}

function MarketLeaders({onSelect,tab}:{onSelect:(entry:MarketRankingItem,hours:MarketRankingHours)=>void;tab:MarketTab}){
  const [rankingMode,setRankingMode]=useState<'sales'|'rising'|'falling'>('sales');
  const [rankHours,setRankHours]=useState<MarketRankingHours>(24);
  const [state,setState]=useState<{status:'loading'|'error'}|{status:'ready';data:MarketRanking}>({status:'loading'});
  useEffect(()=>{
    const controller=new AbortController();
    setState({status:'loading'});
    fetch(`/api/prices/ranking.json?hours=${rankHours}`,{signal:controller.signal})
      .then(res=>{if(!res.ok)throw Error('ranking unavailable');return res.json() as Promise<MarketRanking>;})
      .then(data=>{if(!controller.signal.aborted)setState({status:'ready',data});})
      .catch(()=>{if(!controller.signal.aborted)setState({status:'error'});});
    return ()=>controller.abort();
  },[rankHours]);
  const complete=state.status==='ready'&&state.data.startAt&&state.data.endAt;
  const cards=(label:string,entries:(MarketRankingEntry|MarketPriceMovement)[])=>(
    <div className="rph-leaders-card">
      <h3>{label}</h3>
      {entries.length===0
        ? <p className="rph-rank-empty">{rankingMode==='sales'?'Нет подтверждённых продаж за этот период.':'Нет подтверждённых изменений цены в этом направлении.'}</p>
        : <ol className="rph-leaders-list">
          {entries.map((entry,i)=>{
            const icon=leaderIcon(entry);
            const movement='changePct' in entry;
            const pct=movement?(entry.changePct>0?'+':'')+entry.changePct.toLocaleString('ru-RU',{maximumFractionDigits:2})+'%':null;
            return <li key={entry.key}><button type="button" className="rph-leader-row"
              onClick={()=>onSelect(entry,rankHours)} aria-label={`История цен: ${entry.name}, ${movement?pct:rankNumber(entry.trades)+' сделок'}`}>
              <span className="rph-leader-position">{i+1}</span>
              {icon&&(icon.startsWith('/')||icon.startsWith('https://'))?<img className="rph-leader-icon" src={icon} alt="" loading="lazy"/>:<span className="rph-leader-fallback" aria-hidden="true">{icon??(entry.category==='pets'?'🐾':entry.category==='buds'?'🌱':'◈')}</span>}
              <span className="rph-leader-name">{entry.name}{entry.subtitle&&<span className="rph-mint-type"> · {entry.subtitle}</span>}{movement
                ? <small><span>Было <FlowerAmount value={entry.startPrice} compact digits={4}/></span><span>Стало <FlowerAmount value={entry.endPrice} compact digits={4}/></span></small>
                : <small>{entry.quantity==null?'':`${rankNumber(entry.quantity)} ед.`}{entry.volume!=null&&<span className="rph-leader-volume"><FlowerAmount value={entry.volume} compact digits={2}/></span>}</small>}</span>
              <span className={`rph-leader-trades${movement?' rph-change '+(entry.changePct>0?'rph-rise':'rph-fall'):''}`} aria-hidden="true">{movement?pct:rankNumber(entry.trades)}<small>{movement?'за период':'сделок'}</small></span>
            </button></li>;
          })}
        </ol>}
    </div>
  );
  return <section className="rph-leaders" aria-label="Рейтинги рынка">
    <div className="rph-leaders-header">
      <div><h2>{tab==='pets'?'Лидеры рынка питомцев':tab==='buds'?'Лидеры рынка Buds':'Лидеры рынка'}</h2><p>{rankingMode==='sales'?'По числу совершённых сделок':'По изменению минимальной цены лота (floor)'}</p></div>
      <div className="ph-segmented" role="group" aria-label="Период рейтинга">{RANGE_OPTIONS.map(opt=><button type="button" className={`ph-segment${rankHours===opt.hours?" active":""}`} key={opt.hours} aria-pressed={rankHours===opt.hours} onClick={()=>setRankHours(opt.hours as MarketRankingHours)}>{opt.label}</button>)}</div>
      {complete&&state.status==='ready'&&<span className="rph-leaders-period">{rankDate(state.data.startAt!)} – {rankDate(state.data.endAt!)} UTC</span>}
    </div>
    <div className="ph-segmented rph-ranking-modes" role="group" aria-label="Вид рейтинга">{([['sales','Продажи'],['rising','Рост цены'],['falling','Падение цены']] as const).map(([mode,label])=><button type="button" className={`ph-segment${rankingMode===mode?' active':''}`} key={mode} aria-pressed={rankingMode===mode} onClick={()=>setRankingMode(mode)}>{label}</button>)}</div>
    {state.status==='loading'?<p className="rph-rank-empty"  role="status">Загружаем рейтинг…</p>
      :state.status==='error'?<p className="rph-rank-empty" role="status">Рейтинг временно недоступен. История цен доступна ниже.</p>
      :!complete?<p className="rph-rank-empty" role="status">Недостаточно свежих данных для рейтинга за выбранный период.</p>
      :<div className={`rph-leaders-grid${tab==='market'?'':' rph-leaders-grid--mint'}`}>
        {tab==='market'?<>
          {cards('Топ ресурсов',rankingMode==='sales'?state.data.resources:state.data[rankingMode]?.resources??[])}
          {cards('Топ NFT',rankingMode==='sales'?state.data.nfts:state.data[rankingMode]?.nfts??[])}
        </>:cards(tab==='pets'?'Топ питомцев':'Топ Buds',rankingMode==='sales'?state.data[tab]??[]:state.data[rankingMode]?.[tab]??[])}
      </div>}
    <p className="rph-leaders-note">{rankingMode==='sales'?'Считаем прирост счётчиков завершённых сделок, количества проданных единиц и оборота FLOWER.':'Сравниваем минимальные цены активных лотов на начало и конец периода. Это цены предложений, а не обязательно совершённых сделок.'} Предметы с неполной историей не включены. Нажмите на предмет, чтобы открыть его график.</p>
  </section>;
}

// ─── Секция ─────────────────────────────────────────────────────────────────

export default function RefPriceHistory() {
  const [block, setBlock] = useState<Block>('resources');
  const tab:MarketTab=block==='pets'||block==='buds'?block:'market';
  const lastMarketBlock=useRef<Block>('resources');
  const changeBlock=(next:Block)=>{
    if(next===block)return;
    if(next==='resources'||next==='items')lastMarketBlock.current=next;
    setBlock(next);
    setSelected(null);
  };
  const [reveal,setReveal]=useState(0);
  const [selected, setSelected] = useState<Selected | null>(null);
  const [hours, setHours] = useState(RANGE_OPTIONS[2].hours);
  const [state, setState] = useState<FetchState>({ status: 'idle' });
  const requestId = useRef(0);

  const handleSelect = useCallback((s: Selected, manual=false) => {
    // Выбор должен переводиться в новое значение при КАЖДОМ клике/авто-селекте —
    // иначе после первой установки (авто-селект первого ресурса сетки) все
    // клики по карточкам игнорируются и график/цена «застревают» на старом
    // предмете: визуально — «цены не отображаются».
    setSelected(s);
    if(manual&&window.matchMedia('(max-width:900px)').matches)requestAnimationFrame(()=>document.getElementById('gc-ref-price-chart')?.scrollIntoView({block:'start',behavior:'smooth'}));
  }, []);

  useEffect(() => {
    const id = ++requestId.current;
    if (!selected) return;
    // Ключ пустой = предмет торгуется по коду игры, но price-service его не
    // знает (сделок не было) — сразу показываем «мёртв на рынке», без запроса.
    if (!selected.key) {
      setState({ status: 'ready', chart: { points: [], summary: null, totalPoints: 0 } });
      return;
    }
    setState({ status: 'loading' });
    fetch(`/api/prices/${encodeURIComponent(selected.key)}/chart.json?hours=${hours}`)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<ChartResponse>;
      })
      .then((chart) => {
        if (requestId.current !== id) return;
        setState({ status: 'ready', chart });
      })
      .catch(() => {
        if (requestId.current !== id) return;
        setState({ status: 'error' });
      });
  }, [selected, hours]);

  const selectLeader = (entry: MarketRankingItem,rankHours:MarketRankingHours) => {
    if(entry.category==='resources'||entry.category==='items')lastMarketBlock.current=entry.category;
    setBlock(entry.category);
    setReveal(n=>n+1);
    setSelected({ key: entry.key, name: entry.subtitle?`${entry.name} · ${entry.subtitle}`:entry.name, icon: leaderIcon(entry) });
    setHours(rankHours);
    requestAnimationFrame(() => document.getElementById('gc-ref-price-chart')?.scrollIntoView({block:'nearest',behavior:'smooth'}));
  };

  return (
    <section className="ref-section">
      <nav className="rph-market-tabs" aria-label="Разделы истории цен">
        {MARKET_TABS.map(t=><button type="button" className={`rph-market-tab${tab===t.id?' active':''}`} key={t.id} aria-pressed={tab===t.id} onClick={()=>changeBlock(t.id==='market'?lastMarketBlock.current:t.id)}>
          <img src={t.icon} alt=""/><span>{t.label}</span>
        </button>)}
      </nav>
      <MarketLeaders onSelect={selectLeader} tab={tab}/>
      <div className="gc-ref-price-workspace">
      <div className={`ph-panel rph-picker${tab!=='market'?' rph-picker--mint':''}`}>
        <div className="rph-picker-heading"><h3>{tab==='pets'?'Выбрать питомца':tab==='buds'?'Выбрать Bud':'Выбрать предмет'}</h3><span>для графика цены</span></div>
        {tab==='market'&&<div className="rph-categories" role="group" aria-label="Категория предметов">
            {BLOCKS.map((b) => (
              <button
                key={b.id}
                aria-pressed={block === b.id}
                type="button"
                className={`rph-category${block === b.id ? ' active' : ''}`}
                onClick={()=>changeBlock(b.id)}
              >
                <img src={b.icon} alt="" />{b.label}
              </button>
            ))}
          </div>}

        {block === 'resources' && <ResourcesGrid onSelect={handleSelect} selectedName={selected?.name ?? null} reveal={reveal} />}
        {block === 'items' && <ItemsBlock onSelect={handleSelect} selected={selected} reveal={reveal} />}
        {block === 'pets' && <NftGrid key="pets" category="pets" onSelect={handleSelect} selectedKey={selected?.key ?? null} reveal={reveal} />}
        {block === 'buds' && <NftGrid key="buds" category="buds" onSelect={handleSelect} selectedKey={selected?.key ?? null} reveal={reveal} />}
      </div>

      <div className="ph-card" id="gc-ref-price-chart">
        <div className="ph-segmented" data-sfl-glide="" role="group" aria-label="Период графика">
            {RANGE_OPTIONS.map((opt) => (
              <button
                key={opt.hours}
                aria-pressed={hours === opt.hours}
                type="button"
                className={`ph-segment${hours === opt.hours ? ' active' : ''}`}
                onClick={() => setHours(opt.hours)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        {!selected && <div className="ph-status">Выберите предмет, чтобы открыть его график.</div>}
        {selected && (
          <>
            <div className="ph-card-title rph-card-title-row">
              {selected.icon && ((selected.icon.startsWith('/')||selected.icon.startsWith('https://'))
                ? <img src={selected.icon} alt="" className="rph-title-icon" />
                : <span className="rph-title-emoji">{selected.icon}</span>)}
              <span>{selected.name}</span>
              {state.status === 'ready' && state.chart.summary && <PriceChange summary={state.chart.summary} />}
            </div>
            {state.status === 'loading' && <div className="ph-status">Загрузка истории...</div>}
            {state.status === 'error' && <div className="ph-status ph-status--error">Не удалось загрузить историю цены.</div>}
            {state.status === 'ready' && state.chart.points.length === 0 && (
              <div className="ph-status">
                {selected.key
                  ? 'История цены за этот период не найдена — предмет мог не торговаться.'
                  : 'Нет сделок на маркетплейсе по этому предмету.'}
              </div>
            )}
            {state.status === 'ready' && state.chart.points.length > 0 && (
              <RefPriceChart key={`${selected.key}:${hours}`} points={state.chart.points} average={state.chart.summary?.average} />
            )}
          </>
        )}
      </div>
      </div>
      <p className="ref-section-desc rph-source-note">GoblinCodex самостоятельно собирает данные из API Sunflower Land примерно каждые 5 минут. В каталоге отображаются открытые для торговли предметы; если истории цены нет, она не подменяется нулём.</p>
    </section>
  );
}
