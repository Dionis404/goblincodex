import { useEffect, useState } from 'react';
import SflItemIcon from './SflItemIcon';
import type { AuctionWin } from '../lib/ticketsLeaderboard';
import './ChapterTicketLeaderboard.css';

interface LeaderboardEntry {
  rank: number;
  farm_id: number;
  username: string | null;
  tickets: number;
  ascension?: number | null;
  ascension_updated_at?: string | null;
  wins: AuctionWin[];
}

interface DroppedEntry {
  farm_id: number;
  username: string | null;
  old_rank: number;
  old_tickets: number;
}

interface FallenEntry {
  farm_id: number;
  username: string | null;
  old_rank: number;
  rank: number;
  tickets: number;
}

interface Payload {
  chapter_name: string | null;
  updated_at: string | null;
  leaderboard: LeaderboardEntry[];
  dropped: DroppedEntry[];
  fallen: FallenEntry[];
}

type State =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; data: Payload };

const INITIAL_ROWS = 20;
const WIN_CURRENCY: Record<string, string> = { flower: 'Flower', gems: 'Gem', tickets: 'бил.' };

function displayName(username: string | null, farmId: number): string {
  return username || `Farm #${farmId}`;
}

interface DayInfo {
  day: string; // YYYY-MM-DD (UTC)
  dropped: number;
  fallen: number;
}

type ArchiveState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; dropped: DroppedEntry[]; fallen: FallenEntry[] };

function formatDayLabel(day: string): string {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString('ru-RU', {
    day: 'numeric', month: 'long', timeZone: 'UTC',
  });
}

