import { useEffect, useRef } from 'react';
import type { YkSkill } from '../../lib/yakkamon';
import type { DuelSkillPosition } from './SkillPosition';
import SkillMechanics from './SkillMechanics';
import { RarityChip, TypeChip } from './ui';

type Labels = Record<string,{ru:string|null;en:string}>;
interface Props {
  skill: YkSkill;
  position?: DuelSkillPosition;
  types: Labels;
  rarities: Labels;
  resources: Labels;
  onClose: () => void;
}

const pools:Record<string,string> = { generic:'Общий пул', type:'Типовой пул', species:'Видовой пул' };
const tags:Record<string,string> = {attack:'Атака',buff:'Усиление',debuff:'Ослабление',aoe:'По области',reposition:'Перемещение',autoattack:'Автоатака',other:'Прочее'};

export default function IdealSkillDialog({skill,position,types,rarities,resources,onClose}:Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    const dialog=ref.current;
    if(dialog&&!dialog.open)dialog.showModal();
  },[]);
  const name=skill.nameRu||skill.name;
  return <dialog ref={ref} className="yk-modal-card yk-ideal-skill-dialog" aria-labelledby="yk-ideal-skill-title"
    onClose={onClose} onClick={event=>{if(event.target===event.currentTarget)event.currentTarget.close()}}>
    <div className="yk-ideal-skill-dialog-body">
      <button type="button" className="yk-modal-close" aria-label="Закрыть описание навыка" onClick={()=>ref.current?.close()}>×</button>
      <header className="yk-modal-head">
        <div>
          <h2 className="yk-modal-title" id="yk-ideal-skill-title">{name}</h2>
          {skill.nameRu&&skill.nameRu!==skill.name&&<p className="yk-ideal-skill-original">{skill.name}</p>}
          <div className="yk-modal-meta">
            <span className="yk-card-dex">{skill.dex}</span>
            <span className={`yk-use yk-use--${skill.usage}`}>{skill.usage==='work'?'Рабочий':'Боевой'}</span>
            <TypeChip type={skill.type} label={types[skill.type]?.ru||skill.typeRu||skill.type}/>
            <RarityChip rarity={skill.rarity} label={rarities[skill.rarity]?.ru||skill.rarityRu||skill.rarity}/>
            <span className="yk-tag">{skill.isAbility?'Способность':pools[skill.pool]||skill.pool}</span>
            {skill.classes.map(tag=><span className="yk-tag" key={tag}>{tags[tag]||tag}</span>)}
          </div>
        </div>
      </header>
      <SkillMechanics skill={skill} lang="ru" position={position} typeLabels={types} resourceLabels={resources}/>
      {(skill.id==='unique-pattern'||skill.id==='shiny-aura')&&<p className="yk-sk-desc">Навык особого варианта фермера.</p>}
      <footer className="yk-ideal-skill-dialog-actions">
        <a className="yk-dex-hunt-link" href={`/yakkamon/navyki?skill=${encodeURIComponent(skill.id)}`}>В каталоге навыков</a>
        <button type="button" className="yk-picker-page-btn" onClick={()=>ref.current?.close()}>Закрыть</button>
      </footer>
    </div>
  </dialog>;
}
