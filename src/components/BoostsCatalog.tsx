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

import type { ItemOrigin } from '../lib/item-origins';
import { chapterForOrigin, MARKETPLACE_LAUNCH } from '../lib/chapters';
import { NftAuctionHistory } from './NftAuctionHistory';

interface CatalogItem {
  origins?: ItemOrigin[];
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
  return item.type === 'fish' || item.tags.includes('misc');
}

function matchesKind(item: CatalogItem, kind: KindFilter): boolean {
  switch (kind) {
    case 'all': return true;
    case 'misc': return isMisc(item);
    case 'wearable': return item.type === 'wearable';
    case 'item': return item.type === 'collectible' && !isMisc(item);
  }
}

type BoostFilter = 'all' | 'boost' | 'decor' | 'yield' | 'speed' | 'xp';

const BOOST_FILTERS: { id: BoostFilter; label: string }[] = [
  { id: 'all',   label: 'Все' },
  { id: 'boost', label: 'С эффектами' },
  { id: 'yield', label: 'Добыча' },
  { id: 'speed', label: 'Скорость' },
  { id: 'xp', label: 'Опыт' },
  { id: 'decor', label: 'Без эффектов' },
];

type TagFilter = string;

const TAG_FILTERS: { id: TagFilter; label: string }[] = [
  { id: 'all',             label: 'Все' },
  { id: 'node',            label: 'Ноды' },
  { id: 'monument',        label: 'Монументы' },
  { id: 'village-project', label: 'Проекты деревни' },
  { id: 'building',        label: 'Здания' },
  { id: 'shrine',          label: 'Шрайны' },
  { id: 'banner', label: 'Баннеры' },
  { id: 'ticket', label: 'Билеты главы' },
  { id: 'raffle-ticket', label: 'Билеты розыгрыша' },
  { id: 'artefact', label: 'Артефакты' },
  { id: 'weather', label: 'Погодные предметы' },
  { id: 'trophy', label: 'Трофеи' },
  ...Object.entries({
    hat: 'Головные уборы', shirt: 'Рубашки', pants: 'Брюки', shoes: 'Обувь', coat: 'Верхняя одежда',
    tool: 'Инструменты', secondaryTool: 'Вторая рука', wings: 'Крылья', aura: 'Ауры',
    hair: 'Причёски', beard: 'Бороды', background: 'Фоны', body: 'Тело', eyes: 'Глаза',
    mouth: 'Рот', dress: 'Платья', onesie: 'Комбинезоны', necklace: 'Ожерелья', suit: 'Костюмы',
  }).map(([slot, label]) => ({ id: 'slot:' + slot, label })),
];

const TAG_LABELS: Record<string, string> = {
  node: 'Нода',
  monument: 'Монумент',
  'village-project': 'Проект деревни',
  building: 'Здание',
  shrine: 'Шрайн',
  misc: 'Прочее',
};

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
  { id: 'marketplace',         label: 'Игровой рынок' },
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

for (const f of [...TAG_FILTERS, ...CHAPTER_FILTERS, ...ORIGIN_FILTERS]) TAG_LABELS[f.id] ??= f.label;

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
  return <span className="bc-kind">{item.type === 'wearable' ? 'Одежда' : item.type === 'fish' ? 'Рыба' : isMisc(item) ? 'Прочее' : 'Коллекционный'}</span>;
}

