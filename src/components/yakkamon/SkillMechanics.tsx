import type { YkSkill, YkWorkRule } from '../../lib/yakkamon';
import { formatFarmTime } from './farm-work';
import { SkillPositionDetails, type DuelSkillPosition } from './SkillPosition';
import { yk, type YkLang } from './useYkLang';
import './skill-mechanics.css';

type Labels = Record<string, { en: string; ru: string | null }>;

interface Props {
  skill: YkSkill;
  lang: YkLang;
  position?: DuelSkillPosition;
  typeLabels: Labels;
  resourceLabels: Labels;
  compact?: boolean;
}

const jobLabels: Record<string, [string, string]> = {
  work: ['Любая работа', 'Any job'],
  farm: ['Выращивание культур', 'Growing crops'],
  gather: ['Добыча ресурсов', 'Gathering resources'],
  irrigate: ['Полив', 'Watering'],
  mine: ['Добыча камня или глины либо раскопки', 'Gathering stone or clay, or excavation'],
  rest: ['Отдых', 'Resting'],
  idle: ['Бездействие', 'Idling'],
  social: ['Общение', 'Socialising'],
};

const triggers: Record<string, [string, string]> = {
  rest_bonus_slots: ['После отдыха', 'After resting'],
  rest_find: ['После отдыха', 'After resting'],
  social_gain: ['При общении', 'When socialising'],
  fed_stacks: ['При кормлении, дающем эффект «Сыт»', 'When a meal grants Well Fed'],
  meal_slots: ['При кормлении', 'When eating'],
  second_wind: ['После полного отдыха, когда кончается выносливость', 'After a full rest, when stamina runs out'],
};

