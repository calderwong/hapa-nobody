import { GROUPS, SCORES, layer, reactions, repertoire, type Layer, type Reaction } from '../motion/repertoire.ts';
import { button, download, el, jsonBlob, slider } from './ui.ts';

const scenes: Record<string,Layer[]> = {
  'A familiar voice':[layer('spokenTo',95,3),layer('smile',93,18,83)],
  'Caught in rain':[layer('rain',107,3),layer('laugh',100,37)],
  'In the wind':[layer('wind',92,4),layer('cold',78,18,88)],
  'What was that?':[layer('noise',98,5),layer('doubt',87,29)],
  'A shy hello':[layer('lookedAt',77,1),layer('shy',106,23,85)],
  'Bright day':[layer('light',82,4),layer('wonder',92,40)],
};
export const greeting = () => structuredClone(scenes['A familiar voice']);

export function options(menu:HTMLSelectElement) {
  for (const group of GROUPS) {
    const section = el('optgroup');
    section.label = group;
    for (const name of reactions)
      if (SCORES[name].group===group) section.append(new Option(SCORES[name].title,name));
    menu.append(section);
  }
}

// Shared by the single portrait and the cast comparison. No stored data or
// timers. One slider release auditions the edited mix on the original rig.
export function mixer(id:string, commit:(next:Layer[])=>void, replay:()=>void) {
  const box = el('section',undefined,'reaction-box');
  const top = el('div',undefined,'reaction-row');
  const scene = el('select');
  scene.id = id+'-scene';
  scene.setAttribute('aria-label','Reaction examples');
  scene.add(new Option('Try a mix…',''));
  for (const key in scenes) scene.add(new Option(key,key));
  scene.onchange = () => { if (scene.value) apply(structuredClone(scenes[scene.value])); };
  const again = button('Replay mix',replay);
  const clear = button('Clear',()=>apply([]),'text');
  top.append(el('strong','Reactions'),scene,again,clear);
  const lanes = el('div',undefined,'reaction-lanes');
  let layers:Layer[] = [];
  function apply(next:Layer[]) {
    sync(next);
    commit(next);
  }
  const strips = [0,1].map(i=>{
    const strip = el('div',undefined,'reaction-strip');
    const key = id+'-'+i;
    const name = el('select');
    name.id = key;
    name.setAttribute('aria-label',i ? 'Second reaction' : 'First reaction');
    name.add(new Option(i?'Add another…':'Choose a reaction…',''));
    options(name);
    const edit = (patch:Partial<Layer>) => {
      const next = structuredClone(layers);
      next[i] = {...(next[i] ?? layer('smile',90,i?18:6)),...patch};
      apply(next);
    };
    name.onchange = () => {
      if (name.value) edit({name:name.value as Reaction});
      else apply(layers.filter((_,j)=>j!==i));
    };
    const row = el('div',undefined,'reaction-row');
    const soft = button('Mild',()=>edit({strength:44}));
    const strong = button('Strong',()=>edit({strength:114}));
    row.append(name,soft,strong);
    strip.append(row);
    const adjust = (field:'strength'|'frame'|'speed',label:string,min:number,max:number,zero:number,parent:HTMLElement) => {
      const dial = slider(parent,key+'-'+field,label,min,max,(v,drag)=>{
        if (drag) dial.sync(v);
        else edit({ [field]:v });
      },zero);
      return dial;
    };
    const strength = adjust('strength','Strength %',0,150,88,strip);
    const timing = el('details'), description = el('summary');
    strip.append(timing); timing.append(description);
    const start = adjust('frame','Start frame',0,72,i?18:6,timing);
    const speed = adjust('speed','Speed %',65,160,100,timing);
    lanes.append(strip);
    return () => {
      const l = layers[i];
      strip.hidden = i===1 && !layers.length;
      soft.hidden = strong.hidden = strength.box.hidden = timing.hidden = !l;
      name.value = l?.name ?? '';
      if (!l) return;
      strength.sync(l.strength); start.sync(l.frame); speed.sync(l.speed);
      soft.setAttribute('aria-pressed',String(l.strength===44));
      strong.setAttribute('aria-pressed',String(l.strength===114));
      description.textContent = 'At '+(l.frame/24).toFixed(2)+' s · '+l.speed+'% speed';
    };
  });
  function sync(current:Layer[] = []) {
    layers = current;
    scene.value = Object.keys(scenes).find(k=>JSON.stringify(scenes[k])===JSON.stringify(layers)) ?? '';
    again.hidden = clear.hidden = !layers.length;
    strips.forEach(f=>f());
  }
  box.append(top,lanes);
  if (id==='reaction') {
    const more = el('details',undefined,'reaction-help');
    more.append(el('summary','How to save and share'),
      el('p','Reactions play once over the idle. Adjust when each starts or mix two together. Save the recipe to keep the face and reaction. Record a take to move this performance to another face.','subtle'),
      button('Save preset library',()=>download(jsonBlob(repertoire()),'reactions.json'),'text'));
    box.append(more);
  }
  sync();
  return {box,sync};
}
