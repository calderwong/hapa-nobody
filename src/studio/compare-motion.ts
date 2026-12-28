import { upgrade, original, resolve, parseRecipe, MAX_BYTES, type Recipe } from '../identity/recipe.ts';
import { NATURAL, motionSeed } from '../identity/motion.ts';
import { PRESETS, preset } from '../identity/shots.ts';
import { Player } from '../motion/player.ts';
import { isCue } from '../motion/behavior.ts';
import type { Mesh } from './model.ts';
import { LiveSurface, type Rig } from './rig.ts';
import { render } from './render.ts';
import { surface } from './surface.ts';
import { button, el, errorText, modal, show, download, jsonBlob } from './ui.ts';
import { actionMenu } from './motion-panel.ts';
import { lineup, LINEUP_FILE } from '../identity/lineup.ts';

type Member = { r: Recipe; canvas: HTMLCanvasElement; actor: Player; live: LiveSurface };
export function compareMotion(mesh: Mesh, rig: Rig, lead: Recipe) {
  const { content, signal } = modal('Motion comparison', 'compare-motion');
  const grid = el('div', undefined, 'live-grid');
  const row = el('div', undefined, 'live-options');
  const control = el('div', undefined, 'live-options');
  const mode = el('select'), people = el('select'), action = el('select');
  mode.setAttribute('aria-label', 'Playback mode');
  mode.add(new Option('Same performance', 'sync'));
  mode.add(new Option('Individual performances', 'own'));
  people.setAttribute('aria-label', 'People to compare');
  people.add(new Option('Original + current', 'pair'));
  people.add(new Option('Original + studio faces', 'presets'));
  action.setAttribute('aria-label', 'Action for comparison');
  actionMenu(action);
  const info = el('p', '', 'subtle'), error = el('p', '', 'error'), clock = el('span','','mono');
  const file = el('input');
  file.type = 'file'; file.multiple = true; file.accept = '.json,application/json'; file.hidden = true;
  file.setAttribute('aria-label', 'Compare saved recipes');
  file.id = 'motion-files';
  const add = button('Add recipes', () => file.click());
  const base = original();
  const primary = JSON.stringify(resolve(lead)) === JSON.stringify(resolve(base)) ? preset('Rowan') : lead;
  const defaults = [base, primary];
  let members: Member[] = [], extra: Recipe[] = [];
  let playing = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  let request = 0, then = 0, dirty = false;
  const play = button('', () => { playing = !playing; refresh(); });
  play.id = 'pair-play';
  const reset = button('Replay', () => {
    for (const m of members) m.actor = new Player(resolve(m.r), m.r.view.age);
    playing = true; refresh();
  });
  const cue = button('Perform', () => {
    const key = action.value;
    if (!isCue(key)) return;
    for (const m of members) m.actor.cue(key);
    playing = true; refresh();
  });
  const save = button('Save lineup', () => {
    try {
      download(jsonBlob(lineup(members.map(m => m.r), false, true)), LINEUP_FILE);
    } catch (e) { error.textContent = errorText(e); }
  });
  row.append(mode, people, add, file, save);
  control.append(play, reset, action, cue, clock);
  content.append(row, grid, control, info, error);

  function draw(now: number) {
    request = 0;
    if (signal.aborted || document.hidden) return;
    const dt = then ? Math.min(.14, (now - then) / 1000) : 0;
    if (dirty || !then || dt >= 1 / (members.length > 2 ? 20 : 25) - .002) {
      then = now; dirty = false;
      const same = mode.value === 'sync';
      const shared = members[1].actor;
      if (same && playing) shared.advance(dt);
      for (const m of members) {
        if (!same && playing) m.actor.advance(dt);
        const pose = same ? shared.frame : m.actor.frame;
        const size = Math.max(156, Math.min(playing ? members.length > 2 ? 288 : 376 : 640, 4 * Math.round(m.canvas.clientWidth * devicePixelRatio / 4)));
        show(m.canvas, render(m.live.update(pose), m.r.view, size, members.length > 2 && playing));
      }
      clock.textContent = shared.seconds.toFixed(1) + ' s';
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
    const same = mode.value === 'sync';
    const lineupFaces = people.value === 'presets' ? [...defaults, ...PRESETS
      .filter(name => name !== 'Original').map(preset).filter(r => r.seed !== primary.seed).slice(0,2)] :
      people.value === 'files' ? [...defaults,...extra] : defaults;
    grid.replaceChildren();
    grid.style.setProperty('--members', String(lineupFaces.length));
    members = lineupFaces.map((person, i) => {
      const r = structuredClone(person);
      r.view = { ...lead.view, age: same ? lead.view.age : person.view.age, yaw: 0, pitch: 0, zoom: 105, finish: 'portrait' };
      if (same) upgrade(r).motion = { ...(primary.motion ?? NATURAL), seed: motionSeed(primary.motion, primary.seed) };
      const face = resolve(r), canvas = el('canvas'), figure = el('figure');
      const label = (i ? r.name : 'Original') + ' · ' + r.view.age + 'y';
      canvas.setAttribute('aria-label', label);
      canvas.width = 240; canvas.height = 300;
      figure.append(canvas, el('figcaption', label));
      grid.append(figure);
      return { r, canvas, actor: new Player(face,r.view.age), live: new LiveSurface(mesh, rig, surface(mesh, face, r.view.age)) };
    });
    info.textContent = same ? 'One performance drives every face at the same age. Compare eyelids, cheeks, mouth and silhouette.' :
      'Each face uses its own age, seed and idle settings. Perform cues everyone together.';
    refresh();
  }
  file.onchange = async () => {
    const files = Array.from(file.files ?? []);
    file.value = '';
    if (!files.length) return;
    try {
      if (files.length > 3 || files.some(f => f.size > MAX_BYTES)) throw Error('Choose up to three individual recipes, each at most 16 KiB.');
      const added = await Promise.all(files.map(async f => parseRecipe(await f.text())));
      if (signal.aborted) return;
      lineup([...defaults,...added], false, true);
      extra = added;
      error.textContent = '';
      if (people.length === 2) people.add(new Option('Original + selected', 'files'));
      people.value = 'files';
      rebuild();
    } catch (e) { error.textContent = 'Cannot compare. ' + errorText(e); }
  };
  mode.onchange = people.onchange = rebuild;
  document.addEventListener('visibilitychange', refresh, {signal});
  signal.addEventListener('abort', () => cancelAnimationFrame(request), {once:true});
  rebuild();
}
