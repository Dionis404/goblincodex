import {useEffect,useMemo,useState} from 'react';
import {POTION_COLORS,solvePotion,potionScore,type Attempt,type Feedback} from '../../lib/potion-solver';
import './PotionReference.css';

const COLORS=['#e59a4f','#e1cd43','#d65bb0','#474348','#dfdfdf','#3c8edc','#49ab6b'];
const MARKS:{id:Feedback;label:string;symbol:string}[]=[
 {id:'correct',label:'На своём месте',symbol:'✓'},{id:'almost',label:'Не на своём месте',symbol:'↔'},
 {id:'incorrect',label:'Нет в рецепте',symbol:'×'},{id:'bomb',label:'Хаос',symbol:'!'},
];
const empty=()=>({guess:Array<number|null>(4).fill(null),feedback:Array<Feedback|null>(4).fill(null)});
type Draft=ReturnType<typeof empty>;
const KEY='gc-potion-assistant-v1';
function Bottle({color}:{color:number|null}){return color===null?<span className="pot-empty">?</span>:<span className="pot-bottle" style={{'--potion-color':COLORS[color]} as React.CSSProperties} aria-label={POTION_COLORS[color]}/>}
function Mark({id}:{id:Feedback|null}){const m=MARKS.find(x=>x.id===id);return <span className={'pot-mark '+(id??'pending')} title={m?.label??'Не выбрано'}>{m?.symbol??'?'}</span>}
function validDraft(value:unknown):value is Draft{
 if(!value||typeof value!=='object')return false;
 const d=value as Draft;
 return Array.isArray(d.guess)&&d.guess.length===4&&d.guess.every(c=>c===null||Number.isInteger(c)&&c>=0&&c<7)&&Array.isArray(d.feedback)&&d.feedback.length===4&&d.feedback.every(f=>f===null||MARKS.some(m=>m.id===f))
}
export default function PotionReference(){
 const [attempts,setAttempts]=useState<Attempt[]>([]);
 const [draft,setDraft]=useState<Draft>(empty);
 const [slot,setSlot]=useState(0);
 const [loaded,setLoaded]=useState(false);
 const [open,setOpen]=useState(false);
 useEffect(()=>{try{const saved=JSON.parse(localStorage.getItem(KEY)??'null');if(saved&&Array.isArray(saved.attempts)&&saved.attempts.length<=3&&saved.attempts.every((a:Draft)=>validDraft(a)&&a.guess.every(c=>c!==null)&&a.feedback.every(f=>f!==null))&&validDraft(saved.draft)){setAttempts(saved.attempts);setDraft(saved.draft)}}catch{}setLoaded(true)},[]);
 useEffect(()=>{if(loaded)try{localStorage.setItem(KEY,JSON.stringify({attempts,draft}))}catch{}},[attempts,draft,loaded]);
 const advice=useMemo(()=>solvePotion(attempts),[attempts]);
 const finished=advice.solved||attempts.length===3;
 const invalid=advice.candidates===0;
 const setColor=(c:number)=>{setDraft(d=>({...d,guess:d.guess.map((v,i)=>i===slot?c:v),feedback:d.feedback.map((f,i)=>i===slot?null:f)}));setSlot((slot+1)%4)};
 const setFeedback=(f:Feedback)=>{setDraft(d=>({...d,feedback:d.feedback.map((v,i)=>i===slot?f:v)}));setSlot((slot+1)%4)};
 const submit=()=>{if(draft.guess.every(c=>c!==null)&&draft.feedback.every(f=>f!==null)){setAttempts(a=>[...a,draft as Attempt]);setDraft(empty());setSlot(0)}};
 const undo=()=>{const last=attempts.at(-1);if(last){setDraft(last);setAttempts(a=>a.slice(0,-1));setSlot(0)}};
 const reset=()=>{setAttempts([]);setDraft(empty());setSlot(0);setOpen(false)};
 return <section className="pot-root">
  <header className="pot-head"><div><h3>🧪 Potion Room</h3><p>Подсказчик комбинаций · 3 попытки</p></div><button className="pot-btn" onClick={reset}>Новая игра</button></header>
  <div className="pot-advice" aria-live="polite"><div className="pot-advice-head"><strong>{invalid?'Подсказки противоречат друг другу':advice.solved?'Рецепт найден!':finished?'Эксперимент окончен':advice.guaranteed?'Точная комбинация':'Следующая комбинация'}</strong><span>{advice.candidates.toLocaleString('ru-RU')} вариантов</span></div>
  {invalid?<p>Проверьте цвета и значки прошлой попытки. Можно вернуться на шаг назад.</p>:advice.guess?<><div className="pot-recipe">{advice.guess.map((c,i)=><div className="pot-slot" key={i}><Bottle color={c}/></div>)}</div><div className="pot-advice-foot"><span>{advice.guaranteed?'Все позиции определены.':attempts.length===2?'Последняя попытка: выбираем комбинацию с лучшим расчётным результатом.':attempts.length===1?'Учитываем поиск рецепта и опасные цвета.':'Начните с четырёх разных цветов.'}</span><button className="pot-btn pot-primary" onClick={()=>{setDraft({guess:[...advice.guess!],feedback:Array<Feedback|null>(4).fill(null)});setSlot(0)}}>Ввести</button></div></>:<p>{advice.solved?'100 баллов':attempts.length?('Последний результат: '+potionScore(attempts.at(-1)!.feedback)+' баллов'):'Нет результата'}</p>}
  {attempts.length>0&&advice.candidates>0&&<div className="pot-chaos"><span>{advice.chaos.length===1?'Зелье хаоса:':'Возможный хаос:'}</span>{advice.chaos.map(c=><Bottle key={c} color={c}/>)}</div>}</div>
  <div className="pot-board"><div className="pot-board-title"><strong>Ваши попытки</strong><small>{attempts.length}/3</small></div>
  {attempts.map((a,i)=><div className="pot-row" key={i}><span className="pot-num">{i+1}</span><div className="pot-recipe">{a.guess.map((c,j)=><div key={j} className="pot-slot"><Bottle color={c}/><Mark id={a.feedback[j]}/></div>)}</div><span className="pot-score">{potionScore(a.feedback)}</span></div>)}
  {!finished&&!invalid&&<><div className="pot-row"><span className="pot-num">{attempts.length+1}</span><div className="pot-recipe">{draft.guess.map((c,i)=><button type="button" className={'pot-slot '+(slot===i?'selected':'')} key={i} onClick={()=>setSlot(i)} aria-label={'Позиция '+(i+1)+': '+(c===null?'пусто':POTION_COLORS[c])+', '+(MARKS.find(m=>m.id===draft.feedback[i])?.label??'без результата')} aria-pressed={slot===i}><Bottle color={c}/><Mark id={draft.feedback[i]}/></button>)}</div><span className="pot-score">—</span></div>
  <div className="pot-picker"><small>Цвет зелья · позиция {slot+1}</small><div className="pot-colors">{POTION_COLORS.map((name,c)=><button key={c} className="pot-pick" title={name} aria-label={name} onClick={()=>setColor(c)}><Bottle color={c}/></button>)}</div>
  <small>Значок из игры · позиция {slot+1}</small><div className="pot-feedback">{MARKS.map(m=><button key={m.id} className="pot-btn" onClick={()=>setFeedback(m.id)} disabled={draft.guess[slot]===null}><Mark id={m.id}/><span>{m.label}</span></button>)}</div></div></>}
  <div className="pot-actions">{attempts.length>0&&<button className="pot-btn" onClick={undo}>Изменить прошлую</button>}{!finished&&!invalid&&<button className="pot-btn pot-primary" disabled={draft.guess.some(c=>c===null)||draft.feedback.some(f=>f===null)} onClick={submit}>Учесть результат</button>}</div></div>
  {attempts.length>0&&advice.candidates>0&&!finished&&<details className="pot-method" open={open} onToggle={e=>setOpen(e.currentTarget.open)}><summary>Оставшиеся комбинации{advice.candidates>12?' (первые 12)':''}</summary><div className="pot-options">{advice.examples.map(r=><div className="pot-option" key={r.join(',')}>{r.map((c,i)=><Bottle color={c} key={i}/>)}</div>)}</div></details>}
  <details className="pot-method"><summary>Как работает подсказчик</summary><p>Вводите четыре цвета и полученные в игре значки по порядку. Повторы разрешены, один из остальных цветов вызывает хаос и обнуляет попытку. За точную позицию 25 баллов, за правильный цвет на другой позиции 15. Алгоритм исключает противоречащие подсказкам рецепты. Обработка повторов на сервере не опубликована, поэтому сохраняем обе возможные трактовки. Оценка последнего хода основана на оставшихся гипотезах, а не на известном шансе выпадения. Подсказчик не гарантирует 100 баллов за три хода и не взаимодействует с игрой.</p><a href="https://github.com/sunflower-land/sunflower-land/blob/v3.2.3-nye/src/features/game/events/landExpansion/mixPotion.ts" target="_blank" rel="noreferrer">Правила подсчёта очков в коде игры</a></details>
 </section>
}
