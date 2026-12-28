import { upgrade, original, resolve, parseRecipe, MAX_BYTES, type Recipe } from '../identity/recipe.ts';
import { NATURAL, motionSeed } from '../identity/motion.ts';
import { PRESETS, preset } from '../identity/shots.ts';
import { CURVES_FILE, motionCurves } from '../motion/curves.ts';
import { greeting, mixer } from './reaction-panel.ts';
import { reactionLabel } from '../motion/repertoire.ts';
import { studyTake } from '../motion/study.ts';
import { Player } from '../motion/player.ts';
import { isCue } from '../motion/behavior.ts';
import type { Mesh } from './model.ts';
import { LiveSurface, type Rig } from './rig.ts';
import { render } from './render.ts';
import { surface } from './surface.ts';
import { button, el, errorText, modal, show, download, jsonBlob } from './ui.ts';
import { actionMenu } from './motion-panel.ts';
import { lineup, LINEUP_FILE, type Lineup } from '../identity/lineup.ts';

import { castPanel } from './cast-panel.ts';
import { frameMarks, goToPoses } from './pose-dialog.ts';
import { FPS, parseTake, takeFor, TakePlayer, type Take } from '../motion/take.ts';

type Member = { source: Recipe; r: Recipe; canvas: HTMLCanvasElement; actor: Player; live: LiveSurface };
export interface CompareOptions {
  edit?: (recipe: Recipe) => void;
  sheet?: (cast: Lineup) => void;
  generate?: boolean;
  saved?: Lineup;
  study?: boolean;
}

