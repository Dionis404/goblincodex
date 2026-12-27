import {sflItemIcon} from '../lib/item-icons';
import { useEffect, useMemo, useState } from 'react';

// Месяц с выбором недели и списком слотов выбранной недели.

export interface CalendarAuction {
  auctionId: string;
  startAt: number;
  endAt: number;
  type: 'collectible' | 'wearable' | 'nft';
  collectible?: string;
  wearable?: string;
  nft?: string;
  /** Ставка во Flower (sfl>0) или ингредиенты (Gem, тикет главы и т.п.). */
  sfl?: number;
  ingredients?: Record<string, number>;
}

interface CatalogEntryLite {
  sprite: string | null;
}

interface Props {
  auctions: CalendarAuction[];
  catalog: Record<string, CatalogEntryLite>;
  /** Границы главы (мс) — месяцы листаются строго внутри них. */
  chapterStart: number;
  chapterEnd: number;
  now: number;
  /** Таймзона группировки дней — совпадает с зоной списка (сначала МСК для
   * SSR-совпадения, после монтирования — локальная зона браузера). Иначе
   * аукцион, идущий через полночь в зоне пользователя, «теряется» в календаре. */
  tz: string;
  onSelect: (a: CalendarAuction) => void;
}

const TYPE_ICON: Record<CalendarAuction['type'], string> = {
  collectible: '📦',
  wearable: '👕',
  nft: '🐾',
};

const NFT_SPRITES: Record<string, string> = { Pet: 'icons/pet_nft_egg.png' };

// Значки валют ставки в ячейке дня — те же спрайты игры, что в COST_ICONS
// у ChapterAuctions. Тикеты без записи тут ищем спрайтом в каталоге
// (Duende Cap и т.п. — обычные предметы БД), фолбэк — эмодзи 🎫.
const CURRENCY_SPRITES: Record<string, string> = {
  Flower: 'icons/flower_token.webp',
  Gem: 'icons/gem.webp',
  'Salt Rock': 'icons/salt_rock_ticket.webp',
  'Shiny Feather': 'icons/shiny_feather.webp',
  'Duende Cap': 'icons/beetle_wing.webp',
  'Beetle Wing': 'icons/beetle_wing.webp',
};

/** Валюты ставки аукциона: Flower, если платят цветком, иначе ингредиенты. */
function currenciesOf(a: CalendarAuction): string[] {
  const out: string[] = [];
  if ((a.sfl ?? 0) > 0) out.push('Flower');
  out.push(...Object.keys(a.ingredients ?? {}));
  return out;
}

const WEEKDAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
const DAY = 86_400_000;
const MAX_SPRITES = 2;

function itemName(a: CalendarAuction): string {
  return a.collectible ?? a.wearable ?? a.nft ?? '—';
}

function itemSprite(a: CalendarAuction, catalog: Props['catalog']): string | null {
  return catalog[itemName(a)]?.sprite ?? (a.nft ? NFT_SPRITES[a.nft] : undefined) ?? null;
}

/** Значок валюты: спрайт игры / каталога, либо эмодзи-фолбэк. */
function CurrencyBadge({ name, catalog, size = 14 }: { name: string; catalog: Props['catalog']; size?: number }) {
  const sprite = CURRENCY_SPRITES[name] ?? sflItemIcon(name,'inventory')?.slice('/sprites/'.length) ?? catalog[name]?.sprite;
  if (!sprite) return <span className="cac-cur-fallback" title={name}>🎫</span>;
  return <img src={`/sprites/${sprite}`} alt={name} title={name} width={size} height={size} loading="lazy" />;
}

// Дни и месяцы считаем в таймзоне пользователя — как группировка списка
// (ChapterAuctions передаёт свой tz). Форматтеры кэшируем по зоне.
const fmtCache = new Map<string, Intl.DateTimeFormat>();
function fmt(tz: string, opts: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = `${tz}|${JSON.stringify(opts)}`;
  let f = fmtCache.get(key);
  if (!f) {
    f = new Intl.DateTimeFormat('ru-RU', { timeZone: tz, ...opts });
    fmtCache.set(key, f);
  }
  return f;
}

function dayKey(ms: number, tz: string): string {
  return fmt(tz, { year: 'numeric', month: '2-digit', day: '2-digit' }).format(ms);
}

function dayStartMs(dayKeyStr: string): number {
  const [d, m, y] = dayKeyStr.split('.').map(Number);
  return Date.UTC(y, m - 1, d);
}

/** Ключ месяца "YYYY-MM" по зоне tz. */
function monthKey(ms: number, tz: string): string {
  const [, m, y] = dayKey(ms, tz).split('.').map(Number);
  return `${y}-${String(m).padStart(2, '0')}`;
}

function monthStartMs(mk: string): number {
  const [y, m] = mk.split('-').map(Number);
  return Date.UTC(y, m - 1, 1);
}

