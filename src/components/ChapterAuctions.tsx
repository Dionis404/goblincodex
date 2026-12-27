import {sflItemIcon} from '../lib/item-icons';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CHAPTERS } from '../lib/chapters';
import AuctionCalendar from './AuctionCalendar';
import './ChapterAuctions.css';
import './AuctionCalendar.css';

interface Auction {
  auctionId: string;
  sfl: number;
  supply: number;
  ingredients: Record<string, number>;
  startAt: number;
  endAt: number;
  type: 'collectible' | 'wearable' | 'nft';
  collectible?: string;
  wearable?: string;
  nft?: string;
  chapterLimit?: number;
}

interface CatalogBoost {
  id: number;
  labelType: 'info' | 'success' | 'vibrant' | 'danger';
  shortDescription: string;
  shortDescriptionRu: string;
}

interface CatalogEntry {
  type: string;
  category: string | null;
  sprite: string | null;
  tags: string[];
  boosts: CatalogBoost[];
}

interface Props {
  compactHistory?: boolean;
  /**
   * Аукционы и каталог предметов. Оба опциональны: страницы архива
   * (codex/chapter/[slug], auctions-history) передают их пропсами — там
   * расписание и есть контент страницы. Вкладка главы на /codex НЕ передаёт
   * ничего: раньше аукционы + itemCatalog ехали в HTML каждого просмотра
   * (~740K сериализованного JSON), теперь компонент тянет
   * /api/auctions/chapter.json + /api/nft-catalog.json сам, когда остров
   * смонтировался.
   */
  auctions?: Auction[];
  chapterName?: string;
  itemCatalog?: Record<string, CatalogEntry>;
  initialNow?: number;
  defaultStatusFilter?: Status | 'all';
  // Скрывает сегментный фильтр "Все/Скоро/Завершены" и включает выбор главы —
  // для страницы общего архива (auctions-history), где все аукционы и так
  // уже завершены (фильтр по статусу там бесполезен), а глав несколько.
  showStatusFilter?: boolean;
  // Ограничивает начальный список первыми N днями расписания с кнопкой
  // «Показать всё расписание» — для вкладки главы, где будущие аукционы
  // расписаны на недели вперёд и полный список требует долгого скролла.
  maxInitialGroups?: number;
  // Откуда самозагрузка берёт аукционы: по умолчанию расписание текущей
  // главы; вкладка «История» центра аукционов передаёт /api/auctions/history.json.
  dataUrl?: string;
}

interface LeaderboardEntry {
  rank: number;
  // Не у всех участников есть username в ответе API (часть игроков ещё не
  // синхронизировала ник, либо это старые данные) — тогда есть только farmId.
  username?: string;
  sfl: number;
  tickets: number;
  items: Record<string, number>;
  farmId: number;
  experience: number;
}

interface AuctionResults {
  participant_count: number;
  supply: number;
  leaderboard: LeaderboardEntry[];
}

/** Ставка участника аукциона — SFL, если платили цветком, иначе тикеты/ингредиенты. */
function bidLabel(entry: LeaderboardEntry): string {
  if (entry.sfl > 0) return `${entry.sfl} Flower`;
  const items = Object.entries(entry.items ?? {});
  if (items.length > 0) return items.map(([name, amount]) => `${amount} ${name}`).join(', ');
  if (entry.tickets > 0) return `${entry.tickets} тикетов`;
  return '—';
}

/** Фолбэк, когда у записи нет username — показываем номер фермы. */
function entryDisplayName(entry: LeaderboardEntry): string {
  return entry.username || `Farm #${entry.farmId}`;
}

type ResultsState =
  | { status: 'loading' }
  | { status: 'none' }
  | { status: 'error' }
  | { status: 'ready'; data: AuctionResults };

const TYPE_ICON: Record<Auction['type'], string> = {
  collectible: '📦',
  wearable: '👕',
  nft: '🐾',
};

const TYPE_LABEL: Record<Auction['type'], string> = {
  collectible: 'Коллекционка',
  wearable: 'Одежда',
  nft: 'NFT',
};

type Status = 'upcoming' | 'live' | 'ended';

