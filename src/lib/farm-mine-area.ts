type Obj=Record<string,unknown>;
const obj=(x:unknown):Obj=>x&&typeof x==='object'&&!Array.isArray(x)?x as Obj:{};
export function miningAreaBonus(f:Obj,node:Obj,name:string,now:number){
 const adjacent=(item:string)=>{
  const entries=obj(f.collectibles)[item],p=obj(Array.isArray(entries)?entries[0]:null),c=obj(p.coordinates);
  if(p.used||p.removedAt||Number(p.readyAt??0)>now||typeof c.x!=='number'||typeof c.y!=='number')return false;
  const dx=Math.abs(Number(node.x)-c.x),dy=Math.abs(Number(node.y)-c.y);return dx<=1&&dy<=1&&(dx!==0||dy!==0);
 };
 return (['Stone','Iron','Gold'].includes(name)&&adjacent('Emerald Turtle')?.5:0)+(name==='Stone'&&adjacent('Tin Turtle')?.1:0);
}
