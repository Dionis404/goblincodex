/** Public Potion Room rules, v3.2.3-nye: 7 colours, 4 positions, repeats,
 *  one separate chaos colour, 3 attempts. The server grades attempts;
 *  duplicate-colour allocation is not exposed by the client. Retain both
 *  presence-only and count-limited interpretations until live feedback rules
 *  them out; never query hidden answers or submit moves. */
export const POTION_COLORS = ['Оранжевое','Жёлтое','Розовое','Чёрное','Белое','Синее','Зелёное'] as const;
export type Feedback = 'incorrect'|'almost'|'correct'|'bomb';
export type Attempt = {guess:number[]; feedback:Feedback[]};
type Hypothesis = {recipe:number[]; chaos:number; membership:boolean; mask:number};
const recipes:number[][]=[];
for(let i=0;i<2401;i++) recipes.push([Math.floor(i/343),Math.floor(i/49)%7,Math.floor(i/7)%7,i%7]);
const maskOf=(recipe:number[])=>recipe.reduce((mask,c)=>mask|(1<<c),0);
const FEEDBACK:Record<Feedback,number>={incorrect:0,almost:1,correct:2,bomb:3};
const SCORE=[0,15,25,0];
export function potionScore(feedback:Feedback[]){return feedback.includes('bomb')?0:feedback.reduce((sum,f)=>sum+SCORE[FEEDBACK[f]],0)}
function match(h:Hypothesis,a:Attempt){
  const remaining=new Int8Array(7), guessed=new Int8Array(7), almost=new Int8Array(7);
  for(let i=0;i<4;i++){
    const c=a.guess[i], r=h.recipe[i], f=a.feedback[i];
    if(c===h.chaos){if(f!=='bomb')return false}
    else if(c===r){if(f!=='correct')return false}
    else{
      if(f==='bomb'||f==='correct')return false;
      if(h.membership){if(f!==((h.mask&(1<<c))?'almost':'incorrect'))return false}
      else {guessed[c]++;if(f==='almost')almost[c]++}
    }
    if(c!==r)remaining[r]++;
  }
  if(!h.membership)for(let i=0;i<7;i++)if(i!==h.chaos&&almost[i]!==Math.min(remaining[i],guessed[i]))return false;
  return true;
}
function hypotheses(attempts:Attempt[]){
  const out:Hypothesis[]=[];
  for(const recipe of recipes){
    const mask=maskOf(recipe);
    for(let chaos=0;chaos<7;chaos++)if(!(mask&(1<<chaos)))for(const membership of [false,true]){
      const h={recipe,chaos,mask,membership};
      if(attempts.every(a=>match(h,a)))out.push(h);
    }
  }
  return out;
}
function predicted(h:Hypothesis,g:number[],distinct:boolean){
  let key=0,score=0,bomb=false;
  // Early probes use distinct colours: count-limited grading can still
  // consume the only occurrence at an already-correct position, but no
  // duplicated guess colour needs allocation.
  const remaining=distinct||h.membership?null:new Int8Array(7);
  if(remaining)for(let i=0;i<4;i++)if(g[i]!==h.recipe[i])remaining[h.recipe[i]]++;
  for(let i=0;i<4;i++){
    const c=g[i];
    let f=0;
    if(c===h.chaos){f=3;bomb=true}
    else if(c===h.recipe[i])f=2;
    else if(remaining){if(remaining[c]>0){f=1;remaining[c]--}}
    else if(h.mask&(1<<c))f=1;
    key=key*4+f;score+=SCORE[f];
  }
  return {key,score:bomb?0:score,bomb};
}
export function solvePotion(attempts:Attempt[]){
  const states=hypotheses(attempts), unique=[...new Map(states.map(h=>[h.recipe.join(','),h.recipe])).values()];
  const chaos=[...new Set(states.map(h=>h.chaos))].sort((a,b)=>a-b);
  const known=Array.from({length:4},(_,i)=>unique.length&&unique.every(r=>r[i]===unique[0][i])?unique[0][i]:null);
  const solved=attempts.some(a=>a.feedback.every(f=>f==='correct'));
  const base={candidates:unique.length,chaos,known,examples:unique.slice(0,12),solved};
  if(!states.length||attempts.length>=3||solved)return {...base,guess:null,guaranteed:false};
  if(unique.length===1)return {...base,guess:unique[0],guaranteed:true};
  if(!attempts.length)return {...base,guess:[0,1,2,3],guaranteed:false};
  const final=attempts.length===2;
  // A safe colour can be known absent from the recipe; probing it alone
  // would reveal nothing. Compare all distinct probes, and all guesses on
  // the final move. Bomb outcomes count as zero in the final score.
  const knownChaos=chaos.length===1?chaos[0]:-1;
  const unsafe=chaos.reduce((mask,c)=>mask|(1<<c),0);
  const targetMask=unique.reduce((mask,r)=>mask|maskOf(r),0);
  let pool=recipes.filter(r=>!r.includes(knownChaos));
  if(!final){
    const safe=pool.filter(r=>!(maskOf(r)&unsafe)&&new Set(r).size===4);
    pool=(targetMask&unsafe)===0&&safe.length?safe:pool.filter(r=>new Set(r).size===4);
  }
  let best:number[]|null=null,bestKey:number[]|null=null;
  const partitions=new Int32Array(256);
  const possible=new Set(unique.map(r=>r.join(',')));
  for(const guess of pool){
    const distinct=new Set(guess).size===4;
    partitions.fill(0);
    let sum=0,bombs=0,perfect=0;
    for(const h of states){
      const p=predicted(h,guess,distinct);
      partitions[p.key]++;sum+=p.score;bombs+=Number(p.bomb);perfect+=Number(p.score===100);
    }
    let spread=0,worst=0;for(const size of partitions){spread+=size*size;worst=Math.max(worst,size)}
    const key=final?[sum,perfect,-bombs]:[-spread,-worst,-bombs,perfect,sum,Number(possible.has(guess.join(',')))];
    if(!bestKey||key.some((v,i)=>v!==bestKey![i]&&v>bestKey![i]&&key.slice(0,i).every((a,j)=>a===bestKey![j]))){best=guess;bestKey=key}
  }
  return {...base,guess:best,guaranteed:false};
}
