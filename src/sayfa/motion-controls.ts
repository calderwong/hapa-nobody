import type { PerformanceLink } from '../motion/launch.ts';
import { FPS, parseTake, type Take } from '../motion/take.ts';
import { options as reactionOptions } from '../studio/reaction-panel.ts';
import { layer, reactionLabel, type Reaction } from '../motion/repertoire.ts';
import { ACTIONS } from '../motion/behavior.ts';
import { DIALS, NATURAL, STYLES, dialKeys, type Motion } from '../identity/motion.ts';
import type { Identity } from '../identity/recipe.ts';
import { appendCredits } from '../credits.ts';

// This tray belongs to the host page, never the rendered pixels. Only studio
// launches install it. Use the active actor, keeping the skin solver, gaze,
// age slider, tools, sound and interaction in the original worker.
export function motionControls(root: HTMLElement, person: Identity,
  command: (name: string, ...args: unknown[]) => Promise<unknown>, report: (e: unknown) => void,
  render: (take?: Take, match?: boolean, frames?: string) => Promise<void>, canMatch: boolean, initial?: PerformanceLink) {
  const style = document.createElement('style');
  style.textContent = `
    body:has(#live-tools:not([hidden])) #sahne { width: calc(100% - 340px); }
    body:has(#live-tools:not([hidden])) #ui { visibility: hidden; pointer-events:none; }
    #save-frame:has(#live-tools:not([hidden])) { right: 340px; }
    #save-frame #live-tools { position: fixed; box-sizing: border-box; right: 9px; top: 9px; width: 327px;
      color: #d5deec; font: 13px/1.48 system-ui; background: #101927f5; padding: 14px; border-radius: 9px;
      max-height: calc(100dvh - 18px); overflow: auto; overscroll-behavior: contain; text-align: left; white-space: normal;
      box-shadow: 0 10px 30px #0004; border: 1px solid #f6c96d66; }
    #save-frame #live-tools[hidden] { display:none; }
    #live-tools .live-tools-row { display:flex; align-items:center; justify-content:space-between; margin:7px 0; gap:5px; }
    #save-frame #live-tools button, #live-tools select { color: #f6d697; background:#192434; padding:7px;
      font: 12px system-ui; border:1px solid #51647a; border-radius:6px; }
    #live-tools select { min-width:0; flex:1; }
    #detail-frames { min-width:0; flex:1; background:#0d1520; border:1px solid #51647a;
       padding:7px; border-radius:6px; color:#f6d697; font:12px system-ui; }
    #detail-frames::placeholder { color:#afbed1; }
    #live-tools input[type=range] { width:112px; height:16px; accent-color:#f6c96d; }
    #live-tools a { color:#ffdb94; text-decoration:underline; }
    #live-tools details { margin-top:8px; border-top:1px solid #51647a; padding-top:9px; }
    #live-tools summary { cursor:pointer; }
    #live-tools p { margin:10px 0; }
    #live-tools li { margin-bottom:8px; }
    #live-tools ul { padding-left:15px; }
    #live-tools label span { font-size:12px; }
    #live-tools .take-label { font-size:12px; line-height:1.5; color:#d5deec; margin:5px 0; }
    #live-tools #detail-film { background:#f6d697; color:#101927; font-weight:650; }
    #save-frame #motion-menu[aria-expanded=true] { background:#f6d697; color:#101927; }
    @media(max-width:760px) {
      body:has(#live-tools:not([hidden])) #sahne { width:100%; height:60dvh; }
      #save-frame:has(#live-tools:not([hidden])) { right:0; }
      #save-frame #live-tools { top: auto; bottom:0; right:0; left:0; margin:auto;
        width:min(100vw,530px); height:40dvh; max-height:none; padding-bottom:calc(14px + env(safe-area-inset-bottom)); }
    }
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
    show.textContent = panel.hidden ? 'Motion' : 'Close';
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
  const prompts = document.createElement('select'), strength = document.createElement('select');
  prompts.id='detail-reaction'; prompts.setAttribute('aria-label','Reaction');
  prompts.add(new Option('Current mix',''));
  reactionOptions(prompts);
  strength.setAttribute('aria-label','Reaction strength');
  strength.add(new Option('Mild','44')); strength.add(new Option('Strong','114'));
  const react = button('React'), clearMix = button('Clear');
  react.id='detail-react';
  const mixLabel = document.createElement('div'); mixLabel.className = 'take-label';
  row(prompts,strength); row(react,clearMix); panel.append(mixLabel);
  react.onclick = () => {
    const next = { ...settings };
    if (prompts.value) next.reactions = [layer(prompts.value as Reaction,Number(strength.value),0)];
    if (next.reactions) void change(next,true);
  };
  clearMix.onclick = () => {
    const next = { ...settings };
    delete next.reactions; prompts.value = '';
    void change(next);
  };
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
  const load = button('Load take'), clear = button('Clear'), record = button('Export WebM');
  const label = document.createElement('p'), file = document.createElement('input');
  load.id = 'detail-load'; record.id = 'detail-film';
  label.className = 'take-label'; label.setAttribute('role','status');
  file.id = 'detail-file'; file.type = 'file'; file.accept = '.json,application/json'; file.hidden = true;
  const frames = document.createElement('input'), range = document.createElement('label');
  frames.id = 'detail-frames'; frames.type = 'text'; frames.maxLength = 55;
  frames.placeholder = 'Auto · 4 poses';
  range.htmlFor = frames.id;
  let take: Take | undefined = initial?.take;
  function describe() {
    clear.hidden = !take;
    frames.value = '';
    range.textContent = 'Frames 0–' + (FPS*(take?.seconds ?? 4)-1);
    label.textContent = take
      ? 'Saved take · ' + take.seconds + 's · age ' + take.age + ' · seed ' + take.motion.seed + '. This clip uses the file’s cues and dials.'
      : 'Fresh idle · 4s · current age and dials. Load a Studio take to use its timing and gestures.';
  }
  load.onclick = () => file.click();
  file.onchange = () => {
    const selected = file.files?.[0];
    file.value = '';
    if (!selected) return;
    void run(async () => {
      if (selected.size > 4096) throw Error('Choose a take file smaller than 4 KiB.');
      take = parseTake(await selected.text());
      describe();
    });
  };
  clear.onclick = () => { take = undefined; describe(); };
  const camera = document.createElement('select');
  camera.id = 'detail-camera';
  camera.setAttribute('aria-label','Camera and lighting for the clip');
  if (canMatch) camera.add(new Option('Studio camera & light','match'));
  camera.add(new Option('Live viewer camera & light','live'));
  record.onclick = () => void run(() => render(take, camera.value === 'match'));
  describe();
  if (initial?.frames) frames.value = initial.frames;
  const film = document.createElement('strong');
  film.textContent = 'Detailed clip · 24 fps';
  panel.append(document.createElement('hr'), film, file, label);
  if (canMatch) row(camera);
  row(load, clear, record);
  if (canMatch) {
    const poses = button('Detailed poses ZIP');
    poses.id = 'detail-poses';
    const hint = document.createElement('p');
    hint.className = 'take-label';
    hint.textContent = 'Uses the Studio camera and light. Leave blank to find expressions, or enter up to eight frame numbers separated by commas.';
    poses.onclick = () => void run(() => render(take,true,frames.value));
    row(range,frames);
    row(poses);
    panel.append(hint);
  }
  const note = document.createElement('p');
  note.textContent = 'Close this panel to change age or use tools. The detailed ZIP keeps your live dials. Clips are silent.';
  panel.append(note);
  const credits = document.createElement('details'), summary = document.createElement('summary');
  summary.textContent = 'Nobody by Ediz Ege Mercan · credits';
  credits.append(summary); appendCredits(credits); panel.append(credits);

  function refresh() {
    play.textContent = held ? 'Resume' : 'Pause';
    mixLabel.textContent = reactionLabel(settings.reactions) || 'Choose a reaction or load a take below.';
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
  function change(next: Motion, playMix=false) {
    return run(async () => {
      settings = await command('motionTune', next, playMix) as Motion;
      if (playMix) held = false;
      person.motion = { ...settings };
    });
  }
  styleMenu.onchange = () => void change({ ...NATURAL, ...STYLES[styleMenu.value], ...(settings.reactions ? { reactions:settings.reactions } : {}), seed: original.seed, ...(original.offset ? {offset:original.offset} : {}) });
  reset.onclick = () => void change(original);
  perform.onclick = () => void run(async () => { await command('motionCue',action.value); held = false; });
  play.onclick = () => void run(async () => { held = await command('motionHold', !held) as boolean; });
  panel.onkeydown = e => { e.stopPropagation(); if (e.key === 'Escape') { show.click(); show.focus(); } };
  root.append(style,show,panel);
  refresh();
  return {
    lock(value: boolean) { locked = value; refresh(); },
    reveal() { if (panel.hidden) show.click(); },
  };
}