export function compareMotion(mesh: Mesh, rig: Rig, lead: Recipe, options: CompareOptions = {}) {
  const { content, signal, close } = modal(options.study ? 'Four faces in motion' : options.generate ? 'Generate a cast' : 'Motion comparison', 'compare-motion');
  const grid = el('div', undefined, 'live-grid');
  const row = el('div', undefined, 'live-options');
  const control = el('div', undefined, 'live-options');
  const mode = el('select'), people = el('select'), action = el('select');
  mode.setAttribute('aria-label','Playback mode');
  mode.add(new Option('Same performance','sync'));
  mode.add(new Option('Individual performances','own'));
  mode.add(new Option('Reaction mix · 8 s','mix'));
  mode.add(new Option('Natural idle · 12 s','idle'));
  mode.add(new Option('Laugh & brow raise · 4 s','acting'));
  people.setAttribute('aria-label','People to compare');
  people.add(new Option('Original + current','pair'));
  people.add(new Option('Original + studio faces','presets'));
  people.add(new Option('Generate a cast','cast'));
  if (options.saved) people.add(new Option(options.study ? 'Film cast' : 'Saved lineup','saved'));
  people.value = options.saved ? 'saved' : options.generate ? 'cast' : 'pair';
  if (options.generate || options.saved?.ownAges) mode.value = 'own';
  if (options.study) mode.value = location.hash==='#reactions' ? 'mix' : __STUDIO_ONLY__ ? 'own' : 'idle';
  action.setAttribute('aria-label','Action for comparison');
  actionMenu(action);
  const info = el('p','','subtle'), error = el('p','','error'), clock = el('span','','mono');
  error.setAttribute('role','alert');
  const file = el('input'), takeFile = el('input');
  for (const f of [file,takeFile]) { f.type='file'; f.accept='.json,application/json'; f.hidden=true; }
  file.multiple = true;
  file.setAttribute('aria-label','Compare saved recipes');
  file.id = 'motion-files'; takeFile.id = 'compare-take-file';
  const add = button('Add recipes', () => file.click());
  const load = button('Load take', () => takeFile.click());
  const base = original();
  // The first (original) face supplies the sheet camera. Match the live
  // take's framing when the editor is using a custom shot or sheet size.
  base.view = { ...lead.view, age:base.view.age };
  base.sheet = structuredClone(lead.sheet);
  const primary = JSON.stringify(resolve(lead)) === JSON.stringify(resolve(base)) ? preset('Rowan') : lead;
  const defaults = [base,primary];
  const candidates = PRESETS.filter(name => name !== 'Original').map(preset)
    .filter(r => r.seed !== primary.seed).slice(0,2);
  const cast = castPanel(lead,rebuild);
  let members: Member[] = [], extra: Recipe[] = [];
  let playing = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  let request = 0, then = 0, dirty = false, leadIndex = 1;
  let loaded: Take | undefined, take: Take | undefined, performance: TakePlayer | undefined, time = 0;
  const play = button('', () => {
    if (!playing && take && performance && time >= take.seconds - 1/FPS) time = 0;
    playing = !playing; refresh();
  });
  play.id = 'pair-play';
  const reset = button('Replay', () => {
    time = 0;
    for (const m of members) m.actor = new Player(resolve(m.r),m.r.view.age);
    playing = true; refresh();
  });
  const cue = button('Perform', () => {
    const key = action.value;
    if (!isCue(key) || performance) return;
    for (const m of members) m.actor.cue(key);
    playing = true; refresh();
  });
  // Save the actual cast independently of a temporary performance preview.
  // A synchronized side-by-side is an intentional shared setup.
  const group = () => {
    if (people.value === 'saved' && options.saved) return options.saved;
    return lineup(members.map(m => people.value === 'cast' || performance ? m.source : m.r), false, true);
  };
  const save = button('Save lineup', () => {
    try { download(jsonBlob(group()),LINEUP_FILE); }
    catch (e) { error.textContent = errorText(e); }
  });
  row.append(mode,people,add,file,load,takeFile,save);
  if (options.sheet) row.append(button('Still sheet', () => {
    const selection = group();
    content.closest('dialog')!.addEventListener('close', () => options.sheet!(selection), {once:true});
    close();
  }));
  const poses = button('Pose sheet', () => {
    const faces = group();
    const shot = take ?? takeFor(members[leadIndex].r);
    goToPoses(content,mesh,rig,faces.members[0],shot,faces,marks.selected());
  });
  poses.id = 'comparison-poses';
  poses.title = 'Use the loaded take or a fresh idle from the leading face. The same take drives each row.';
  const saveTake = button('Save take', () => {
    if (take) download(jsonBlob(take),'performance.nobody-take.json');
  });
  const data = button('Motion data',() => {
    if (take) download(jsonBlob(motionCurves(resolve(members[leadIndex].r),take)),CURVES_FILE);
  });
  data.title = 'Export head, eyes, jaw, muscles and breathing at 24 fps as JSON';
  const seek = el('input');
  seek.type = 'range'; seek.min = '0'; seek.step = '1'; seek.id = 'compare-seek';
  seek.setAttribute('aria-label','Comparison frame');
  seek.oninput = () => {
    playing = false; time = seek.valueAsNumber / FPS; refresh();
  };
  const marks = frameMarks(2,() => {
    playing = false; refresh();
    return seek.valueAsNumber;
  });
  control.append(play,reset,action,cue,marks.element,poses,saveTake,data,clock);
  const byline = el('p',undefined,'study-credit');
  const credit = (text:string, url:string) => {
    const a = el('a',text);
    a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer';
    return a;
  };
  byline.append('Based on ',credit('Nobody','https://github.com/EddizEge/nobody'),' by ',
    credit('Ediz Ege Mercan','https://github.com/EddizEge'),'   ·   ',
    credit('Original film','https://lab.edizegemercan.com/posts/nobody/#film'));
  let selected = lead.motion?.reactions ?? greeting();
  const mix = mixer('compare-reaction',next=>{
    mode.value = next.length ? 'mix' : 'own';
    selected = next.length ? next : greeting();
    playing = true;
    marks.reset(); rebuild();
  },()=>{time=0; playing=true; refresh();});
  content.append(byline,row,cast.element,grid,seek,control,mix.box,info,error);

  function draw(now: number) {
    request = 0;
    if (signal.aborted || document.hidden) return;
    const dt = then ? Math.min(.16,(now - then) / 1000) : 0;
    if (dirty || !then || dt >= 1 / (members.length > 2 ? 20 : 25) - .002) {
      then = now; dirty = false;
      const same = mode.value === 'sync', shared = members[leadIndex].actor;
      if (same && playing) shared.advance(dt);
      if (performance && take && playing) {
        time = Math.min(take.seconds,time+dt);
        if (time >= take.seconds) { playing = false; play.textContent = 'Play'; }
      }
      const index = take ? Math.min(take.seconds*FPS-1,Math.floor(time*FPS+1e-7)) : 0;
      const recorded = performance?.sample(index);
      for (const m of members) {
        if (!same && !recorded && playing) m.actor.advance(dt);
        const pose = recorded ?? (same ? shared.frame : m.actor.frame);
        const size = Math.max(156, Math.min(playing ? members.length > 2 ? 288 : 376 : 640, 4*Math.round(m.canvas.clientWidth*devicePixelRatio/4)));
        show(m.canvas, render(m.live.update(pose),m.r.view,size,members.length > 2 && playing));
      }
      if (take) {
        seek.value = String(index);
        clock.textContent = 'Frame ' + index + ' · ' + (index/FPS).toFixed(2) + ' s';
      } else clock.textContent = shared.seconds.toFixed(1) + ' s';
    }
    if (playing) request = requestAnimationFrame(draw);
  }
  function refresh() {
    play.textContent = playing ? 'Pause' : 'Play';
    if (request) cancelAnimationFrame(request);
    then = 0; dirty = true;
    if (!signal.aborted && !document.hidden) request = requestAnimationFrame(draw);
  }
  function rebuild() {
    const same = mode.value === 'sync', generated = people.value === 'cast';
    const saved = people.value === 'saved' ? options.saved : undefined;
    take = mode.value === 'take' ? loaded :
      mode.value === 'idle' || mode.value === 'acting' ? studyTake(mode.value === 'acting') : undefined;
    if (mode.value==='mix') {
      take = studyTake(false);
      take.seconds = 8;
      take.age = saved ? saved.members[0].view.age : lead.view.age;
      take.motion = {...take.motion,offset:5,reactions:selected};
    }
    mix.sync(mode.value==='mix' ? selected : []);
    seek.hidden = saveTake.hidden = data.hidden = marks.element.hidden = !take;
    if (take) seek.max = String(take.seconds * FPS-1);
    cast.element.hidden = !generated;
    const faces = generated ? cast.members() : saved ? saved.members :
      people.value === 'presets' ? [...defaults,...candidates] :
      people.value === 'files' ? [...defaults,...extra] : defaults;
    leadIndex = generated || saved ? 0 : 1;
    const driver = faces[leadIndex];
    const direction = resolve(driver);
    time = 0;
    performance = take ? new TakePlayer(direction,take) : undefined;
    action.disabled = cue.disabled = action.hidden = cue.hidden = !!performance;
    grid.replaceChildren();
    grid.style.setProperty('--members',String(faces.length));
    members = faces.map(source => {
      const r = structuredClone(source);
      const age = take?.age ?? (same ? lead.view.age : source.view.age);
      r.view = take ? { ...lead.view, age, finish:'portrait' } :
        { ...lead.view, age, yaw:0, pitch:0, zoom:105, finish:'portrait' };
      if (same) upgrade(r).motion = { ...(driver.motion ?? NATURAL), seed:motionSeed(driver.motion, driver.seed) };
      const face = resolve(r), canvas = el('canvas'), figure = el('figure');
      const label = r.name + ' · ' + age + 'y';
      canvas.setAttribute('aria-label',label);
      canvas.width = 240; canvas.height = 300;
      figure.append(canvas,el('figcaption',label));
      if (options.edit) {
        const edit = button('Edit', () => { close(); options.edit!(structuredClone(source)); }, 'text');
        edit.setAttribute('aria-label','Edit ' + source.name);
        figure.append(edit);
      }
      grid.append(figure);
      return {source,r,canvas,actor:new Player(face,age),live:new LiveSurface(mesh,rig,surface(mesh,face,age))};
    });
    const description = reactionLabel(take?.motion.reactions);
    const motion = take ? (description ? description+' · ' : '')+'Same take · ' + take.seconds + ' s · seed ' + take.motion.seed +
      '. Drag the timeline to hold a frame. Choose Individual performances to see each person’s own idle.' :
      same ? 'One performance drives every face at the same age. Compare eyelids, cheeks, mouth and silhouette.' :
      'Each face uses its own age, seed and idle settings. Perform cues everyone together.';
    info.textContent = generated ? 'Your face is first. Spread varies the next three. Uncheck a category to keep it. ' + motion +
      ' Save lineup keeps the editable faces and reference measurements.' : motion;
    error.textContent = '';
    refresh();
  }
  takeFile.onchange = async () => {
    const f = takeFile.files?.[0];
    takeFile.value = '';
    if (!f) return;
    try {
      if (f.size > 4096) throw Error('Choose a take of at most 4 KiB.');
      const parsed = parseTake(await f.text());
      if (signal.aborted) return;
      marks.reset(); loaded = parsed;
      if (!mode.querySelector('option[value="take"]')) mode.add(new Option('Saved take','take'));
      mode.value = 'take'; playing = !matchMedia('(prefers-reduced-motion: reduce)').matches;
      rebuild();
    } catch (e) { error.textContent = 'Cannot load take. ' + errorText(e); }
  };
  file.onchange = async () => {
    const files = Array.from(file.files ?? []);
    file.value = '';
    if (!files.length) return;
    try {
      if (files.length > 3 || files.some(f => f.size > MAX_BYTES)) throw Error('Choose up to three individual recipes, each at most 16 KiB.');
      const added = await Promise.all(files.map(async f => parseRecipe(await f.text())));
      if (signal.aborted) return;
      lineup([...defaults,...added],false,true);
      extra = added;
      if (!people.querySelector('option[value="files"]')) people.add(new Option('Original + selected','files'));
      people.value = 'files';
      rebuild();
    } catch (e) { error.textContent = 'Cannot compare. ' + errorText(e); }
  };
  mode.onchange = () => {
    marks.reset();
    playing = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    rebuild();
  };
  people.onchange = rebuild;
  document.addEventListener('visibilitychange',refresh,{signal});
  window.addEventListener('resize',refresh,{signal});
  signal.addEventListener('abort', () => cancelAnimationFrame(request), {once:true});
  rebuild();
}
