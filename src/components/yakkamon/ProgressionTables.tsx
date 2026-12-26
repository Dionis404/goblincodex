import { useState } from 'react';
import { formatFarmTime } from './farm-work';
import { type YkLang, useYkLang, yk } from './useYkLang';
import { LangToggle } from './ui';
import './progression.css';

type Label = { en: string; ru: string | null };

export interface ProgressionProps {
  xp: {
    maxLevel: number;
    perLevel: Record<string, number>;
    cumulative: Record<string, number>;
  };
  expansions: {
    level: number;
    plots: number;
    cost: Record<string, number>;
    durationMs: number;
    gym?: Label;
    unlocks: (Label & { count?: number })[];
  }[];
  resourceLabels: Record<string, Label>;
}

export default function ProgressionTables({ xp, expansions, resourceLabels }: ProgressionProps) {
  const lang = useYkLang();
  const ru = lang === 'ru';
  const [current, setCurrent] = useState(1);
  const [target, setTarget] = useState(2);
  const levels = Array.from({ length: xp.maxLevel }, (_, index) => index + 1);
  const needed = xp.cumulative[target] - xp.cumulative[current];
  const fmt = (value: number) => value.toLocaleString(lang);
  const resourceName = (id: string) => id === 'coin'
    ? (ru ? 'Монеты' : 'Coins')
    : yk(lang, resourceLabels[id]?.ru, resourceLabels[id]?.en ?? id);

  return (
    <div className="yk-prog">
      <nav className="yk-progression-nav" aria-label={ru ? 'На странице' : 'On this page'}>
        <a href="#player-level">{ru ? 'Уровень игрока' : 'Player level'}</a>
        <a href="#farm-expansions">{ru ? 'Расширения фермы' : 'Farm expansions'}</a>
        <LangToggle lang={lang} onPick={pickLang} />
      </nav>

      <section id="player-level" className="yk-progression-section" aria-labelledby="yk-player-level-title">
        <h2 className="yk-h3" id="yk-player-level-title">{ru ? 'Уровень игрока' : 'Player level'}</h2>
        <div className="yk-progression-xp">
          <label className="yk-field">
            <span>{ru ? 'Текущий уровень' : 'Current level'}</span>
            <select className="yk-select" value={current} onChange={(event) => {
              const level = Number(event.target.value);
              setCurrent(level);
              setTarget((previous) => Math.max(previous, level + 1));
            }}>
              {levels.slice(0, -1).map((level) => <option key={level} value={level}>{level}</option>)}
            </select>
          </label>
          <label className="yk-field">
            <span>{ru ? 'Желаемый уровень' : 'Target level'}</span>
            <select className="yk-select" value={target} onChange={(event) => setTarget(Number(event.target.value))}>
              {levels.slice(current).map((level) => <option key={level} value={level}>{level}</option>)}
            </select>
          </label>
          <output className="yk-target-out">
            <b>{fmt(needed)}</b> {ru ? 'опыта между уровнями' : 'XP between levels'}
          </output>
        </div>
        <div className="yk-tablewrap">
          <table className="yk-table">
            <thead>
              <tr>
                <th scope="col">{ru ? 'Уровень' : 'Level'}</th>
                <th scope="col">{ru ? 'Опыт с предыдущего уровня' : 'XP from previous level'}</th>
                <th scope="col">{ru ? 'Всего опыта' : 'Total XP'}</th>
              </tr>
            </thead>
            <tbody>
              {levels.map((level) => (
                <tr key={level} className={level === target ? 'is-target' : ''}>
                  <td><b>{level}</b></td>
                  <td>{level === 1 ? '—' : fmt(xp.perLevel[level])}</td>
                  <td>{fmt(xp.cumulative[level])}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section id="farm-expansions" className="yk-progression-section" aria-labelledby="yk-farm-expansions-title">
        <h2 className="yk-h3" id="yk-farm-expansions-title">{ru ? 'Расширения фермы' : 'Farm expansions'}</h2>
        <p className="yk-progression-note">{ru
          ? 'Указаны только новые объекты и механики каждого уровня, без повторного подсчёта уже открытых. Места для грядок требуют строительства; платные зоны сафари приобретаются отдельно.'
          : 'Only newly available objects and mechanics are listed. Crop plot sites require construction; paid safari areas are purchased separately.'}</p>
        <div className="yk-tablewrap">
          <table className="yk-table">
            <thead>
              <tr>
                <th scope="col">{ru ? 'Уровень фермы' : 'Farm level'}</th>
                <th scope="col">{ru ? 'Участки' : 'Plots'}</th>
                <th scope="col">{ru ? 'Что открывается' : 'Unlocks'}</th>
                <th scope="col">{ru ? 'Стоимость' : 'Cost'}</th>
                <th scope="col">{ru ? 'Время' : 'Time'}</th>
                <th scope="col">{ru ? 'Условие' : 'Requirement'}</th>
              </tr>
            </thead>
            <tbody>
              {expansions.map(({ level, plots, cost, durationMs, gym, unlocks }) => (
                <tr key={level}>
                  <td><b>{level}</b></td>
                  <td>{level === 1 ? plots : `+${plots}`}</td>
                  <td className="yk-expansion-unlocks">
                    {unlocks.length ? <ul>{unlocks.map((item) => (
                      <li key={item.en}>{yk(lang, item.ru, item.en)}{item.count !== undefined && <b> ×{fmt(item.count)}</b>}</li>
                    ))}</ul> : '—'}
                  </td>
                  <td>{Object.entries(cost).map(([id, amount]) => (
                    <span key={id} className="yk-res-pill">{resourceName(id)} ×{fmt(amount)}</span>
                  ))}{Object.keys(cost).length === 0 && (ru ? 'Бесплатно' : 'Free')}</td>
                  <td>{level === 1 ? '—' : durationMs ? formatFarmTime(durationMs, lang) : (ru ? 'Мгновенно' : 'Instant')}</td>
                  <td>{gym ? (ru ? `Победа в зале «${yk(lang, gym.ru, gym.en)}»` : `Defeat ${gym.en}`)
                    : level === 1 ? (ru ? 'Старт' : 'Start') : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function pickLang(lang: YkLang) {
  window.localStorage.setItem('gc-yk-lang', lang);
  window.dispatchEvent(new CustomEvent('gc:yk-lang-change', { detail: lang }));
}