const STATUS_FILTERS: { id: Status | 'all'; label: string }[] = [
  { id: 'all', label: 'Все' },
  { id: 'upcoming', label: 'Скоро' },
  { id: 'ended', label: 'Завершены' },
];

const STATUS_LABEL: Record<Status, string> = {
  upcoming: 'Скоро',
  live: 'Идёт сейчас',
  ended: 'Завершён',
};

const SOON_THRESHOLD_MS = 5 * 60 * 1000;

type Kind = 'boost' | 'decor';

const KIND_LABEL: Record<Kind, string> = {
  boost: 'Буст',
  decor: 'Декор',
};

// Буст даёт игровой бонус, декор — чисто украшение. Берём из каталога предметов
// (sfl_buffs, наполняется sfl:populate из кода игры). Ручной список — только для
// предметов, которых в каталоге нет (питомцы-NFT и т. п.).
const ITEM_KIND: Record<string, Kind> = {
  'Pufferfish': 'decor',
  'Fat Crab': 'decor',
};

function itemName(a: Auction): string {
  return a.collectible ?? a.wearable ?? a.nft ?? '—';
}

// NFT-лоты (питомцы) в каталоге не лежат — игра рисует для них яйцо
// (getAuctionItemDisplay.ts: NFT_IMAGE_DESCRIPTION_MAPPING).
const NFT_SPRITES: Record<string, string> = { Pet: 'icons/pet_nft_egg.png' };

function itemSprite(a: Auction, catalog?: Record<string, CatalogEntry>): string | null {
  return catalog?.[itemName(a)]?.sprite ?? (a.nft ? NFT_SPRITES[a.nft] : undefined) ?? null;
}

function itemKind(a: Auction, catalog?: Record<string, CatalogEntry>): Kind {
  const entry = catalog?.[itemName(a)];
  if (entry) return entry.boosts.length > 0 ? 'boost' : 'decor';
  return ITEM_KIND[itemName(a)] ?? 'boost';
}

function getStatus(a: Auction, now: number): Status {
  if (now < a.startAt) return 'upcoming';
  if (now < a.endAt) return 'live';
  return 'ended';
}

// Даты глав идут непрерывной шкалой без пропусков (endDate одной = startDate
// следующей, см. chapters.ts) — определяем главу аукциона по его startAt,
// без отдельного поля "глава" в самих данных аукциона.
function chapterNameAt(ms: number): string | undefined {
  return CHAPTERS.find(c => ms >= new Date(c.startDate).getTime() && ms < new Date(c.endDate).getTime())?.name;
}

function costKey(a: Auction): string {
  const ingredientNames = Object.keys(a.ingredients);
  if (ingredientNames.length > 0) return ingredientNames.join(' + ');
  if (a.sfl > 0) return 'Flower';
  return 'Бесплатно';
}

function costBadgeClass(name: string): string {
  switch (name) {
    case 'Flower':    return 'ca-cost--flower';
    case 'Gem':       return 'ca-cost--gem';
    case 'Salt Rock': return 'ca-cost--salt';
    default:          return '';
  }
}

// Явная таймзона обязательна: без неё toLocale* берёт системную зону окружения
// (на сервере — обычно UTC контейнера, в браузере — зону пользователя), и текст
// времени расходится между SSR и клиентской гидратацией на каждом рендере.
// Поэтому и сервер, и первый клиентский рендер до гидратации всегда считают
// в МСК — а дальше уже пересчитываем в локальную зону браузера (см. useEffect
// с detectLocalTz ниже), это происходит уже после хидрации и мисматч не грозит.
const DISPLAY_TZ = 'Europe/Moscow';

function formatTime(ms: number, tz: string): string {
  return new Date(ms).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit', timeZone: tz });
}

function formatDay(ms: number, tz: string): string {
  return new Date(ms).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', weekday: 'short', timeZone: tz });
}

function utcOffsetLabel(tz: string): string {
  const part = new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'shortOffset' })
    .formatToParts(new Date())
    .find(p => p.type === 'timeZoneName')?.value ?? '';
  return part.replace('GMT', 'UTC');
}

interface DropdownOption {
  value: string;
  label: string;
}