function ruleDetails({ effect, when, reach }: YkWorkRule, lang: YkLang, types: Labels, resources: Labels) {
  const ru = lang === 'ru';
  const text = (russian: string, english: string) => ru ? russian : english;
  const translate = (pair?: [string, string]) => pair?.[ru ? 0 : 1];
  const resource = (id: string) => yk(lang, resources[id]?.ru, resources[id]?.en ?? id);
  const time = (ms: number) => formatFarmTime(ms, lang);
  const conditions = [
    when?.job && translate(jobLabels[when.job]),
    translate(triggers[effect.kind]),
    when?.resource && resource(when.resource),
    when?.time === 'day' && text('Днём', 'By day'),
    when?.time === 'night' && text('Ночью', 'By night'),
    when?.while?.kind === 'site_shared' && text('На одном рабочем месте с напарником', 'Sharing a work site'),
    when?.while?.kind === 'alone_at_site' && text('На рабочем месте в одиночку', 'Alone at the work site'),
    when?.while?.kind === 'alone_on_job_kind' && text('Единственный на этой работе', 'Only worker doing this job'),
    when?.while?.kind === 'stamina_above' && text(
      `Выносливость выше ${when.while.percent}%`, `Stamina above ${when.while.percent}%`),
  ].filter(Boolean);
  const target = [
    reach?.who === 'others' ? text('Другие Яккамоны', 'Other Yakkamon')
      : reach?.who === 'all' ? text('Все подходящие Яккамоны', 'All eligible Yakkamon')
      : text('Сам носитель', 'The skill holder'),
    reach?.doing && translate(jobLabels[reach.doing]),
    reach?.type && yk(lang, types[reach.type]?.ru, types[reach.type]?.en ?? reach.type),
    reach?.sameJob && text('На той же работе', 'Doing the same job'),
    reach?.sameJobType && text('На работе того же вида', 'Doing the same kind of work'),
  ].filter(Boolean).join(' · ');
  const { kind, percent, times, every, count, amount, gain, slots, forMs, everyMs, finds, max, actions, partner } = effect;
  const signed = (number: number) => number > 0 ? `+${number}` : String(number);
  const stamina = gain === 'full' ? text('полная выносливость', 'full stamina') : text(
    `+${gain ?? 1} к делениям выносливости`, `+${gain ?? 1} stamina chunks`);
  const findList = finds?.map(resource).join(' / ');
  let result: string | undefined;
  switch (kind) {
    case 'speed': result = text(`Скорость работы ${signed(percent ?? 0)}%`, `Work speed ${signed(percent ?? 0)}%`); break;
    case 'speed_multiplier': result = text(`Скорость работы ×${times}`, `Work speed ×${times}`); break;
    case 'speed_per_hour': result = text(`Скорость работы +${percent}% за час на этом задании, до +${max}%`, `Work speed +${percent}% per hour on the job, up to +${max}%`); break;
    case 'stamina_cost': result = text(`Расход выносливости ${signed(percent ?? 0)}%`, `Stamina cost ${signed(percent ?? 0)}%`); break;
    case 'stamina_free': result = text(`Шанс избежать расхода выносливости ${percent}%`, `${percent}% chance to avoid stamina cost`); break;
    case 'output_multiplier': result = text(`Количество ресурсов ×${times}`, `Resource output ×${times}`); break;
    case 'bonus_flat': result = text(`+${amount} к выходу ресурсов`, `+${amount} resource output`); break;
    case 'bonus_per': result = count === 'units'
      ? text(`+1 ресурс за каждые ${every} ед. обычной добычи`, `+1 resource per ${every} base units gathered`)
      : text(`+1 ресурс каждый ${every}-й сбор`, `+1 resource per ${every} harvest cycles`); break;
    case 'bonus_chance': result = amount === 'double'
      ? text(`Шанс удвоить добычу ${percent}%`, `${percent}% chance to double the yield`)
      : text(`+${amount} к добыче с шансом ${percent}%`, `+${amount} yield with a ${percent}% chance`); break;
    case 'regain_chance': result = text(`Шанс восстановления ${percent}% · ${stamina}`, `${percent}% recovery chance · ${stamina}`); break;
    case 'regain_every': result = text(`Каждые ${actions} действий · ${stamina}`, `Every ${actions} actions · ${stamina}`); break;
    case 'pulse_regain': result = text(`Каждые ${time(everyMs ?? 0)} · шанс ${percent}% · ${stamina}`,
      `Every ${time(everyMs ?? 0)} · ${percent}% chance · ${stamina}`); break;
    case 'pulse_find': result = text(`Каждые ${time(everyMs ?? 0)} · шанс находки ${percent}% · ${findList}`,
      `Every ${time(everyMs ?? 0)} · ${percent}% chance to find ${findList}`); break;
    case 'rest_find': result = text(`Находит ${amount} случайный ресурс из списка · ${findList}`,
      `Finds ${amount} random resource from this list · ${findList}`); break;
    case 'node_recharge': result = text(`Скорость восстановления ресурса ×${times}`, `Resource refill speed ×${times}`); break;
    case 'rest_bonus_slots': result = text(`+${slots} к делениям выносливости на ${time(forMs ?? 0)}`,
      `+${slots} stamina chunks for ${time(forMs ?? 0)}`); break;
    case 'social_gain': result = [stamina, partner && text(
      `выносливость напарника ${signed(partner)} дел.`, `partner stamina ${signed(partner)} chunks`)].filter(Boolean).join(' · '); break;
    case 'fed_stacks': result = text(`До ${max} зарядов эффекта «Сыт»`, `Up to ${max} Well Fed stacks`); break;
    case 'social_job': result = text('Открывает работу «Общение»', 'Unlocks the Socialise job'); break;
    case 'snack': result = text(`Можно использовать как перекус · ${resource(effect.resource ?? '')}`,
      `Can snack on ${resource(effect.resource ?? '')}`); break;
    case 'meal_slots': result = text(`Подходящий корм даёт +${slots} к делениям выносливости`,
      `A qualifying meal grants +${slots} stamina chunks`); break;
    case 'sleep_anywhere':
    case 'second_wind':
      break; // The description carries the full timing and exceptions.
  }
  return { conditions: conditions.join(' · '), target, result };
}

