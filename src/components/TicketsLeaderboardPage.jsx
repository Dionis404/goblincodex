import { useEffect, useMemo, useRef, useState } from 'react';
import './TicketsLeaderboardPage.css';

const fmtNum = (n) => n.toLocaleString('ru-RU');

function formatSnapshotTime(iso) {
  return new Date(iso).toLocaleString('ru-RU', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'UTC',
  });
}

const PRESETS = [
  { key: 'now', label: 'Сейчас', hoursAgo: 0 },
  { key: '1d', label: '24 часа', hoursAgo: 24 },
  { key: '1w', label: '7 дней', hoursAgo: 24 * 7 },
  { key: '1m', label: '30 дней', hoursAgo: 24 * 30 },
];

const PAGE_SIZE = 25;
const CURRENCIES = { flower: 'FLOWER', gems: 'гемов', tickets: 'тикетов' };

function RankChange({ rank, prevRank }) {
  if (prevRank == null) return <span className="gc-lp-rank-badge gc-lp-rank-new">Вошёл в топ</span>;
  const delta = prevRank - rank;
  if (!delta) return <span className="gc-tl-unchanged">Без изменений</span>;
  return <span className={`gc-lp-rank-badge gc-lp-rank-${delta > 0 ? 'up' : 'down'}`} aria-label={`Место: ${delta > 0 ? 'выше' : 'ниже'} на ${Math.abs(delta)}`}>{delta > 0 ? '+' : '−'}{Math.abs(delta)}</span>;
}

const WEEKDAY_LABELS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
const MONTH_LABELS = [
  'Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь',
  'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь',
];

function pad2(n) {
  return String(n).padStart(2, '0');
}

