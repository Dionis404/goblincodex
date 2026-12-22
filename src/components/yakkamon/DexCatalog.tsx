// Яккамон-декс: browsable species list with filters, sorting and a detail panel.
//
// Data arrives as a prop from the .astro page (server-read JSON), so search and
// filtering happen client-side over an array that is already in the HTML — the
// list is usable before hydration and gains interactivity after.

import { useEffect, useMemo, useRef, useState } from 'react';
import type { YkSkill, YkSpecies } from '../../lib/yakkamon';
import { ykFarmerPaces, ykFarmerWorkSpeedRange, type YkRole, type YkStatProgression, type YkVariant } from '../../lib/yakkamon-stats';
import { ykRoleUpgradeCap } from '../../lib/yakkamon-leveling';
import { duelAutoattackRange, type DuelAutoattackData } from '../../lib/yakkamon-duel';
import { type YkLang, useYkLang, yk } from './useYkLang';
import { Sprite, TypeChip, TypeIcon, RarityChip, LangToggle, TYPE_COLOR } from './ui';
import { YkIcon } from './icons';
import { SkillPositionBadge, type DuelSkillPosition } from './SkillPosition';
import StatPreview from './StatPreview';
import { huntTimeLabel, huntZoneLabel, type LiveEncounters } from './hunt-labels';

export interface DexProps {
  species: YkSpecies[];
  /** species id -> true when the game ships art for it. */
  spriteMap: Record<string, boolean>;
  variantsBySpecies: Record<string, YkVariant[]>;
  duelAutoattacks: DuelAutoattackData;
  /** species id -> translated ability name. */
  abilityNames: Record<string, { en: string; ru: string | null }>;
  skills: Record<string, Pick<YkSkill, 'name' | 'nameRu' | 'usage' | 'rarity' | 'description' | 'descriptionRu' | 'power'> & {
    position?: DuelSkillPosition;
  }>;
  skillPools: {
    bySpecies: Record<string, string[]>;
    byType: Record<string, { type: string[]; generic: string[] }>;
  };
  /** job id -> label. */
  jobNames: Record<string, { en: string; ru: string | null }>;
  typeLabels: Record<string, { en: string; ru: string | null }>;
  rarityLabels: Record<string, { en: string; ru: string | null }>;
  archetypeLabels: Record<string, { en: string; ru: string | null }>;
  statProgression: YkStatProgression;
  encounters: LiveEncounters;
}

const cardStats = [
  { key: 'baseHp', ru: 'Здоровье', en: 'Health', color: '#269d78' },
  { key: 'baseAtk', ru: 'Атака', en: 'Attack', color: '#e47848' },
  { key: 'baseDef', ru: 'Защита', en: 'Defense', color: '#518edc' },
  { key: 'baseSpd', ru: 'Скорость', en: 'Speed', color: '#9870d6' },
] as const;

type SortKey = 'dex' | 'hp' | 'atk' | 'def' | 'spd' | 'name';

const variantLabels: Record<YkVariant, { en: string; ru: string }> = {
  2: { en: 'Special', ru: 'Особый' },
  3: { en: 'Super special', ru: 'Суперособый' },
  4: { en: 'Shadow', ru: 'Теневой' },
  5: { en: 'Holo (Shiny)', ru: 'Голо (шайни)' },
};

// The client compresses authored fighter unlocks from levels 50–70 into 50–60.
function fighterUnlockLevel(level: number) {
  return level <= 50 ? level : Math.min(60, 50 + Math.round((level - 50) / 2));
}

const roleLabels = {
  fighter: { ru: 'Боец', en: 'Fighter' },
  farmer: { ru: 'Фермер', en: 'Farmer' },
} satisfies Record<YkRole, Record<YkLang, string>>;

function RolePicker({ role, onChange, lang }: { role: YkRole; onChange: (role: YkRole) => void; lang: YkLang }) {
  return (
    <div className="yk-dex-roles" role="group" aria-label={yk(lang, 'Роль', 'Role')}>
      {(['fighter', 'farmer'] as const).map((id) => (
        <button key={id} type="button" aria-pressed={role === id} onClick={() => onChange(id)}>
          {roleLabels[id][lang]}
        </button>
      ))}
    </div>
  );
}

