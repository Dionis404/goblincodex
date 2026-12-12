import { useState } from 'react';
import { ykLevelingCost, ykRoleUpgradeCap, type CharmRarity } from '../../lib/yakkamon-leveling';
import type { YkRole } from '../../lib/yakkamon-stats';
import type { YkSpecies } from '../../lib/yakkamon';
import { huntTimeLabel, huntZoneLabel, type LiveEncounters } from './hunt-labels';
import { YkIcon } from './icons';
import { RarityChip, Sprite } from './ui';

type LevelingSpecies = Pick<YkSpecies, 'id' | 'name' | 'dexId' | 'type' | 'rarity'>;

export interface LevelingCalculatorProps {
  species: LevelingSpecies[];
  initialSpecies?: string;
  encounters: LiveEncounters;
  typeLabels: Record<string, { en: string; ru: string | null }>;
  rarityLabels: Record<string, { en: string; ru: string | null }>;
}

export default function LevelingCalculator({ species, initialSpecies, encounters, typeLabels, rarityLabels }: LevelingCalculatorProps) {
  const [speciesId, setSpeciesId] = useState(initialSpecies ?? species[0].id);
  const [role, setRole] = useState<YkRole>('fighter');
  const [current, setCurrent] = useState(1);
  const [target, setTarget] = useState(5);
  const selectedSpecies = species.find(({ id }) => id === speciesId) ?? species[0];
  const cap = ykRoleUpgradeCap[role];
  const levels = Array.from({ length: cap }, (_, index) => index + 1);
  const cost = ykLevelingCost(selectedSpecies, role, current, target);

  return (
    <>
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
      <ul className="yk-leveling-costs">
        {cost.map(([charm, count]) => {
          const [type, rarityId] = charm.split('.');
          const rarity = rarityId as CharmRarity;
          const sources = species.filter((mon) => mon.type === type && mon.rarity === rarity
            && (encounters.bySpecies[mon.id] || encounters.farmArrivals[mon.id]));
          return (
            <li key={charm}>
              <div className="yk-leveling-cost-head">
                <span className="yk-leveling-charm">
                  <img src={`/sprites/yakkamon/charms/${charm}.svg`} alt="" width={28} height={30} />
                </span>
                <div className="yk-leveling-charm-name">
                  <h3>{type === 'normal' ? 'Обычная стихия' : typeLabels[type]?.ru ?? type}</h3>
                  <RarityChip rarity={rarity} label={rarityLabels[rarity]?.ru ?? rarity} />
                </div>
                <strong className="yk-leveling-cost-count">×{count}</strong>
              </div>
              {sources.length > 0 ? (
                <ul className="yk-leveling-sources" aria-label="Где поймать">
                  {sources.map((mon) => {
                    const spot = encounters.bySpecies[mon.id];
                    return (
                      <li key={mon.id}>
                        <a href={`/yakkamon?species=${encodeURIComponent(mon.id)}#yakkamon-dex`}>
                          <Sprite id={mon.id} has name="" size={42} />
                          <div className="yk-leveling-source-info">
                            <strong>{mon.name ?? mon.id}</strong>
                            <span><YkIcon name={spot ? 'pin' : 'farm'} size={13} />
                              {spot ? huntZoneLabel('ru', spot.zone, encounters.zones) : 'Гость на ферме'}
                            </span>
                            {spot && <span><YkIcon name="clock" size={13} /> {huntTimeLabel('ru', spot.time)}</span>}
                          </div>
                          <YkIcon name="arrow-right" size={15} />
                        </a>
                      </li>
                    );
                  })}
                </ul>
              ) : <p className="yk-leveling-no-source">В справочнике пока нет подтверждённой зоны для этого амулета.</p>}
            </li>
          );
        })}
      </ul>
    </>
  );
}
