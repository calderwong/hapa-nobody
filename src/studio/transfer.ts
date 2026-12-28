import type { Recipe } from '../identity/recipe.ts';
import { performancePath } from '../motion/launch.ts';
import type { Take } from '../motion/take.ts';
import { el } from './ui.ts';

// One explicit launch for one actor. Browsing a cast never starts a GPU job.
// Retain the current take and frame list on the Studio side for the next face.
export function transferControl(base: Recipe, members: Recipe[] = [base]) {
  const body = el('details', undefined, 'transfer');
  const heading = el('summary','Send to simulation');
  const row = el('div',undefined,'live-options');
  const select = el('select'), note = el('p','','subtle');
  select.setAttribute('aria-label','Face for simulation');
  members.forEach((r,index)=>select.add(new Option((index+1)+' · '+r.name,String(index))));
  const link = el('a','Launch WebGPU ↗','button');
  link.target = '_blank'; link.rel = 'noopener noreferrer';
  if (members.length > 1) row.append(select);
  row.append(link);
  body.append(heading,row,note);
  function set(take: Take, frames?: string) {
    function update() {
      const chosen = members[select.selectedIndex];
      const full = !!chosen.detail?.full, samples = chosen.detail?.samples ?? 12;
      // All rows of a comparison use the first recipe’s framing and size.
      const r = { ...chosen, view:base.view, sheet:base.sheet };
      link.href = performancePath(r,full,samples,{take,frames});
      note.textContent = 'Heavy startup · ' + (full ? 'full' : 'reduced') + ' · ' + samples +
        ' samples. Open one face at a time. In Motion, choose ' +
        (frames ? 'Detailed poses ZIP for the selected frames, or Export WebM for the take.' :
          'Export WebM to render this take. The file is already loaded.');
    }
    select.onchange = update;
    update();
    body.hidden = false;
  }
  return { body, set };
}
