import { useState, useMemo, useRef, useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import './BoostsCatalog.css';
import { useBoostLang, pickBoostText, type BoostLang } from '../lib/useBoostLang';
import { matchesResourceBoost, RESOURCE_FILTERS, type ResourceFilter } from '../lib/catalog-resource-filters';

interface Boost {
  id: number;
  labelType: 'info' | 'success' | 'vibrant' | 'danger';
  shortDescription: string;
  shortDescriptionRu: string;
  boostType: string | null;
  isDebuff: boolean;
  numericValue: number | null;
  valueType: string | null;
  affectedStat: string | null;
}

interface CatalogItem {
  name: string;
  type: string;
  category: string | null;
  sprite: string | null;
  tags: string[];
  boosts: Boost[];
}

interface Props {
  /**
   * Источник данных — /api/nft-catalog.json, тянется на клиенте при
   * гидратации острова. Раньше items приходил пропсом из БД на каждый SSR
   * рендер /codex (~640K сериализованного JSON в HTML + ~700K отрисованной
   * разметки каталога), хотя вкладка NFT по умолчанию скрыта. Проп оставлен
   * опциональным для совместимости — если задан, fetch не выполняется.
   */
  items?: CatalogItem[];
}

type KindFilter = 'all' | 'item' | 'wearable' | 'misc';

const KIND_FILTERS: { id: KindFilter; label: string }[] = [
  { id: 'all',      label: 'Все' },
  { id: 'item',     label: 'Коллекционные' },
  { id: 'wearable', label: 'Одежда' },
  { id: 'misc',     label: 'Прочее' },
];

/** Прочее = билеты/токены/мусор без бонуса (tag `misc`), не зависит от type. */
function isMisc(item: CatalogItem): boolean {
  return item.tags.includes('misc');
}

function matchesKind(item: CatalogItem, kind: KindFilter): boolean {
  switch (kind) {
    case 'all': return true;
    case 'misc': return isMisc(item);
    case 'wearable': return item.type === 'wearable';
    case 'item': return item.type === 'collectible' && !isMisc(item);
  }
}

type BoostFilter = 'all' | 'boost' | 'decor';

const BOOST_FILTERS: { id: BoostFilter; label: string }[] = [
  { id: 'all',   label: 'Все' },
  { id: 'boost', label: 'С эффектами' },
  { id: 'decor', label: 'Без эффектов' },
];

type TagFilter = 'all' | 'node' | 'monument' | 'village-project' | 'building' | 'shrine';

const TAG_FILTERS: { id: TagFilter; label: string }[] = [
  { id: 'all',             label: 'Все' },
  { id: 'node',            label: 'Ноды' },
  { id: 'monument',        label: 'Монументы' },
  { id: 'village-project', label: 'Проекты деревни' },
  { id: 'building',        label: 'Здания' },
  { id: 'shrine',          label: 'Шрайны' },
];

const TAG_LABELS: Record<string, string> = {
  node: 'Нода',
  monument: 'Монумент',
  'village-project': 'Проект деревни',
  building: 'Здание',
  shrine: 'Шрайн',
  misc: 'Прочее',
};

/** Главы, для которых в исходниках игры ещё сохранилась привязка предметов (Bull Run и позже) + баннеры всех 14 глав. */
const CHAPTER_FILTERS: { id: string; label: string }[] = [
  { id: 'chapter-solar-flare',       label: 'Solar Flare' },
  { id: 'chapter-dawn-breaker',      label: 'Dawn Breaker' },
  { id: 'chapter-witches-eve',       label: "Witches' Eve" },
  { id: 'chapter-catch-the-kraken',  label: 'Catch the Kraken' },
  { id: 'chapter-spring-blossom',    label: 'Spring Blossom' },
  { id: 'chapter-clash-of-factions', label: 'Clash of Factions' },
  { id: 'chapter-pharaohs-treasure', label: "Pharaoh's Treasure" },
  { id: 'chapter-bull-run',          label: 'Bull Run' },
  { id: 'chapter-winds-of-change',   label: 'Winds of Change' },
  { id: 'chapter-great-bloom',       label: 'Great Bloom' },
  { id: 'chapter-better-together',   label: 'Better Together' },
  { id: 'chapter-paw-prints',        label: 'Paw Prints' },
  { id: 'chapter-crabs-and-traps',   label: 'Crabs and Traps' },
  { id: 'chapter-salt-awakening',    label: 'Salt Awakening' },
  { id: 'chapter-ascension-age',     label: 'Ascension Age' },
  { id: 'chapter-cave-dwellers',     label: 'Cave Dwellers' },
];

/** Источники без привязки к конкретной главе: разовые события, постоянные NPC-фичи. */
const ORIGIN_FILTERS: { id: string; label: string }[] = [
  { id: 'legacy',              label: 'Легаси (ранние предметы)' },
  { id: 'war-event',           label: 'Гоблинская война' },
  { id: 'mom-event',           label: 'Событие MOM' },
  { id: 'traveling-salesman',  label: 'Бродячий торговец' },
  { id: 'quest-item',          label: 'Квестовый предмет' },
  { id: 'blacksmith-goblin',   label: 'Кузница гоблинов' },
  { id: 'blacksmith-helios',   label: 'Кузница Гелиоса' },
  { id: 'pirate-event',        label: 'Пиратское событие' },
  { id: 'treasure',            label: 'Клад' },
  { id: 'potion-house',        label: 'Дом зелий' },
  { id: 'faction-shop',        label: 'Магазин фракций' },
  { id: 'event-easter',              label: 'Пасха' },
  { id: 'event-festival-of-colors',  label: 'Фестиваль красок' },
  { id: 'event-halloween',           label: 'Хэллоуин' },
  { id: 'event-holiday',             label: 'Рождество/Новый год' },
  { id: 'event-april-fools',         label: 'Первое апреля' },
];

for (const f of [...CHAPTER_FILTERS, ...ORIGIN_FILTERS]) TAG_LABELS[f.id] = f.label;

function SpriteImg({ sprite, name, size = 64 }: { sprite: string | null; name: string; size?: number }) {
  const [error, setError] = useState(false);

  if (!sprite || error) {
    return (
      <div className="bc-sprite-placeholder" style={{ width: size, height: size }}>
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
      className="bc-sprite-img"
      onError={() => setError(true)}
    />
  );
}

function BoostBadge({ boost, lang }: { boost: Boost; lang: BoostLang }) {
  return (
    <span className={`bc-boost-badge bc-boost--${boost.labelType}`}>
      {pickBoostText(lang, boost.shortDescriptionRu, boost.shortDescription)}
    </span>
  );
}

function TagBadge({ tag }: { tag: string }) {
  const label = TAG_LABELS[tag];
  if (!label) return null;
  return <span className={`bc-tag-badge bc-tag--${tag}`}>{label}</span>;
}

const PAGE_SIZE = 36;
const formatCount = (value: number) => value.toLocaleString('ru-RU');
const norm = (value: string) => value.toLocaleLowerCase('ru').replaceAll('ё', 'е').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

function KindLabel({ item }: { item: CatalogItem }) {
  return <span className="bc-kind">{item.type === 'wearable' ? 'Одежда' : isMisc(item) ? 'Прочее' : 'Коллекционный'}</span>;
}

function ItemCard({ item, lang, match, onClick }: { item: CatalogItem; lang: BoostLang; match?: Boost; onClick: () => void }) {
  const featured = match ?? item.boosts[0];
  return (
    <button className="bc-card" onClick={onClick} type="button" aria-haspopup="dialog">
      <span className="bc-card-top">
        <span className="bc-card-sprite" aria-hidden="true"><SpriteImg sprite={item.sprite} name="" size={43} /></span>
        <span className="bc-card-copy">
          <strong className="bc-card-name">{item.name}</strong>
          <KindLabel item={item} />
        </span>
      </span>
      <span className="bc-card-effect">
        <span>{featured ? pickBoostText(lang, featured.shortDescriptionRu, featured.shortDescription) : 'Нет данных об эффектах'}</span>
        {item.boosts.length > 1 && <span className="bc-card-more" aria-label={`Ещё эффектов: ${item.boosts.length - 1}`}>+{item.boosts.length - 1}</span>}
      </span>
    </button>
  );
}

function CatalogDialog({ titleId, children, onClose }: { titleId: string; children: ReactNode; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    const opener = document.activeElement;
    if (!dialog) return;
    dialog.showModal();
    return () => {
      if (dialog.open) dialog.close();
      if (opener instanceof HTMLElement) opener.focus({ preventScroll: true });
    };
  }, []);
  return createPortal(
    <dialog
      className="bc-modal"
      aria-labelledby={titleId}
      ref={ref}
      onCancel={event => { event.preventDefault(); onClose(); }}
      onClick={event => { if (event.target === event.currentTarget) onClose(); }}
    >
      <div className="bc-modal-inner">
        <button className="bc-modal-close" onClick={onClose} type="button" aria-label="Закрыть" autoFocus>×</button>
        {children}
      </div>
    </dialog>,
    document.body
  );
}

function ResourcePicker({ options, selected, pick, back }: {
  options: { resource: ResourceFilter; count: number }[];
  selected: ResourceFilter | null;
  pick: (resource: ResourceFilter | null) => void;
  back: () => void;
}) {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => { inputRef.current?.focus(); }, []);
  const terms = norm(query).split(' ').filter(Boolean);
  const visible = options.filter(({ resource: r }) => terms.every(term => norm(`${r.name} ${r.english} ${r.aliases ?? ''}`).includes(term)));
  const groups = [...new Set(visible.map(({ resource }) => resource.group))];
  return <>
    <h2 className="bc-modal-name" id="bc-resource-title">Бонусы по ресурсу</h2>
    <input ref={inputRef} className="bc-resource-search" type="search"
      aria-label="Найти ресурс" placeholder="Например, древесина или Wood" value={query} onChange={event => setQuery(event.target.value)} />
    <div className="bc-resource-picker-actions">
      <button className="bc-filter-open" type="button" onClick={back}>К фильтрам</button>
      {selected && <button className="bc-filter-open" type="button" onClick={() => pick(null)}>Убрать ресурс</button>}
    </div>
    {groups.map(group => <section key={group} className="bc-resource-section">
      <h3>{group}</h3>
      <div className="bc-resource-grid">
        {visible.filter(({ resource }) => resource.group === group).map(({ resource, count }) => <button
          key={resource.id} className="bc-resource-option" type="button" aria-pressed={selected?.id === resource.id}
          onClick={() => pick(resource)}>
          {resource.sprite && <img src={`/sprites/${resource.sprite}`} alt="" width="24" height="24" loading="lazy" />}
          <span><strong>{resource.name}</strong><small>{resource.english}</small></span>
          <small className="bc-resource-count" aria-label={`Предметов: ${count}`}>{count}</small>
        </button>)}
      </div>
    </section>)}
    {visible.length === 0 && <p className="bc-empty" role="status">Не нашли такой ресурс. Попробуй другое название.</p>}
  </>;
}

