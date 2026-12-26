import { useState } from 'react';
import { charmRarities, ykLevelingCost, ykRoleUpgradeCap, type CharmRarity } from '../../lib/yakkamon-leveling';
import { ykFarmerPaces, ykFarmerWorkSpeedRange, type YkRole, type YkStatProgression } from '../../lib/yakkamon-stats';
import type { YkSpecies } from '../../lib/yakkamon';
import { huntTimeLabel, huntZoneLabel, type LiveEncounters } from './hunt-labels';
import { YkIcon } from './icons';
import { RarityChip, Sprite, TypeIcon } from './ui';

type LevelingSpecies = Pick<YkSpecies, 'id' | 'name' | 'dexId' | 'type' | 'rarity'>;

export interface LevelingCalculatorProps {
  progression: Pick<YkStatProgression, 'monsterLevelMilestones'> & { skillSlots: { fighter: number[]; farmer: number[] } };
  species: LevelingSpecies[];
  initialSpecies?: string;
  encounters: LiveEncounters;
  typeLabels: Record<string, { en: string; ru: string | null }>;
  rarityLabels: Record<string, { en: string; ru: string | null }>;
}

function CharmSources({ type, rarity, species, encounters }: Pick<LevelingCalculatorProps, 'species' | 'encounters'> & {
  type: string;
  rarity: CharmRarity;
}) {
  const sources = species.filter((mon) => mon.type === type && mon.rarity === rarity
    && (encounters.bySpecies[mon.id] || encounters.farmArrivals[mon.id]));

  if (sources.length === 0) {
    return <p className="yk-leveling-no-source">В справочнике пока нет подтверждённых способов получить этот амулет.</p>;
  }

  return (
    <ul className="yk-leveling-sources" aria-label="Источники амулета">
      {sources.map((mon) => {
        const spot = encounters.bySpecies[mon.id];
        const arrival = encounters.farmArrivals[mon.id];
        return (
          <li key={mon.id}>
            <a href={`/yakkamon?species=${encodeURIComponent(mon.id)}#yakkamon-dex`}>
              <Sprite id={mon.id} has name="" size={42} />
              <div className="yk-leveling-source-info">
                <strong>{mon.name ?? mon.id}</strong>
                {spot && (
                  <>
                    <span><YkIcon name="pin" size={13} /> Сафари · {huntZoneLabel('ru', spot.zone, encounters.zones)}</span>
                    <span><YkIcon name="clock" size={13} /> {huntTimeLabel('ru', spot.time)}</span>
                    {spot.firstEncounterTime && spot.firstEncounterTime !== spot.time && (
                      <span>Первая встреча · {huntTimeLabel('ru', spot.firstEncounterTime)}</span>
                    )}
                  </>
                )}
                {arrival && (
                  <span><YkIcon name="farm" size={13} /> {'farmLevel' in arrival
                    ? `Гость на ферме с ${arrival.farmLevel}-го уровня`
                    : 'Гость на ферме после ночной работы Яккамона'}</span>
                )}
              </div>
              <YkIcon name="arrow-right" size={15} />
            </a>
          </li>
        );
      })}
    </ul>
  );
}

function CharmHeading({ type, rarity, typeLabels, rarityLabels, count }: Pick<LevelingCalculatorProps, 'typeLabels' | 'rarityLabels'> & {
  type: string;
  rarity: CharmRarity;
  count?: number;
}) {
  return (
    <div className="yk-leveling-cost-head">
      <span className="yk-leveling-charm">
        <img src={`/sprites/yakkamon/charms/${type}.${rarity}.svg`} alt="" width={28} height={30} />
      </span>
      <div className="yk-leveling-charm-name">
        <h3>{type === 'normal' ? 'Обычная стихия' : typeLabels[type]?.ru ?? type}</h3>
        <RarityChip rarity={rarity} label={rarityLabels[rarity]?.ru ?? rarity} />
      </div>
      {count !== undefined && <strong className="yk-leveling-cost-count">×{count}</strong>}
    </div>
  );
}

