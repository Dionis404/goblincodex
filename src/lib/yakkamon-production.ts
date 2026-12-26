export interface Recipe { id:string;building:string;name:string;nameRu?:string|null;inputs:Record<string,number>;coins:number;craftMs:number;staminaCost:number;output:{kind:string;resource?:string|null;food?:string|null;item?:string|null;tier?:number|null;amount:number}; }
export interface ProductionCost { inputs:Record<string,number>; coins:number; batches:number; }
export const storageIncrements=[50,100,200,1200,4800,9600];
export const storageCapacity=(tier:number)=>50+storageIncrements.slice(0,Math.max(0,Math.min(6,tier))).reduce((a,b)=>a+b,0);
export function recipeCost(recipes:Record<string,Recipe>,requests:{id:string;quantity:number}[],expand:boolean):ProductionCost {
 const inputs:Record<string,number>={},stock:Record<string,number>={};let coins=0,batches=0;
 const byResource=Object.fromEntries(Object.values(recipes).filter(r=>r.output.resource).map(r=>[r.output.resource!,r.id]));
 const take=(id:string,q:number,chain:Set<string>)=>{if(q<=0)return;const used=Math.min(q,stock[id]??0);stock[id]=(stock[id]??0)-used;q-=used;if(!q)return;const sub=byResource[id];if(expand&&sub&&!chain.has(sub)){const r=recipes[sub];const count=Math.ceil(q/r.output.amount);craft(r,count,new Set([...chain,sub]));stock[id]=(stock[id]??0)+count*r.output.amount-q;}else inputs[id]=(inputs[id]??0)+q;};
 const craft=(r:Recipe,count:number,chain:Set<string>)=>{coins+=r.coins*count;batches+=count;for(const [id,q] of Object.entries(r.inputs))take(id,q*count,chain);};
 for(const {id,quantity} of requests){const r=recipes[id];if(r&&quantity>0&&Number.isFinite(quantity))craft(r,Math.ceil(quantity/r.output.amount),new Set([id]));}
 return {inputs:Object.fromEntries(Object.entries(inputs).sort()),coins,batches};
}
