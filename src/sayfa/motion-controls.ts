import { ACTIONS } from '../motion/behavior.ts';
import { DIALS, NATURAL, STYLES, dialKeys, type Motion } from '../identity/motion.ts';
import type { Identity } from '../identity/recipe.ts';
import { appendCredits } from '../credits.ts';

// This tray belongs to the host page, never the rendered pixels. Only studio
// launches install it. Use the active actor, keeping the skin solver, gaze,
// age slider, tools, sound and interaction in the original worker.
export function motionControls(root: HTMLElement, person: Identity,
  command: (name: string, ...args: unknown[]) => Promise<unknown>, report: (e: unknown) => void) {
  const style = document.createElement('style');
  style.textContent = `
    #save-frame #live-tools { position: fixed; right: 0; top: calc(100% + 7px); width: min(306px,90vw);
      color: #d5deec; font: 13px/1.48 system-ui; background: #101927f5; padding: 14px; border-radius: 9px;
      max-height: calc(100dvh - 120px); overflow: auto; text-align: left; white-space: normal;
      box-shadow: 0 10px 30px #0004; border: 1px solid #f6c96d66; }
    #save-frame #live-tools[hidden] { display:none; }
    #live-tools .live-tools-row { display:flex; align-items:center; justify-content:space-between; margin:7px 0; gap:5px; }
    #save-frame #live-tools button, #live-tools select { color: #f6d697; background:#192434; padding:7px;
      font: 12px system-ui; border:1px solid #51647a; border-radius:6px; }
    #live-tools select { min-width:0; flex:1; }
    #live-tools input[type=range] { width:112px; height:16px; accent-color:#f6c96d; }
    #live-tools a { color:#ffdb94; text-decoration:underline; }
    #live-tools details { margin-top:8px; border-top:1px solid #51647a; padding-top:9px; }
    #live-tools summary { cursor:pointer; }
    #live-tools p { margin:10px 0; }
    #live-tools li { margin-bottom:8px; }
    #live-tools ul { padding-left:15px; }
    #live-tools label span { font-size:12px; }
    @media(max-width:480px) { #save-frame button { font-size:11px; padding:7px 5px; } }
  `;
  const button = (name: string) => {
    const e = document.createElement('button'); e.textContent = name; return e;
  };
  const panel = document.createElement('div'), show = button('Motion'), play = button('Pause');
  panel.id = 'live-tools'; panel.hidden = true;
  show.id = 'motion-menu'; play.id = 'motion-pause';
  show.setAttribute('aria-controls', panel.id); show.setAttribute('aria-expanded','false');
  show.onclick = () => {
    panel.hidden = !panel.hidden;
    show.setAttribute('aria-expanded',String(!panel.hidden));
  };
  const row = (...items: Node[]) => {
    const box = document.createElement('div'); box.className = 'live-tools-row';
    box.append(...items); panel.append(box);
  };
  const heading = document.createElement('strong'); heading.textContent = 'Facial performance';
  row(heading,play);
  const action = document.createElement('select'), perform = button('Perform');
  action.id = 'detail-cue'; action.setAttribute('aria-label','Gesture');
  perform.id = 'detail-perform';
  for (const [key,name] of Object.entries({ ...ACTIONS, blink:'Blink', startle:'Startle' }))
    action.add(new Option(name,key));
  row(action,perform);
  const styleMenu = document.createElement('select'), reset = button('Restore');
  styleMenu.id = 'detail-style'; styleMenu.setAttribute('aria-label','Idle style');
  for (const name of Object.keys(STYLES)) styleMenu.add(new Option(name,name));
  styleMenu.add(new Option('Custom',''));
  styleMenu.lastElementChild!.setAttribute('disabled','');
  row(styleMenu,reset);
  let held = false, busy = false, locked = false;
  const original = { ...(person.motion ?? NATURAL) };
  let settings = { ...original };
  const sliders = dialKeys.map(k => {
    const label = document.createElement('label'), text = document.createElement('span');
    label.className = 'live-tools-row';
    const input = document.createElement('input');
    const [title,min,max] = DIALS[k];
    input.type = 'range'; input.min = String(min); input.max = String(max);
    input.setAttribute('aria-label',title);
    input.oninput = () => { text.textContent = title + ' ' + input.value + '%'; };
    input.onchange = () => void change({ ...settings, [k]:input.valueAsNumber });
    label.append(text,input); panel.append(label);
    return () => { input.value = String(settings[k]); text.textContent = title + ' ' + input.value + '%'; };
  });
  const note = document.createElement('p');
  note.textContent = 'Each gesture returns to idle. A detailed ZIP keeps the motion settings. The motion seed is fixed for this session.';
  panel.append(note);
  const credits = document.createElement('details'), summary = document.createElement('summary');
  summary.textContent = 'Nobody by Ediz Ege Mercan · credits';
  credits.append(summary); appendCredits(credits); panel.append(credits);

  function refresh() {
    play.textContent = held ? 'Resume' : 'Pause';
    sliders.forEach(f => f());
    styleMenu.value = Object.keys(STYLES).find(name =>
      dialKeys.every(k => settings[k] === (STYLES[name][k] ?? NATURAL[k]))) ?? '';
    for (const c of panel.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLButtonElement>('input,button,select'))
      c.disabled = locked || busy;
  }
  async function run(op: () => Promise<void>) {
    if (busy || locked) return;
    busy = true; refresh();
    try { await op(); }
    catch (e) { report(e); }
    finally { busy = false; refresh(); }
  }
  function change(next: Motion) {
    return run(async () => {
      settings = await command('motionTune', next) as Motion;
      person.motion = { ...settings };
    });
  }
  styleMenu.onchange = () => void change({ ...NATURAL, ...STYLES[styleMenu.value], seed: original.seed });
  reset.onclick = () => void change(original);
  perform.onclick = () => void run(async () => { await command('motionCue',action.value); held = false; });
  play.onclick = () => void run(async () => { held = await command('motionHold', !held) as boolean; });
  panel.onkeydown = e => { e.stopPropagation(); if (e.key === 'Escape') { show.click(); show.focus(); } };
  root.append(style,show,panel);
  refresh();
  return { lock(value: boolean) { locked = value; refresh(); } };
}
