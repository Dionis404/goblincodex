import { useState } from 'react';
import { huntTimeLabel, huntZoneLabel, type LiveEncounters } from './hunt-labels';
import { YkIcon } from './icons';
import { LangToggle, RarityChip, Sprite, TypeChip } from './ui';
import { yk, useYkLang, type YkLang } from './useYkLang';

type LabelMap = Record<string, { en: string; ru: string | null }>;

interface CatchCost {
  resource: string;
  amount: number;
}

export interface SafariCatchRecipes {
  openingFeed: CatchCost;
  recipes: Record<string, {
    feed: CatchCost;
    repeatFeed?: CatchCost;
    calm?: CatchCost;
  }>;
}

interface Species {
  id: string;
  name: string | null;
  nameRu: string | null;
  type: string;
  rarity: string;
}

interface Props {
  encounters: LiveEncounters;
  species: Record<string, Species>;
  spriteMap: Record<string, boolean>;
  types: LabelMap;
  rarities: LabelMap;
  catchRecipes: SafariCatchRecipes;
  resourceLabels: LabelMap;
}

export default function HuntTables({ encounters, species, spriteMap, types, rarities, catchRecipes, resourceLabels }: Props) {
  const lang = useYkLang();
  const ru = lang === 'ru';
  const [zone, setZone] = useState('');
  const [query, setQuery] = useState('');
  const [time, setTime] = useState('');
  const nameOf = (id: string) => yk(lang, species[id]?.nameRu, species[id]?.name) || id;
  const costOf = ({ resource, amount }: CatchCost) => (
    <span className="yk-hunt-cost">
      <img src={`/sprites/yakkamon/resources/${resource}.webp`} alt="" width={18} height={18} loading="lazy" decoding="async" />
      <span>{yk(lang, resourceLabels[resource]?.ru, resourceLabels[resource]?.en ?? resource)} ×{amount}</span>
    </span>
  );
  const zones = Object.keys(encounters.zones);
  const needle = query.trim().toLowerCase();
  const entries = Object.entries(encounters.bySpecies);
  const visible = entries.filter(([id, entry]) =>
    (!zone || entry.zone === zone)
    && (!time || entry.time === 'any' || entry.time === time)
    && (!needle || [species[id]?.name, species[id]?.nameRu].some((name) => name?.toLowerCase().includes(needle))),
  ).sort(([a], [b]) => nameOf(a).localeCompare(nameOf(b), lang));

  const speciesLink = (id: string) => (
    <a className="yk-hunt-species-link" href={`/yakkamon?species=${encodeURIComponent(id)}#yakkamon-dex`}>
      <Sprite id={id} has={spriteMap[id] === true} name={nameOf(id)} size={36} />
      {nameOf(id)}
    </a>
  );

  return (
    <>
      <section id="safari" className="yk-hunt-section">
        <h2 className="yk-h3">{ru ? 'Кого искать в сафари' : 'Safari encounters'}</h2>
        <p className="yk-muted-p">
          {ru
            ? 'Сафари открывается на 2-м уровне тренера. Начните с Клеверного луга. Новые зоны и места обитания открываются по мере прохождения залов и освоения участков.'
            : 'Safari opens at trainer level 2. Start at Clover Meadow and unlock more zones and habitats as you progress through gyms and areas.'}
        </p>
        <p className="yk-muted-p">
          {ru
            ? 'Первым в рецепте указан расход за одно кормление до первой поимки. Успокоение сбрасывает шкалу побега, когда это действие доступно.'
            : 'Each recipe starts with the cost per feeding before your first catch. Calming resets the flee bar when the action is available.'}
        </p>
        <div className="yk-typerow yk-hunt-zones" role="group" aria-label={ru ? 'Зона сафари' : 'Safari zone'}>
          {['', ...zones].map((id) => (
            <button key={id} type="button" className={`yk-type-btn${id === zone ? ' is-on' : ''}`}
              aria-pressed={id === zone} onClick={() => setZone(id)}>
              {id ? huntZoneLabel(lang, id, encounters.zones) : (ru ? 'Все зоны' : 'All zones')}
            </button>
          ))}
        </div>
        <div className="yk-toolbar">
          <label className="yk-search">
            <YkIcon name="search" size={16} />
            <input type="search" value={query} onChange={(event) => setQuery(event.target.value)}
              placeholder={ru ? 'Найти Яккамона' : 'Find a Yakkamon'}
              aria-label={ru ? 'Имя Яккамона' : 'Yakkamon name'} />
          </label>
          <select className="yk-select" value={time} onChange={(event) => setTime(event.target.value)}
            aria-label={ru ? 'Время встречи' : 'Encounter time'}>
            <option value="">{ru ? 'Всё время' : 'All day phases'}</option>
            <option value="day">{ru ? 'Можно встретить днём' : 'Available by day'}</option>
            <option value="night">{ru ? 'Можно встретить ночью' : 'Available by night'}</option>
          </select>
          <LangToggle lang={lang} onPick={pickLang} />
        </div>
        <div className="yk-count" aria-live="polite">
          {ru ? `Показано ${visible.length} из ${entries.length} видов` : `Showing ${visible.length} of ${entries.length} species`}
        </div>
        {visible.length > 0 ? (
          <div className="yk-tablewrap">
            <table className="yk-table yk-hunt-encounters">
              <thead>
                <tr>
                  <th scope="col">{ru ? 'Яккамон' : 'Yakkamon'}</th>
                  <th scope="col">{ru ? 'Где' : 'Where'}</th>
                  <th scope="col">{ru ? 'Когда' : 'When'}</th>
                  <th scope="col">{ru ? 'Рецепт ловли' : 'Catch recipe'}</th>
                </tr>
              </thead>
              <tbody>
                {visible.map(([id, entry]) => {
                  const info = species[id];
                  const recipe = catchRecipes.recipes[id];
                  return (
                    <tr key={id}>
                      <td>
                        {speciesLink(id)}
                        {info && (
                          <div className="yk-hunt-species-meta">
                            <TypeChip type={info.type} label={yk(lang, types[info.type]?.ru, types[info.type]?.en ?? info.type)} small />
                            <RarityChip rarity={info.rarity} label={yk(lang, rarities[info.rarity]?.ru, rarities[info.rarity]?.en ?? info.rarity)} />
                          </div>
                        )}
                      </td>
                      <td>{huntZoneLabel(lang, entry.zone, encounters.zones)}</td>
                      <td>
                        {huntTimeLabel(lang, entry.time)}
                        {entry.firstEncounterTime && (
                          <span className="yk-sub">{ru ? 'Первая встреча по расписанию' : 'First encounter schedule'} · {huntTimeLabel(lang, entry.firstEncounterTime)}</span>
                        )}
                      </td>
                      <td>
                        {recipe && (
                          <>
                            <strong>{costOf(recipe.feed)}</strong>
                            {recipe.repeatFeed && (
                              <span className="yk-sub">{ru ? 'После первой поимки' : 'After the first catch'} · {costOf(recipe.repeatFeed)}</span>
                            )}
                            {recipe.calm && (
                              <span className="yk-sub">{ru ? 'Успокоить' : 'Calm'} · {costOf(recipe.calm)}</span>
                            )}
                          </>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="yk-empty">{ru ? 'По этим условиям никого не найдено.' : 'No encounters match these filters.'}</p>
        )}
        <p className="yk-muted-p">
          {ru ? 'Особые встречи в начале обучения могут требовать ' : 'Special encounters at the start of the tutorial can cost '}
          {costOf(catchRecipes.openingFeed)}
          {ru ? '. Цена текущего действия указана в карточке встречи.' : '. Check the encounter card for the current cost.'}
        </p>
      </section>

      <section id="farm-arrivals" className="yk-hunt-section">
        <h2 className="yk-h3">{ru ? 'Гости на ферме' : 'Farm visitors'}</h2>
        <div className="yk-tablewrap">
          <table className="yk-table">
            <thead>
              <tr><th scope="col">{ru ? 'Яккамон' : 'Yakkamon'}</th><th scope="col">{ru ? 'Условие' : 'Condition'}</th></tr>
            </thead>
            <tbody>
              {Object.entries(encounters.farmArrivals).map(([id, arrival]) => (
                <tr key={id}>
                  <td>{speciesLink(id)}</td>
                  <td>{'farmLevel' in arrival
                    ? (ru ? `Ферма ${arrival.farmLevel}-го уровня или выше` : `Farm level ${arrival.farmLevel} or higher`)
                    : (ru ? 'Первый визит после работы Яккамона ночью' : 'First visit after a Yakkamon works at night')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

function pickLang(lang: YkLang) {
  window.localStorage.setItem('gc-yk-lang', lang);
  window.dispatchEvent(new CustomEvent('gc:yk-lang-change', { detail: lang }));
}