export default function ChapterTicketLeaderboard() {
  const [state, setState] = useState<State>({ status: 'loading' });
  const [limit, setLimit] = useState(INITIAL_ROWS);
  const [query, setQuery] = useState('');
  const [winItem, setWinItem] = useState('');
  const [openFarms, setOpenFarms] = useState<Set<number>>(() => new Set());
  const [showDropped, setShowDropped] = useState(false);
  const [allDropped, setAllDropped] = useState(false);
  // Архив по дням: dayOffset 0 — живое окно «за 24 часа»; 1..N — дни архива.
  const [days, setDays] = useState<DayInfo[] | null>(null);
  const [dayOffset, setDayOffset] = useState(0);
  const [unavailableDay, setUnavailableDay] = useState('');
  const [archive, setArchive] = useState<ArchiveState>({ status: 'idle' });

  useEffect(() => {
    let cancelled = false;
    fetch('/api/chapter-leaderboard.json')
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<Payload>;
      })
      .then((data) => { if (!cancelled) setState({ status: 'ready', data }); })
      .catch(() => { if (!cancelled) setState({ status: 'error' }); });
    return () => { cancelled = true; };
  }, []);

  // Список дней архива подтягиваем при первом раскрытии блока.
  useEffect(() => {
    if (!showDropped || days !== null) return;
    let cancelled = false;
    fetch('/api/top500-changes.json')
      .then((res) => { if (!res.ok) throw new Error(`HTTP ${res.status}`); return res.json(); })
      .then((data: { days?: DayInfo[] }) => {
        if (!cancelled) setDays((data.days ?? []).sort((a, b) => b.day.localeCompare(a.day)));
      })
      .catch(() => { if (!cancelled) setDays([]); });
    return () => { cancelled = true; };
  }, [showDropped, days]);

  // Архивный день — отдельный запрос.
  useEffect(() => {
    if (!showDropped || dayOffset === 0 || !days || days.length < dayOffset) return;
    const day = days[dayOffset - 1].day;
    let cancelled = false;
    setArchive({ status: 'loading' });
    fetch(`/api/top500-changes.json?day=${day}`)
      .then((res) => { if (!res.ok) throw new Error(`HTTP ${res.status}`); return res.json(); })
      .then((data: { dropped?: DroppedEntry[]; fallen?: FallenEntry[] }) => {
        if (!cancelled) setArchive({ status: 'ready', dropped: data.dropped ?? [], fallen: data.fallen ?? [] });
      })
      .catch(() => { if (!cancelled) setArchive({ status: 'error' }); });
    return () => { cancelled = true; };
  }, [showDropped, dayOffset, days]);

  if (state.status === 'loading') {
    return <div className="ctl-root"><div className="ctl-loading">Загрузка лидерборда…</div></div>;
  }
  if (state.status === 'error') {
    return <div className="ctl-root"><div className="ctl-loading">Не удалось загрузить лидерборд билетов.</div></div>;
  }

  const { leaderboard, dropped, updated_at, chapter_name } = state.data;
  if (leaderboard.length === 0) {
    return <div className="ctl-root"><div className="ctl-loading">Данные лидерборда пока не собраны.</div></div>;
  }

  const term = query.trim().replace(/^#/, '').toLowerCase();
  const winItemCounts = new Map<string, number>();
  for (const entry of leaderboard) {
    for (const item of new Set(entry.wins.map(win => win.item_name))) {
      winItemCounts.set(item, (winItemCounts.get(item) ?? 0) + 1);
    }
  }
  const winItems = Array.from(winItemCounts).sort(([a], [b]) => a.localeCompare(b, 'en'));
  const matches = leaderboard.filter(e =>
    (!term || (e.username ?? '').toLowerCase().includes(term) || String(e.farm_id) === term) &&
    (!winItem || e.wins.some(win => win.item_name === winItem)),
  );
  const visible = matches.slice(0, limit);
  const farmsWithWins = matches.filter(e => e.wins.length > 0).map(e => e.farm_id);
  const allWinsOpen = farmsWithWins.length > 0 && farmsWithWins.every(id => openFarms.has(id));
  const toggleWins = (farmId: number) => {
    setOpenFarms(previous => {
      const next = new Set(previous);
      if (next.has(farmId)) next.delete(farmId);
      else next.add(farmId);
      return next;
    });
  };
  const toggleAllWins = () => {
    setOpenFarms(previous => {
      const next = new Set(previous);
      const closeAll = farmsWithWins.every(id => previous.has(id));
      for (const id of farmsWithWins) {
        if (closeAll) next.delete(id);
        else next.add(id);
      }
      return next;
    });
  };
  const updatedLabel = updated_at
    ? new Date(updated_at).toLocaleString('ru-RU', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })
    : null;

  const viewDropped = dayOffset === 0 ? dropped : archive.status === 'ready' ? archive.dropped : [];

  const selectPeriod = (next: number) => {
    setUnavailableDay('');
    if (next === dayOffset) return;
    if (next !== 0) setArchive({ status: 'loading' });
    setDayOffset(next);
    setAllDropped(false);
  };

  const changesList = (entries: DroppedEntry[]) => entries.length === 0
    ? <p className="ctl-changes-empty">За этот период никто не выбыл из топ‑500.</p>
    : <>
        <ul className="ctl-exits-list">
          {(allDropped ? entries : entries.slice(0, 5)).map(d => (
            <li key={d.farm_id} className="ctl-exit-line">
              <span className="ctl-exit-rank" aria-label={`Бывшее место: ${d.old_rank}`}>#{d.old_rank}</span>
              <span className="ctl-name" title={displayName(d.username, d.farm_id)}>{displayName(d.username, d.farm_id)}</span>
              <span className="ctl-exit-tickets">{d.old_tickets.toLocaleString('ru-RU')} бил.</span>
            </li>
          ))}
        </ul>
        {entries.length > 5 && <button className="ctl-exits-more" type="button" aria-expanded={allDropped}
          onClick={() => setAllDropped(v => !v)}>{allDropped ? 'Свернуть список' : `Показать ещё ${entries.length - 5}`}</button>}
      </>;

  return (
    <div className="ctl-root">
      <div className="ctl-header">
        <img className="ctl-header-icon" src="/sprites/icons/trophy.png" alt="" width="34" height="34" />
        <div>
          <h3 className="ctl-header-title">Рейтинг по билетам</h3>
          <div className="ctl-header-sub">
            {chapter_name ?? 'Текущая глава'}{updatedLabel ? ` · обновлено ${updatedLabel}` : ''}
          </div>
        </div>
      </div>
      <div className="ctl-actions" aria-label="Изменения рейтинга">
        <button type="button" className="ctl-action" aria-expanded={showDropped} aria-controls="ctl-exits"
          onClick={() => { setShowDropped(v => !v); selectPeriod(0); setAllDropped(false); }}>
          <img src="/sprites/icons/trophy.png" alt="" width="24" height="24" />
          <span><strong>Кто вышел</strong><small>За последние сутки</small></span>
          <span className="ctl-action-badge" aria-label={`Выбыли: ${dropped.length}`}>{dropped.length}</span>
        </button>
        <a className="ctl-action" href="/codex/community/tickets-leaderboard#tl-archive-title">
          <img src="/sprites/icons/scroll.webp" alt="" width="24" height="24" />
          <span><strong>История рейтинга</strong><small>Снимки и сравнение дат</small></span>
        </a>
      </div>
      <section id="ctl-exits" className="ctl-exits" hidden={!showDropped} aria-labelledby="ctl-exits-title">
        <div className="ctl-exits-head">
          <div><h4 id="ctl-exits-title">Выбыли из топ‑500</h4><p>Место и билеты до выхода</p></div>
          <div className="ctl-exits-controls">
            <button type="button" className="ctl-exits-arrow" aria-label="Предыдущая дата" title="Предыдущая дата"
              disabled={dayOffset >= (days?.length ?? 0)} onClick={() => selectPeriod(dayOffset + 1)}>
              <span className="ctl-exits-chevron ctl-exits-chevron--prev" aria-hidden="true" />
            </button>
            <input type="date" aria-label="Выбрать день в архиве" disabled={!days?.length}
              min={days?.[days.length - 1]?.day} max={days?.[0]?.day}
              value={unavailableDay || days?.[dayOffset - 1]?.day || ''}
              onChange={(e) => {
                const day = e.currentTarget.value;
                if (!day) {
                  selectPeriod(0);
                  return;
                }
                const index = days?.findIndex((entry) => entry.day === day) ?? -1;
                if (index >= 0) selectPeriod(index + 1);
                else setUnavailableDay(day);
              }} />
            <button type="button" className="ctl-exits-arrow"
              aria-label={dayOffset === 1 ? 'За последние сутки' : 'Следующая дата'}
              title={dayOffset === 1 ? 'За последние сутки' : 'Следующая дата'}
              disabled={dayOffset === 0} onClick={() => selectPeriod(dayOffset - 1)}>
              <span className="ctl-exits-chevron" aria-hidden="true" />
            </button>
          </div>
        </div>
        {dayOffset === 0 && <p className="ctl-exits-day-label">За последние сутки</p>}
        {unavailableDay && <p className="ctl-changes-empty" role="status">За {formatDayLabel(unavailableDay)} в архиве нет данных. Показан выбранный период.</p>}
        {dayOffset > 0 && archive.status === 'loading' ? <p className="ctl-changes-empty">Загрузка дня…</p>
          : dayOffset > 0 && archive.status === 'error' ? <p className="ctl-changes-empty">Не удалось загрузить этот день.</p>
          : showDropped ? changesList(viewDropped) : null}
      </section>
      <div className="ctl-tools">
        <input type="search" className="ctl-search" aria-label="Поиск по нику или Farm ID"
          placeholder="Ник или Farm ID" value={query} onChange={(e) => {
            setQuery(e.target.value); setLimit(INITIAL_ROWS);
          }} />
        {winItems.length > 0 && <div className="ctl-win-filter">
          {winItem && <SflItemIcon name={winItem} size={19} src={winItem === 'Pet' ? '/sprites/icons/pet_nft_egg.png' : undefined} />}
          <select aria-label="Фильтр по выигранному предмету" value={winItem} onChange={(e) => {
            setWinItem(e.target.value); setLimit(INITIAL_ROWS);
          }}>
            <option value="">Все предметы аукционов</option>
            {winItems.map(([item, count]) => <option key={item} value={item}>{item} ({count})</option>)}
          </select>
        </div>}
        {farmsWithWins.length > 0 && <button type="button" className="ctl-wins-all"
          onClick={toggleAllWins} aria-pressed={allWinsOpen}>
          <img src="/sprites/tools/hammer.png" alt="" width="15" height="15" />
          {allWinsOpen ? 'Свернуть все выигрыши' : 'Раскрыть все выигрыши'}
        </button>}
      </div>
      {winItem && <p className="ctl-filter-result" role="status">Игроков с выигрышем: <strong>{matches.length}</strong>{term && winItemCounts.get(winItem) !== matches.length ? ` из ${winItemCounts.get(winItem)}` : ''}</p>}
      <div className="ctl-table" aria-label="Места игроков">
        <div className="ctl-row-head" aria-hidden="true">
          <span>Место</span><span>Игрок</span><span className="ctl-ascension-head" title="Уровень возвышения"><span className="ctl-ascension-full">Возвышение</span><span className="ctl-ascension-short">Возв.</span></span><span>Билеты</span><span>Выигрыши</span>
        </div>
        {visible.length === 0 && <p className="ctl-empty">{winItem ? 'В рейтинге нет игроков по выбранным условиям.' : 'В рейтинге нет игроков с таким ником или Farm ID.'}</p>}
        {visible.map((e) => {
          const open = openFarms.has(e.farm_id);
          const name = displayName(e.username, e.farm_id);
          return (
            <div key={e.farm_id} className={`ctl-player${e.rank <= 3 ? ' ctl-player--top' : ''}${open ? ' ctl-player--open' : ''}`}>
              <div className="ctl-row">
                <span className="ctl-rank" aria-label={`Место ${e.rank}`}>#{e.rank}</span>
                <span className="ctl-name" title={name}>{name}</span>
                <span className={`ctl-ascension${(e.ascension ?? 0) > 0 ? ' ctl-ascension--active' : ''}`}
                  aria-label={e.ascension == null ? 'Возвышение: нет данных' : `Возвышение: ${e.ascension}`}
                  title={e.ascension == null ? 'Нет данных о возвышении' : `${e.ascension === 0 ? 'Без возвышения' : `Возвышение ${e.ascension}`}${e.ascension_updated_at ? ` · снимок ${new Date(e.ascension_updated_at).toLocaleString('ru-RU', {day:'numeric', month:'short',hour:'2-digit',minute:'2-digit'})}` : ''}`}>
                  {e.ascension != null && e.ascension > 0 && <img src="/sprites/resources/ascension_crystal/ascension_shard.webp" alt="" width="15" height="15" />}
                  {e.ascension ?? '–'}
                </span>
                <span className="ctl-tickets" aria-label={`Билетов: ${e.tickets}`}>
                  {e.tickets.toLocaleString('ru-RU')} <img src="/sprites/icons/ticket.png" alt="" width="15" height="15" />
                </span>
                {e.wins.length ? <button type="button" className="ctl-wins-btn" aria-expanded={open}
                  aria-controls={`ctl-wins-${e.farm_id}`} aria-label={`Выигрыши игрока ${name}: ${e.wins.length}`}
                  onClick={() => toggleWins(e.farm_id)}>
                  <span>{e.wins.length}</span><span className="ctl-win-toggle" aria-hidden="true">{open ? '−' : '+'}</span>
                </button> : <span className="ctl-no-wins" aria-label="Нет записей о выигрышах">–</span>}
              </div>
              {e.wins.length > 0 && <div id={`ctl-wins-${e.farm_id}`} className="ctl-win-details" hidden={!open}>
                {open && <>
                  <p>Выигрыши на аукционах</p>
                  <ul>{e.wins.map((win, i) => <li key={i} className={winItem && win.item_name === winItem ? 'ctl-win-match' : undefined}>
                    <span className="ctl-win-name">
                      <SflItemIcon name={win.item_name} size={22} src={win.item_name === 'Pet' ? '/sprites/icons/pet_nft_egg.png' : undefined} />
                      <span>{win.item_name}</span>
                    </span>
                    <strong>{win.amount.toLocaleString('ru-RU', { maximumFractionDigits: 2 })} {WIN_CURRENCY[win.currency] ?? win.currency}</strong>
                  </li>)}</ul>
                </>}
              </div>}
            </div>
          );
        })}
      </div>
      {matches.length > limit && (
        <button type="button" className="ctl-expand" onClick={() => setLimit(v => v + INITIAL_ROWS)}>
          Показать ещё {Math.min(INITIAL_ROWS, matches.length - limit)}
        </button>
      )}

    </div>
  );
}
