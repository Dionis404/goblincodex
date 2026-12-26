import { useEffect, useState } from 'react';
import { formatFarmTime } from './farm-work';
import { type YkLang, useYkLang, yk } from './useYkLang';
import { LangToggle } from './ui';
import { YkIcon, type YkIconName } from './icons';
import './progression.css';

type Label = { en: string; ru: string | null };
type Mode = 'farm' | 'trainer';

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

const STAGES = [
  { start: 1, end: 6, ru: 'Первые ресурсы', en: 'First resources', art: 'wood' },
  { start: 7, end: 12, ru: 'Новые возможности', en: 'New possibilities', art: 'water' },
  { start: 13, end: 17, ru: 'Глина и сафари', en: 'Clay and safari', art: 'clay' },
  { start: 18, end: 22, ru: 'Большая ферма', en: 'A growing farm', art: 'crystalcrop' },
];
const RESOURCE_ART = new Set(['wood', 'berry', 'stone', 'lumber', 'ore', 'grass', 'psycrop', 'firefruit', 'water', 'clay', 'chargrass', 'clayBrick', 'crystalcrop']);
const UNLOCK_ART: Record<string, { resource?: string; icon?: YkIconName; species?: string }> = {
  Tree: { resource: 'wood' },
  'Stone node': { resource: 'stone' },
  'Berry bush': { resource: 'berry' },
  'Water source': { resource: 'water' },
  'Clay deposit': { resource: 'clay' },
  'Ready-to-use crop plot': { resource: 'grass' },
  'Crop plot construction site': { icon: 'farm' },
  'Crystal bait unlocked': { resource: 'crystalcrop' },
  Workshop: { resource: 'lumber' },
  'Potion workshop': { icon: 'skills' },
  'Day/night cycle starts': { icon: 'clock' },
  'Reward boxes (after collecting trainer rewards)': { icon: 'star' },
  'Safari entrance': { icon: 'hunting' },
  'Meadow safari area (free)': { icon: 'hunting' },
  'Swamp safari area available for 500 coins': { icon: 'hunting' },
  'Cavern safari area available for 1,000 coins': { icon: 'hunting' },
  'Arok may visit the farm': { species: 'arok' },
  House: { icon: 'farm' },
  Bed: { icon: 'clock' },
  'Cooking pot': { icon: 'farm' },
};
const trainerSlots = (level: number) => 3 + Math.floor(level / 2);
const contracts = (level: number) => [1, 2, 3, 5, 10].filter(x => x <= level).length;
const vipContracts = (level: number) => [1, 5, 15, 20, 25].filter(x => x <= level).length;
const stageFor = (level: number) => Math.max(0, STAGES.findIndex(s => level >= s.start && level <= s.end));
const modeFor = (hash: string): Mode => hash === '#player-level' ? 'trainer' : 'farm';
const plotWord = (count: number) => count === 1 ? 'участок' : count >= 2 && count <= 4 ? 'участка' : 'участков';

function ResourceIcon({ resource }: { resource: string }) {
  return resource !== 'coin' && RESOURCE_ART.has(resource)
    ? <img src={`/sprites/yakkamon/resources/${resource}.webp`} alt="" width="24" height="24" loading="lazy" />
    : <YkIcon name={resource === 'coin' ? 'coin' : 'farm'} size={22} />;
}

function UnlockIcon({ item }: { item: Label }) {
  const art = UNLOCK_ART[item.en];
  if (art?.resource) return <ResourceIcon resource={art.resource} />;
  if (art?.species) return <img src={`/sprites/yakkamon/species/${art.species}.webp`} alt="" width="26" height="26" loading="lazy" />;
  return <YkIcon name={art?.icon ?? 'farm'} size={20} />;
}

