import { lineup } from './lineup.ts';
import { upgrade, type Recipe } from './recipe.ts';
import { UNCUT } from './traits.ts';
import { WEEKS, type Care } from './growth.ts';

export function timeline(r:Recipe):Care {
  const g = upgrade(r).groom ??= {...UNCUT};
  return g.care ??= {week:0,cuts:[]};
}
export function weekLineup(r:Recipe,weeks?:number[]) {
  const at = r.groom?.care?.cuts.find(c=>c.at>1 && c.at<WEEKS && c.length!==undefined)?.at;
  const order = weeks ?? (at ? [0,at-1,at,WEEKS] : [0,4,8,12]);
  if (new Set(order).size!==order.length || order.some(w=>!Number.isInteger(w)||w<0||w>WEEKS))
    throw Error('Choose distinct weeks between 0 and 12.');
  return lineup(order.map(w=>{
    const copy = structuredClone(r);
    timeline(copy).week=w;
    copy.name = 'W'+w+' · '+r.name.slice(0,36);
    return copy;
  }));
}