export default function DexCatalog(props: DexProps) {
  const { species, spriteMap, abilityNames, skills, jobNames, typeLabels, rarityLabels, archetypeLabels } = props;
  const lang = useYkLang();

  const [query, setQuery] = useState('');
  const [types, setTypes] = useState<string[]>([]);
  const [rarity, setRarity] = useState<string>('');
  const [releasedOnly, setReleasedOnly] = useState(true);
  const [sort, setSort] = useState<SortKey>('dex');
  const [openId, setOpenId] = useState<string | null>(null);
  const [cardRole, setCardRole] = useState<YkRole>('fighter');
  const [role, setRole] = useState<YkRole>('fighter');
  const [selectedVariant, setSelectedVariant] = useState<YkVariant>();
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const linkedSpecies = new URLSearchParams(window.location.search).get('species');
    if (linkedSpecies && species.some(({ id }) => id === linkedSpecies)) {
      setOpenId(linkedSpecies);
    }
  }, [species]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (openId && dialog && !dialog.open) dialog.showModal();
  }, [openId]);

  const typeLabel = (t: string) => yk(lang, typeLabels[t]?.ru, typeLabels[t]?.en ?? t);
  const rarityLabel = (r: string) => yk(lang, rarityLabels[r]?.ru, rarityLabels[r]?.en ?? r);
  const jobLabel = (job: YkSpecies['jobs'][number]) => yk(lang, jobNames[job.id]?.ru, jobNames[job.id]?.en ?? job.name);
  const farmerLevel = ykRoleUpgradeCap.farmer;
  const percent = useMemo(() => new Intl.NumberFormat(lang, { maximumFractionDigits: 1 }), [lang]);
  const nameOf = (s: YkSpecies) => yk(lang, s.nameRu, s.name) || s.id;

  const allTypes = useMemo(
    () => [...new Set(species.map((s) => s.type))].sort((a, b) => typeLabel(a).localeCompare(typeLabel(b), 'ru')),
    [species, lang]
  );

  const statScales = useMemo(() => cardStats.map(stat => ({
    ...stat, max: Math.max(1, ...species.map(mon => mon[stat.key])),
  })), [species]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = species.filter((s) => {
      if (releasedOnly && !spriteMap[s.id]) return false;
      if (types.length && !types.includes(s.type)) return false;
      if (rarity && s.rarity !== rarity) return false;
      if (q) {
        const hay = [s.id, s.name ?? '', s.nameRu ?? '', s.dexId, ...(s.jobs ?? []).map((j) => j.name)].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    const by = {
      dex: (a: YkSpecies, b: YkSpecies) => a.dex - b.dex,
      name: (a: YkSpecies, b: YkSpecies) => nameOf(a).localeCompare(nameOf(b), 'ru'),
      hp: (a: YkSpecies, b: YkSpecies) => b.baseHp - a.baseHp,
      atk: (a: YkSpecies, b: YkSpecies) => b.baseAtk - a.baseAtk,
      def: (a: YkSpecies, b: YkSpecies) => b.baseDef - a.baseDef,
      spd: (a: YkSpecies, b: YkSpecies) => b.baseSpd - a.baseSpd,
    }[sort];
    return [...list].sort(by);
  }, [species, query, types, rarity, releasedOnly, sort, spriteMap, lang]);

  const open = openId ? species.find((s) => s.id === openId) ?? null : null;
  const variants = open ? props.variantsBySpecies[open.id] ?? [] : [];
  const variant = selectedVariant && variants.includes(selectedVariant) ? selectedVariant : undefined;
  const variantLabel = (id?: YkVariant) => {
    if (!id) return yk(lang, 'Обычная', 'Usual');
    // Lunasaw's gold variant badge uses the species rarity in the game.
    return open?.id === 'placeholder14' && id === 2 ? rarityLabel(open.rarity) : variantLabels[id][lang];
  };
  const safariEncounter = open ? props.encounters.bySpecies[open.id] : undefined;
  const farmArrival = open ? props.encounters.farmArrivals[open.id] : undefined;
  const isFarmer = role === 'farmer';
  const attackId = open && (props.duelAutoattacks.overrides[open.id] ?? props.duelAutoattacks.byType[open.type]);
  const autoattack = attackId ? props.duelAutoattacks.autoattacks[attackId] : undefined;
  const usage = isFarmer ? 'work' : 'battle';
  const typePools = open ? props.skillPools.byType[open.type] : undefined;
  const variantSkill = isFarmer && variant ? (variant === 2 ? 'unique-pattern' : 'shiny-aura') : null;
  const pools = [
    { key: 'variant', title: lang === 'ru' ? 'Навык расцветки' : 'Colour variant skill', ids: variantSkill ? [variantSkill] : [] },
    { key: 'species', title: lang === 'ru' ? 'Видовые' : 'Species', ids: open ? props.skillPools.bySpecies[open.id] : undefined },
    { key: 'type', title: lang === 'ru' ? 'По типу' : 'Type', ids: typePools?.type },
    { key: 'generic', title: lang === 'ru' ? 'Общие' : 'General', ids: typePools?.generic },
  ].map((pool) => ({ ...pool, ids: (pool.ids ?? []).filter((id) => skills[id]?.usage === usage) }))
    .filter((pool) => pool.ids.length > 0);
  const unlocks = open?.skillUnlocks.filter((unlock) => unlock.usage === usage) ?? [];
  const ability = open?.ability && skills[open.ability]?.usage === usage ? abilityNames[open.ability] : undefined;

  const poolLabel = (pool: string) => {
    if (pool === 'species' && open) return nameOf(open);
    if (pool === 'type' && open) return typeLabel(open.type);
    return pool === 'generic' ? (lang === 'ru' ? 'Общий пул' : 'General pool') : pool;
  };

  const toggleType = (t: string) =>
    setTypes((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]));

  return (
    <div className="yk-dex">
      {/* ---- controls ---- */}
      <div className="yk-toolbar">
        <RolePicker role={cardRole} lang={lang} onChange={(nextRole) => {
          setCardRole(nextRole);
          if (nextRole === 'farmer' && sort !== 'dex' && sort !== 'name') setSort('dex');
        }} />
        <label className="yk-search">
          <YkIcon name="search" size={16} />
          <input
            type="search"
            value={query}
            placeholder={lang === 'ru' ? 'Найти по имени, номеру или id…' : 'Search by name, dex or id…'}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Поиск"
          />
        </label>
        <select className="yk-select" value={sort} onChange={(e) => setSort(e.target.value as SortKey)} aria-label="Сортировка">
          <option value="dex">{lang === 'ru' ? 'По номеру' : 'By dex'}</option>
          <option value="name">{lang === 'ru' ? 'По имени' : 'By name'}</option>
          {cardRole === 'fighter' && <>
            <option value="hp">HP</option>
            <option value="atk">ATK</option>
            <option value="def">DEF</option>
            <option value="spd">SPD</option>
          </>}
        </select>
        <label className="yk-check">
          <input type="checkbox" checked={releasedOnly} onChange={(e) => setReleasedOnly(e.target.checked)} />
          {lang === 'ru' ? 'Только с артом' : 'With art only'}
        </label>
        <LangToggle lang={lang} onPick={pickLang} />
      </div>

      <div className="yk-typerow">
        {allTypes.map((t) => (
          <button
            key={t}
            type="button"
            className={`yk-type-btn${types.includes(t) ? ' is-on' : ''}`}
            style={{ '--chip': TYPE_COLOR[t] ?? '#8a949a' } as React.CSSProperties}
            onClick={() => toggleType(t)}
            aria-pressed={types.includes(t)}
          >
            <TypeIcon type={t} size={15} />
            {typeLabel(t)}
          </button>
        ))}
        {(types.length > 0 || rarity || query) && (
          <button type="button" className="yk-clear" onClick={() => { setTypes([]); setRarity(''); setQuery(''); }}>
            {lang === 'ru' ? 'Сбросить' : 'Reset'}
          </button>
        )}
      </div>

      <div className="yk-count">
        {lang === 'ru' ? `Показано: ${visible.length} из ${species.length}` : `Showing ${visible.length} of ${species.length}`}
      </div>

      {/* ---- grid ---- */}
      <p className="yk-scale-note">{cardRole === 'farmer'
        ? yk(lang, `Бонус к скорости работы на ${farmerLevel}-м уровне для обычной расцветки.`,
          `Work speed bonus at level ${farmerLevel} for the usual colour variant.`)
        : lang === 'ru'
        ? 'Базовые характеристики бойца. Полная шкала — максимум среди всех яккамонов для этого параметра.'
        : 'Base fighter stats. Each full bar marks the highest value for that stat across all Yakkamon.'}</p>
      <ul className="yk-grid yk-species">
        {visible.map((s) => (
          <li key={s.id}>
            <button type="button" className="yk-card" aria-haspopup="dialog"
              style={{ '--element': TYPE_COLOR[s.type] ?? '#899499' } as React.CSSProperties}
              onClick={() => { setRole(cardRole); setOpenId(s.id); }}>
              <span className="yk-portrait" aria-hidden="true">
                <Sprite id={s.id} has={spriteMap[s.id] === true} name="" size={80} />
              </span>
              <span className="yk-card-body">
                <span className="yk-card-dex">{s.dexId}</span>
                <span className="yk-card-name">{nameOf(s)}</span>
                <span className="yk-badges">
                  <TypeChip type={s.type} label={typeLabel(s.type)} small />
                  <RarityChip rarity={s.rarity} label={rarityLabel(s.rarity)} />
                </span>
              </span>
              {cardRole === 'farmer' ? (
                <span className="yk-comparison yk-card-farmer">
                  {ykFarmerPaces.map((pace) => {
                    const [min, max] = ykFarmerWorkSpeedRange(s.rarity, pace.id, farmerLevel);
                    return (
                      <span key={pace.id}>
                        {pace[lang]} <b>{min === max ? `+${percent.format(min)}%` : `+${percent.format(min)}–${percent.format(max)}%`}</b>
                      </span>
                    );
                  })}
                  <span className="yk-card-job">
                    {s.jobs.length > 0
                      ? s.jobs.map(job => yk(lang, `${jobLabel(job)} с ${job.level} ур.`, `${jobLabel(job)} from Lv ${job.level}`)).join(' · ')
                      : yk(lang, 'Без врождённой работы', 'No innate job')}
                  </span>
                </span>
              ) : <span className="yk-comparison">
                {statScales.map(stat => (
                  <span key={stat.key}>
                    {stat[lang]} <b>{s[stat.key]}</b>
                    <span className="yk-meter" aria-hidden="true">
                      <span style={{ width: (100 * s[stat.key] / stat.max) + '%', background: stat.color }} />
                    </span>
                  </span>
                ))}
              </span>}
            </button>
          </li>
        ))}
      </ul>

      {visible.length === 0 && (
        <p className="yk-empty">{lang === 'ru' ? 'Ничего не нашлось.' : 'Nothing matched.'}</p>
      )}

      {/* ---- detail ---- */}
      {open && (
        <dialog
          ref={dialogRef}
          className="yk-modal-card yk-dex-dialog"
          aria-labelledby="yk-dex-title"
          onClose={() => { setOpenId(null); setSelectedVariant(undefined); }}
          onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}
        >
          <div className="yk-dex-dialog-content">
            <button type="button" className="yk-modal-close" onClick={() => dialogRef.current?.close()} aria-label={lang === 'ru' ? 'Закрыть' : 'Close'}>×</button>

            <header className="yk-modal-head">
              <Sprite id={open.id} has={spriteMap[open.id] === true} name={nameOf(open)} size={72} variant={variant} />
              <div>
                <h3 className="yk-modal-title" id="yk-dex-title">{nameOf(open)}</h3>
                <div className="yk-modal-meta">
                  <span className="yk-card-dex">{open.dexId}</span>
                  <TypeChip type={open.type} label={typeLabel(open.type)} />
                  <RarityChip rarity={open.rarity} label={rarityLabel(open.rarity)} />
                  {open.supply ? <span className="yk-supply">{lang === 'ru' ? 'тираж' : 'supply'} {open.supply}</span> : null}
                </div>
              </div>
            </header>

            {variants.length > 0 && (
              <fieldset className="yk-dex-variants">
                <legend>{lang === 'ru' ? 'Расцветка' : 'Colour variant'}</legend>
                <div className="yk-dex-variant-options">
                  <button type="button" aria-pressed={!variant} onClick={() => setSelectedVariant(undefined)}>
                    {variantLabel()}
                  </button>
                  {variants.map((id) => {
                    const hasRareBadge = open.id === 'placeholder14' && id === 2;
                    return (
                      <button key={id} type="button" aria-pressed={variant === id} onClick={() => setSelectedVariant(id)}>
                        {(hasRareBadge || id === 5) && <YkIcon name="star" size={14} />}
                        {variantLabel(id)}
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            )}

            <RolePicker role={role} onChange={setRole} lang={lang} />
            <div className="yk-dex-role-content">
              <StatPreview
                key={open.id}
                species={open}
                variant={variant}
                lang={lang}
                role={role}
                progression={props.statProgression}
                archetypeLabels={archetypeLabels}
                rarityLabels={rarityLabels}
                availableVariants={variants}
                variantLabel={variantLabel}
              />
              {spriteMap[open.id] && (
                <a className="yk-dex-hunt-link" href={`/yakkamon/prokachka?species=${encodeURIComponent(open.id)}#charm-calculator`}>
                  {lang === 'ru' ? 'Где брать амулеты для прокачки' : 'Find charms for leveling'}
                </a>
              )}

              <div className="yk-modal-cols">
                {!isFarmer && autoattack && (
                  <p className="yk-dex-autoattack">
                    <YkIcon name="battle" size={14} />
                    <span>{lang === 'ru' ? 'Автоатака' : 'Auto-attack'}</span>
                    <strong>{duelAutoattackRange[autoattack.range][lang]}</strong>
                    <span>· {yk(lang, autoattack.nameRu, autoattack.name)}</span>
                  </p>
                )}
                {isFarmer && open.jobs.length > 0 && (
                  <section>
                    <h4>{lang === 'ru' ? 'Врождённая работа' : 'Innate job'}</h4>
                    <ul className="yk-inline">
                      {open.jobs.map((j) => (
                        <li key={j.id}>
                          {jobLabel(j)}
                          <span className="yk-muted"> · {lang === 'ru' ? `с ${j.level} ур.` : `from lv ${j.level}`}</span>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}

                {ability && (
                  <section>
                    <h4>{lang === 'ru' ? 'Способность' : 'Ability'}</h4>
                    <p>{yk(lang, ability.ru, ability.en)}</p>
                  </section>
                )}
              </div>

              {pools.length > 0 && (
                <section className="yk-learn" aria-labelledby="yk-dex-pool-title">
                  <h4 id="yk-dex-pool-title">{isFarmer
                    ? (lang === 'ru' ? 'Пул рабочих навыков' : 'Work skill pool')
                    : (lang === 'ru' ? 'Пул боевых навыков' : 'Battle skill pool')}</h4>
                  <p className="yk-dex-note">
                    {lang === 'ru' ? 'Из этих навыков игра подбирает набор при получении Яккамона.'
                      : 'The game draws a set from these skills when you obtain a Yakkamon.'}
                  </p>
                  {pools.map((pool) => (
                    <details key={`${usage}-${pool.key}`} className="yk-dex-skill-pool" open={pool.key === 'species' || pool.key === 'variant'}>
                      <summary>{pool.title} <span className="yk-muted">· {pool.ids.length}</span></summary>
                      <ul>
                        {pool.ids.map((id) => {
                          const skill = skills[id];
                          return (
                            <li key={id} className={isFarmer ? 'is-work' : undefined}>
                              <span className="yk-learn-name">
                                <a className="yk-dex-hunt-link" href={`/yakkamon/navyki?skill=${encodeURIComponent(id)}`}>
                                  {yk(lang, skill.nameRu, skill.name)}
                                </a>
                                <RarityChip rarity={skill.rarity} label={rarityLabel(skill.rarity)} />
                                {skill.position && <SkillPositionBadge position={skill.position} lang={lang} />}
                                {open.startingSkills.includes(id) && (
                                  <em className="yk-start">{lang === 'ru' ? 'стартовый' : 'starting'}</em>
                                )}
                              </span>
                              <span className="yk-learn-desc">{yk(lang, skill.descriptionRu, skill.description)}</span>
                              {skill.power && (
                                <span className="yk-power">
                                  {lang === 'ru' ? 'Сила навыка' : 'Skill power'} {skill.power}
                                </span>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    </details>
                  ))}
                  {!isFarmer && (
                    <p className="yk-dex-note yk-dex-note--after">
                      {lang === 'ru' ? 'Фактический урон зависит от атаки, защиты, стихий и эффектов боя.'
                        : 'Actual damage depends on attack, defence, type matchups and battle effects.'}
                    </p>
                  )}
                </section>
              )}

              {(unlocks.length > 0 || isFarmer) && (
                <section className="yk-unlocks">
                  <h4>{lang === 'ru' ? 'Как подбираются навыки' : 'How skills are rolled'}</h4>
                  {unlocks.length > 0 && (
                    <>
                      <p className="yk-dex-note">
                        {lang === 'ru'
                          ? `Проценты — веса выбора пула. «${nameOf(open)}» означает навыки вида, «${typeLabel(open.type)}» — навыки его типа. При 50/50 оба пула равновероятны, если в обоих есть подходящие навыки. Конкретный навык выбирается с учётом его редкости.`
                          : `Percentages are weights for choosing a pool. “${nameOf(open)}” is the species pool and “${typeLabel(open.type)}” is the type pool. A 50/50 split is even when both pools contain eligible skills. The individual skill is then weighted by rarity.`}
                      </p>
                      <ul>
                        {unlocks.map((u, i) => (
                          <li key={i}>
                            <b>{isFarmer
                              ? (lang === 'ru' ? 'Фермер' : 'Farmer')
                              : (lang === 'ru' ? `Боец · ${fighterUnlockLevel(u.level)} ур.` : `Fighter · Lv ${fighterUnlockLevel(u.level)}`)}</b>
                            <span>
                              {u.pools
                                ? Object.entries(u.pools).map(([pool, weight], index) => (
                                  <span key={pool}>
                                    {index > 0 && ' / '}
                                    <span className="yk-type-label">
                                      {pool === 'type' && <TypeIcon type={open.type} size={14} />}
                                      {poolLabel(pool)} {weight}%
                                    </span>
                                  </span>
                                ))
                                : (lang === 'ru' ? 'Заданный навык' : 'Fixed skill')}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                  {isFarmer && (
                    <p className="yk-dex-note yk-dex-note--after">
                      {lang === 'ru'
                        ? 'Рабочие навыки фермера распределяются по слотам на 1, 4 и 8 уровнях.'
                        : 'Farmer skills are assigned to slots at levels 1, 4 and 8.'}
                    </p>
                  )}
                </section>
              )}
            </div>

            <section className="yk-dex-hunt" aria-labelledby="yk-dex-hunt-title">
              <h4 id="yk-dex-hunt-title" className="yk-dex-stats-title">{lang === 'ru' ? 'Где встретить' : 'Where to find'}</h4>
              <p className="yk-dex-note">{yk(lang, 'Активность', 'Activity')} · {yk(lang, open.activityRu, open.activityPattern)}</p>
              {safariEncounter || farmArrival ? (
                <ul className="yk-dex-hunt-spots">
                  {safariEncounter && (
                    <li>
                      <b>{huntZoneLabel(lang, safariEncounter.zone, props.encounters.zones)}</b>
                      <span>
                        {lang === 'ru' ? 'Сафари' : 'Safari'} · {huntTimeLabel(lang, safariEncounter.time)}
                      </span>
                      {safariEncounter.firstEncounterTime && (
                        <span>
                          {lang === 'ru' ? 'Расписание первой встречи' : 'First encounter schedule'} · {huntTimeLabel(lang, safariEncounter.firstEncounterTime)}
                        </span>
                      )}
                    </li>
                  )}
                  {farmArrival && (
                    <li>
                      <b>{lang === 'ru' ? 'Гость на ферме' : 'Farm visitor'}</b>
                      <span>
                        {'farmLevel' in farmArrival
                          ? (lang === 'ru' ? `с ${farmArrival.farmLevel} ур. фермы` : `from farm Lv ${farmArrival.farmLevel}`)
                          : (lang === 'ru' ? 'первый визит после ночной работы на ферме' : 'first visit after a Yakkamon works at night')}
                      </span>
                    </li>
                  )}
                </ul>
              ) : (
                <p className="yk-dex-note">{lang === 'ru'
                  ? 'Место обычной встречи уточняется.'
                  : 'Regular encounter location is still being verified.'}</p>
              )}
              {safariEncounter && (
                <p className="yk-dex-note">{lang === 'ru'
                  ? 'Сафари открывается на 2-м уровне тренера. Доступ к видам зависит от открытых участков.'
                  : 'Safari opens at trainer level 2. Species availability depends on unlocked habitats.'}</p>
              )}
              <a className="yk-dex-hunt-link" href="/yakkamon/ohota">
                {lang === 'ru' ? 'Условия охоты и сафари' : 'Hunting and safari conditions'}
              </a>
            </section>

          </div>
        </dialog>
      )}
    </div>
  );
}

// The toggle lives in the toolbar but the state is module-shared; this shim
// keeps the control usable without threading a setter through props.
function pickLang(l: YkLang) {
  window.localStorage.setItem('gc-yk-lang', l);
  window.dispatchEvent(new CustomEvent('gc:yk-lang-change', { detail: l }));
}
