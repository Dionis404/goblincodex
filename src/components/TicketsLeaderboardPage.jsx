import { useEffect, useMemo, useRef, useState } from 'react';
import AuctionWinBadges from './AuctionWinBadges';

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
  { key: '1d', label: '1 день назад', hoursAgo: 24 },
  { key: '1w', label: '1 неделя назад', hoursAgo: 24 * 7 },
  { key: '1m', label: '1 месяц назад', hoursAgo: 24 * 30 },
];

function RankChange({ rank, prevRank }) {
  if (prevRank == null) {
    return <span className="gc-lp-rank-badge gc-lp-rank-new">Новичок</span>;
  }
  const delta = prevRank - rank;
  if (delta > 0) {
    return <span className="gc-lp-rank-badge gc-lp-rank-up">▲ {delta}</span>;
  }
  if (delta < 0) {
    return <span className="gc-lp-rank-badge gc-lp-rank-down">▼ {Math.abs(delta)}</span>;
  }
  return <span className="gc-lp-rank-badge gc-lp-rank-same">—</span>;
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
  const [open, setOpen] = useState(false);

  const selectedDate = value ? new Date(value) : null;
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
    setViewYear(base.getFullYear());
    setViewMonth(base.getMonth());
    setHour(pad2(selectedDate ? selectedDate.getHours() : 12));
    setMinute(pad2(selectedDate ? selectedDate.getMinutes() : 0));
    setOpen(true);
  }

  function commit(day) {
    const iso = `${viewYear}-${pad2(viewMonth + 1)}-${pad2(day)}T${hour}:${minute}`;
    onChange(iso);
    setOpen(false);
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

  const label = selectedDate
    ? `${pad2(selectedDate.getDate())}.${pad2(selectedDate.getMonth() + 1)}.${selectedDate.getFullYear()} ${pad2(selectedDate.getHours())}:${pad2(selectedDate.getMinutes())}`
    : 'Выбрать дату и время';

  return (
    <div className="gc-datepicker" ref={rootRef}>
      <button
        type="button"
        className={`gc-datepicker-trigger${value ? ' gc-datepicker-trigger--filled' : ''}`}
        onClick={openPicker}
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
              const isSelected = selectedDate
                && selectedDate.getFullYear() === viewYear
                && selectedDate.getMonth() === viewMonth
                && selectedDate.getDate() === day;
              const isToday = today.getFullYear() === viewYear
                && today.getMonth() === viewMonth
                && today.getDate() === day;
              return (
                <button
                  type="button"
                  key={day}
                  className={`gc-datepicker-day${isSelected ? ' gc-datepicker-day--selected' : ''}${isToday && !isSelected ? ' gc-datepicker-day--today' : ''}`}
                  disabled={new Date(viewYear, viewMonth, day, Number(hour), Number(minute)) > today}
                  onClick={() => commit(day)}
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
              min="0"
              max="23"
              value={hour}
              onChange={(e) => setHour(pad2(Math.max(0, Math.min(23, Number(e.target.value) || 0))))}
            />
            <span>:</span>
            <input
              type="number"
              className="gc-datepicker-time-input"
              min="0"
              max="59"
              value={minute}
              onChange={(e) => setMinute(pad2(Math.max(0, Math.min(59, Number(e.target.value) || 0))))}
            />
          </div>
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
    <>
      <div className="gc-lp-meta gc-card">
        <div className="gc-lp-meta-stat">
          <div className="gc-lp-meta-val">{leaderboard.length}</div>
          <div className="gc-lp-meta-label">Игроков</div>
        </div>
        {leaderboard[0] && (
          <div className="gc-lp-meta-stat">
            <div className="gc-lp-meta-val">{fmtNum(leaderboard[0].tickets)}</div>
            <div className="gc-lp-meta-label">Тикетов у #1</div>
          </div>
        )}
        {updated && (
          <div className="gc-lp-meta-stat">
            <div className="gc-lp-meta-val">{updated}</div>
            <div className="gc-lp-meta-label">Снимок от (UTC)</div>
          </div>
        )}
      </div>

      <div className="gc-tickets-history gc-card">
        <div className="gc-tickets-history-label">Дата лидерборда</div>
        <div className="gc-tickets-history-presets">
          {PRESETS.map((preset) => (
            <button
              type="button"
              key={preset.key}
              aria-pressed={activePreset === preset.key}
              className={`gc-btn-secondary gc-tickets-preset-btn${activePreset === preset.key ? ' gc-tickets-preset-active' : ''}`}
              onClick={() => selectPreset(preset)}
              disabled={loading}
            >
              {preset.label}
            </button>
          ))}
          <DateTimePicker
            value={customDate}
            onChange={(value) => loadSnapshot(new Date(value), null, value)}
            disabled={loading}
          />
          <span className="gc-tickets-tz-hint">Выбор по местному времени</span>
        </div>
        {past?.leaderboard.length > 0 && current?.leaderboard.length > 0 && (
          <label className="gc-tickets-compare-toggle">
            <input type="checkbox" checked={compare} disabled={loading} onChange={(e) => setCompare(e.target.checked)} />
            Сравнить с текущим топом
          </label>
        )}
        {compareLeaderboard && past.updated_at && (
          <div className="gc-tickets-history-hint">
            Столбец «Было» показывает место и тикеты по снимку от {formatSnapshotTime(past.updated_at)} UTC.
          </div>
        )}
      </div>

      {error && (
        <div className="gc-community-error gc-card">
          ⚠️ Не удалось загрузить лидерборд. Попробуйте позже.
        </div>
      )}

      {snapshot?.winsUnavailable && (
        <div className="gc-community-error gc-card">Данные о выигранных предметах временно недоступны.</div>
      )}
      {loading && <p className="gc-tickets-history-hint" role="status">Загрузка лидерборда…</p>}

      <div className="gc-tickets-search">
        <svg className="gc-tickets-search-icon" width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <circle cx="7" cy="7" r="5.25" stroke="currentColor" strokeWidth="1.5" />
          <path d="M11 11L14.5 14.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
        <input
          type="text"
          className="gc-tickets-search-input"
          placeholder="Имя игрока или ID фермы…"
          aria-label="Поиск игрока по имени или ID фермы"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        {search && (
          <button
            type="button"
            className="gc-tickets-search-clear"
            onClick={() => setSearch('')}
            aria-label="Очистить поиск"
          >
            ✕
          </button>
        )}
      </div>

      <div className="gc-lp-table gc-card" aria-busy={loading} style={loading ? { opacity: 0.5 } : undefined}>
        <div className={`gc-lp-row gc-lp-row-head gc-tickets-row${compareLeaderboard ? ' gc-tickets-row--compare' : ''}`}>
          <span className="gc-lp-col-rank">#</span>
          <span className="gc-lp-col-owner">Игрок</span>
          <span className="gc-lp-col-value">Тикеты</span>
          {compareLeaderboard && <span className="gc-lp-col-was">Было</span>}
          {compareLeaderboard && <span className="gc-lp-col-change">Изменение</span>}
        </div>
        {!loading && snapshot && filteredLeaderboard.length === 0 && (
          <div className="gc-tickets-no-results">
            {leaderboard.length > 0 ? 'Игроки не найдены' : past ? 'За выбранную дату нет снимка.' : 'Лидерборд пока пуст.'}
          </div>
        )}
        {filteredLeaderboard.map((entry) => {
          const prevEntry = prevEntryByFarmId.get(entry.farm_id);
          const name = entry.game_username ?? `Ферма #${entry.farm_id}`;
          return (
            <div className={`gc-lp-row gc-tickets-row${compareLeaderboard ? ' gc-tickets-row--compare' : ''}`} key={entry.farm_id}>
              <span className="gc-lp-col-rank">{entry.rank}</span>
              <div className="gc-lp-col-owner">
                <span className="gc-tickets-owner-name" title={name}>{name}</span>
                <AuctionWinBadges wins={entry.wins ?? []} />
              </div>
              <span className="gc-lp-col-value">{fmtNum(entry.tickets)}</span>
              {compareLeaderboard && (
                <span className="gc-lp-col-was">
                  {prevEntry ? `#${prevEntry.rank} • ${fmtNum(prevEntry.tickets)}` : '—'}
                </span>
              )}
              {compareLeaderboard && (
                <span className="gc-lp-col-change">
                  <RankChange rank={entry.rank} prevRank={prevEntry?.rank} />
                </span>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}