function CharmFinder({ species, encounters, typeLabels, rarityLabels }: LevelingCalculatorProps) {
  const [type, setType] = useState('normal');
  const [rarity, setRarity] = useState<CharmRarity>('common');

  return (
    <section className="yk-leveling-calculator" id="charm-sources" aria-labelledby="charm-sources-title">
      <h2 id="charm-sources-title">Найти амулет</h2>
      <div className="yk-charm-picker">
        <fieldset>
          <legend>Стихия</legend>
          <div className="yk-charm-options">
            {Object.entries(typeLabels).map(([id, label]) => (
              <button key={id} type="button" className="yk-type-btn" aria-pressed={type === id} onClick={() => setType(id)}>
                <TypeIcon type={id} size={16} />
                {id === 'normal' ? 'Обычная' : label.ru ?? label.en}
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend>Редкость</legend>
          <div className="yk-charm-options">
            {charmRarities.map((id) => (
              <button key={id} type="button" className="yk-type-btn" aria-pressed={rarity === id} onClick={() => setRarity(id)}>
                <img src={`/sprites/yakkamon/charms/${type}.${id}.svg`} alt="" width={18} height={20} />
                {rarityLabels[id]?.ru ?? id}
              </button>
            ))}
          </div>
        </fieldset>
      </div>
      <div className="yk-charm-result" aria-live="polite">
        <CharmHeading {...{ type, rarity, typeLabels, rarityLabels }} />
        <CharmSources {...{ type, rarity, species, encounters }} />
      </div>
    </section>
  );
}

function LevelingCalculator({ species, initialSpecies, encounters, typeLabels, rarityLabels, progression }: LevelingCalculatorProps) {
  const [speciesId, setSpeciesId] = useState(initialSpecies ?? species[0].id);
  const [role, setRole] = useState<YkRole>('fighter');
  const [current, setCurrent] = useState(1);
  const [target, setTarget] = useState(5);
  const [owned,setOwned]=useState<Record<string,number>>({});
  const selectedSpecies = species.find(({ id }) => id === speciesId) ?? species[0];
  const cap = ykRoleUpgradeCap[role];
  const levels = Array.from({ length: cap }, (_, index) => index + 1);
  const cost = ykLevelingCost(selectedSpecies, role, current, target);
  const milestones = [
    ...progression.skillSlots.fighter.map((level, i) => ({ level, label: `Слот навыка №${i + 1}` })),
    ...progression.monsterLevelMilestones.map(({ level, statPercent }) => ({ level, label: `+${statPercent}% к характеристикам` })),
  ].sort((a, b) => a.level - b.level);
  const speed = (pace: typeof ykFarmerPaces[number]['id'], level: number) =>
    [...new Set(ykFarmerWorkSpeedRange(selectedSpecies.rarity, pace, level))]
      .map(value => value.toLocaleString('ru-RU')).join('–') + '%';

  return (
    <section className="yk-leveling-calculator" id="charm-calculator" aria-labelledby="charm-calculator-title">
      <div className="yk-plan-head">
        <h2 id="charm-calculator-title">План прокачки</h2>
        <a href="#charm-sources">Найти амулет ↓</a>
      </div>
      <div className="yk-leveling-controls">
        <div className="yk-leveling-species">
          <Sprite id={selectedSpecies.id} has name="" size={52} />
          <label>
            <span>Яккамон</span>
            <select className="yk-select" value={speciesId} onChange={(event) => setSpeciesId(event.target.value)}>
              {species.map(({ id, name, dexId }) => <option key={id} value={id}>{name ?? id} {dexId}</option>)}
            </select>
          </label>
        </div>
        <label>
          <span><YkIcon name={role === 'fighter' ? 'battle' : 'farm'} size={15} /> Роль</span>
          <select className="yk-select" value={role} onChange={(event) => {
            const nextRole = event.target.value as YkRole;
            const nextCap = ykRoleUpgradeCap[nextRole];
            setRole(nextRole);
            setCurrent(Math.min(current, nextCap - 1));
            setTarget(Math.min(target, nextCap));
          }}>
            <option value="fighter">Боец</option>
            <option value="farmer">Фермер</option>
          </select>
        </label>
        <label>
          <span>Текущий уровень</span>
          <select className="yk-select" value={current} onChange={(event) => {
            const nextLevel = Number(event.target.value);
            setCurrent(nextLevel);
            setTarget(Math.max(target, nextLevel + 1));
          }}>
            {levels.slice(0, -1).map((level) => <option key={level}>{level}</option>)}
          </select>
        </label>
        <label>
          <span>Желаемый уровень</span>
          <select className="yk-select" value={target} onChange={(event) => setTarget(Number(event.target.value))}>
            {levels.slice(current).map((level) => <option key={level}>{level}</option>)}
          </select>
        </label>
      </div>
      <div className="yk-plan-actions">
        <TypeIcon type={selectedSpecies.type} size={18} />
        {typeLabels[selectedSpecies.type]?.ru ?? selectedSpecies.type} · {rarityLabels[selectedSpecies.rarity]?.ru ?? selectedSpecies.rarity}
        <button type="button" disabled={target === cap} onClick={() => setTarget(cap)}>До максимума · {cap} ур.</button>
      </div>
      {role === 'fighter' ? <>
        <h3>Этапы бойца</h3>
        <div className="yk-plan-steps">
          {milestones.map(({level, label}) => (
            <div key={label} data-gain={level > current && level <= target}>
              <small>{level} ур. · {level <= current ? 'Уже есть' : level <= target ? 'Получишь' : 'Позже'}</small>
              <strong>{label}</strong>
            </div>
          ))}
        </div>
      </> : <>
        <h3>Рабочие навыки</h3>
        <div className="yk-plan-steps">{progression.skillSlots.farmer.map((level, i) => <div key={level} data-gain={level > current && level <= target}><small>{level} ур. · {level <= current ? 'Уже есть' : level <= target ? 'Получишь' : 'Позже'}</small><strong>Навык №{i + 1}</strong></div>)}</div>
        <h3>Бонус к скорости работы · базовая расцветка</h3>
        <div className="yk-plan-steps">
          {ykFarmerPaces.map(({id, ru, ranks}) => (
            <div key={id} data-gain="true">
              <small>{ru} · {ranks.join(', ')}</small>
              <strong>{speed(id, current)} → {speed(id, target)}</strong>
            </div>
          ))}
        </div>
      </>}
      <p className="yk-leveling-total" aria-live="polite">
        <span className="yk-leveling-total-range">
          <span>{current} ур.</span>
          <YkIcon name="arrow-right" size={16} />
          <span>{target} ур.</span>
        </span>
        <span className="yk-leveling-total-amount">
          <YkIcon name="charm" size={21} />
          <span>Всего амулетов</span>
          <strong>{cost.reduce((total, [, count]) => total + count, 0)}</strong>
        </span>
      </p>
      <details className="yk-plan-list">
        <summary>Расход по уровням</summary>
        {levels.slice(current, target).map(level => (
          <div key={level}>
            <strong>{level} ур.</strong>
            {ykLevelingCost(selectedSpecies, role, level - 1, level).map(([key, amount]) => {
              const [type, grade] = key.split('.');
              return <span key={key}><img src={`/sprites/yakkamon/charms/${key}.svg`} alt="" width={18} height={20} />
                {typeLabels[type]?.ru ?? type} · {rarityLabels[grade]?.ru ?? grade} ×{amount}</span>;
            })}
          </div>
        ))}
      </details>
      <h3>Какие амулеты нужны и где их получить</h3>
      <p className="yk-muted">Укажи запасы вручную. Не хватает амулетов: <strong>{cost.reduce((n,[k,q])=>n+Math.max(0,q-(owned[k]??0)),0)}</strong></p>
      <ul className="yk-leveling-costs">
        {cost.map(([charm, count]) => {
          const [type, rarityId] = charm.split('.');
          const rarity = rarityId as CharmRarity;
          return (
            <li key={charm}>
              <CharmHeading {...{ type, rarity, typeLabels, rarityLabels, count }} />
              <label className="yk-leveling-stock">Есть <input type="number" className="yk-select" min="0" max="1000000" value={owned[charm]??0} onChange={e=>setOwned(old=>({...old,[charm]:Math.max(0,Math.min(1000000,Math.floor(+e.target.value||0)))}))}/> <span>Не хватает: {Math.max(0,count-(owned[charm]??0))}</span></label>
              <CharmSources {...{ type, rarity, species, encounters }} />
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export default function LevelingTools(props: LevelingCalculatorProps) {
  return (
    <>
      <LevelingCalculator {...props} />
      <CharmFinder {...props} />
    </>
  );
}
