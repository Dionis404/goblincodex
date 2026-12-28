/** Power skill mechanics: official SFL v3.2.2 (42fd202dab6393b59f44de6591e7e77efa107cd7).
 * Event: features/game/events/landExpansion/skillUsed.ts; rank definitions:
 * features/game/types/bumpkinSkills.ts; salt: features/game/types/salt.ts.
 * The economic model is deliberately separate from the normal portfolio:
 * it assumes immediate collection, fixed cycles, no shop/ingredient limits.
 */
export const POWER_SKILLS = {
  'Instant Growth': { hours:[72,60,48], label:'Мгновенный рост', scope:'Растущие культуры на грядках, не фрукты или Crop Machine.' },
  'Tree Blitz': { hours:[24,18,12], label:'Мгновенный рост деревьев', scope:'Восстанавливает все деревья; топоры расходуются при рубке.' },
  'Greenhouse Guru': { hours:[96,84,72], label:'Урожай теплицы', scope:'Завершает рост растений в горшках действующей теплицы.' },
  'Petal Blessed': { hours:[96,84,72], label:'Мгновенный рост цветов', scope:'Завершает рост посаженных цветов; не собирает цветы.' },
  'Grease Lightning': { hours:[96,84,72], label:'Нефтяные скважины', scope:'Восстанавливает нефтяные скважины; инструменты расходуются при добыче.' },
  'Instant Gratification': { hours:[96,84,72], label:'Мгновенная готовка', scope:'Завершает одно текущее блюдо на каждом работающем здании; не всю очередь. Нефть за рецепт расходуется.' },
  'Barnyard Rouse': { hours:[120,96,84], label:'Пробуждение животных', scope:'Будит спящих животных в действующих зданиях; кормление отдельно.' },
  'Salt Surge': { hours:[72,60,48], label:'Перезарядка соли', scope:'Пополняет каждую ноду до максимума зарядов и запускает новый таймер.' },
} as const;
export type PowerSkillName = keyof typeof POWER_SKILLS;
export const POWER_WEARABLES = { "Luna's Crescent": .5, 'Ascension Staff': .9 } as const;
export const HOUR_MS = 3600000;

/** Equipped anywhere on Bumpkin or farmhands; the same named wearable only
 * counts once. Rank 0 means unlearned, invalid data remains unknown. */
export function powerCooldownHours(name:PowerSkillName, rank:number, equipped:readonly string[]):number|null {
  if(!Number.isInteger(rank)||rank<1||rank>3) return null;
  return POWER_SKILLS[name].hours[rank-1]*Object.entries(POWER_WEARABLES)
    .reduce((v,[item,m])=>equipped.includes(item)?v*m:v,1);
}

/** Last use 0 means never used; null means the snapshot did not supply it.
 * A timestamp is cooldown-only, not proof that there are eligible targets. */
export function powerNextUseAt(name:PowerSkillName, rank:number, equipped:readonly string[], lastUseMs:number|null):number|null {
  const h=powerCooldownHours(name,rank,equipped);
  if(h===null||lastUseMs===null||!Number.isFinite(lastUseMs)||lastUseMs<0) return null;
  return lastUseMs+h*HOUR_MS;
}

/** Number of additional charges a real Salt Surge can fill.
 * Supply each node's already materialized charge count at the activation time.
 */
export function saltMaxCharges(sculpture:number):number {
  return 3+Number(sculpture>=3)+Number(sculpture>=6);
}
export function saltSurgeMissingCharges(stored:readonly (number|null)[],sculpture:number):number|null {
  const max=saltMaxCharges(sculpture);
  if(stored.some(v=>v===null||!Number.isInteger(v)||v<0||v>max)) return null;
  return stored.reduce<number>((sum,v)=>sum+max-v!,0);
}

export type PowerScenario = {
  cooldownHours:number;
  cycleHours:number;
  count:number;
  /** Units per regular collection or charge. */
  yieldPerAction:number;
  /** Marginal net after fees, consumables, seeds, oil etc.; unknown is null. */
  netPerAction?:number|null;
  /** 1 for ordinary completion. Salt Surge: the full recharge capacity. */
  actionsPerActivation?:number;
};
/** A repeating no-idle scenario. At every boundary collect normally ready
 * cycles first, begin a new cycle, activate, and collect again. Salt uses
 * the same interval formula: immediately spend all charges, regenerate
 * naturally during the cooldown, restore full capacity and reset its timer.
 * A full natural collection at the boundary can be followed by activation.
 * This accounts for lost fractional timer progress rather than naïvely
 * adding all activations to a continuous baseline. Not a forecast.
 */
export function powerSteadyState(s:PowerScenario) {
  const {cooldownHours:c,cycleHours:t,count,yieldPerAction:y,netPerAction}=s;
  const a=s.actionsPerActivation??1;
  if(![c,t,count,y,a].every(Number.isFinite)||c<=0||t<=0||count<0||
    !Number.isInteger(count)||y<0||a<1||!Number.isInteger(a))return null;
  const ratio=c/t;
  if(!Number.isFinite(ratio))return null;
  const natural=Math.floor(ratio+1e-10);
  const baselineActions=24/t*count;
  const poweredActions=(natural+a)*24/c*count;
  if(![baselineActions,poweredActions,baselineActions*y,poweredActions*y].every(Number.isFinite))return null;
  const extraActions=Math.max(0,poweredActions-baselineActions);
  const extraNet=typeof netPerAction==='number'&&Number.isFinite(netPerAction)?extraActions*netPerAction:null;
  return {
    activationsPerDay:24/c, baselineActions, poweredActions, extraActions,
    baselineYield:baselineActions*y, poweredYield:poweredActions*y, extraYield:extraActions*y,
    extraNet:extraNet!==null&&Number.isFinite(extraNet)?extraNet:null,
  };
}