function ItemModal({ item, lang, resource, onClose }: { item: CatalogItem; lang: BoostLang; resource: ResourceFilter | null; onClose: () => void }) {
  const matches = resource ? item.boosts.filter(boost => matchesResourceBoost(boost, resource)) : [];
  const remaining = resource ? item.boosts.filter(boost => !matches.includes(boost)) : item.boosts;
  return (
    <CatalogDialog titleId="bc-item-name" onClose={onClose}>
        <div className="bc-modal-header">
          <div className="bc-modal-sprite">
            <SpriteImg sprite={item.sprite} name={item.name} size={96} />
          </div>
          <div className="bc-modal-info">
            <h2 className="bc-modal-name" id="bc-item-name">{item.name}</h2>
            <KindLabel item={item} />
            {item.tags.length > 0 && (
              <div className="bc-modal-tags">
                {item.tags.map(t => <TagBadge key={t} tag={t} />)}
              </div>
            )}
            {item.category && (
              <div className="bc-modal-token">{item.category}</div>
            )}
          </div>
        </div>

        {resource && matches.length > 0 && <div className="bc-modal-section bc-modal-matches">
          <h3 className="bc-modal-section-title">{resource.name}: подходящие эффекты</h3>
          <div className="bc-modal-boosts">{matches.map(boost => <BoostBadge key={boost.id} boost={boost} lang={lang} />)}</div>
        </div>}
        {(!resource || remaining.length > 0) && <div className="bc-modal-section">
          <h3 className="bc-modal-section-title">{resource ? 'Другие эффекты' : 'Бонусы'}</h3>
          <div className="bc-modal-boosts">
            {remaining.length
              ? remaining.map(boost => <BoostBadge key={boost.id} boost={boost} lang={lang} />)
              : <span className="bc-modal-no-boosts">Нет данных о бонусах</span>}
          </div>
        </div>}
    </CatalogDialog>
  );
}

