import { DIALS, NATURAL, STYLES, dialKeys, motionSeed, type Motion } from '../identity/motion.ts';
import { upgrade, type Recipe } from '../identity/recipe.ts';
import { mixer } from './reaction-panel.ts';
import { ACTIONS } from '../motion/behavior.ts';
import { btn, get, input, select, slider } from './ui.ts';

export function actionMenu(menu: HTMLSelectElement) {
  for (const [key, name] of Object.entries({ ...ACTIONS, blink: 'Blink', startle: 'Startle' }))
    menu.add(new Option(name, key));
}

export function motionPanel(change: (f: (recipe: Recipe) => void, group?: string) => void, replay:()=>void) {
  actionMenu(select('action'));
  select('action').value = 'sasir';
  const style = select('style');
  for (const name of Object.keys(STYLES)) style.add(new Option(name, name));
  style.add(new Option('Custom', ''));
  style.lastElementChild!.setAttribute('disabled', '');
  const alter = (patch: Partial<Motion>, group?: string) => change(r => {
    upgrade(r).motion = { ...(r.motion ?? NATURAL), ...patch };
  }, group);
  const mix = mixer('reaction', next=>{
    change(r=>{
      const m:Motion = { ...(r.motion ?? NATURAL) };
      if (next.length) m.reactions = next;
      else delete m.reactions;
      upgrade(r).motion = m;
    });
    if (next.length) replay();
  },replay);
  get('reaction-editor').append(mix.box);
  const inputs = dialKeys.map(key => {
    const [label, min, max] = DIALS[key];
    return slider(get('motion-dials'), 'motion-' + key, label + ' %', min, max,
      (value, drag) => alter({ [key]: value }, drag ? key : undefined), 100);
  });
  const offset = slider(get('motion-dials'),'idle-offset','Idle start · s',0,20,
    (value,drag) => { if (drag) offset.sync(value); else alter({offset:value}); });
  style.onchange = () => change(r => {
    upgrade(r).motion = { ...NATURAL, ...STYLES[style.value], seed: r.motion?.seed ?? -1,
      ...(r.motion?.reactions ? {reactions:r.motion.reactions} : {}),
      ...(r.motion?.offset ? {offset:r.motion.offset} : {}) };
  });
  const seed = input('motion-seed'), linked = input('linked');
  seed.onchange = () => alter({ seed: seed.valueAsNumber });
  seed.onkeydown = e => { if (e.key === 'Enter') seed.blur(); };
  linked.onchange = () => alter({ seed: linked.checked ? -1 : seed.valueAsNumber });
  btn('reseed').onclick = () => alter({ seed: (seed.valueAsNumber + 1 +
    crypto.getRandomValues(new Uint32Array(1))[0] % 999999) % 1_000_000 });
  return (r: Recipe) => {
    const m = r.motion ?? NATURAL;
    mix.sync(m.reactions);
    offset.sync(m.offset ?? 0);
    inputs.forEach((entry, i) => entry.sync(m[dialKeys[i]]));
    style.value = Object.keys(STYLES).find(name =>
      dialKeys.every(k => m[k] === (STYLES[name][k] ?? NATURAL[k]))) ?? '';
    seed.value = String(motionSeed(m, r.seed));
    linked.checked = seed.disabled = m.seed < 0;
  };
}
