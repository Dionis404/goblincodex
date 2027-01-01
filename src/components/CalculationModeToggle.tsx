import './CalculationModeToggle.css';

type Choice = {label:string;icon:string;count?:number};

export function BinaryChoiceToggle({checked,onChange,left,right}:{checked:boolean;onChange:(checked:boolean)=>void;left:Choice;right:Choice}){
 return <button type="button" className="gc-choice-toggle" role="switch" aria-label={right.label} aria-checked={checked} onClick={()=>onChange(!checked)}>
  <span className="gc-choice-toggle-side gc-choice-toggle-left"><img className="gc-choice-toggle-icon" src={left.icon} alt=""/><span>{left.label}</span>{left.count!==undefined&&<span className="gc-choice-toggle-count">{left.count}</span>}</span>
  <span className="gc-choice-toggle-track" aria-hidden="true"><span/></span>
  <span className="gc-choice-toggle-side gc-choice-toggle-right"><img className="gc-choice-toggle-icon" src={right.icon} alt=""/><span>{right.label}</span></span>
 </button>;
}

export default function CalculationModeToggle({mode,onChange}:{mode:'buy'|'sell';onChange:(mode:'buy'|'sell')=>void}){
 return <BinaryChoiceToggle checked={mode==='sell'} onChange={checked=>onChange(checked?'sell':'buy')} left={{label:'Купить / произвести',icon:'/sprites/tools/hammer.png'}} right={{label:'Продать вместо сдачи',icon:'/sprites/icons/flower_token.webp'}}/>;
}