export default function ProgressionTables({ xp, expansions, resourceLabels }: ProgressionProps) {
  const lang = useYkLang();
  const ru = lang === 'ru';
  const [mode, setMode] = useState<Mode>('farm');
  const [current, setCurrent] = useState(1);
  const [target, setTarget] = useState(2);
  const [farmCurrent, setFarmCurrent] = useState(1);
  const [farmTarget, setFarmTarget] = useState(6);
  const [stage, setStage] = useState(0);
  const levels = Array.from({ length: xp.maxLevel }, (_, index) => index + 1);
  const farmMax = Math.max(...expansions.map(e => e.level));
  const farmLevels = expansions.map(e => e.level);
  const needed = xp.cumulative[target] - xp.cumulative[current];
  const fmt = (value: number) => value.toLocaleString(lang);
  const resourceName = (id: string) => id === 'coin'
    ? (ru ? 'Монеты' : 'Coins')
    : yk(lang, resourceLabels[id]?.ru, resourceLabels[id]?.en ?? id);
  const text = (value: Label) => yk(lang, value.ru, value.en);
  const farmPlan = expansions.filter(e => e.level > farmCurrent && e.level <= farmTarget);
  const next = expansions.find(e => e.level === farmCurrent + 1);
  const totalCost = Object.entries(farmPlan.reduce<Record<string, number>>((acc, e) => {
    for (const [id, amount] of Object.entries(e.cost)) acc[id] = (acc[id] ?? 0) + amount;
    return acc;
  }, {}));
  const totalTime = farmPlan.reduce((sum, e) => sum + e.durationMs, 0);
  const totalPlots = farmPlan.reduce((sum, e) => sum + e.plots, 0);
  const requiredGyms = farmPlan.filter(e => e.gym);
  const farmPlots = expansions.filter(e => e.level <= farmCurrent).reduce((sum, e) => sum + e.plots, 0);
  const nextTrainer = levels.find(level => level > current && (
    trainerSlots(level) > trainerSlots(current) ||
    contracts(level) > contracts(current) ||
    vipContracts(level) > vipContracts(current)
  ));
  const levelChanges = (level: number) => {
    const prev = level - 1;
    return [
      ...(trainerSlots(level) > trainerSlots(prev) ? [{ icon: 'farm' as const, label: ru ? '+1 место на ферме' : '+1 farm slot' }] : []),
      ...(contracts(level) > (prev ? contracts(prev) : 0) ? [{ icon: 'contracts' as const, label: ru ? '+1 обычный контракт' : '+1 regular contract' }] : []),
      ...(vipContracts(level) > (prev ? vipContracts(prev) : 0) ? [{ icon: 'star' as const, label: ru ? '+1 VIP-контракт' : '+1 VIP contract' }] : []),
    ];
  };

  useEffect(() => {
    const sync = () => setMode(modeFor(window.location.hash));
    sync();
    window.addEventListener('hashchange', sync);
    return () => window.removeEventListener('hashchange', sync);
  }, []);

  const pickMode = (nextMode: Mode) => {
    setMode(nextMode);
    window.history.replaceState(null, '', nextMode === 'trainer' ? '#player-level' : '#farm-expansions');
  };

  const levelField = (label: string, value: number, options: number[], onChange: (level: number) => void) => (
    <label className="yk-field">
      <span>{label}</span>
      <select className="yk-select" value={value} onChange={event => onChange(Number(event.target.value))}>
        {options.map(level => <option key={level} value={level}>{level}</option>)}
      </select>
    </label>
  );
  const costs = (entries: [string, number][]) => entries.length
    ? <div className="yk-road-resources">{entries.map(([id, amount]) => (
      <span className="yk-road-resource" key={id}><ResourceIcon resource={id} /><span>{resourceName(id)}</span><b>×{fmt(amount)}</b></span>
    ))}</div>
    : <span className="yk-road-free">{ru ? 'Бесплатно' : 'Free'}</span>;

  return (
    <div className="yk-prog yk-roadmap">
      <div className="yk-road-choice" role="group" aria-label={ru ? 'Раздел прогрессии' : 'Progression section'}>
        <button type="button" className="yk-road-mode" aria-pressed={mode === 'farm'} onClick={() => pickMode('farm')}>
          <span className="yk-road-mode-art"><ResourceIcon resource="wood" /><ResourceIcon resource="grass" /></span>
          <span><b>{ru ? 'Ферма' : 'Farm'}</b><small>{ru ? 'Земля, постройки и ресурсы' : 'Land, buildings and resources'}</small></span>
          <strong>{farmMax} {ru ? 'уровня' : 'levels'}</strong>
        </button>
        <button type="button" className="yk-road-mode" aria-pressed={mode === 'trainer'} onClick={() => pickMode('trainer')}>
          <span className="yk-road-mode-art"><YkIcon name="star" size={29} /></span>
          <span><b>{ru ? 'Тренер' : 'Trainer'}</b><small>{ru ? 'Опыт, места и контракты' : 'XP, slots and contracts'}</small></span>
          <strong>{xp.maxLevel} {ru ? 'уровней' : 'levels'}</strong>
        </button>
        <div className="yk-road-lang"><LangToggle lang={lang} onPick={pickLang} /></div>
      </div>

      <section id="farm-expansions" className="yk-progression-section" hidden={mode !== 'farm'} aria-labelledby="yk-farm-expansions-title">
        <div className="yk-road-panel">
          <div className="yk-road-panel-head"><div className="yk-tool-form-title"><span className="yk-tool-step"><YkIcon name="farm" size={20} /></span><div><h2 id="yk-farm-expansions-title">{ru ? 'План расширения фермы' : 'Farm expansion plan'}</h2><small>{ru ? 'Выбери свой уровень и ближайшую цель' : 'Choose your level and next goal'}</small></div></div>
          <a className="yk-nav-link" href="/yakkamon/zaly"><YkIcon name="battle" size={16} />{ru ? 'Залы и противники' : 'Gyms and opponents'}</a></div>

          <div className="yk-road-controls">
            {levelField(ru ? 'Текущий уровень фермы' : 'Current farm level', farmCurrent, farmLevels, level => {
              setFarmCurrent(level);
              setFarmTarget(prev => Math.max(prev, Math.min(farmMax, level + 1)));
              setStage(stageFor(Math.min(farmMax, level + 1)));
            })}
            {levelField(ru ? 'Целевой уровень фермы' : 'Target farm level', farmTarget, farmLevels.filter(l => l >= farmCurrent), level => {
              setFarmTarget(level);
              setStage(stageFor(level));
            })}
            <div className="yk-road-progress" aria-label={ru ? 'Прогресс уровней фермы' : 'Farm level progress'}>
              <div><small>{ru ? 'Открыто уровней' : 'Levels reached'}</small><b>{farmCurrent} / {farmMax}</b></div>
              <progress max={farmMax} value={farmCurrent}>{farmCurrent} / {farmMax}</progress>
            </div>
          </div>
          <div className="yk-road-metrics">
            <div><span>{ru ? 'Участков сейчас' : 'Plots now'}</span><b>{fmt(farmPlots)}</b></div>
            <div><span>{ru ? 'Новые участки' : 'New plots'}</span><b>+{fmt(totalPlots)}</b></div>
            <div><span>{ru ? 'Время расширений' : 'Expansion time'}</span><b>{totalTime ? formatFarmTime(totalTime, lang) : (ru ? '0 с' : '0s')}</b></div>
            <div><span>{ru ? 'Залов на пути' : 'Gyms on route'}</span><b>{requiredGyms.length}</b></div>
          </div>
          <div className="yk-road-cost"><h3>{ru ? 'Подготовь ресурсы до цели' : 'Gather resources for this goal'}</h3>
            {farmPlan.length ? costs(totalCost) : <p>{ru ? 'Ты уже на выбранном уровне.' : 'You already reached the selected level.'}</p>}
            {requiredGyms.length > 0 && <div className="yk-road-gym"><YkIcon name="battle" size={19} /><span>{ru ? 'Победы в залах: ' : 'Gyms to defeat: '}{requiredGyms.map(e => text(e.gym!)).join(', ')}</span></div>}
            {farmPlan.length > 0 && <small>{ru ? 'Сумма затрат только на расширения. Время боёв, постройки и отдельные покупки зон сафари не учтены.' : 'Expansion costs only. Battle time, construction and separate safari purchases are excluded.'}</small>}
          </div>
        </div>

        {next && <aside className="yk-road-next">
          <span className="yk-road-level">{next.level}</span>
          <div><small>{ru ? 'Следующее расширение' : 'Next expansion'}</small><b>{next.unlocks.map(item => text(item)).join(' · ') || (ru ? 'Новый участок' : 'New plot')}</b></div>
          <a className="yk-tool-primary" href="#farm-roadmap" onClick={() => setStage(stageFor(next.level))}>{ru ? 'Показать этап' : 'Show stage'}</a>
        </aside>}

        <div className="yk-road-heading" id="farm-roadmap"><h2>{ru ? 'Карта расширений' : 'Expansion roadmap'}</h2><small>{ru ? 'Все этапы от старта до максимума' : 'Every stage from start to maximum'}</small></div>
        <div className="yk-road-stages" role="group" aria-label={ru ? 'Этапы фермы' : 'Farm stages'}>
          {STAGES.map((s, i) => <button key={s.start} type="button" aria-pressed={stage === i} onClick={() => setStage(i)}>
            <ResourceIcon resource={s.art} /><span><b>{ru ? s.ru : s.en}</b><small>{ru ? 'Ур.' : 'Lv.'} {s.start}–{s.end}</small></span>
          </button>)}
        </div>
        <div className="yk-road-expansions">
          {expansions.filter(e => e.level >= STAGES[stage].start && e.level <= STAGES[stage].end).map(({ level, plots, cost, durationMs, gym, unlocks }) => (
            <article key={level} className={`yk-road-card${level === farmCurrent ? ' is-current' : ''}${level === farmCurrent + 1 ? ' is-next' : ''}`}>
              <header><span className="yk-road-level">{level}</span><div><b>{ru ? 'Уровень фермы' : 'Farm level'} {level}</b><small>{level === 1 ? (ru ? `${plots} ${plotWord(plots)} при старте` : `${plots} starting plots`) : (ru ? `+${plots} ${plotWord(plots)}` : `+${plots} plots`)}</small></div><span className="yk-road-status">{level === farmCurrent ? (ru ? 'Твой уровень' : 'Current') : level < farmCurrent ? (ru ? 'Открыто' : 'Reached') : level === farmCurrent + 1 ? (ru ? 'Следующий' : 'Next') : ''}</span></header>
              <h3>{ru ? 'Что открывается' : 'What unlocks'}</h3>
              <ul className="yk-road-unlocks">{unlocks.map(item => (
                <li key={item.en}><span className="yk-road-unlock-icon"><UnlockIcon item={item} /></span><span>{text(item)}</span>{item.count !== undefined && <b>×{fmt(item.count)}</b>}</li>
              ))}</ul>
              <div className="yk-road-card-cost"><h3>{ru ? 'Стоимость' : 'Cost'}</h3>{costs(Object.entries(cost))}</div>
              <footer>{gym
                ? <a href="/yakkamon/zaly" className="yk-road-gym"><YkIcon name="battle" size={17} />{ru ? `Победа в зале «${text(gym)}»` : `Defeat ${gym.en}`}</a>
                : <span><YkIcon name="clock" size={17} />{level === 1 ? (ru ? 'Старт' : 'Start') : durationMs ? formatFarmTime(durationMs, lang) : (ru ? 'Мгновенно' : 'Instant')}</span>}
                {gym && <span>{ru ? 'Мгновенно' : 'Instant'}</span>}
              </footer>
            </article>
          ))}
        </div>
        <p className="yk-road-note">{ru ? 'Указаны только новые объекты каждого уровня. Грядки на новых местах нужно построить, а платные зоны сафари приобретаются отдельно.' : 'Only new objects are shown. Crop plots on new sites require construction; paid safari areas are purchased separately.'}</p>
      </section>

      <section id="player-level" className="yk-progression-section" hidden={mode !== 'trainer'} aria-labelledby="yk-player-level-title">
        <div className="yk-road-panel">
          <div className="yk-road-panel-head"><div className="yk-tool-form-title"><span className="yk-tool-step"><YkIcon name="star" size={20} /></span><div><h2 id="yk-player-level-title">{ru ? 'Уровень тренера' : 'Trainer level'}</h2><small>{ru ? 'Сколько опыта нужно и что он даёт' : 'XP required and what it unlocks'}</small></div></div></div>
          <div className="yk-road-controls">
            {levelField(ru ? 'Текущий уровень' : 'Current level', current, levels, level => {
              setCurrent(level);
              setTarget(prev => Math.max(prev, Math.min(xp.maxLevel, level + 1)));
            })}
            {levelField(ru ? 'Желаемый уровень' : 'Target level', target, levels.filter(level => level >= current), setTarget)}
            <div className="yk-road-progress"><div><small>{ru ? 'Уровень тренера' : 'Trainer level'}</small><b>{current} / {xp.maxLevel}</b></div><progress max={xp.maxLevel} value={current}>{current} / {xp.maxLevel}</progress></div>
          </div>
          <div className="yk-road-trainer-summary">
            <output className="yk-road-xp"><span>{ru ? `Опыт с уровня ${current} до ${target}` : `XP from level ${current} to ${target}`}</span><b>{fmt(needed)} XP</b><small>{ru ? 'Между уровнями без учёта уже набранного опыта' : 'Between levels, before existing progress'}</small></output>
            <div className="yk-road-trainer-rewards">
              {[
                { icon: 'farm' as const, name: ru ? 'Места на ферме' : 'Farm slots', a: trainerSlots(current), b: trainerSlots(target) },
                { icon: 'contracts' as const, name: ru ? 'Обычные контракты' : 'Regular contracts', a: contracts(current), b: contracts(target) },
                { icon: 'star' as const, name: ru ? 'VIP-контракты' : 'VIP contracts', a: vipContracts(current), b: vipContracts(target) },
              ].map(({ icon, name, a, b }) => <div key={icon}><YkIcon name={icon} size={22} /><span>{name}<small>{ru ? 'Сейчас' : 'Now'} {a}</small></span><b>{b}{b > a && <small>+{b - a}</small>}</b></div>)}
            </div>
          </div>
          <small className="yk-road-note">{ru ? 'VIP-слоты работают только при активном VIP. Смена дня и ночи открывается на 12-м уровне фермы, не тренера.' : 'VIP slots require active VIP. Day/night unlocks at farm level 12, not trainer level.'}</small>
        </div>
        {nextTrainer && <aside className="yk-road-next">
          <span className="yk-road-level">{nextTrainer}</span>
          <div><small>{ru ? 'Ближайшая разблокировка' : 'Next unlock'}</small><b>{levelChanges(nextTrainer).map(x => x.label).join(' · ')}</b></div>
          <button className="yk-tool-primary" type="button" onClick={() => setTarget(nextTrainer)}>{ru ? 'Выбрать целью' : 'Set as goal'}</button>
        </aside>}
        <div className="yk-road-heading"><h2>{ru ? 'Путь тренера' : 'Trainer roadmap'}</h2><small>{ru ? 'Уровни и новые возможности' : 'Levels and new possibilities'}</small></div>
        <div className="yk-road-trainer-grid">
          {levels.filter(level => level === 1 || levelChanges(level).length > 0 || level === xp.maxLevel).map(level => (
            <article key={level} className={`yk-road-trainer-card${level === current ? ' is-current' : ''}${level === target ? ' is-next' : ''}`}>
              <div><span className="yk-road-level">{level}</span><span><b>{ru ? 'Уровень' : 'Level'} {level}</b><small>{fmt(xp.cumulative[level])} XP {ru ? 'всего' : 'total'}</small></span></div>
              {level === 1 ? <p>{ru ? '3 места на ферме, 1 обычный контракт, 1 VIP-контракт' : '3 farm slots, 1 regular contract, 1 VIP contract'}</p> : levelChanges(level).map(change => <span className="yk-road-milestone" key={change.icon}><YkIcon name={change.icon} size={18}/>{change.label}</span>)}
            </article>
          ))}
        </div>
        <details className="yk-road-all-levels">
          <summary>{ru ? 'Все уровни и точные значения опыта' : 'All levels and exact XP values'}</summary>
          <div className="yk-tablewrap">
            <table className="yk-table">
              <thead><tr>
                <th scope="col">{ru ? 'Ур.' : 'Lv.'}</th>
                <th scope="col">{ru ? 'Опыт на уровень' : 'XP for level'}</th>
                <th scope="col">{ru ? 'Всего XP' : 'Total XP'}</th>
                <th scope="col">{ru ? 'Места' : 'Slots'}</th>
                <th scope="col">{ru ? 'Контракты' : 'Contracts'}</th>
                <th scope="col">VIP</th>
              </tr></thead>
              <tbody>{levels.map(level => <tr key={level} className={level === target ? 'is-target' : ''}>
                <td><b>{level}</b></td><td>{level === 1 ? '—' : fmt(xp.perLevel[level])}</td><td>{fmt(xp.cumulative[level])}</td><td>{trainerSlots(level)}</td><td>{contracts(level)}</td><td>{vipContracts(level)}</td>
              </tr>)}</tbody>
            </table>
          </div>
        </details>
      </section>
      <p className="yk-road-source">{ru ? 'Данные публичной конфигурации игры от 26.12.2026.' : 'Public game configuration as of 26 Dec 2026.'}</p>
    </div>
  );
}

function pickLang(lang: YkLang) {
  window.localStorage.setItem('gc-yk-lang', lang);
  window.dispatchEvent(new CustomEvent('gc:yk-lang-change', { detail: lang }));
}
