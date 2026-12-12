import { useEffect, useMemo, useRef, useState } from 'react';
import type { YkSkill } from '../../lib/yakkamon';
import { YkIcon } from './icons';
import TypePicker from './TypePicker';
import { LangToggle, RarityChip, Sprite, TypeChip } from './ui';
import { SkillPositionBadge, SkillPositionDetails, type DuelSkillPosition } from './SkillPosition';
import { yk, useYkLang, type YkLang } from './useYkLang';

type Usage = '' | YkSkill['usage'];
type Sort = 'match' | 'name' | 'rarity' | 'power';
type LabelMap = Record<string, { en: string; ru: string | null }>;

export interface SkillsSpeciesRef {
  name: string | null;
  nameRu: string | null;
  dexId: string;
}

interface Props {
  skills: YkSkill[];
  species: Record<string, SkillsSpeciesRef>;
  recipients: Record<string, string[]>;
  spriteMap: Record<string, boolean>;
  typeLabels: LabelMap;
  rarityLabels: LabelMap;
  positions: Record<string, DuelSkillPosition>;
  initialSkill?: string;
}

const POOLS = {
  generic: ['Общий пул', 'General pool'],
  type: ['Типовой пул', 'Type pool'],
  species: ['Видовой пул', 'Species pool'],
} as const;
const CLASSES: Record<string, [string, string]> = {
  attack: ['Атака', 'Attack'], buff: ['Усиление', 'Buff'], debuff: ['Ослабление', 'Debuff'],
  aoe: ['По области', 'Area'], reposition: ['Перемещение', 'Reposition'], other: ['Прочее', 'Other'],
};
const WORK_CONDITIONS: Record<string, string> = {
  Gathering: 'Добыча', 'Gathering Stone': 'Добыча камня', 'Gathering Clay': 'Добыча глины',
  'Gathering Wood': 'Добыча древесины', 'Gathering Water': 'Добыча воды', 'Gathering Berries': 'Сбор ягод',
  Irrigating: 'Полив', 'Irrigating or Gathering Water': 'Полив или добыча воды',
  Farming: 'Ферма', 'Farming Grass': 'Трава', 'Farming Fire Fruits': 'Огнеплоды',
  'Farming Chargrass': 'Жгучая трава', 'Farming Rock Fruit': 'Камнеплод', 'Farming Psycrops': 'Псикультуры',
  Working: 'Работа', 'Sharing a job site': 'Работа в паре', 'Alone at a job site': 'Работа в одиночку',
  'Only one on this kind of job': 'Единственный на такой работе', 'Night-time': 'Ночью', Daytime: 'Днём',
  Resting: 'Отдых', 'After resting': 'После отдыха', 'Once per completed rest': 'Раз за полный отдых',
  'After socialising': 'После общения', 'Above 75% stamina': 'Выносливость выше 75%',
  Idling: 'Без дела', 'Every 10 minutes': 'Каждые 10 минут', Training: 'Тренировка',
};
const RARITIES = ['common', 'uncommon', 'rare', 'exotic', 'legendary', 'guaranteed'];
const PAGE_SIZE = 30;

const normalize = (text: string) => text.toLowerCase().replace(/ё/g, 'е')
  .replace(/[^\p{L}\p{N}%]+/gu, ' ').trim();
const fixedPower = (value: string | null) => value?.match(/^\d+(?:\.\d+)?(?:\s*×\s*\d+)?$/)?.[0];
const dexNumber = (value: string | null) => Number(value?.match(/\d+/)?.[0] ?? Infinity);

function pickLang(lang: YkLang) {
  window.localStorage.setItem('gc-yk-lang', lang);
  window.dispatchEvent(new CustomEvent('gc:yk-lang-change', { detail: lang }));
}