// value: "YYYY-MM-DDTHH:mm" (то же представление, что отдавал datetime-local)
function DateTimePicker({ value, onChange, disabled }) {
  const rootRef = useRef(null);
  const triggerRef = useRef(null);
  const [open, setOpen] = useState(false);

  const selectedDate = value ? new Date(value) : null;
  const [draftDate, setDraftDate] = useState(null);
  const [viewYear, setViewYear] = useState(() => (selectedDate ?? new Date()).getFullYear());
  const [viewMonth, setViewMonth] = useState(() => (selectedDate ?? new Date()).getMonth());
  const [hour, setHour] = useState(() => pad2(selectedDate ? selectedDate.getHours() : 12));
  const [minute, setMinute] = useState(() => pad2(selectedDate ? selectedDate.getMinutes() : 0));

  useEffect(() => {
    function onClickOutside(e) {
      if (rootRef.current && !rootRef.current.contains(e.target)) setOpen(false);
    }
    if (open) document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, [open]);

  function openPicker() {
    if (disabled) return;
    const base = selectedDate ?? new Date();
    setDraftDate(selectedDate);
    setViewYear(base.getFullYear());
    setViewMonth(base.getMonth());
    setHour(pad2(selectedDate ? selectedDate.getHours() : 12));
    setMinute(pad2(selectedDate ? selectedDate.getMinutes() : 0));
    setOpen(true);
  }

  function commit() {
    if (!canApply) return;
    setOpen(false);
    triggerRef.current?.focus();
    onChange(draftValue);
  }

  function shiftMonth(delta) {
    let m = viewMonth + delta;
    let y = viewYear;
    if (m < 0) { m = 11; y -= 1; }
    if (m > 11) { m = 0; y += 1; }
    setViewMonth(m);
    setViewYear(y);
  }

  const firstOfMonth = new Date(viewYear, viewMonth, 1);
  // getDay(): 0=вс..6=сб -> сдвигаем на пн-старт недели
  const leadingBlanks = (firstOfMonth.getDay() + 6) % 7;
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const today = new Date();
  const draftValue = draftDate
    ? `${draftDate.getFullYear()}-${pad2(draftDate.getMonth() + 1)}-${pad2(draftDate.getDate())}T${hour}:${minute}`
    : '';
  const canApply = !disabled && draftValue !== '' && new Date(draftValue) <= today;

  const label = selectedDate
    ? `${pad2(selectedDate.getDate())}.${pad2(selectedDate.getMonth() + 1)}.${selectedDate.getFullYear()} ${pad2(selectedDate.getHours())}:${pad2(selectedDate.getMinutes())}`
    : 'Выбрать дату и время';

  return (
    <div className="gc-datepicker" ref={rootRef} onKeyDown={(e) => {
      if (open && e.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    }}>
      <button
        type="button"
        className={`gc-datepicker-trigger${value ? ' gc-datepicker-trigger--filled' : ''}`}
        ref={triggerRef}
        aria-expanded={open}
        onClick={() => open ? setOpen(false) : openPicker()}
        disabled={disabled}
      >
        <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <rect x="2" y="3" width="12" height="11" rx="2" stroke="currentColor" strokeWidth="1.4" />
          <path d="M2 6.5H14" stroke="currentColor" strokeWidth="1.4" />
          <path d="M5.5 1.5V4M10.5 1.5V4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
        {label}
      </button>

      {open && (
        <div className="gc-datepicker-pop gc-card">
          <div className="gc-datepicker-nav">
            <button type="button" className="gc-datepicker-nav-btn" onClick={() => shiftMonth(-1)} aria-label="Предыдущий месяц">‹</button>
            <span className="gc-datepicker-nav-label">{MONTH_LABELS[viewMonth]} {viewYear}</span>
            <button type="button" className="gc-datepicker-nav-btn" onClick={() => shiftMonth(1)} disabled={new Date(viewYear, viewMonth + 1, 1) > today} aria-label="Следующий месяц">›</button>
          </div>

          <div className="gc-datepicker-weekdays">
            {WEEKDAY_LABELS.map((d) => <span key={d}>{d}</span>)}
          </div>

          <div className="gc-datepicker-grid">
            {Array.from({ length: leadingBlanks }).map((_, i) => (
              <span key={`blank-${i}`} className="gc-datepicker-day gc-datepicker-day--blank" />
            ))}
            {Array.from({ length: daysInMonth }).map((_, i) => {
              const day = i + 1;
              const isSelected = draftDate?.getFullYear() === viewYear
                && draftDate.getMonth() === viewMonth
                && draftDate.getDate() === day;
              const isToday = today.getFullYear() === viewYear
                && today.getMonth() === viewMonth
                && today.getDate() === day;
              return (
                <button
                  type="button"
                  key={day}
                  className={`gc-datepicker-day${isSelected ? ' gc-datepicker-day--selected' : ''}${isToday && !isSelected ? ' gc-datepicker-day--today' : ''}`}
                  aria-pressed={isSelected}
                  disabled={new Date(viewYear, viewMonth, day) > today}
                  onClick={() => setDraftDate(new Date(viewYear, viewMonth, day))}
                >
                  {day}
                </button>
              );
            })}
          </div>

          <div className="gc-datepicker-time">
            <span className="gc-datepicker-time-label">Время</span>
            <input
              type="number"
              className="gc-datepicker-time-input"
              aria-label="Часы"
              min="0"
              max="23"
              value={hour}
              onChange={(e) => setHour(pad2(Math.max(0, Math.min(23, Number(e.target.value) || 0))))}
            />
            <span>:</span>
            <input
              type="number"
              className="gc-datepicker-time-input"
              aria-label="Минуты"
              min="0"
              max="59"
              value={minute}
              onChange={(e) => setMinute(pad2(Math.max(0, Math.min(59, Number(e.target.value) || 0))))}
            />
          </div>
          <button type="button" className="gc-btn-primary gc-datepicker-apply" disabled={!canApply} onClick={commit}>
            Применить
          </button>
        </div>
      )}
    </div>
  );
}

/** @param {{ initialSnapshot?: Awaited<ReturnType<typeof import('../lib/ticketsLeaderboard').loadTicketsLeaderboard>> }} props */
export default function TicketsLeaderboardPage({ initialSnapshot }) {
  const [current, setCurrent] = useState(initialSnapshot);
  const [past, setPast] = useState(null);
  const [compare, setCompare] = useState(false);
  const [activePreset, setActivePreset] = useState('now');
  const [customDate, setCustomDate] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(!initialSnapshot);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [selectedWins, setSelectedWins] = useState(null);
  const winDialog = useRef(null);
  const winOpener = useRef(null);
  const resultsHeading = useRef(null);

  useEffect(() => {
    if (selectedWins && !winDialog.current?.open) winDialog.current?.showModal();
  }, [selectedWins]);

  const compareLeaderboard = compare && past?.leaderboard.length && current?.leaderboard.length
    ? past.leaderboard
    : null;
  const snapshot = compareLeaderboard ? current : past ?? current;
  const leaderboard = snapshot?.leaderboard ?? [];
  const updated = snapshot?.updated_at ? formatSnapshotTime(snapshot.updated_at) : null;

  const prevEntryByFarmId = useMemo(() => {
    return new Map(compareLeaderboard?.map((entry) => [entry.farm_id, entry]));
  }, [compareLeaderboard]);

  const query = search.trim().toLowerCase();
  const filteredLeaderboard = leaderboard.filter((entry) => {
    const name = entry.game_username ?? `Ферма #${entry.farm_id}`;
    return name.toLowerCase().includes(query) || String(entry.farm_id).includes(query);
  });

  const pageCount = Math.max(1, Math.ceil(filteredLeaderboard.length / PAGE_SIZE));
  const visiblePage = Math.min(page, pageCount);
  const start = (visiblePage - 1) * PAGE_SIZE;
  const visibleEntries = filteredLeaderboard.slice(start, start + PAGE_SIZE);
  const pastTimestamp = past?.updated_at ? `${formatSnapshotTime(past.updated_at)} UTC` : null;

  function changePage(next) {
    setPage(next);
    resultsHeading.current?.focus({ preventScroll: true });
    resultsHeading.current?.scrollIntoView({ block: 'start' });
  }

  async function loadSnapshot(at, presetKey, date = '') {
    setLoading(true);
    setError(false);
    try {
      const target = at
        ? `/api/tickets-leaderboard.json?at=${encodeURIComponent(at.toISOString())}`
        : '/api/tickets-leaderboard.json';
      const res = await fetch(target);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (at) {
        setPast(data);
      } else {
        setCurrent(data);
        setPast(null);
      }
      setCompare(false);
      setPage(1);
      setActivePreset(presetKey);
      setCustomDate(date);
    } catch (e) {
      console.error('Tickets leaderboard fetch error:', e);
      setError(true);
    } finally {
      setLoading(false);
    }
  }

  function selectPreset(preset) {
    const at = preset.hoursAgo ? new Date(Date.now() - preset.hoursAgo * 3600_000) : null;
    return loadSnapshot(at, preset.key);
  }

  return (
    <div className="gc-tl">
      <section className="gc-card gc-tl-archive" aria-labelledby="tl-archive-title">
        <div className="gc-tl-archive-head">
          <h2 id="tl-archive-title">Снимки рейтинга</h2>
          {updated && <p className="gc-tl-note">{compareLeaderboard ? 'Текущий снимок' : 'Снимок'}: {updated} UTC</p>}
        </div>
        <div className="gc-tl-archive-controls">
          <div className="gc-tl-presets" data-sfl-glide="" role="group" aria-label="Период рейтинга">
            {PRESETS.map((preset) => (
              <button key={preset.key} type="button" aria-pressed={activePreset === preset.key}
                onClick={() => selectPreset(preset)} disabled={loading}>{preset.label}</button>
            ))}
          </div>
          <DateTimePicker value={customDate}
            onChange={(value) => loadSnapshot(new Date(value), null, value)} disabled={loading} />
        </div>
        <p className="gc-tl-note">Дата и время выбираются в твоём часовом поясе.</p>
        {past?.leaderboard.length > 0 && current?.leaderboard.length > 0 && (
          <label className="gc-tl-compare">
            <input type="checkbox" checked={compare} disabled={loading}
              onChange={(e) => { setCompare(e.target.checked); setPage(1); }} />
            Сравнить с текущим топом
          </label>
        )}
        {compareLeaderboard && pastTimestamp && <p className="gc-tl-note">Сравнение со снимком от {pastTimestamp}.</p>}
        {loading && <p className="gc-tl-note" role="status">Загрузка рейтинга…</p>}
        {error && <p className="gc-tl-note gc-tl-error" role="alert">Не удалось загрузить рейтинг. Можно повторить запрос.</p>}
        {snapshot?.winsUnavailable && <p className="gc-tl-note">Данные об аукционных выигрышах временно недоступны.</p>}
      </section>

      <section className="gc-card gc-tl-results" aria-labelledby="tl-results-heading" aria-busy={loading}>
        <div className="gc-tl-toolbar">
          <div>
            <h2 ref={resultsHeading} tabIndex={-1} id="tl-results-heading">{past && !compareLeaderboard ? 'Архивный рейтинг' : 'Рейтинг игроков'}</h2>
            <p className="gc-tl-note" role="status">{search.trim() ? `Найдено: ${fmtNum(filteredLeaderboard.length)}` : visibleEntries.length ? `${fmtNum(start + 1)}–${fmtNum(start + visibleEntries.length)} из ${fmtNum(leaderboard.length)}` : 'Пока нет записей'}</p>
          </div>
          <div className="gc-tickets-search gc-tl-search">
            <svg className="gc-tickets-search-icon" width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <circle cx="7" cy="7" r="5.25" stroke="currentColor" strokeWidth="1.5" />
              <path d="M11 11L14.5 14.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
            <input type="search" className="gc-tickets-search-input" placeholder="Имя или ID фермы"
              aria-label="Поиск игрока по имени или ID фермы"
              value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
          </div>
        </div>
        {visibleEntries.length ? (
          <table className={`gc-tl-table${compareLeaderboard ? ' gc-tl-table-compare' : ''}`}>
            <thead><tr>
              <th scope="col">Место</th><th scope="col">Игрок</th>
              <th scope="col" className="gc-tl-num">Тикеты</th>
              {compareLeaderboard && <><th className="gc-tl-previous" scope="col">Было</th><th className="gc-tl-previous gc-tl-num" scope="col">По месту</th></>}
            </tr></thead>
            <tbody>{visibleEntries.map((entry) => {
              const prevEntry = prevEntryByFarmId.get(entry.farm_id);
              const name = entry.game_username ?? `Ферма #${entry.farm_id}`;
              const wins = entry.wins ?? [];
              const uniqueWins = new Set(wins.map(w => w.item_name)).size;
              return <tr key={entry.farm_id}>
                <td><span className={`gc-tl-rank${entry.rank <= 3 ? ' gc-tl-rank-top' : ''}`}>#{entry.rank}</span></td>
                <td className="gc-tl-player">
                  <div className="gc-tl-player-name">{name}</div>
                  <div className="gc-tl-player-meta">
                    <span>Ферма {entry.farm_id}</span>
                    {uniqueWins > 0 && <button className="gc-tl-wins" type="button" aria-haspopup="dialog"
                      onClick={(event) => {
                        winOpener.current = event.currentTarget;
                        setSelectedWins({ name, wins });
                      }}><img src="/sprites/tools/hammer.png" alt="" width="15" height="15" />Выигрыши: {uniqueWins}</button>}
                  </div>
                  {compareLeaderboard && <div className="gc-tl-mobile-compare">
                    <span>{prevEntry ? `Было: #${prevEntry.rank} · ${fmtNum(prevEntry.tickets)}` : 'Не было в снимке'}</span>
                    <RankChange rank={entry.rank} prevRank={prevEntry?.rank} />
                  </div>}
                </td>
                <td className="gc-tl-num"><strong>{fmtNum(entry.tickets)}</strong></td>
                {compareLeaderboard && <><td className="gc-tl-previous">{prevEntry ? `#${prevEntry.rank} · ${fmtNum(prevEntry.tickets)}` : 'Не было в снимке'}</td>
                  <td className="gc-tl-previous gc-tl-num"><RankChange rank={entry.rank} prevRank={prevEntry?.rank} /></td></>}
              </tr>;
            })}</tbody>
          </table>
        ) : !loading && <p className="gc-tl-empty">{search.trim() && leaderboard.length ? 'Игроки не найдены.' : past ? 'За выбранную дату нет снимка.' : 'Нет данных рейтинга.'}</p>}

        {pageCount > 1 && <nav className="gc-tl-pagination" aria-label="Страницы рейтинга">
          <button type="button" className="gc-btn-secondary" disabled={visiblePage === 1} onClick={() => changePage(visiblePage - 1)}>Назад</button>
          <span>{visiblePage} из {pageCount}</span>
          <button type="button" className="gc-btn-secondary" disabled={visiblePage === pageCount} onClick={() => changePage(visiblePage + 1)}>Далее</button>
        </nav>}
      </section>
      <dialog ref={winDialog} className="gc-tl-dialog" aria-labelledby="tl-win-heading"
        onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}
        onClose={() => {
          setSelectedWins(null);
          winOpener.current?.focus({ preventScroll: true });
        }}>
        <div className="gc-tl-dialog-body">
          <form method="dialog"><button aria-label="Закрыть" autoFocus>×</button></form>
          <p>Аукционные выигрыши</p>
          <h2 id="tl-win-heading">{selectedWins?.name}</h2>
          {selectedWins && <ul>{selectedWins.wins.map((win, index) => <li key={index}>
            <strong>{win.item_name}</strong>
            <span>{fmtNum(win.amount)} {CURRENCIES[win.currency] ?? win.currency}</span>
          </li>)}</ul>}
        </div>
      </dialog>
    </div>
  );
}
