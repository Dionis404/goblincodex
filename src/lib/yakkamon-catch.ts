export interface CatchOdds{stars:number;appetite:number;baseCrit:number;alwaysCalm:boolean;randomFlee:boolean;fleeShare:number}
export function nextFeedOdds(odds:CatchOdds,fill:number,temper:'calm'|'greedy'|'timid',flee:number,trust:boolean,steady:boolean,needsSeal:boolean){
 const progress=Math.max(0,Math.min(odds.appetite,fill));const t=odds.alwaysCalm?'calm':temper;const remaining=odds.appetite-progress;const crit=Math.min(1,odds.baseCrit*(t==='greedy'?2:1)+progress/odds.appetite*.3);const two=Math.min(.25,1-crit);const one=Math.max(0,1-crit-two);
 const catchChance=needsSeal?0:remaining<=6?1:remaining<=12?crit+two:crit;
 const trustMult=trust?.75:1;const deterministicGain=steady?0:Math.min(30,30*(t==='calm'?.7:t==='greedy'?1:1.5)*odds.fleeShare*trustMult);
 const fleeRisk=steady||(needsSeal?false:catchChance===1)?0:odds.randomFlee?(flee+30>=90?.5*trustMult*(1-catchChance):0):(flee+deterministicGain>=90?1-catchChance:0);
 const expectedRings=(needsSeal?2:3)*crit+2*two+one;
 return {catchChance,crit,two,one,expectedRings,fleeRisk,deterministicGain};
}