function ItemCard({ item, lang, match, onClick }: { item: CatalogItem; lang: BoostLang; match?: Boost; onClick: () => void }) {
  const featured = match ?? item.boosts[0];
  const chapters = item.tags.filter(t => t.startsWith('chapter-')).map(t => TAG_LABELS[t]).filter(Boolean);
  return (
    <button className="bc-card" onClick={onClick} type="button" aria-haspopup="dialog">
      <span className="bc-card-top">
        <span className="bc-card-sprite" aria-hidden="true"><SpriteImg sprite={item.sprite} name="" size={43} /></span>
        <span className="bc-card-copy">
          <strong className="bc-card-name">{item.name}</strong>
          <KindLabel item={item} />
          {chapters.length > 0 && <span className="bc-kind"> · {chapters[0]}{chapters.length > 1 && ` +${chapters.length - 1}`}</span>}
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

type ResourceChoice = { resources: ResourceFilter[]; all: boolean };
const emptyChoice: ResourceChoice = { resources: [], all: false };

function ResourcePicker({ initial, candidates, recent, apply }: {
  initial: ResourceChoice;
  candidates: Set<ResourceFilter>[];
  recent: ResourceFilter[];
  apply: (choice: ResourceChoice) => void;
}) {
  const [query, setQuery] = useState('');
  const [choice, setChoice] = useState(initial);
  const { resources, all } = choice;
  const [collapsed, setCollapsed] = useState<string[]>(['Фрукты', 'Ферма и рыбалка', 'Прочее']);
  const counts = useMemo(() => {
    const totals = new Map<ResourceFilter, number>();
    for (const set of candidates) for (const r of set) totals.set(r, (totals.get(r) ?? 0) + 1);
    return totals;
  }, [candidates]);
  const terms = norm(query).split(' ').filter(Boolean);
  const visible = RESOURCE_FILTERS.filter(r => (counts.has(r) || resources.includes(r)) &&
    terms.every(term => norm(`${r.name} ${r.english} ${r.aliases ?? ''} ${r.group}`).includes(term)));
  const groups = [...new Set(visible.map(r => r.group))];
  const count = candidates.filter(set => matchesSelection(set, choice)).length;
  function toggle(r: ResourceFilter) {
    setChoice({ all, resources: resources.includes(r) ? resources.filter(x => x !== r) : [...resources, r] });
  }
  const shortcuts = recent.filter(r => counts.has(r) && !resources.includes(r));
  return <>
    <h2 className="bc-modal-name" id="bc-resource-title">Бонус к ресурсу</h2>
    <input className="bc-resource-search" type="search" aria-label="Найти ресурс"
      placeholder="Например, дерево или Wood" value={query} onChange={event => setQuery(event.target.value)} />
    <div className="bc-applied">
      {resources.map(r => <button key={r.id} className="bc-applied-resource" type="button" onClick={() => toggle(r)}>{r.name} ×</button>)}
      {!terms.length && shortcuts.length > 0 && <div className="bc-recent">Недавно
        {shortcuts.map(r => <button key={r.id} type="button" onClick={() => toggle(r)}>{r.name}</button>)}
      </div>}
    </div>
    <div className="bc-options">
      {groups.map(group => {
        const entries = visible.filter(r => r.group === group);
        const expanded = !!terms.length || !collapsed.includes(group);
        return <section key={group}>
          <button type="button" className="bc-group" aria-expanded={expanded} disabled={!!terms.length}
            onClick={() => setCollapsed(expanded ? [...collapsed, group] : collapsed.filter(g => g !== group))}>
            {expanded ? '▾' : '▸'} {group} <span>{entries.filter(r => resources.includes(r)).length} / {entries.length}</span>
          </button>
          {expanded && <div className="bc-resource-grid">{entries.map(r => {
            const selected = resources.includes(r);
            const total = counts.get(r) ?? 0;
            return <button key={r.id} className="bc-resource-option" type="button" aria-pressed={selected}
              title={`${r.english} · Предметов: ${total}`} onClick={() => toggle(r)}>
              {r.sprite && <img src={`/sprites/${r.sprite}`} alt="" width="29" height="29" />}
              <span>{selected && '✓ '}{r.name}</span><small>{total}</small>
            </button>;
          })}</div>}
        </section>;
      })}
      {!visible.length && <p className="bc-empty" role="status">{terms.length ? 'Ресурс не найден' : 'Нет бонусов с текущими фильтрами'}</p>}
    </div>
    <div className="bc-modal-actions bc-picker-actions">
      {resources.length > 1 && <select aria-label="Совпадение ресурсов" value={all ? 'all' : 'any'}
        onChange={event => setChoice({ resources, all: event.target.value === 'all' })}>
        <option value="any">Любой ресурс</option><option value="all">Все сразу</option>
      </select>}
      <button className="bc-filter-open" type="button" onClick={() => { setChoice(emptyChoice); setQuery(''); }}>Очистить</button>
      <button className="bc-filter-open bc-filter-done" type="button" aria-live="polite"
        onClick={() => apply({ resources, all: all && resources.length > 1 })}>Показать · {formatCount(count)}</button>
    </div>
  </>;
}

function matchesSelection(set: Set<ResourceFilter>, { resources, all }: ResourceChoice) {
  return !resources.length || (all ? resources.every(r => set.has(r)) : resources.some(r => set.has(r)));
}

function ItemModal({ item, lang, matches, onClose }: { item: CatalogItem; lang: BoostLang; matches: Boost[]; onClose: () => void }) {
  const remaining = item.boosts.filter(boost => !matches.includes(boost));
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

        {(item.origins?.length || item.tags.includes('marketplace') || item.boosts.length > 0) ? <section className="bc-modal-section bc-history">
          <h3 className="bc-modal-section-title">Как получить</h3>
          {item.origins?.map(o => {
            const chapter = chapterForOrigin(o.chapter);
            return <div key={o.url + o.chapter + o.method + o.detail}>
              {chapter ? <><a className="bc-origin-link" href={`/codex/chapter/${chapter.slug}`}>Глава {chapter.order}: {chapter.name}</a> · </> : o.chapter && <><strong>{TAG_LABELS[o.chapter]} {o.year}</strong> · </>}{o.label}
              {chapter && <p>{new Date(chapter.startDate).toLocaleDateString('ru-RU', { month: 'long', year: 'numeric', timeZone: 'UTC' })} — {new Date(Date.parse(chapter.endDate) - 1).toLocaleDateString('ru-RU', { month: 'long', year: 'numeric', timeZone: 'UTC' })}</p>}
              {o.detail && <p>{o.detail}</p>}
              {o.url && <a className="bc-origin-source" href={o.url} target="_blank" rel="noopener noreferrer">Источник</a>}
            </div>;
          })}
          <NftAuctionHistory key={`${item.type}:${item.name}`} name={item.name} type={item.type} knownAuction={!!item.origins?.some(o => o.method === 'auctioneer')} />
          {item.tags.includes('marketplace') && <div>
            <strong>Игровой рынок</strong>
            <p>Можно купить у других игроков, если есть предложения.</p>
            <p>Маркетплейс открыт {new Date(MARKETPLACE_LAUNCH.date + 'T00:00:00Z').toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })}, в <a className="bc-origin-link" href="/codex/chapter/bull-run">главе 8: Bull Run</a>. <a className="bc-origin-source" href={MARKETPLACE_LAUNCH.source} target="_blank" rel="noopener noreferrer">Источник</a></p>
          </div>}
          {!item.origins?.length && <p>Первоначальный способ получения пока не подтверждён.</p>}
        </section> : null}
        {matches.length > 0 && <div className="bc-modal-section bc-modal-matches">
          <h3 className="bc-modal-section-title">Подходящие эффекты</h3>
          <div className="bc-modal-boosts">{matches.map(boost => <BoostBadge key={boost.id} boost={boost} lang={lang} />)}</div>
        </div>}
        {(!matches.length || remaining.length > 0) && <div className="bc-modal-section">
          <h3 className="bc-modal-section-title">{matches.length ? 'Другие эффекты' : 'Бонусы'}</h3>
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
  const [chapterFilter, setChapterFilter] = useState('all');
  const [originFilter, setOriginFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<CatalogItem | null>(null);
  const [showFilters, setShowFilters] = useState(false);
  const [showResources, setShowResources] = useState(false);
  const [choice, setChoice] = useState(emptyChoice);
  const { resources } = choice;
  const [sort, setSort] = useState('rank');
  const [recent, setRecent] = useState<ResourceFilter[]>([]);
  const [limit, setLimit] = useState(PAGE_SIZE);
  const showBoostFilter = kindFilter !== 'misc';
  const searchBox = useRef<HTMLInputElement>(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (!items?.length) return;
    const url = new URL(window.location.href);
    const reward = url.searchParams.get('reward');
    if (!reward || url.searchParams.get('tab') !== 'nft') return;
    const item = items.find(row => row.name === reward);
    if (item) setSelected(item);
    else setSearch(reward);
    url.searchParams.delete('reward');
    window.history.replaceState(window.history.state, '', url);
  }, [items]);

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
  const sources = useMemo(() => {
    const found = new Map<string, string>();
    for (const item of list) {
      if (!matchesKind(item, kindFilter)) continue;
      for (const o of item.origins ?? []) {
        const tag = 'source:' + o.method;
        if (item.tags.includes(tag)) found.set(tag, o.label);
      }
    }
    return [...found].sort((a,b) => a[1].localeCompare(b[1], 'ru'));
  }, [list, kindFilter]);
  const availableOriginFilters = useMemo(
    () => ORIGIN_FILTERS.filter(f => tagsInKind.has(f.id)),
    [tagsInKind],
  );

  // Если сменили раздел и текущий выбранный тег/глава/источник в нём больше
  // не встречается — сбросить его, а не показывать пустой список.
  useEffect(() => {
    if (tagFilter !== 'all' && !tagsInKind.has(tagFilter)) setTagFilter('all');
    if (chapterFilter !== 'all' && !tagsInKind.has(chapterFilter)) setChapterFilter('all');
    if (originFilter !== 'all' && !tagsInKind.has(originFilter)) setOriginFilter('all');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tagsInKind]);

  const index = useMemo(() => list.map(item => ({
    item,
    name: norm(item.name),
    effects: item.boosts.map(boost => {
      const resources = RESOURCE_FILTERS.filter(r => matchesResourceBoost(boost, r));
      const type = resources.some(r => r.id === 'xp') ? 'xp' : boost.boostType;
      const keywords = resources.map(r => [r.name, r.english, r.aliases].join(' ')).join(' ');
      const label = BOOST_FILTERS.find(f => f.id === type)?.label ?? '';
      return { boost, type, resources, text: norm(`${boost.shortDescription} ${boost.shortDescriptionRu} ${keywords} ${label}`) };
    }),
  })), [items]);

  const q = norm(search);
  const candidates = useMemo(() => {
    const terms = q.split(' ').filter(Boolean);
    return index.flatMap(({ item, name, effects }) => {
      if (!matchesKind(item, kindFilter)) return [];
      if (tagFilter !== 'all' && !item.tags.includes(tagFilter)) return [];
      if (chapterFilter !== 'all' && !item.tags.includes(chapterFilter)) return [];
      if (chapterFilter !== 'all' && originFilter.startsWith('source:') &&
          !item.origins?.some(o => o.chapter === chapterFilter && 'source:' + o.method === originFilter)) return [];
      if (originFilter !== 'all' && !item.tags.includes(originFilter)) return [];
      if (boostFilter === 'decor' && effects.length) return [];
      const effectTerms = terms.filter(term => !name.includes(term));
      const matching = effects.filter(e =>
        (boostFilter === 'all' || boostFilter === 'boost' || e.type === boostFilter) &&
        effectTerms.every(term => e.text.includes(term)));
      if (!matching.length && (effectTerms.length || (boostFilter !== 'all' && boostFilter !== 'decor'))) return [];
      const rank = q && name === q ? 3 : q && name.startsWith(q) ? 2 : terms.length && !effectTerms.length ? 1 : 0;
      return [{ item, matching, rank, set: new Set(matching.flatMap(e => e.resources)) }];
    });
  }, [index, kindFilter, boostFilter, tagFilter, chapterFilter, originFilter, q]);
  const sets = useMemo(() => candidates.map(row => row.set), [candidates]);
  const filtered = useMemo(() => candidates.filter(row => matchesSelection(row.set, choice))
    .map(({ item, matching, rank }) => {
      const matches = matching.filter(e => !resources.length || e.resources.some(r => resources.includes(r))).map(e => e.boost);
      return { item, matches, rank };
    }).sort((a, b) => {
      if (sort === 'asc' || sort === 'desc') return a.item.name.localeCompare(b.item.name, 'en') * (sort === 'asc' ? 1 : -1);
      if (sort === 'count') return b.item.boosts.length - a.item.boosts.length || b.rank - a.rank;
      return b.rank - a.rank;
    }), [candidates, choice, resources, sort]);

  useEffect(() => { setLimit(PAGE_SIZE); }, [filtered]);
  const activeFilters = [
    ...(showBoostFilter && boostFilter !== 'all' ? [{ label: BOOST_FILTERS.find(f => f.id === boostFilter)!.label, reset: () => setBoostFilter('all') }] : []),
    ...(tagFilter !== 'all' ? [{ label: TAG_FILTERS.find(f => f.id === tagFilter)!.label, reset: () => setTagFilter('all') }] : []),
    ...(chapterFilter !== 'all' ? [{ label: TAG_LABELS[chapterFilter], reset: () => setChapterFilter('all') }] : []),
    ...(originFilter !== 'all' ? [{ label: TAG_LABELS[originFilter] ?? sources.find(([id]) => id === originFilter)?.[1] ?? originFilter, reset: () => setOriginFilter('all') }] : []),
  ];
  function resetFilters() {
    setChoice(emptyChoice);
    setBoostFilter('all');
    setTagFilter('all');
    setOriginFilter('all');
    setChapterFilter('all');
  }
  const filterCount = activeFilters.length + resources.length;
  function changeKind(kind: KindFilter) {
    setKindFilter(kind);
    if (kind === 'misc') { setBoostFilter('all'); setChoice(emptyChoice); }
  }

  return (
    <section className="bc-root" aria-labelledby="bc-title">
      <header className="bc-header">
        <div className="bc-heading">
          <p>КАТАЛОГ SUNFLOWER LAND</p>
          <h2 id="bc-title">Предметы и NFT</h2>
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
        <p className="bc-hint">Ищите по названию или бонусу, например «дерево скорость» или «wood».</p>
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
        <div className="bc-tools">
          {showBoostFilter && <button className="bc-filter-open" type="button" aria-haspopup="dialog"
            onClick={() => setShowResources(true)}>Ресурсы{resources.length > 0 && <span>{resources.length}</span>}</button>}
          {availableChapterFilters.length > 0 && <select aria-label="Глава" value={chapterFilter}
            onChange={event => setChapterFilter(event.target.value)}>
            <option value="all">Все главы</option>
            {availableChapterFilters.map(f => <option key={f.id} value={f.id}>{f.label}</option>)}
          </select>}
          {showBoostFilter && <select aria-label="Эффекты" value={boostFilter} onChange={event => setBoostFilter(event.target.value as BoostFilter)}>
            {BOOST_FILTERS.map(f => <option key={f.id} value={f.id}>{f.id === 'all' ? 'Все эффекты' : f.label}</option>)}
          </select>}
          <select aria-label="Сортировка" value={sort} onChange={event => setSort(event.target.value)}>
            <option value="rank">По релевантности</option><option value="asc">Название A–Z</option>
            <option value="desc">Название Z–A</option><option value="count">Больше эффектов</option>
          </select>
        </div>
        {filterCount > 0 && <div className="bc-applied" aria-label="Применённые фильтры">
          {resources.length > 1 && <span>{choice.all ? 'Все сразу' : 'Любой из'}</span>}
          {resources.map(r => <button key={r.id} className="bc-applied-resource" type="button"
            onClick={() => setChoice({ resources: resources.filter(x => x !== r), all: choice.all && resources.length > 2 })}
            aria-label={`Убрать ресурс: ${r.name}`}>{r.name} <span aria-hidden="true">×</span></button>)}
          {activeFilters.map(filter => <button key={filter.label} type="button" onClick={filter.reset} aria-label={`Убрать фильтр: ${filter.label}`}>{filter.label} <span aria-hidden="true">×</span></button>)}
        </div>}

        {filtered.length > 0 ? <div className="bc-grid">
          {filtered.slice(0, limit).map(({ item, matches }) => <ItemCard key={item.type + item.name} item={item} lang={lang} match={matches[0]} onClick={() => setSelected(item)} />)}
        </div> : <div className="bc-empty">
          <p>Ничего не найдено. Попробуй другое название или бонус.</p>
          {(q || resources.length > 0 || kindFilter !== 'all' || activeFilters.length > 0) && <button type="button" className="bc-filter-open" onClick={() => {
            resetFilters(); setKindFilter('all'); setSearch(''); searchBox.current?.focus();
          }}>Сбросить поиск и фильтры</button>}
        </div>}
        {filtered.length > limit && <div className="bc-next">
          <button type="button" className="bc-filter-open" onClick={() => setLimit(limit + PAGE_SIZE)}>Показать ещё</button>
          <span>{formatCount(limit)} из {formatCount(filtered.length)}</span>
        </div>}
      </>}

      {showResources && <CatalogDialog titleId="bc-resource-title" onClose={() => setShowResources(false)}>
        <ResourcePicker initial={choice} candidates={sets} recent={recent} apply={next => {
          setChoice(next);
          setRecent([...new Set([...next.resources, ...recent])].slice(0, 4));
          setShowResources(false);
        }} />
      </CatalogDialog>}
      {showFilters && <CatalogDialog titleId="bc-filter-title" onClose={() => setShowFilters(false)}>
        <h2 id="bc-filter-title" className="bc-modal-name">Фильтры предметов</h2>
        <div className="bc-modal-fields">
          {availableTagFilters.length > 1 && <label>Категория<select value={tagFilter} onChange={event => setTagFilter(event.target.value as TagFilter)}>
            {availableTagFilters.map(filter => <option key={filter.id} value={filter.id}>{filter.label}</option>)}
          </select></label>}
          {(sources.length > 0 || availableOriginFilters.length > 0) && <label>Способ получения или событие
            <select value={originFilter} onChange={event => setOriginFilter(event.target.value)}>
              <option value="all">Все источники</option>
              {sources.length > 0 && <optgroup label="Получение">{sources.map(([id,label]) => <option key={id} value={id}>{label}</option>)}</optgroup>}
              {availableOriginFilters.length > 0 && <optgroup label="Источники">{availableOriginFilters.map(filter => <option key={filter.id} value={filter.id}>{filter.label}</option>)}</optgroup>}
            </select>
          </label>}
        </div>
        <div className="bc-modal-actions">
          <button type="button" className="bc-filter-open" onClick={resetFilters} disabled={!filterCount}>Сбросить</button>
          <button type="button" className="bc-filter-open bc-filter-done" onClick={() => setShowFilters(false)}>Готово</button>
        </div>
      </CatalogDialog>}
      {selected && <ItemModal item={selected} lang={lang} matches={resources.length || q || boostFilter !== 'all' ? filtered.find(row => row.item === selected)?.matches ?? [] : []} onClose={() => setSelected(null)} />}
    </section>
  );
}