export default function BoostsCatalog({ items: itemsProp }: Props) {
  const lang = useBoostLang();
  // null — данные ещё грузятся (или проп не задан и fetch ещё не вернулся);
  // [] — загрузка завершилась, но ничего не нашлось/упало. SSR рендерит
  // loading-состояние с items=null → гидратация без расхождений, данные
  // прилетают постом.
  const [items, setItems] = useState<CatalogItem[] | null>(itemsProp ?? null);
  const [loadError, setLoadError] = useState(false);
  const [kindFilter, setKindFilter] = useState<KindFilter>('all');
  const [boostFilter, setBoostFilter] = useState<BoostFilter>('all');
  const [tagFilter, setTagFilter] = useState<TagFilter>('all');
  const [originFilter, setOriginFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<CatalogItem | null>(null);
  const [showFilters, setShowFilters] = useState(false);
  const [showResources, setShowResources] = useState(false);
  const [resource, setResource] = useState<ResourceFilter | null>(null);
  const [limit, setLimit] = useState(PAGE_SIZE);
  const showBoostFilter = kindFilter !== 'misc';
  const searchBox = useRef<HTMLInputElement>(null);
  const [retry, setRetry] = useState(0);

  // Данные каталога с API — только если не пришли пропсом (см. Props).
  useEffect(() => {
    if (itemsProp) return;
    let cancelled = false;
    fetch('/api/nft-catalog.json')
      .then(res => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((json: { items?: CatalogItem[] }) => {
        if (!cancelled) setItems(json.items ?? []);
      })
      .catch(() => {
        if (!cancelled) {
          setItems([]);
          setLoadError(true);
        }
      });
    return () => { cancelled = true; };
  }, [itemsProp, retry]);

  // Тег доступен как фильтр только если среди предметов текущего раздела
  // (Все/Предметы/Одежда/Прочее) реально есть хоть один с этим тегом —
  // иначе, например, в "Прочее" были бы бессмысленные кнопки "Ноды"/"Монументы".
  const list = items ?? [];
  const tagsInKind = useMemo(() => {
    const set = new Set<string>();
    for (const item of list) {
      if (!matchesKind(item, kindFilter)) continue;
      for (const t of item.tags) set.add(t);
    }
    return set;
  }, [list, kindFilter]);

  const availableTagFilters = useMemo(
    () => TAG_FILTERS.filter(f => f.id === 'all' || tagsInKind.has(f.id)),
    [tagsInKind],
  );
  const availableChapterFilters = useMemo(
    () => CHAPTER_FILTERS.filter(f => tagsInKind.has(f.id)),
    [tagsInKind],
  );
  const availableOriginFilters = useMemo(
    () => ORIGIN_FILTERS.filter(f => tagsInKind.has(f.id)),
    [tagsInKind],
  );

  // Если сменили раздел и текущий выбранный тег/глава/источник в нём больше
  // не встречается — сбросить его, а не показывать пустой список.
  useEffect(() => {
    if (tagFilter !== 'all' && !tagsInKind.has(tagFilter)) setTagFilter('all');
    if (originFilter !== 'all' && !tagsInKind.has(originFilter)) setOriginFilter('all');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tagsInKind]);

  const index = useMemo(() => list.map(item => ({
    item,
    name: norm(item.name),
    effects: item.boosts.map(boost => ({ boost, text: norm(`${boost.shortDescription} ${boost.shortDescriptionRu}`) })),
  })), [items]);

  const resourceOptions = useMemo(() => RESOURCE_FILTERS.flatMap(resource => {
    const count = index.reduce((total, { item }) => total + Number(item.boosts.some(boost => matchesResourceBoost(boost, resource))), 0);
    return count ? [{ resource, count }] : [];
  }), [index]);
  function pickResource(next: ResourceFilter | null) {
    setResource(next);
    setShowResources(false);
  }

  const q = norm(search);
  const filtered = useMemo(() => {
    const terms = q.split(' ').filter(Boolean);
    return index.flatMap(({ item, name, effects }) => {
      if (!matchesKind(item, kindFilter)) return [];
      if (showBoostFilter && boostFilter === 'boost' && item.boosts.length === 0) return [];
      if (showBoostFilter && boostFilter === 'decor' && item.boosts.length > 0) return [];
      if (tagFilter !== 'all' && !item.tags.includes(tagFilter)) return [];
      if (originFilter !== 'all' && !item.tags.includes(originFilter)) return [];
      if (terms.some(term => !name.includes(term) && !effects.some(effect => effect.text.includes(term)))) return [];
      const resourceEffects = resource ? effects.filter(effect => matchesResourceBoost(effect.boost, resource)) : [];
      if (resource && !resourceEffects.length) return [];
      const preferred = resource ? resourceEffects : effects;
      const match = (terms.length ? preferred.find(effect => terms.some(term => !name.includes(term) && effect.text.includes(term)))?.boost : undefined)
        ?? (resource ? resourceEffects[0]?.boost : undefined);
      const rank = q && name === q ? 3 : q && name.startsWith(q) ? 2 : terms.length && terms.every(term => name.includes(term)) ? 1 : 0;
      return [{ item, match, rank }];
    }).sort((a, b) => b.rank - a.rank);
  }, [index, kindFilter, boostFilter, showBoostFilter, tagFilter, originFilter, q, resource]);

  useEffect(() => { setLimit(PAGE_SIZE); }, [kindFilter, boostFilter, tagFilter, originFilter, q, resource]);

  const activeFilters = [
    ...(showBoostFilter && boostFilter !== 'all' ? [{ label: BOOST_FILTERS.find(f => f.id === boostFilter)!.label, reset: () => setBoostFilter('all') }] : []),
    ...(tagFilter !== 'all' ? [{ label: TAG_FILTERS.find(f => f.id === tagFilter)!.label, reset: () => setTagFilter('all') }] : []),
    ...(originFilter !== 'all' ? [{ label: TAG_LABELS[originFilter], reset: () => setOriginFilter('all') }] : []),
  ];
  function resetFilters() {
    setResource(null);
    setBoostFilter('all');
    setTagFilter('all');
    setOriginFilter('all');
  }
  const filterCount = activeFilters.length + Number(!!resource);
  function changeKind(kind: KindFilter) {
    setKindFilter(kind);
    if (kind === 'misc') setBoostFilter('all');
  }

  return (
    <section className="bc-root" aria-labelledby="bc-title">
      <header className="bc-header">
        <div className="bc-heading">
          <p>КАТАЛОГ SUNFLOWER LAND</p>
          <h2 id="bc-title">Предметы</h2>
        </div>
        <div className="bc-search-bar">
          <div className="bc-search-wrap">
            <svg width="18" height="18" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <circle cx="7" cy="7" r="5.25" stroke="currentColor" strokeWidth="1.5" />
              <path d="M11 11L14.5 14.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
            <input ref={searchBox} type="search" className="bc-search" aria-label="Поиск по названию или бонусу"
              placeholder="Название или бонус" value={search} onChange={event => setSearch(event.target.value)} autoComplete="off" />
          </div>
          <button type="button" className="bc-filter-open" aria-haspopup="dialog" disabled={!items || loadError} onClick={() => setShowFilters(true)}>
            <svg width="17" height="17" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M2 4h12M4 8h8m-6 4h4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
            Фильтры{filterCount > 0 && <span>{filterCount}</span>}
          </button>
        </div>
        <p className="bc-hint">Название на английском или описание бонуса на русском и английском.</p>
      </header>

      {!items && <p className="bc-empty" role="status">Загрузка каталога…</p>}
      {loadError && <div className="bc-empty" role="alert">
        <p>Не удалось загрузить каталог.</p>
        <button type="button" className="bc-filter-open" onClick={() => { setLoadError(false); setItems(null); setRetry(retry + 1); }}>Попробовать снова</button>
      </div>}
      {items && !loadError && <>
        <div className="bc-controls">
          <div className="bc-kinds" data-sfl-glide="" role="group" aria-label="Тип предметов">
            {KIND_FILTERS.map(f => <button key={f.id} type="button" aria-pressed={kindFilter === f.id} onClick={() => changeKind(f.id)}>{f.label}</button>)}
          </div>
          <span className="bc-count" role="status">Найдено: <strong>{formatCount(filtered.length)}</strong></span>
        </div>
        {(resource || activeFilters.length > 0) && <div className="bc-applied" aria-label="Применённые фильтры">
          {resource && <button className="bc-applied-resource" type="button" onClick={() => setResource(null)} aria-label={`Убрать ресурс: ${resource.name}`}>{resource.name} <span aria-hidden="true">×</span></button>}
          {activeFilters.map(filter => <button key={filter.label} type="button" onClick={filter.reset} aria-label={`Убрать фильтр: ${filter.label}`}>{filter.label} <span aria-hidden="true">×</span></button>)}
        </div>}

        {filtered.length > 0 ? <div className="bc-grid">
          {filtered.slice(0, limit).map(({ item, match }) => <ItemCard key={item.name} item={item} lang={lang} match={match} onClick={() => setSelected(item)} />)}
        </div> : <div className="bc-empty">
          <p>Ничего не найдено. Попробуй другое название или бонус.</p>
          {(q || resource || kindFilter !== 'all' || activeFilters.length > 0) && <button type="button" className="bc-filter-open" onClick={() => {
            resetFilters(); setKindFilter('all'); setSearch(''); searchBox.current?.focus();
          }}>Сбросить поиск и фильтры</button>}
        </div>}
        {filtered.length > limit && <div className="bc-next">
          <button type="button" className="bc-filter-open" onClick={() => setLimit(limit + PAGE_SIZE)}>Показать ещё</button>
          <span>{formatCount(limit)} из {formatCount(filtered.length)}</span>
        </div>}
      </>}

      {showFilters && <CatalogDialog
        titleId={showResources ? 'bc-resource-title' : 'bc-filter-title'}
        onClose={() => showResources ? setShowResources(false) : setShowFilters(false)}
      >
        {showResources ? <ResourcePicker options={resourceOptions} selected={resource} pick={pickResource} back={() => setShowResources(false)} /> : <>
        <h2 id="bc-filter-title" className="bc-modal-name">Фильтры предметов</h2>
        <div className="bc-modal-fields">
          {resourceOptions.length > 0 && <div className="bc-resource-field">
            <span>Ресурс для бонуса</span>
            <button type="button" className="bc-resource-field-button" onClick={() => setShowResources(true)} aria-label={`Выбрать ресурс: ${resource?.name ?? 'все'}`}>
              {resource?.sprite && <img src={`/sprites/${resource.sprite}`} alt="" width="22" height="22" />}
              {resource?.name ?? 'Любой ресурс'}
              <span>Выбрать</span>
            </button>
          </div>}
          {showBoostFilter && <label>Эффекты<select value={boostFilter} onChange={event => setBoostFilter(event.target.value as BoostFilter)}>
            {BOOST_FILTERS.map(filter => <option key={filter.id} value={filter.id}>{filter.label}</option>)}
          </select></label>}
          {availableTagFilters.length > 1 && <label>Категория<select value={tagFilter} onChange={event => setTagFilter(event.target.value as TagFilter)}>
            {availableTagFilters.map(filter => <option key={filter.id} value={filter.id}>{filter.label}</option>)}
          </select></label>}
          {(availableChapterFilters.length > 0 || availableOriginFilters.length > 0) && <label>Глава или источник
            <select value={originFilter} onChange={event => setOriginFilter(event.target.value)}>
              <option value="all">Все источники</option>
              {availableChapterFilters.length > 0 && <optgroup label="Главы">{availableChapterFilters.map(filter => <option key={filter.id} value={filter.id}>{filter.label}</option>)}</optgroup>}
              {availableOriginFilters.length > 0 && <optgroup label="Источники">{availableOriginFilters.map(filter => <option key={filter.id} value={filter.id}>{filter.label}</option>)}</optgroup>}
            </select>
          </label>}
        </div>
        <div className="bc-modal-actions">
          <button type="button" className="bc-filter-open" onClick={resetFilters} disabled={!filterCount}>Сбросить</button>
          <button type="button" className="bc-filter-open bc-filter-done" onClick={() => setShowFilters(false)}>Готово</button>
        </div>
        </>}
      </CatalogDialog>}
      {selected && <ItemModal item={selected} lang={lang} resource={resource} onClose={() => setSelected(null)} />}
    </section>
  );
}