export default function SkillsCatalog({ skills, species, recipients, spriteMap, typeLabels, rarityLabels, positions, initialSkill }: Props) {
  const lang = useYkLang();
  const ru = lang === 'ru';
  const [query, setQuery] = useState('');
  const [usage, setUsage] = useState<Usage>('');
  const [type, setType] = useState('');
  const [learner, setLearner] = useState('');
  const [pool, setPool] = useState('');
  const [rarity, setRarity] = useState('');
  const [sort, setSort] = useState<Sort>('match');
  const [openId, setOpenId] = useState<string | null>(initialSkill ?? null);
  const dialog = useRef<HTMLDialogElement>(null);

  const open = skills.find((skill) => skill.id === openId);
  const openPosition = open && positions[open.id];
  useEffect(() => {
    if (open && dialog.current && !dialog.current.open) dialog.current.showModal();
  }, [open]);

  const nameOf = (skill: YkSkill) => yk(lang, skill.nameRu, skill.name);
  const descOf = (skill: YkSkill) => yk(lang, skill.descriptionRu, skill.description);
  const speciesName = (id: string) => yk(lang, species[id]?.nameRu, species[id]?.name) || id;
  const label = (labels: LabelMap, key: string) => yk(lang, labels[key]?.ru, labels[key]?.en ?? key);
  const poolLabel = (key: string) => POOLS[key as keyof typeof POOLS]?.[ru ? 0 : 1] ?? key;
  const classLabels = (keys: string[]) => keys.filter((key) => key in CLASSES && key !== 'other')
    .map((key) => CLASSES[key][ru ? 0 : 1]);
  const typeOptions = [...new Set(skills.map((skill) => skill.type))]
    .sort((a, b) => label(typeLabels, a).localeCompare(label(typeLabels, b), lang));
  const learnerOptions = Object.keys(species).filter((id) => species[id].name || species[id].nameRu)
    .sort((a, b) => speciesName(a).localeCompare(speciesName(b), lang));

  const searchIndex = useMemo(() => skills.map((skill) => {
    const names = [skill.name, skill.nameRu, skill.id, skill.dex].flatMap((text) => text ? [normalize(text)] : []);
    const learnerNames = (recipients[skill.id] ?? []).flatMap((id) => [species[id]?.name, species[id]?.nameRu]);
    const classWords = skill.classes.flatMap((id) => CLASSES[id] ?? [id]);
    const hay = normalize([...names, skill.description, skill.descriptionRu, skill.condition,
      skill.condition && WORK_CONDITIONS[skill.condition],
      skill.workSummary, skill.battleSummary, skill.power, ...learnerNames, ...classWords,
      typeLabels[skill.type]?.ru, typeLabels[skill.type]?.en,
    ].filter(Boolean).join(' '));
    return { skill, names, hay };
  }), [skills, recipients, species, typeLabels]);

  const normalizedQuery = normalize(query);
  const words = normalizedQuery ? normalizedQuery.split(' ') : [];
  const visible = searchIndex.filter(({ skill, hay }) =>
    (!usage || skill.usage === usage) && (!type || skill.type === type)
    && (!learner || recipients[skill.id]?.includes(learner)) && (!pool || skill.pool === pool)
    && (!rarity || skill.rarity === rarity) && words.every((word) => hay.includes(word)),
  );
  const relevance = (names: string[]) => {
    if (!normalizedQuery) return 0;
    if (names.includes(normalizedQuery)) return 3;
    if (names.some((name) => name.startsWith(normalizedQuery))) return 2;
    return names.some((name) => words.every((word) => name.includes(word))) ? 1 : 0;
  };
  visible.sort((a, b) => {
    const byName = nameOf(a.skill).localeCompare(nameOf(b.skill), lang);
    if (sort === 'name') return byName;
    if (sort === 'rarity') return RARITIES.indexOf(b.skill.rarity) - RARITIES.indexOf(a.skill.rarity) || byName;
    if (sort === 'power') return (parseFloat(fixedPower(b.skill.power) ?? '-1') - parseFloat(fixedPower(a.skill.power) ?? '-1')) || byName;
    return relevance(b.names) - relevance(a.names) || dexNumber(a.skill.dex) - dexNumber(b.skill.dex) || byName;
  });

  const filterKey = JSON.stringify([query, usage, type, learner, pool, rarity, sort]);
  const [page, setPage] = useState({ key: '', limit: PAGE_SIZE });
  const limit = page.key === filterKey ? page.limit : PAGE_SIZE;
  const shown = visible.slice(0, limit);
  const dirty = Boolean(query || usage || type || learner || pool || rarity || sort !== 'match');
  const extraFilters = Number(Boolean(pool)) + Number(Boolean(rarity)) + Number(sort !== 'match');
  const openRecipients = open ? recipients[open.id] ?? [] : [];
  const summary = open && ru
    ? (open.usage === 'work' ? open.workSummary : open.battleSummary)
      ?.split(';').map((part) => part.trim().replace(/^(\d+) урона(?=\s|$)/, 'Сила удара $1')).filter(Boolean)
    : undefined;
  const powerOnly = summary?.length === 1 && open?.power
    && normalize(summary[0]) === normalize(`Сила удара ${open.power}`);
  const conditionLabel = (condition: string) => ru ? WORK_CONDITIONS[condition] ?? condition : condition;

  return (
    <div className="yk-skills">
      <div className="yk-toolbar">
        <label className="yk-search">
          <YkIcon name="search" size={16} />
          <input type="search" value={query} onChange={(event) => setQuery(event.target.value)}
            placeholder={ru ? 'Название, номер или эффект' : 'Name, number or effect'}
            aria-label={ru ? 'Поиск навыка' : 'Search skills'} />
        </label>
        <LangToggle lang={lang} onPick={pickLang} />
      </div>
      <div className="yk-skill-filters">
        <div className="yk-seg" role="group" aria-label={ru ? 'Роль' : 'Role'}>
          {([['', 'Все', 'All'], ['battle', 'Боевые', 'Battle'], ['work', 'Рабочие', 'Work']] as [Usage, string, string][]).map(([id, russian, english]) => (
            <button type="button" key={id} className={`yk-seg-btn${usage === id ? ' is-on' : ''}`}
              aria-pressed={usage === id} onClick={() => setUsage(id)}>{ru ? russian : english}</button>
          ))}
        </div>
        <TypePicker
          label={ru ? 'Стихия' : 'Type'}
          hideLabel
          value={type}
          options={[
            { id: '', label: ru ? 'Все стихии' : 'All types' },
            ...typeOptions.map((id) => ({ id, label: label(typeLabels, id) })),
          ]}
          onChange={setType}
        />
        <select className="yk-select" value={learner} onChange={(event) => setLearner(event.target.value)} aria-label={ru ? 'Яккамон' : 'Yakkamon'}>
          <option value="">{ru ? 'Все Яккамоны' : 'All Yakkamon'}</option>
          {learnerOptions.map((id) => <option key={id} value={id}>{speciesName(id)}</option>)}
        </select>
      </div>
      <details className="yk-skill-options">
        <summary>{ru ? 'Пул, редкость и сортировка' : 'Pool, rarity and sorting'}{extraFilters > 0 && ` · ${extraFilters}`}</summary>
        <div className="yk-skill-filters">
          <select className="yk-select" value={pool} onChange={(event) => setPool(event.target.value)} aria-label={ru ? 'Пул навыка' : 'Skill pool'}>
            <option value="">{ru ? 'Все пулы' : 'All pools'}</option>
            {Object.keys(POOLS).map((id) => <option value={id} key={id}>{poolLabel(id)}</option>)}
          </select>
          <select className="yk-select" value={rarity} onChange={(event) => setRarity(event.target.value)} aria-label={ru ? 'Редкость' : 'Rarity'}>
            <option value="">{ru ? 'Любая редкость' : 'Any rarity'}</option>
            {RARITIES.filter((id) => skills.some((skill) => skill.rarity === id)).map((id) => (
              <option value={id} key={id}>{label(rarityLabels, id)}</option>
            ))}
          </select>
          <select className="yk-select" value={sort} onChange={(event) => setSort(event.target.value as Sort)} aria-label={ru ? 'Сортировка' : 'Sort'}>
            <option value="match">{ru ? (words.length ? 'По совпадению' : 'По номеру') : (words.length ? 'Relevance' : 'Dex number')}</option>
            <option value="name">{ru ? 'По названию' : 'By name'}</option>
            <option value="rarity">{ru ? 'По редкости' : 'By rarity'}</option>
            <option value="power">{ru ? 'По базовой силе' : 'By base power'}</option>
          </select>
        </div>
      </details>

      <div className="yk-skill-results">
        <span className="yk-count" aria-live="polite">
          {ru ? `Показано ${shown.length} из ${visible.length}` : `Showing ${shown.length} of ${visible.length}`}
        </span>
        {dirty && (
          <button type="button" className="yk-clear" onClick={() => {
            setQuery(''); setUsage(''); setType(''); setLearner(''); setPool(''); setRarity(''); setSort('match');
            setPage({ key: '', limit: PAGE_SIZE });
          }}>{ru ? 'Сбросить фильтры' : 'Clear filters'}</button>
        )}
      </div>

      {shown.length > 0 ? (
        <ul className="yk-skgrid">
          {shown.map(({ skill }) => {
            const power = fixedPower(skill.power);
            const position = positions[skill.id];
            return (
              <li key={skill.id}>
                <button type="button" className="yk-skcard" onClick={() => setOpenId(skill.id)} aria-haspopup="dialog">
                  <span className="yk-skcard-head">
                    <span className="yk-skcard-name">{nameOf(skill)}</span>
                    <span className="yk-card-dex">{skill.dex}</span>
                  </span>
                  <span className="yk-skcard-desc">{descOf(skill)}</span>
                  {skill.condition && <span className="yk-skcard-condition">{conditionLabel(skill.condition)}</span>}
                  <span className="yk-skcard-foot">
                    <span className={`yk-use yk-use--${skill.usage}`}>{skill.usage === 'work'
                      ? (ru ? 'Рабочий' : 'Work') : (ru ? 'Боевой' : 'Battle')}</span>
                    <TypeChip type={skill.type} label={label(typeLabels, skill.type)} small />
                    <RarityChip rarity={skill.rarity} label={label(rarityLabels, skill.rarity)} />
                    {power && <span className="yk-power">{ru ? 'Сила' : 'Power'} {power}</span>}
                    {position && <SkillPositionBadge position={position} lang={lang} />}
                    {skill.pending && <span className="yk-tag yk-tag--pending">{ru ? 'Механика уточняется' : 'Mechanics pending'}</span>}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : <p className="yk-empty">{ru ? 'По этим условиям навыков нет.' : 'No skills match these filters.'}</p>}

      {shown.length < visible.length && (
        <div className="yk-more">
          <button type="button" className="yk-more-btn" onClick={() => setPage({ key: filterKey, limit: limit + PAGE_SIZE })}>
            {ru ? 'Показать ещё' : 'Show more'} {Math.min(PAGE_SIZE, visible.length - shown.length)}
          </button>
        </div>
      )}

      {open && (
        <dialog ref={dialog} className="yk-modal-card yk-skill-dialog" aria-labelledby="yk-skill-title"
          onClose={() => setOpenId(null)} onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
          <div className="yk-skill-dialog-content">
            <button type="button" className="yk-modal-close" onClick={() => dialog.current?.close()} aria-label={ru ? 'Закрыть' : 'Close'}>×</button>
            <header className="yk-modal-head">
              <div>
                <h2 className="yk-modal-title" id="yk-skill-title">{nameOf(open)}</h2>
                <div className="yk-modal-meta">
                  <span className="yk-card-dex">{open.dex}</span>
                  <TypeChip type={open.type} label={label(typeLabels, open.type)} />
                  <RarityChip rarity={open.rarity} label={label(rarityLabels, open.rarity)} />
                  <span className="yk-tag">{open.isAbility ? (ru ? 'Способность' : 'Ability') : poolLabel(open.pool)}</span>
                  {classLabels(open.classes).map((item) => <span className="yk-tag" key={item}>{item}</span>)}
                </div>
              </div>
            </header>
            <p className="yk-sk-desc">{descOf(open)}</p>
            {openPosition && <SkillPositionDetails position={openPosition} lang={lang} />}
            {open.condition && <p className="yk-skill-power"><b>{ru ? 'Условие' : 'Condition'}</b> {conditionLabel(open.condition)}</p>}
            {open.pending && <p className="yk-pending-note">{ru
              ? 'Эффект описан в каталоге игры. Рабочая механика ещё не задана.'
              : 'The game lists a description. The work mechanic is pending.'}</p>}
            {(ru ? fixedPower(open.power) : open.power) && (
              <p className="yk-skill-power"><b>{ru ? 'Базовая сила' : 'Skill power'}</b> {open.power}</p>
            )}
            {(open.id === 'unique-pattern' || open.id === 'shiny-aura') && (
              <p className="yk-sk-desc">{ru ? 'Навык особого варианта фермера.' : 'A special farmer variant skill.'}</p>
            )}
            {summary && summary.length > 0 && !powerOnly && (
              <section className="yk-skill-mechanics">
                <h3>{ru ? 'Как работает' : 'How it works'}</h3>
                <ul className="yk-sum">{summary.map((part, index) => <li key={index}>{part}</li>)}</ul>
              </section>
            )}
            {openRecipients.length > 0 && (
              <details className="yk-skill-recipients" open={openRecipients.length <= 6}>
                <summary>{open.isAbility ? (ru ? 'У кого есть способность' : 'Species with this ability')
                  : (ru ? 'Кто может получить' : 'Who can roll this skill')} · {openRecipients.length}</summary>
                <ul className="yk-splist">
                  {openRecipients.map((id) => (
                    <li key={id}>
                      <Sprite id={id} has={spriteMap[id] === true} name={speciesName(id)} size={32} />
                      <a className="yk-splist-name" href={`/yakkamon?species=${encodeURIComponent(id)}#yakkamon-dex`}>{speciesName(id)}</a>
                      {open.startingSpecies.includes(id) && <span className="yk-tag">{ru ? 'Стартовый' : 'Starting'}</span>}
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </div>
        </dialog>
      )}
    </div>
  );
}
