import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import './RefPriceChart.css';

type Snapshot = { t: string; f: number | null; s: number | null };
const dateFormat = new Intl.DateTimeFormat('ru-RU', { day: '2-digit', month: '2-digit', timeZone: 'UTC' });
const shortTime = new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'UTC' });
const fullTime = new Intl.DateTimeFormat('ru-RU', {
  day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'UTC',
});
const fmt = (n: number) => n.toLocaleString('ru-RU', { maximumSignificantDigits: 7 });

function cutoffStep(span: number): number {
  const size = span / 4;
  const power = 10 ** Math.floor(Math.log10(size));
  return ([1, 2, 2.5, 5, 10].find(r => r * power >= size) ?? 10) * power;
}

function AveragePrice({ value }: { value?: number | null }) {
  if (value == null || !Number.isFinite(value) || value < 0) return null;
  return <div className="gc-price-chart-average">
    <span>Средняя за период</span><strong>{fmt(value)} FLOWER</strong>
    <small>По всем доступным точкам за период</small>
  </div>;
}

export default function RefPriceChart({ points, average }: { points: Snapshot[]; average?: number | null }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(520);
  const [cursor, setCursor] = useState<number | null>(null);
  useEffect(() => {
    const node = wrap.current;
    if (!node) return;
    const ro = new ResizeObserver(entries => {
      const w = Math.round(entries[0].contentRect.width);
      if (w > 0) setWidth(w);
    });
    ro.observe(node);
    return () => ro.disconnect();
  }, []);
  const series = useMemo(() => points.flatMap(point => {
    const price = point.f ?? point.s, time = Date.parse(point.t);
    return price != null && Number.isFinite(price) && price >= 0 && Number.isFinite(time)
      ? [{ price, time, sale: point.f == null }] : [];
  }).sort((a,b) => a.time - b.time), [points]);

  if (series.length === 0) return <p className="ph-chart-empty">Нет данных для графика за этот период.</p>;
  const first = series[0], last = series[series.length - 1];
  const avg = average != null && Number.isFinite(average) && average >= 0 ? average : null;
  if (series.length === 1 || first.time === last.time) return (
    <><AveragePrice value={avg} />
      <div className="gc-price-chart-single"><b>{fmt(last.price)} FLOWER</b><span>{fullTime.format(last.time)} UTC</span>
      <span>{last.sale ? 'Последняя продажа' : 'Мин. лот'} · за период есть одна точка.</span></div></>
  );

  const small = width < 380;
  const height = small ? 213 : 249;
  const [low, high] = series.reduce(([lo, hi], point) =>
    [Math.min(lo, point.price), Math.max(hi, point.price)], [Math.min(first.price, avg ?? first.price), Math.max(first.price, avg ?? first.price)]);
  const margin = Math.max((high - low) * 0.06, high * 0.003, 0.000000001);
  const step = cutoffStep(high - low + margin * 2);
  const bottomValue = Math.max(0, Math.floor((low - margin) / step) * step);
  const topValue = Math.ceil((high + margin) / step) * step;
  const ticks = Array.from({ length: Math.min(9, Math.round((topValue - bottomValue) / step) + 1) },
    (_, i) => bottomValue + i * step);
  const left = Math.max(49, ...ticks.map(tick => fmt(tick).length * 7 + 10));
  const top = 23, right = Math.max(left + 40, width - 9), bottom = height - 31;
  const x = (t: number) => left + (t - first.time) * (right - left) / (last.time - first.time);
  const y = (v: number) => bottom - (v - bottomValue) * (bottom - top) / (topValue - bottomValue);
  const line = series.map((p,i) => `${i === 0 ? 'M' : 'L'}${x(p.time).toFixed(2)},${y(p.price).toFixed(2)}`).join(' ');
  const area = `${line} L${right},${bottom} L${left},${bottom} Z`;
  const idx = Math.min(cursor ?? series.length - 1, series.length - 1);
  const active = series[idx];
  const useHours = dateFormat.format(first.time) === dateFormat.format(last.time);
  const dates = small ? [0, .5, 1] : [0, .25, .5, .75, 1];
  const currentLabel = `${fullTime.format(active.time)} UTC · ${fmt(active.price)} FLOWER · ${active.sale ? 'последняя продажа' : 'мин. лот'}`;
  function move(event: PointerEvent<SVGSVGElement>) {
    const bounds = event.currentTarget.getBoundingClientRect();
    const localX = (event.clientX - bounds.left) * width / bounds.width;
    const target = first.time + (Math.min(right, Math.max(left, localX)) - left) / (right - left) * (last.time - first.time);
    let lo = 0, hi = series.length - 1;
    while (lo < hi) {
      const mid = Math.floor((lo + hi) / 2);
      if (series[mid].time < target) lo = mid + 1; else hi = mid;
    }
    const nearest = lo > 0 && Math.abs(series[lo - 1].time - target) < Math.abs(series[lo].time - target) ? lo - 1 : lo;
    setCursor(nearest);
  }
  function keyboard(event: KeyboardEvent<HTMLDivElement>) {
    const position = ({
      Home: 0, End: series.length - 1,
      ArrowLeft: Math.max(0, idx - 1), ArrowDown: Math.max(0, idx - 1),
      ArrowRight: Math.min(series.length - 1, idx + 1), ArrowUp: Math.min(series.length - 1, idx + 1),
    } as Record<string, number>)[event.key];
    if (position === undefined) return;
    event.preventDefault();
    setCursor(position);
  }

  return (
    <div className="gc-price-chart" ref={wrap}>
      <AveragePrice value={avg} />
      <div className="gc-price-chart-readout">
        <time dateTime={new Date(active.time).toISOString()}>{fullTime.format(active.time)} UTC</time>
        <span><b>{fmt(active.price)} FLOWER</b><small>{active.sale ? 'Последняя продажа' : 'Мин. лот'}</small></span>
      </div>
      <div className="gc-price-chart-track" role="slider" aria-label="Точки графика цены" aria-valuemin={1}
        aria-valuemax={series.length} aria-valuenow={idx + 1} aria-valuetext={currentLabel} tabIndex={0} onKeyDown={keyboard}>
        <svg viewBox={`0 0 ${width} ${height}`} className="ph-chart-svg gc-price-chart-svg" aria-hidden="true"
          onPointerMove={event => { if (event.pointerType === 'mouse') move(event); }} onPointerDown={move}>
          <text x="0" y="12" className="gc-price-chart-unit">FLOWER</text>
          {ticks.map(v => (
            <g key={v}><line x1={left} x2={right} y1={y(v)} y2={y(v)} className="gc-price-chart-grid" />
              <text x={left - 7} y={y(v) + 4} textAnchor="end">{fmt(v)}</text></g>
          ))}
          {dates.map(ratio => {
            const t = first.time + ratio * (last.time - first.time), a = x(t);
            return <g key={ratio}>
              <line x1={a} x2={a} y1={top} y2={bottom} className="gc-price-chart-grid gc-price-chart-grid--day" />
              <text x={a} y={bottom + 19} textAnchor={ratio === 0 ? 'start' : ratio === 1 ? 'end' : 'middle'}>
                {useHours ? shortTime.format(t) : dateFormat.format(t)}
              </text>
            </g>;
          })}
          <path d={area} className="gc-price-chart-area" /><path d={line} className="gc-price-chart-line" />
          {avg !== null && <line x1={left} x2={right} y1={y(avg)} y2={y(avg)} className="gc-price-chart-mean-line" />}
          <line x1={x(active.time)} x2={x(active.time)} y1={top} y2={bottom} className="gc-price-chart-guide" />
          <circle cx={x(active.time)} cy={y(active.price)} r="4.25" className="gc-price-chart-dot" />
        </svg>
      </div>
      <p className="gc-price-chart-note">Нажмите на график, чтобы увидеть цену на дату. Время в UTC.</p>
    </div>
  );
}