function workExample({ kind, percent, times, every, count }: YkWorkRule['effect'], lang: YkLang) {
  const ru = lang === 'ru';
  const clock = (ms: number) => formatFarmTime(ms, lang);
  if (kind === 'social_job') return ru
    ? 'Для общения нужен свободный Яккамон. Игра выбирает уставшего партнёра в первую очередь. Один цикл общения длится 1 минуту.'
    : 'Socialising requires an idle Yakkamon. The game prioritises a tired partner. Each cycle takes 1 minute.';
  if ((kind === 'speed' && percent) || ((kind === 'speed_multiplier' || kind === 'node_recharge') && times)) {
    const baseTime = 60_000;
    const multiplier = kind === 'speed' ? 1 + (percent ?? 0) / 100 : times ?? 1;
    const after = clock(baseTime / multiplier);
    if (kind === 'node_recharge') return ru
      ? `Если ресурс обычно восстанавливается за минуту, с этим навыком ожидание займёт ${after}. Время самого сбора остаётся прежним.`
      : `If the resource normally refills in a minute, this skill reduces the wait to ${after}. The gathering step takes the same time.`;
    return ru
      ? `Рабочий шаг, который обычно занимает минуту, займёт ${after}, пока действует этот бонус и при прочих равных.`
      : `A work step that normally takes a minute takes ${after} while this bonus is active, all else being equal.`;
  }
  if (kind === 'bonus_per' && every) return count === 'units'
    ? (ru ? 'Счётчик растёт на объём обычной добычи. Если за один раз собрал две единицы, в счётчик пойдут обе.'
      : 'The counter tracks base units. Gathering two units in one action adds both to the counter.')
    : (ru ? 'Один завершённый сбор даёт один шаг счётчика, даже если за этот сбор ты получил несколько единиц ресурса.'
      : 'Each completed harvest adds one to the counter, even if it gives several units of the resource.');
  if (kind === 'bonus_chance' || kind === 'regain_chance') return ru
    ? 'Игра проверяет шанс при каждом подходящем действии. После нескольких действий подряд бонус всё ещё может ни разу не сработать.'
    : 'The game checks the chance on each eligible action. You can complete several actions without triggering the bonus.';
}

export default function SkillMechanics({ skill, lang, position, typeLabels, resourceLabels, compact }: Props) {
  const ru = lang === 'ru';
  const rules = skill.work?.rules ?? [];
  const numericPower = skill.power?.match(/^\d+(?:\.\d+)?(?:\s*×\s*\d+)?$/)?.[0];
  const [hitPower, hitCount] = numericPower?.split(/\s*×\s*/) ?? [];
  const power = ru || compact ? numericPower : skill.power;
  const battleEffects = ru && !compact ? skill.battleSummary?.split(';')
    .map((part) => part.trim().replace(/^(\d+) урона(?=\s|$)/, 'Сила удара $1'))
    .filter((part) => part && part !== `Сила удара ${power}`) : undefined;
  const example = skill.mechanicsNote?.[lang] ?? (!compact
    ? rules.map(({ effect }) => workExample(effect, lang)).find(Boolean)
    : undefined);

  return (
    <section className="yk-skill-mechanics">
      <h3>{ru ? 'Как работает' : 'How it works'}</h3>
      <p className="yk-sk-desc">{yk(lang, skill.descriptionRu, skill.description)}</p>
      {rules.length > 0 && (
        <div className="yk-work-rules">
          {rules.map((rule, index) => {
            const { conditions, target, result } = ruleDetails(rule, lang, typeLabels, resourceLabels);
            return (
              <dl className="yk-work-rule" key={index}>
                {conditions && <div><dt>{ru ? 'Когда' : 'When'}</dt><dd>{conditions}</dd></div>}
                <div><dt>{ru ? 'На кого' : 'Who'}</dt><dd>{target}</dd></div>
                {result && <div><dt>{ru ? 'Эффект' : 'Effect'}</dt><dd>{result}</dd></div>}
              </dl>
            );
          })}
        </div>
      )}
      {example && <p className="yk-skill-example">{example}</p>}
      {skill.pending && <p className="yk-pending-note">{ru
        ? 'Эффект описан в каталоге игры. Рабочая механика ещё не задана.'
        : 'The game lists a description. The work mechanic is pending.'}</p>}
      {power && <p className="yk-skill-mechanics-power"><strong>{ru ? 'Базовая сила' : 'Skill power'}</strong> {power}</p>}
      {numericPower && !compact && (
        <p className="yk-skill-example">
          {hitCount && (ru ? `Базовая сила каждого из ${hitCount} попаданий — ${hitPower}. `
            : `Each of the ${hitCount} hits has base power ${hitPower}. `)}
          {ru ? 'Фактический урон зависит от характеристик бойцов, стихий и эффектов навыка.'
            : 'Actual damage depends on the fighters’ stats, the types involved and the skill’s effects.'}
        </p>
      )}
      {battleEffects && battleEffects.length > 0 && <ul className="yk-sum">{battleEffects.map((part, index) => <li key={index}>{part}</li>)}</ul>}
      {position && <SkillPositionDetails position={position} lang={lang} />}
    </section>
  );
}
