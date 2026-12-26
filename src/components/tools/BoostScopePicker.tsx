import type {BoostScope} from '../../lib/mechanic-relevance';
import './FarmMechanicSections.css';
export default function BoostScopePicker({scope,setScope,label='Для выбранной механики'}:{scope:BoostScope;setScope:(v:BoostScope)=>void;label?:string}){
 return <div className="gcm-segments" role="group" aria-label="Фильтр бонусов"><button type="button" aria-pressed={scope==='relevant'} onClick={()=>setScope('relevant')}>{label}</button><button type="button" aria-pressed={scope==='all'} onClick={()=>setScope('all')}>Все</button><button type="button" aria-pressed={scope==='selected'} onClick={()=>setScope('selected')}>Выбранные</button></div>;
}