export default function AuctionCalendar({ auctions, catalog, chapterStart, chapterEnd, now, tz, onSelect }: Props) {
  const [weekCursor, setWeekCursor] = useState<number | null>(null);

  const byDay = useMemo(() => {
    const map = new Map<string, CalendarAuction[]>();
    auctions.forEach((a) => {
      // Аукцион может идти через полночь — показываем его во всех днях,
      // которые он затрагивает (обычно 1–2 дня; ограничение — страховка).
      let d = dayStartMs(dayKey(a.startAt, tz));
      const last = dayStartMs(dayKey(Math.max(a.startAt, a.endAt - 1), tz));
      for (let i = 0; d <= last && i < 4; i++, d += DAY) {
        const key = dayKey(d, 'UTC');
        const list = map.get(key) ?? [];
        list.push(a);
        map.set(key, list);
      }
    });
    map.forEach((list) => list.sort((a, b) => a.startAt - b.startAt));
    return map;
  }, [auctions, tz]);

  // Месяцы, которые накрывает глава (в зоне tz).
  const months = useMemo(() => {
    if (!chapterStart || !chapterEnd) return [];
    const out: string[] = [];
    const first = monthKey(chapterStart, tz);
    const last = monthKey(chapterEnd - 1, tz);
    let mk = first;
    while (mk <= last && out.length < 12) {
      out.push(mk);
      const [y, m] = mk.split('-').map(Number);
      mk = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
    }
    return out;
  }, [chapterStart, chapterEnd, tz]);

  // Текущий месяц по умолчанию, если он внутри главы; иначе первый месяц главы.
  const nowMonth = monthKey(now, tz);
  const [monthCursor, setMonthCursor] = useState(() => (months.includes(nowMonth) ? nowMonth : months[0]));

  // Зона определяется после монтирования — курсор мог встать на МСК-месяц.
  useEffect(() => {
    setMonthCursor((cur) => (months.includes(nowMonth) && cur === months[0] && months[0] !== nowMonth ? nowMonth : cur));
    // Реагируем только на смену зоны; ручное листание месяцев не трогаем.
  }, [tz]); // eslint-disable-line react-hooks/exhaustive-deps

  const cells = useMemo(() => {
    if (!monthCursor) return [];
    const first = monthStartMs(monthCursor);
    const [y, m] = monthCursor.split('-').map(Number);
    const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const leading = (new Date(first).getUTCDay() + 6) % 7; // пустые ячейки до Пн
    const out: ({ ms: number; inChapter: boolean; key: string } | null)[] = [];
    for (let i = 0; i < leading; i++) out.push(null);
    for (let d = 0; d < daysInMonth; d++) {
      const ms = first + d * DAY;
      out.push({ ms, inChapter: ms >= dayStartMs(dayKey(chapterStart, tz)) && ms <= dayStartMs(dayKey(chapterEnd - 1, tz)), key: dayKey(ms, 'UTC') });
    }
    return out;
  }, [monthCursor, chapterStart, chapterEnd, tz]);

  const todayKey = dayKey(now, tz);
  const currentMonth = monthCursor || months[0] || nowMonth;
  const monthIdx = months.indexOf(currentMonth);
  const monthFirst = monthStartMs(currentMonth);
  const monthLabel = fmt('UTC', { month: 'long', year: 'numeric' }).format(monthFirst);
  const mondayOf = (ms: number) => ms - ((new Date(ms).getUTCDay() + 6) % 7) * DAY;
  const defaultWeek = monthCursor === nowMonth ? mondayOf(dayStartMs(todayKey)) : mondayOf(monthFirst);
  const weekStart = weekCursor ?? defaultWeek;
  const firstChapterDay = dayStartMs(dayKey(chapterStart, tz));
  const lastChapterDay = dayStartMs(dayKey(chapterEnd - 1, tz));

  const weekLots = new Map<string, CalendarAuction>();
  for (let day = Math.max(weekStart, firstChapterDay); day <= Math.min(weekStart + 6 * DAY, lastChapterDay); day += DAY) {
    for (const auction of byDay.get(dayKey(day, 'UTC')) ?? []) weekLots.set(auction.auctionId, auction);
  }
  const weekGroups = new Map<string, CalendarAuction[]>();
  for (const auction of [...weekLots.values()].sort((a, b) => a.startAt - b.startAt)) {
    const name = itemName(auction);
    const group = weekGroups.get(name) ?? [];
    group.push(auction);
    weekGroups.set(name, group);
  }

  const fullDate = fmt('UTC', { day: 'numeric', month: 'long' });
  const startDate = new Date(weekStart), endDate = new Date(weekStart + 6 * DAY);
  const weekLabel = startDate.getUTCMonth() === endDate.getUTCMonth()
    ? `${startDate.getUTCDate()}–${fullDate.format(endDate)}`
    : `${fullDate.format(startDate)} — ${fullDate.format(endDate)}`;
  const slotStart = fmt(tz, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const slotEnd = fmt(tz, { hour: '2-digit', minute: '2-digit' });
  const changeMonth = (next: string) => {
    setMonthCursor(next);
    setWeekCursor(null);
  };
  if (!months.length) return <div className="cac-empty">Границы главы неизвестны — календарь не построить.</div>;

  return (
    <div className="cac-root">
      <div className="cac-calendar-pane">
        <div className="cac-month-bar">
          <button type="button" className="cac-month-nav" disabled={monthIdx <= 0}
            onClick={() => changeMonth(months[monthIdx - 1])} aria-label="Предыдущий месяц">‹</button>
          <span className="cac-month-label">{monthLabel}</span>
          <button type="button" className="cac-month-nav" disabled={monthIdx >= months.length - 1}
            onClick={() => changeMonth(months[monthIdx + 1])} aria-label="Следующий месяц">›</button>
        </div>
        <div className="cac-weekdays">
          {WEEKDAYS.map(d => <span key={d}>{d}</span>)}
        </div>
        <div className="cac-grid">
          {cells.map((cell, i) => {
            if (!cell) return <div key={`blank-${i}`} className="cac-cell cac-cell--blank" />;
            const dayAuctions = cell.inChapter ? byDay.get(cell.key) ?? [] : [];
            const unique = [...new Map(dayAuctions.map(a => [itemName(a), a])).values()];
            const isToday = cell.key === todayKey;
            const selectedWeek = mondayOf(cell.ms) === weekStart;
            const hasLive = dayAuctions.some(a => now >= a.startAt && now < a.endAt);
            return (
              <button key={cell.ms} type="button" disabled={!cell.inChapter}
                className={[
                  'cac-cell', cell.inChapter ? '' : 'cac-cell--outside', unique.length ? 'cac-cell--has' : '',
                  isToday ? 'cac-cell--today' : '', hasLive ? 'cac-cell--live' : '',
                  selectedWeek ? 'cac-cell--selected-week' : '',
                ].filter(Boolean).join(' ')}
                aria-pressed={selectedWeek} aria-current={isToday ? 'date' : undefined}
                aria-label={`${fullDate.format(cell.ms)}${unique.length ? ': ' + unique.map(itemName).join(', ') : ''}. Показать неделю`}
                onClick={() => setWeekCursor(mondayOf(cell.ms))}>
                <span className="cac-day-num">{new Date(cell.ms).getUTCDate()}</span>
                {unique.length > 0 && <span className="cac-day-items">
                  {unique.slice(0, MAX_SPRITES).map(a => {
                    const sprite = itemSprite(a, catalog);
                    return <span className="cac-day-item" key={a.auctionId} title={itemName(a)}>
                      {sprite ? <img src={`/sprites/${sprite}`} alt="" loading="lazy" /> : <span aria-hidden="true">{TYPE_ICON[a.type]}</span>}
                      <span className="cac-day-item-name">{itemName(a)}</span>
                    </span>;
                  })}
                  {unique.length > MAX_SPRITES && <span className="cac-more">+{unique.length - MAX_SPRITES}</span>}
                </span>}
              </button>
            );
          })}
        </div>
        <p className="cac-hint">Нажми на дату, чтобы посмотреть лоты её недели.</p>
      </div>
      <section className="cac-week" aria-label="Лоты выбранной недели">
        <div className="cac-week-head">
          <p>Выбранная неделя</p>
          <h3 aria-live="polite">{weekLabel}</h3>
        </div>
        {weekGroups.size === 0 ? <p className="cac-week-empty">На этой неделе нет лотов.</p> :
          <div className="cac-week-list" key={weekStart}>
            {[...weekGroups.entries()].map(([name, slots]) => {
              const sprite = itemSprite(slots[0], catalog);
              const active = slots.find(a => now >= a.startAt && now < a.endAt);
              const next = slots.find(a => now < a.startAt);
              const sub = active ? `Идёт до ${slotStart.format(active.endAt)}` : next
                ? `Ближайший: ${slotStart.format(next.startAt)}`
                : `Последний: ${slotStart.format(slots[slots.length - 1].startAt)}`;
              return <details className="cac-week-item" key={name}>
                <summary>
                  {sprite ? <img src={`/sprites/${sprite}`} alt="" loading="lazy" /> : <span aria-hidden="true">{TYPE_ICON[slots[0].type]}</span>}
                  <span className="cac-week-item-label"><strong>{name}</strong><small>{sub}</small></span>
                  <span className="cac-week-count" aria-label={`Слотов: ${slots.length}`}>{slots.length}</span>
                  <span aria-hidden="true" className="cac-week-expand"></span>
                </summary>
                <div className="cac-slot-list">
                  {slots.map(a => (
                    <button className="cac-slot" type="button" key={a.auctionId} onClick={() => onSelect(a)}
                      aria-label={`${name}, ${slotStart.format(a.startAt)}, открыть лот`}>
                      <span>{slotStart.format(a.startAt)}–{dayKey(a.startAt, tz) === dayKey(a.endAt, tz)
                        ? slotEnd.format(a.endAt) : slotStart.format(a.endAt)}</span>
                      <span className="cac-pop-cur">{currenciesOf(a).map(c => <CurrencyBadge key={c} name={c} catalog={catalog} size={16} />)}</span>
                    </button>
                  ))}
                </div>
              </details>;
            })}
          </div>}
      </section>
    </div>
  );
}
