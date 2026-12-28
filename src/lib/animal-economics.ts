import type {CycleRow} from './animals';
export type AnimalCycleCount={row:CycleRow;count:number};
const add=(o:Record<string,number>,n:string,q:number)=>{if(q>0)o[n]=(o[n]??0)+q;};
export function animalCycleBasket(rows:AnimalCycleCount[],treat:string,treatCost:number|null,treatPerCycle:number,mudPerCycle:number){
 const output:Record<string,number>={},ingredients:Record<string,number>={},foods:Record<string,number>={},missing=new Set<string>();
 let cost=0,known=true,count=0;
 for(const {row,count:n} of rows){
  if(!Number.isInteger(n)||n<=0)continue;
  count+=n;
  for(const p of row.produce)add(output,p.name,p.amount*n);
  if(row.foodUnits>0){
   add(foods,row.food,row.foodUnits*n);
   for(const [item,amount] of row.foodUnitPrice.ingredients)add(ingredients,item,amount*row.foodUnits*n);
   if(row.feedCost===null){known=false;for(const m of row.foodUnitPrice.missing)missing.add(m);if(!row.foodUnitPrice.missing.length)missing.add(row.food);}
   else cost+=row.feedCost*n;
  }
 }
 if(treat!=='none'&&treatPerCycle>0){
  add(ingredients,treat,treatPerCycle*count);
  if(treatCost===null){known=false;missing.add(treat);}else cost+=treatCost*count;
 }
 if(mudPerCycle>0&&count>0){add(ingredients,'Mud',mudPerCycle*count);known=false;missing.add('Mud');}
 return {count,output,ingredients,foods,cost:known?cost:null,knownCost:cost,missing:[...missing]};
}
