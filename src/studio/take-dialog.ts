import { resolve, type Recipe } from '../identity/recipe.ts';
import { FPS, parseTake, takeFor, TakePlayer, type Take } from '../motion/take.ts';
import { type Cue } from '../motion/behavior.ts';
import type { Mesh } from './model.ts';
import { LiveSurface, type Rig } from './rig.ts';
import { render } from './render.ts';
import { surface } from './surface.ts';
import { button, el, errorText, modal, show, download, jsonBlob } from './ui.ts';
import { reactionLabel } from '../motion/repertoire.ts';
import { actionMenu } from './motion-panel.ts';
import { animatedPng, videoWriter, type Writer } from './film.ts';
import { transferControl } from './transfer.ts';
import { CURVES_FILE, motionCurves } from '../motion/curves.ts';
import { frameMarks, goToPoses } from './pose-dialog.ts';
import { filename } from './pack.ts';

export function takeDialog(mesh: Mesh, rig: Rig, r: Recipe, saved?: Take) {
  const { content, signal } = modal('Record a take', 'take-dialog');
  const face = resolve(r);
  const canvas = el('canvas'), grid = el('div', undefined, 'take-grid'), panel = el('div');
  canvas.width = 320; canvas.height = 400;
  canvas.setAttribute('aria-label', r.name + ' · take preview');
  const details = el('p','','subtle');
  const info = el('p','', 'subtle'), error = el('p', '', 'error');
  const progress = el('progress'), bar = el('input'), clock = el('output','','mono');
  const duration = el('select'), format = el('select'), first = el('select'), second = el('select');
  const playback = el('div', undefined, 'live-options');
  let take = saved ?? takeFor(r);
  const name = filename(r.name);
  for (const seconds of [4,8,12]) duration.add(new Option(seconds + ' seconds', String(seconds)));
  format.add(new Option('WebM · 512 × 640', 'webm'));
  format.add(new Option('Animated PNG · 320 × 400', 'png'));
  if (!globalThis.VideoEncoder) { format.options[0].disabled = true; format.value = 'png'; }
  for (const menu of [first,second]) { menu.add(new Option('Natural idle','')); actionMenu(menu); }
  function field(id: string, text: string, menu: HTMLSelectElement) {
    const row = el('div', undefined, 'field'), label = el('label', text);
    menu.id = id; label.htmlFor = id;
    row.append(label, menu);
    panel.append(row);
    return label;
  }
  field('take-duration','Duration', duration);
  field('take-first', 'At 1.0 s', first);
  const when = field('take-second','',second);
  field('take-format','Silent clip', format);
  bar.type = 'range'; bar.min = '0'; bar.value = '0'; bar.step = '1';
  bar.id = 'take-seek'; bar.setAttribute('aria-label','Frame');
  const file = el('input');
  file.type = 'file'; file.accept = '.json,application/json'; file.hidden = true;
  file.id = 'take-file';
  let animation = 0, playing = false, start = 0, busy = false, frame = 0;
  let actor: TakePlayer, model: LiveSurface, age = -1;
  const play = button('Play', () => {
    if (playing) { stop(); return; }
    if (frame >= take.seconds * FPS - 1) display(0);
    playing = true; play.textContent = 'Pause';
    start = performance.now() - frame * 1000 / FPS;
    animation = requestAnimationFrame(step);
  });
  play.id = 'take-play';
  playback.append(play, bar, clock);
  const choose = button('Load take', () => file.click());
  const save = button('Save take', () => download(jsonBlob(take), name + '.nobody-take.json'));
  const reset = button('Use current dials', () => { take = takeFor(r); redraw(); }, 'text');
  const encode = button('Export clip', exportClip, 'primary');
  encode.id = 'encode';
  const buttons = el('div',undefined,'live-options');
  const marks = frameMarks(1,() => { stop(); return frame; });
  const poses = button('Pose sheet',() => goToPoses(content,mesh,rig,r,take,undefined,marks.selected()));
  poses.id = 'take-poses';
  const data = button('Motion data',() => download(jsonBlob(motionCurves(face,take)),CURVES_FILE));
  data.title = 'Export sampled face, gaze, jaw, head and breathing curves as JSON';
  buttons.append(save, choose, file, poses, data, reset);
  const lead = el('div');
  lead.append(canvas,playback,marks.element);
  panel.append(details,buttons,info,encode,progress,error);
  const transfer = __STUDIO_ONLY__ ? undefined : transferControl(r);
  if (transfer) panel.append(transfer.body);
  grid.append(lead,panel);
  content.append(grid);
  function stop() {
    playing = false; cancelAnimationFrame(animation); play.textContent = 'Play';
  }
  function step(now: number) {
    if (!playing || signal.aborted || document.hidden) { stop(); return; }
    const last = take.seconds * FPS - 1;
    const target = Math.min(last, Math.max(0,Math.floor((now-start)*FPS/1000)));
    if (target !== frame) display(target);
    if (target === last) stop();
    else animation = requestAnimationFrame(step);
  }
  function display(index: number) {
    frame = index;
    bar.value = String(index);
    clock.value = '#' + index + ' · ' + (index / FPS).toFixed(2) + ' s';
    show(canvas, render(model.update(actor.sample(index)), r.view, 320));
  }
  function redraw() {
    stop();
    marks.reset();
    transfer?.set(take);
    duration.value = String(take.seconds); first.value = take.first ?? ''; second.value = take.second ?? '';
    when.textContent = 'At ' + (take.seconds/2+.5).toFixed(1) + ' s';
    details.textContent = r.name + ' · age ' + take.age + ' · motion seed ' + take.motion.seed + (take.motion.offset ? ' · idle start ' + take.motion.offset + ' s' : '') + ' · ' + FPS + ' fps';
    if (take.motion.reactions) details.textContent += ' · '+reactionLabel(take.motion.reactions);
    info.textContent = 'A take carries age, motion settings and cues. Load it on another face to repeat the performance with that face’s camera and lighting.';
    error.textContent = '';
    bar.max = String(take.seconds * FPS - 1);
    progress.hidden = true;
    actor = new TakePlayer(face, take);
    if (age !== take.age) {
      age = take.age;
      model = new LiveSurface(mesh, rig, surface(mesh, face, age));
    }
    display(0);
  }
  bar.oninput = () => { stop(); display(bar.valueAsNumber); };
  duration.onchange = first.onchange = second.onchange = () => {
    take = { ...take, seconds: Number(duration.value) as Take['seconds'],
      first: (first.value || null) as Cue | null, second: (second.value || null) as Cue | null };
    redraw();
  };
  file.onchange = async () => {
    const f = file.files?.[0]; file.value = '';
    if (!f) return;
    try {
      if (f.size > 4096) throw Error('Take exceeds 4 KiB.');
      const t = parseTake(await f.text());
      if (signal.aborted || busy) return;
      take = t; redraw();
    } catch (e) { error.textContent = 'Unchanged. ' + errorText(e); }
  };
  const controls = [bar,play,duration,first,second,format,choose,reset,save,poses,data];
  let cancel = false;
  async function exportClip() {
    if (busy) { cancel = true; return; }
    busy = true; cancel = false; stop();
    marks.element.hidden = true;
    if (transfer) transfer.body.hidden = true;
    for (const c of controls) c.disabled = true;
    encode.textContent = 'Cancel export';
    error.textContent = '';
    const count = take.seconds * FPS, webm = format.value === 'webm', width = webm ? 512 : 320;
    progress.hidden = false; progress.max = count; progress.value = 0;
    let writer: Writer | undefined;
    try {
      writer = webm ? await videoWriter(width, width*1.25, count) : animatedPng(count);
      const renderTake = new TakePlayer(face, take);
      for (let i = 0; i < count; i++) {
        if (cancel || signal.aborted) return;
        const shot = render(model.update(renderTake.sample(i)), r.view, width);
        await writer.add(shot, i);
        if (i % 3 === 0) {
          show(canvas, shot);
          progress.value = i + 1;
          bar.value = String(i); clock.value = (i/FPS).toFixed(2) + ' s';
          await new Promise(resolve => setTimeout(resolve, 0));
        }
      }
      const blob = await writer.finish();
      if (!signal.aborted && !cancel) {
        download(blob, name + '-take.' + (webm ? 'webm' : 'png'));
        info.textContent = count + ' frames · ' + (blob.size/1048576).toFixed(1) + ' MiB. Save take to repeat these cues.';
      }
    } catch (e) { if (!signal.aborted) error.textContent = errorText(e); }
    finally {
      writer?.close(); busy = false;
      if (!signal.aborted) {
        for (const c of controls) c.disabled = false;
        marks.element.hidden = false;
        if (transfer) transfer.body.hidden = false;
        encode.textContent = 'Export clip';
        progress.hidden = true;
        if (cancel) info.textContent = 'Export cancelled.';
        display(frame);
      }
    }
  }
  signal.addEventListener('abort', () => { cancel = true; stop(); }, {once:true});
  redraw();
}
