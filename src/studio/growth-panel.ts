import { atWeek, cutsFor, FIELDS, fields, record, WEEKS, ZONES, type Zone } from '../identity/growth.ts';
import { timeline, weekLineup } from '../identity/weeks.ts';
import type { Recipe } from '../identity/recipe.ts';
import type { Lineup } from '../identity/lineup.ts';
import { UNCUT } from '../identity/traits.ts';
import { btn, button, el, get, notice, slider, errorText } from './ui.ts';

export function growthPanel(change:(op:(r:Recipe)=>void,group?:string)=>void, compare:(l:Lineup)=>void) {
  const host = get('growth'), row = el('div',undefined,'reaction-row');
  const region = el('select'), preset = el('select'), note = el('div',undefined,'subtle');
  const zone = ()=>region.value as Zone;
  const choices = {scalp:'Scalp',beard:'Beard',brows:'Brows',lashes:'Lashes'};
  let current:Recipe;
  let timer:number|undefined;
  const play = button('Play 12 weeks',()=>{
    if (timer!==undefined) { stop(); return; }
    let next = 0;
    play.textContent = 'Stop'; play.setAttribute('aria-pressed','true');
    function step() {
      go(next++,'growth-play');
      if (next<=WEEKS) timer=window.setTimeout(step,570);
      else stop();
    }
    step();
  });
  // One user-started pass only. No background work or paused-tab catch-up.
  function stop() {
    if (timer===undefined) return;
    clearTimeout(timer); timer=undefined;
    play.textContent = 'Play 12 weeks'; play.setAttribute('aria-pressed','false');
    change(()=>{});
  }
  document.addEventListener('pointerdown',e=>{ if (e.target!==play) stop(); },true);
  document.addEventListener('keydown',e=>{ if (e.target!==play || e.key==='Escape') stop(); },true);
  document.addEventListener('visibilitychange',stop);
  window.addEventListener('pagehide',stop);
  play.id='growth-play';
  const compareWeeks = button('Compare weeks',()=>compare(weekLineup(current)));
  compareWeeks.id='growth-compare';
  const transport = el('div',undefined,'motion-pair'); transport.append(play,compareWeeks);
  const go = (v:number,group?:string)=>change(r=>{timeline(r).week=v;},group);
  const week = slider(host,'hair-week','Week',0,WEEKS,(n,d)=>go(n,d?'week':undefined));
  region.id='growth-zone'; region.setAttribute('aria-label','Grooming area');
  for (const z of ZONES) region.add(new Option(choices[z],z));
  preset.id='growth-preset'; preset.setAttribute('aria-label','Cut or style');
  function menu() {
    preset.replaceChildren(new Option('Cut or style…',''));
    for (const n in cutsFor(zone())) preset.add(new Option(n,n));
  }
  menu();
  region.onchange=()=>{menu();sync(current);};
  function edit(patch:Parameters<typeof record>[2],group?:string) {
    try {
      change(r=>{const plan=timeline(r);plan.cuts=record(plan,zone(),patch).cuts;},group);
    } catch(e) { notice(errorText(e),true); sync(current); }
  }
  preset.onchange=()=>{
    if (preset.value) edit(cutsFor(zone())[preset.value]);
    preset.value='';
  };
  row.append(region,preset);
  host.append(transport,row,note);
  const controls = fields.map(f=>{
    const [name,min,max]=FIELDS[f];
    const control = slider(host,'grow-'+f,name,min,max,(v,d)=>edit({[f]:v},d?zone()+'-'+f:undefined),
      f==='length' || f==='rate' || f==='density' ? 100 : 0);
    return control;
  });
  const actions = el('div',undefined,'row');
  const undo = button('Undo',()=>btn('undo').click(),'text');
  const remove = button('Remove change',()=>change(r=>{
    const p=timeline(r); p.cuts=p.cuts.filter(c=>c.at!==p.week || c.zone!==zone());
  }),'text');
  const reset = button('Clear timeline',()=>change(r=>{ if (r.groom) delete r.groom.care; }),'text');
  remove.id='growth-remove'; reset.id='growth-clear';
  const list = el('div',undefined,'growth-events');
  actions.append(undo,remove,reset);
  host.append(actions,list,el('p','Each cut or style is one undo step. Change the week before adding another cut. Set growth to 0% to keep an area at its current length. Gray adds to natural aging.','subtle'));
  function sync(r:Recipe) {
    current=r;
    const g=r.groom ?? UNCUT, p=g.care, at=p?.week??0;
    const c=atWeek(g,zone());
    week.sync(at);
    note.textContent = choices[zone()]+' · '+c.style+' · +'+c.extra.toFixed(1)+' mm since week '+c.last+' · '+c.cap+' mm limit';
    if (zone()==='beard' && r.view.age<16) note.textContent+=' · Facial hair follows age.';
    controls.forEach((control,i)=>{
      const f=fields[i];
      control.sync(c[f]);
      if (f==='line') control.box.querySelector('label')!.textContent=zone()==='scalp'?'Hairline':'Edge trim';
    });
    remove.disabled=!p?.cuts.some(x=>x.zone===zone() && x.at===at);
    reset.disabled=!p;
    list.replaceChildren();
    for (const cut of p?.cuts??[]) {
      const b = button('W'+cut.at+' · '+choices[cut.zone],()=>{region.value=cut.zone;menu();go(cut.at);});
      b.setAttribute('aria-pressed',String(at===cut.at&&zone()===cut.zone));
      b.title=Object.entries(cut).filter(([k])=>!['zone','at'].includes(k)).map(([k,v])=>k+' '+v).join(' · ');
      list.append(b);
    }
  }
  return sync;
}
