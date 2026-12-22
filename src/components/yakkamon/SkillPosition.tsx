import { yk, type YkLang } from './useYkLang';
import './skill-position.css';

const targets = {
  'front-ally': ['Передний союзник', 'Front ally'],
  'front-enemy': ['Передний противник', 'Front enemy'],
  'back-enemy': ['Крайний задний противник', 'Rearmost enemy'],
  'next-enemy': ['Следующий противник за целью', 'Next enemy behind the target'],
  'pick-enemy': ['Противник на выбор', 'Choose an enemy'],
  'two-random-enemies': ['Два случайных противника', 'Two random enemies'],
  'pick-ally': ['Союзник на выбор', 'Choose an ally'],
  'pick-any': ['Участник боя на выбор', 'Choose a fighter'],
  'auto-magic': ['Противник напротив или ближе к переднему ряду', 'Enemy opposite or closer to the front'],
  allies: ['Все союзники', 'All allies'],
  'other-allies': ['Остальные союзники', 'Other allies'],
  enemies: ['Все противники', 'All enemies'],
  'other-enemies': ['Остальные противники', 'Other enemies'],
  everyone: ['Все на поле', 'Everyone on the field'],
  self: ['Сам боец', 'Caster'],
  incoming: ['Боец, выходящий на поле', 'Incoming fighter'],
} as const;

export interface DuelSkillPosition {
  from: 'front-middle' | 'any';
  targets?: (keyof typeof targets)[];
  auto?: boolean;
  frontBranch?: boolean;
  targetRowPower?: boolean;
  needsFreeSlot?: boolean;
}

interface Props {
  position: DuelSkillPosition;
  lang: YkLang;
}

function rowLabel(position: DuelSkillPosition, lang: YkLang) {
  return position.from === 'front-middle'
    ? yk(lang, 'Передний и средний ряды', 'Front and middle rows')
    : yk(lang, 'Любой ряд', 'Any row');
}

export function SkillPositionBadge({ position, lang }: Props) {
  return (
    <span className={`yk-skill-position-badge${position.from === 'front-middle' ? ' is-restricted' : ''}`}
      title={yk(lang, 'Ряд бойца в дуэли', 'Caster row in a duel')}>
      {rowLabel(position, lang)}
    </span>
  );
}

export function SkillPositionDetails({ position, lang }: Props) {
  const ru = lang === 'ru';
  return (
    <section className="yk-skill-position-details">
      <h3>{ru ? 'Позиция в дуэли' : 'Position in a duel'}</h3>
      <dl>
        <div>
          <dt>{position.auto ? (ru ? 'Ряд для автоатаки' : 'Row for the auto-attack') : (ru ? 'Ряд бойца' : 'Caster row')}</dt>
          <dd><SkillPositionBadge position={position} lang={lang} /></dd>
        </div>
        {Boolean(position.targets?.length) && (
          <div>
            <dt>{ru ? 'Цель' : 'Target'}</dt>
            <dd>{position.targets?.map((key) => yk(lang, targets[key][0], targets[key][1])).join(' · ')}</dd>
          </div>
        )}
      </dl>
      {position.frontBranch && <p>{ru ? 'В переднем ряду эффект навыка меняется.' : 'The skill has a different effect in the front row.'}</p>}
      {position.targetRowPower && <p>{ru ? 'Сила удара зависит от ряда цели.' : 'Hit power depends on the target’s row.'}</p>}
      {position.needsFreeSlot && <p>{ru ? 'Для применения нужно свободное место в строю.' : 'This skill requires an open slot in the formation.'}</p>}
    </section>
  );
}