function Dropdown({ value, options, onChange }: { value: string; options: DropdownOption[]; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const current = options.find(o => o.value === value) ?? options[0];

  useEffect(() => {
    if (!open) return;
    const onClickOutside = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, [open]);

  return (
    <div className={`ca-dropdown${open ? ' open' : ''}`} ref={rootRef}>
      <button type="button" className="ca-dropdown-btn" onClick={() => setOpen(o => !o)}>
        {current?.label}
        <span className="ca-dropdown-arrow" />
      </button>
      {open && (
        <div className="ca-dropdown-menu">
          {options.map(o => (
            <button
              type="button"
              key={o.value}
              className={`ca-dropdown-option${o.value === value ? ' active' : ''}`}
              onClick={() => { onChange(o.value); setOpen(false); }}
            >
              {o.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// Иконки валют ставки — реальные спрайты игры (см. public/sprites/icons/).
// flower_token.webp скачан из sunflower-land/sunflower-land
// (src/assets/icons/flower_token.webp) — та же иконка, что рисует HUD игры
// рядом с балансом SFL (см. src/components/Balances.tsx в исходниках игры).
const COST_ICONS: Record<string, string> = {
  'Gem': '/sprites/icons/gem.webp',
  'Salt Rock': '/sprites/icons/salt_rock_ticket.webp',
  'Shiny Feather': '/sprites/icons/shiny_feather.webp',
  // Тикет главы 16: в игре Beetle Wing переименовали в Duende Cap (картинка та же).
  'Duende Cap': '/sprites/icons/beetle_wing.webp',
  'Beetle Wing': '/sprites/icons/beetle_wing.webp',
  'Flower': '/sprites/icons/flower_token.webp',
};

function CostIcon({ name }: { name: string }) {
  const sprite = COST_ICONS[name]??sflItemIcon(name,'inventory');
  if (!sprite) return null;
  return <img src={sprite} alt="" className="ca-cost-icon" />;
}

function SpriteImg({ sprite, name, size = 40 }: { sprite: string | null; name: string; size?: number }) {
  const [error, setError] = useState(false);

  if (!sprite || error) {
    return (
      <div className="ca-sprite-placeholder" style={{ width: size, height: size }}>
        <span>?</span>
      </div>
    );
  }
  return (
    <img
      src={`/sprites/${sprite}`}
      alt={name}
      width={size}
      height={size}
      loading="lazy"
      className="ca-sprite-img"
      onError={() => setError(true)}
    />
  );
}

export default function ChapterAuctions({ auctions: auctionsProp, chapterName: chapterNameProp, itemCatalog: itemCatalogProp, initialNow, defaultStatusFilter = 'upcoming', showStatusFilter = true, maxInitialGroups, dataUrl = '/api/auctions/chapter.json', compactHistory = false
}: Props) {
  // Режим самозагрузки (вкладка главы на /codex): данные с двух API доезжают
  // после монтирования, SSR и первый клиентский рендер показывают loader —
  // расхождений гидратации нет. initialNow в этом режиме не нужен (loader не
  // зависит от времени), оставлен для пропс-режима.
  const [fetched, setFetched] = useState<{
    auctions: Auction[];
    catalog: Record<string, CatalogEntry>;
    chapterName?: string;
    startAt?: number;
    endAt?: number;
  } | null>(null);

  const auctions = auctionsProp ?? fetched?.auctions ?? [];
  const itemCatalog = itemCatalogProp ?? fetched?.catalog ?? {};
  const chapterName = chapterNameProp ?? fetched?.chapterName ?? 'текущей главы';
  // Границы главы для календаря — приходят только от /api/auctions/chapter.json
  // (самозагрузка вкладки главы). В архивных режимах их нет, там календарь
  // не показываем — только список.
  const chapterBounds = fetched?.startAt && fetched?.endAt
    ? { start: fetched.startAt, end: fetched.endAt }
    : null;

  useEffect(() => {
    if (auctionsProp) return;
    let cancelled = false;
    Promise.all([
      fetch(dataUrl)
        .then(res => { if (!res.ok) throw new Error(`HTTP ${res.status}`); return res.json(); }),
      fetch('/api/nft-catalog.json')
        .then(res => { if (!res.ok) throw new Error(`HTTP ${res.status}`); return res.json(); }),
    ])
      .then(([chapterJson, catalogJson]: [{ auctions?: Auction[]; chapterName?: string; startAt?: number; endAt?: number }, { items?: Array<CatalogEntry & { name: string }> }]) => {
        if (cancelled) return;
        setFetched({
          auctions: chapterJson.auctions ?? [],
          chapterName: chapterJson.chapterName ?? undefined,
          startAt: chapterJson.startAt ?? undefined,
          endAt: chapterJson.endAt ?? undefined,
          catalog: Object.fromEntries((catalogJson.items ?? []).map(i => [i.name, i])),
        });
      })
      .catch(() => {
        // Пустой результат — компонент покажет "не найдено"; не роняем вкладку.
        if (!cancelled) setFetched({ auctions: [], catalog: {} });
      });
    return () => { cancelled = true; };
  }, [auctionsProp, dataUrl]);

  // initialNow приходит с сервера и совпадает с тем, что отрендерил SSR — если
  // здесь заново вызвать Date.now(), время разъедется на пару секунд и React
  // словит hydration mismatch (текст вроде "Через N мин" не совпадёт).
  const [now, setNow] = useState(() => initialNow ?? Date.now());
  // Первый рендер (и на сервере, и до хидратации на клиенте) — всегда МСК,
  // чтобы текст совпал с SSR. После монтирования переключаемся на локальную
  // зону браузера — это уже обычный клиентский ре-рендер, не хидратация.
  const [tz, setTz] = useState(DISPLAY_TZ);
  const [statusFilter, setStatusFilter] = useState<Status | 'all'>(defaultStatusFilter);
  const [costFilter, setCostFilter] = useState('all');
  const [kindFilter, setKindFilter] = useState<Kind | 'all'>('all');
  const [nameFilter, setNameFilter] = useState('all');
  const [chapterFilter, setChapterFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<Auction | null>(null);
  const [results, setResults] = useState<ResultsState>({ status: 'loading' });
  const [indicatorStyle, setIndicatorStyle] = useState({ left: 0, width: 0 });
  const segmentedRef = useRef<HTMLDivElement>(null);
  const segRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (!selected) return;
    let cancelled = false;
    setResults({ status: 'loading' });
    fetch(`/api/auctions/${encodeURIComponent(selected.auctionId)}/results.json`)
      .then(res => {
        if (res.status === 404) return null;
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<AuctionResults>;
      })
      .then(data => {
        if (cancelled) return;
        setResults(data ? { status: 'ready', data } : { status: 'none' });
      })
      .catch(() => {
        if (!cancelled) setResults({ status: 'error' });
      });
    return () => { cancelled = true; };
  }, [selected]);

  useEffect(() => {
    try {
      const localTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (localTz) setTz(localTz);
    } catch {
      // Intl недоступен/зона не определилась — остаёмся на МСК
    }
  }, []);

  useLayoutEffect(() => {
    const container = segmentedRef.current;
    const active = segRefs.current[statusFilter];
    if (!container || !active) return;
    const update = () => {
      const containerRect = container.getBoundingClientRect();
      const activeRect = active.getBoundingClientRect();
      setIndicatorStyle({ left: activeRect.left - containerRect.left, width: activeRect.width });
    };
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, [statusFilter]);

  const costOptions = useMemo<DropdownOption[]>(() => {
    const keys = new Set<string>();
    auctions.forEach(a => keys.add(costKey(a)));
    return [{ value: 'all', label: 'Любая валюта' }, ...[...keys].sort().map(k => ({ value: k, label: k }))];
  }, [auctions]);

  const kindOptions = useMemo<DropdownOption[]>(() => [
    { value: 'all', label: 'Все категории' },
    { value: 'boost', label: KIND_LABEL.boost },
    { value: 'decor', label: KIND_LABEL.decor },
  ], []);

  const nameOptions = useMemo<DropdownOption[]>(() => {
    const names = new Set<string>();
    auctions.forEach(a => names.add(itemName(a)));
    return [{ value: 'all', label: 'Все предметы' }, ...[...names].sort().map(n => ({ value: n, label: n }))];
  }, [auctions]);

  // Показываем фильтр по главе, если в данных реально несколько глав
  // (на странице одной главы он бесполезен — там и так всё одной главы),
  // либо в режиме общей истории (showStatusFilter выключен — вкладка
  // «История»), где он служит основной навигацией даже для двух глав.
  // Сортируем по игровому порядку глав (CHAPTERS.order), не по алфавиту —
  // иначе "Ascension Age" и "Bull Run" оказались бы раньше "Solar Flare".
  const chapterOptions = useMemo<DropdownOption[]>(() => {
    const names = new Set<string>();
    auctions.forEach(a => {
      const name = chapterNameAt(a.startAt);
      if (name) names.add(name);
    });
    const ordered = CHAPTERS.filter(c => names.has(c.name)).sort((a, b) => b.order - a.order);
    return [{ value: 'all', label: 'Все главы' }, ...ordered.map(c => ({ value: c.name, label: c.name }))];
  }, [auctions]);
  const showChapterFilter = chapterOptions.length > 2 || !showStatusFilter;

  const isFiltered = statusFilter !== defaultStatusFilter
    || costFilter !== 'all'
    || kindFilter !== 'all'
    || nameFilter !== 'all'
    || chapterFilter !== 'all'
    || search.trim() !== '';

  const resetFilters = () => {
    setStatusFilter(defaultStatusFilter);
    setCostFilter('all');
    setKindFilter('all');
    setNameFilter('all');
    setChapterFilter('all');
    setSearch('');
  };

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();
    return auctions
      .filter(a => {
        if (statusFilter === 'all') return true;
        const status = getStatus(a, now);
        if (statusFilter === 'upcoming') return status !== 'ended';
        return status === statusFilter;
      })
      .filter(a => (costFilter === 'all' || costKey(a) === costFilter))
      .filter(a => (kindFilter === 'all' || itemKind(a, itemCatalog) === kindFilter))
      .filter(a => (nameFilter === 'all' || itemName(a) === nameFilter))
      .filter(a => (chapterFilter === 'all' || chapterNameAt(a.startAt) === chapterFilter))
      .filter(a => !q || itemName(a).toLowerCase().includes(q))
      .sort((a, b) => compactHistory ? b.endAt - a.endAt : a.startAt - b.startAt);
  }, [auctions, itemCatalog, statusFilter, costFilter, kindFilter, nameFilter, chapterFilter, search, now, compactHistory]);

  const summary = useMemo(() => {
    let totalSupply = 0;
    // Для каждой ставки считаем не количество ингредиентов, а сколько предметов
    // разыгрывается за эту ставку (сумма supply по всем дропам с этой ставкой).
    const costTotals = new Map<string, number>();
    filtered.forEach(a => {
      totalSupply += a.supply;
      if (a.sfl > 0) {
        costTotals.set('Flower', (costTotals.get('Flower') ?? 0) + a.supply);
      }
      Object.keys(a.ingredients).forEach(name => {
        costTotals.set(name, (costTotals.get(name) ?? 0) + a.supply);
      });
    });
    return { totalSupply, costTotals: [...costTotals.entries()] };
  }, [filtered]);

  const groups = useMemo(() => {
    const map = new Map<string, Auction[]>();
    filtered.forEach(a => {
      const key = formatDay(compactHistory ? a.endAt : a.startAt, tz);
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(a);
    });
    return [...map.entries()];
  }, [filtered, tz, compactHistory]);

  // Компактный режим вкладки главы: без активных фильтров/поиска показываем
  // только первые maxInitialGroups дней — остальное за кнопкой. Как только
  // пользователь фильтрует/ищет, показываем всё, что под фильтр подошло.
  const [showAllGroups, setShowAllGroups] = useState(false);
  const groupsLimited = maxInitialGroups != null && !showAllGroups && !isFiltered;
  const visibleGroups = groupsLimited ? groups.slice(0, maxInitialGroups) : groups;

  // Календарю статусный фильтр не нужен (он показывает всю главу целиком),
  // но поиск и остальные фильтры применяются.
  const calendarAuctions = useMemo(() => {
    const q = search.toLowerCase().trim();
    return auctions
      .filter(a => (costFilter === 'all' || costKey(a) === costFilter))
      .filter(a => (kindFilter === 'all' || itemKind(a, itemCatalog) === kindFilter))
      .filter(a => (nameFilter === 'all' || itemName(a) === nameFilter))
      .filter(a => !q || itemName(a).toLowerCase().includes(q));
  }, [auctions, itemCatalog, costFilter, kindFilter, nameFilter, search]);

  // Календарь — основной вид расписания главы (когда известны её границы);
  // список остаётся переключателем и единственным видом в архивных режимах.
  const [view, setView] = useState<'calendar' | 'list'>('calendar');
  const showCalendar = view === 'calendar' && chapterBounds != null;

  return (
    <div className={`ca-root${compactHistory ? ' ca-root--history' : ''}`}>
      {!auctionsProp && fetched === null ? (
        <div className="ca-loading">Загрузка расписания…</div>
      ) : (
      <>
      {compactHistory ? <div className="ca-history-header"><div><h3>Завершённые торги</h3><p>Найди лот и открой результаты конкретного слота.</p></div><span className="ca-history-tz">{utcOffsetLabel(tz)}</span></div> : <div className={`ca-widget-header${showCalendar ? ' ca-widget-header--calendar' : ''}`}>
        {showCalendar && <span className="ca-cal-tz-short" title="Часовой пояс устройства">{utcOffsetLabel(tz)}</span>}
        <span className="ca-widget-icon">⏰</span>
        <div>
          <div className="ca-widget-title">Расписание аукционов</div>
          <div className="ca-widget-sub">
            Аукционы предметов главы «{chapterName}»
            <span className="ca-tz-badge">🕐 {utcOffsetLabel(tz)} · определён автоматически</span>
          </div>
        </div>
        {chapterBounds && (
          <div className="ca-view-toggle" data-sfl-glide="" role="group" aria-label="Вид расписания">
            <button
              type="button"
              className={`ca-view-btn${showCalendar ? ' active' : ''}`}
              aria-pressed={showCalendar}
              onClick={() => setView('calendar')}
            >
              📅 Календарь
            </button>
            <button
              type="button"
              className={`ca-view-btn${!showCalendar ? ' active' : ''}`}
              aria-pressed={!showCalendar}
              onClick={() => setView('list')}
            >
              📋 Список
            </button>
          </div>
        )}
      </div>

      }

      {/* Фильтры и сводка — только для списка; календарю они не нужны */}
      {!showCalendar && (
      <div className="ca-panel">
        <div className="ca-toolbar">
          <div className="ca-search-wrap">
            <input
              type="text"
              className="ca-search"
              aria-label="Поиск по названию предмета"
              placeholder="Найти предмет..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              autoComplete="off"
            />
          </div>
          <Dropdown value={nameFilter} options={nameOptions} onChange={setNameFilter} />
          {showChapterFilter && <Dropdown value={chapterFilter} options={chapterOptions} onChange={setChapterFilter} />}
        </div>

        <div className="ca-toolbar">
          {showStatusFilter && (
            <div className="ca-segmented" ref={segmentedRef} data-sfl-glide="" role="group" aria-label="Статус аукциона">
              <div
                className="ca-segment-indicator"
                style={{ transform: `translateX(${indicatorStyle.left}px)`, width: `${indicatorStyle.width}px` }}
              />
              {STATUS_FILTERS.map(f => (
                <button
                  key={f.id}
                  ref={el => { segRefs.current[f.id] = el; }}
                  aria-pressed={statusFilter === f.id}
                  className={`ca-segment${statusFilter === f.id ? ' active' : ''}`}
                  onClick={() => setStatusFilter(f.id)}
                  type="button"
                >
                  {f.label}
                </button>
              ))}
            </div>
          )}

          <Dropdown value={costFilter} options={costOptions} onChange={setCostFilter} />
          <Dropdown value={kindFilter} options={kindOptions} onChange={v => setKindFilter(v as Kind | 'all')} />

          {isFiltered && (
            <button type="button" className="ca-reset-btn" onClick={resetFilters}>
              ✕ Сбросить фильтры
            </button>
          )}
        </div>

        {!compactHistory && <><div className="ca-panel-divider" />

        <div className="ca-summary">
          <span>Найдено: <strong>{filtered.length}</strong></span>
          <span>Лимит: <strong>{summary.totalSupply}</strong> на все ставки</span>
          {summary.costTotals.map(([name, amount]) => (
            <span key={name} className={`ca-summary-badge ${costBadgeClass(name)}`}>{name}: <strong>{amount}</strong></span>
          ))}
        </div>
      </>}
      </div>
      )}

      {showCalendar ? (
        <AuctionCalendar
          auctions={calendarAuctions}
          catalog={itemCatalog}
          chapterStart={chapterBounds.start}
          chapterEnd={chapterBounds.end}
          now={now}
          tz={tz}
          onSelect={(a) => {
            const full = auctions.find((x) => x.auctionId === a.auctionId);
            if (full) setSelected(full);
          }}
        />
      ) : (
      <>
      {groups.length === 0 && (
        <div className="ca-empty">Аукционов по выбранным фильтрам не найдено.</div>
      )}

      <div className="ca-groups">
        {visibleGroups.map(([day, items]) => (
          <div key={day} className="ca-group">
            <div className="ca-group-title">{day}{compactHistory && <span className="ca-history-count">Слотов: {items.length}</span>}</div>
            <div className="ca-list">
              {items.map(a => {
                const status = getStatus(a, now);
                const minutesToStart = Math.ceil((a.startAt - now) / 60_000);
                const isHot = status === 'live' || (status === 'upcoming' && a.startAt - now <= SOON_THRESHOLD_MS);
                const ingredients = Object.entries(a.ingredients);
                if (compactHistory) return (
                  <button type="button" className="ca-history-lot" key={a.auctionId} onClick={() => setSelected(a)}
                    aria-label={`Результаты: ${itemName(a)}, ${formatTime(a.endAt, tz)}`}>
                    <span className="ca-history-sprite">
                      {itemSprite(a, itemCatalog) ? <SpriteImg sprite={itemSprite(a, itemCatalog)} name="" size={30} /> : TYPE_ICON[a.type]}
                    </span>
                    <span className="ca-history-name">
                      <strong>{itemName(a)}</strong>
                      <small>Завершён в {formatTime(a.endAt, tz)} · Лимит: {a.supply} шт.</small>
                    </span>
                    <span className="ca-history-currencies">
                      {a.sfl > 0 && <span><CostIcon name="Flower" />Flower</span>}
                      {ingredients.map(([name]) => <span key={name}><CostIcon name={name} />{name}</span>)}
                    </span>
                    <span className="ca-history-result">Результаты</span>
                  </button>
                );
                return (
                  <div
                    key={a.auctionId}
                    className={`ca-row ca-row--${status}${isHot ? ' ca-row--hot' : ''}`}
                    onClick={() => setSelected(a)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSelected(a); } }}
                    aria-label={`Открыть результаты ставки: ${itemName(a)}`}
                  >
                    <div className="ca-row-time">
                      {formatTime(a.startAt, tz)}–{formatTime(a.endAt, tz)}
                    </div>
                    <div className={`ca-row-sprite-btn${itemSprite(a, itemCatalog) ? '' : ' ca-row-sprite-btn--emoji'}`}>
                      {itemSprite(a, itemCatalog) ? (
                        <SpriteImg sprite={itemSprite(a, itemCatalog)} name={itemName(a)} />
                      ) : (
                        <span className="ca-row-icon">{TYPE_ICON[a.type]}</span>
                      )}
                    </div>
                    <div className="ca-row-main">
                      <button
                        type="button"
                        className="ca-row-name ca-row-name--clickable"
                        onClick={e => { e.stopPropagation(); setNameFilter(itemName(a)); }}
                      >
                        {itemName(a)}
                      </button>
                      <div className="ca-row-meta">
                        <span className={`ca-kind-badge ca-kind-badge--${itemKind(a, itemCatalog)}`}>{KIND_LABEL[itemKind(a, itemCatalog)]}</span>
                        <span className="ca-type-badge">{TYPE_LABEL[a.type]}</span>
                        <span className="ca-row-supply">Лимит {a.supply} на ставку</span>
                        {ingredients.length > 0 ? (
                          ingredients.map(([name, amount]) => (
                            <span key={name} className={`ca-cost ${costBadgeClass(name)}`}>
                              <CostIcon name={name} />
                              {amount > 1 ? `${amount} ` : ''}{name}
                            </span>
                          ))
                        ) : a.sfl <= 0 ? (
                          <span className="ca-cost">Без ингредиентов</span>
                        ) : null}
                        {a.sfl > 0 && (
                          <span className={`ca-cost ${costBadgeClass('Flower')}`}>
                            <CostIcon name="Flower" />
                            {a.sfl > 1 ? `${a.sfl} ` : ''}Flower
                          </span>
                        )}
                      </div>
                    </div>
                    {isHot ? (
                      <div className="ca-hot-badge">
                        {status === 'live' ? '🔥 Идёт сейчас' : `⏳ Через ${Math.max(minutesToStart, 1)} мин`}
                      </div>
                    ) : (
                      <div className={`ca-status ca-status--${status}`}>{STATUS_LABEL[status]}</div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {groupsLimited && groups.length > maxInitialGroups! && (
        <button type="button" className="ca-show-all" onClick={() => setShowAllGroups(true)}>
          {compactHistory ? 'Показать более ранние торги' : 'Показать все дни'} ({groups.length - maxInitialGroups!} дн. ещё)
        </button>
      )}
      </>
      )}

      {selected && createPortal(
        <div className="ca-modal-overlay" onClick={() => setSelected(null)}>
          <div className="ca-modal" onClick={e => e.stopPropagation()}>
            <button className="ca-modal-close" onClick={() => setSelected(null)} type="button" aria-label="Закрыть">✕</button>

            <div className="ca-modal-header">
              <div className="ca-modal-sprite">
                <SpriteImg sprite={itemSprite(selected, itemCatalog)} name={itemName(selected)} size={96} />
              </div>
              <div className="ca-modal-info">
                <h2 className="ca-modal-name">{itemName(selected)}</h2>
                <span className="ca-type-badge">{TYPE_LABEL[selected.type]}</span>
              </div>
            </div>

            <div className="ca-modal-section">
              <h3 className="ca-modal-section-title">Бонусы</h3>
              <div className="ca-modal-boosts">
                {(itemCatalog?.[itemName(selected)]?.boosts.length ?? 0) > 0
                  ? itemCatalog![itemName(selected)].boosts.map(b => (
                      <span key={b.id} className={`ca-boost-badge ca-boost--${b.labelType}`}>
                        {b.shortDescriptionRu || b.shortDescription}
                      </span>
                    ))
                  : <span className="ca-modal-no-boosts">Нет данных о бонусах</span>
                }
              </div>
            </div>

            {getStatus(selected, now) !== 'upcoming' && (
              <div className="ca-modal-section">
                <h3 className="ca-modal-section-title">Результаты ставки</h3>
                {results.status === 'loading' && (
                  <span className="ca-modal-no-boosts">Загрузка...</span>
                )}
                {results.status === 'error' && (
                  <span className="ca-modal-no-boosts">Не удалось загрузить результаты</span>
                )}
                {results.status === 'none' && (
                  <span className="ca-modal-no-boosts">Результаты пока недоступны</span>
                )}
                {results.status === 'ready' && (
                  <div className="ca-results">
                    <div className="ca-results-summary">
                      <span>Участников: <strong>{results.data.participant_count}</strong></span>
                      <span>Лимит: <strong>{results.data.supply}</strong></span>
                    </div>
                    {results.data.leaderboard.length > 0 ? (
                      <ol className="ca-leaderboard">
                        {[...results.data.leaderboard]
                          .sort((a, b) => a.rank - b.rank)
                          // Лимит (supply) — сколько экземпляров реально разыгрывается,
                          // т.е. столько мест и должно быть в топе (при supply=1 — только
                          // победитель, а не весь список, который может вернуть API).
                          .slice(0, results.data.supply)
                          .map(entry => (
                            <li key={entry.farmId} className="ca-leaderboard-row">
                              <span className="ca-leaderboard-rank">#{entry.rank}</span>
                              <span className="ca-leaderboard-name">{entryDisplayName(entry)}</span>
                              <span className="ca-leaderboard-amount">{bidLabel(entry)}</span>
                            </li>
                          ))}
                      </ol>
                    ) : (
                      <span className="ca-modal-no-boosts">Топ ставок пока недоступен</span>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>,
        document.body
      )}
      </>
      )}
    </div>
  );
}
