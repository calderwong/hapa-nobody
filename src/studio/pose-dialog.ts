import { creditedFiles } from '../credits.ts';
import { CURVES_FILE, motionCurves } from '../motion/curves.ts';
import { resolve, shotSetup, type Recipe } from '../identity/recipe.ts';
import { LINEUP_FILE, type Lineup } from '../identity/lineup.ts';
import { momentLimit, posePlan, TAKE_FILE } from '../motion/poses.ts';
import { FPS, type Take } from '../motion/take.ts';
import type { Mesh } from './model.ts';
import type { Rig } from './rig.ts';
import { filename, sequenceName, zip } from './pack.ts';
import { emptySheet, place } from './print.ts';
import { poseManifest, poseRenderer } from './pose-print.ts';
import { transferControl } from './transfer.ts';
import { button, download, el, errorText, imageBlob, jsonBlob, modal, show } from './ui.ts';

// Mark exactly what is on screen, even mid-blink. Keep the order the
// artist picked and let them remove individual frames before export.
export function frameMarks(people: number, hold: () => number) {
  const frames: number[] = [], limit = momentLimit(people);
  const element = el('div',undefined,'live-options frame-marks');
  const mark = button('Mark frame',() => {
    const i = hold();
    if (!frames.includes(i) && frames.length < limit) frames.push(i);
    sync();
  });
  mark.title = 'Pause and add this frame to the pose sheet';
  const list = el('span');
  list.setAttribute('aria-label','Marked frames');
  function sync() {
    mark.disabled = frames.length >= limit;
    list.replaceChildren();
    for (const n of frames) {
      const remove = button(n + ' ×',() => { frames.splice(frames.indexOf(n),1); sync(); },'text');
      remove.setAttribute('aria-label','Unmark frame ' + n);
      list.append(remove);
    }
  }
  element.append(mark,list);
  return {
    element,
    selected: () => frames.length ? frames.join(',') : undefined,
    reset() { frames.length = 0; sync(); },
  };
}

// Allow closing a take or lineup and opening its sheet without overlapping
// the original animation, outstanding timers or either dialog's cleanup.
export function goToPoses(from: HTMLElement, mesh: Mesh, rig: Rig, r: Recipe, take: Take, group?: Lineup, frames?: string) {
  const dialog = from.closest('dialog')!;
  dialog.addEventListener('close',() => poseDialog(mesh,rig,r,take,group,frames),{once:true});
  dialog.close();
}
function poseDialog(mesh: Mesh, rig: Rig, r: Recipe, take: Take, group?: Lineup, marked?: string) {
  const { content, signal } = modal('Pose sheet','sheet-dialog pose-dialog');
  const count = group?.members.length ?? 1, limit = momentLimit(count);
  const detail = el('p',(group ? group.members.map(m=>m.name).join(' · ') : r.name) +
    '   /   Age ' + take.age + '   /   ' + FPS + ' fps   /   Seed ' + take.motion.seed,'subtle');
  const top = el('div',undefined,'live-options'), bottom = el('div',undefined,'live-options');
  const input = el('input'), image = el('canvas'), progress = el('progress'), hint = el('p','','subtle');
  input.id = 'pose-frames'; input.type = 'text'; input.maxLength = 55;
  input.setAttribute('aria-label','Frame numbers');
  hint.setAttribute('role','status');
  const label = el('label','Frames 0–' + (FPS*take.seconds-1));
  label.htmlFor = input.id;
  const apply = button('Render frames',() => void draw(input.value));
  const find = button('Find expressions',() => void draw());
  const even = button('Even spacing',() => {
    const n = Math.min(6,limit), end = FPS*take.seconds-1;
    void draw(Array.from({length:n},(_,i)=>Math.round(i*end/(n-1))).join(','));
  });
  const stem = group ? 'nobody-cast-poses' : filename(r.name) + '-poses';
  const save = button('Save sheet PNG',() => { if (sheet) download(sheet,stem+'.png'); });
  const pack = button('Save poses ZIP',async () => {
    if (!sheet || !files) return;
    save.disabled = pack.disabled = true;
    try {
      const data = await zip(files);
      if (!signal.aborted) download(data,stem+'.zip');
    } catch(e) { hint.textContent = errorText(e); }
    finally { save.disabled = pack.disabled = false; }
  },'primary');
  let sheet: Blob | undefined, files: Map<string,Blob> | undefined;
  top.append(label,input,apply,find,even);
  bottom.append(pack,save);
  const caption = el('p','Enter up to ' + limit + ' frame numbers, separated by commas. Captions show seconds. The ZIP includes individual frames, the take, settings, names and any saved reference measurements.','subtle');
  content.append(detail,top,progress,image,hint,bottom,caption);
  const transfer = __STUDIO_ONLY__ ? undefined : transferControl(r,group?.members);
  if (transfer) content.append(transfer.body);
  image.setAttribute('aria-label','Pose sheet at the selected times');
  input.onkeydown = e => { if (e.key === 'Enter') apply.click(); };
  input.oninput = () => { if (transfer) transfer.body.hidden = true; save.disabled = pack.disabled = true; hint.textContent = 'Render these frames to update the sheet.'; };
  async function draw(frames?: string) {
    if (transfer) transfer.body.hidden = true;
    for (const control of [input,apply,find,even,save,pack]) control.disabled = true;
    try {
      const plan = posePlan(r,take,group,frames);
      input.value = plan.moments.join(', ');
      const tileAt = poseRenderer(mesh,rig,r,plan);
      files = creditedFiles();
      sheet = undefined;
      files.set(group ? LINEUP_FILE : 'identity.nobody.json',jsonBlob(group ?? r));
      files.set(TAKE_FILE,jsonBlob(take));
      files.set(CURVES_FILE,jsonBlob(motionCurves(resolve(r),take)));
      files.set('manifest.json',jsonBlob(poseManifest(r,plan,group)));
      files.set('setup.nobody-shots.json',jsonBlob(shotSetup(r)));
      progress.value = 0; progress.max = plan.shots.length; progress.hidden = false;
      hint.textContent = 'Rendering poses…';
      image.hidden = true;
      const picture = emptySheet(plan);
      for (let i=0; i<plan.shots.length; i++) {
        await new Promise(resolve=>setTimeout(resolve,0));
        if (signal.aborted) return;
        const tile = tileAt(i);
        place(picture,plan,i,tile);
        files.set(sequenceName(i),await imageBlob(tile));
        progress.value = i+1;
      }
      if (signal.aborted) return;
      sheet = await imageBlob(picture);
      files.set('sheet.png',sheet);
      show(image,picture); image.hidden = false;
      transfer?.set(take,plan.moments.join(','));
      hint.textContent = plan.shots.length + ' frames · ' + plan.width + ' × ' + plan.height + ' px';
      save.disabled = pack.disabled = false;
    } catch (e) { hint.textContent = errorText(e); }
    finally {
      for (const control of [input,apply,find,even]) control.disabled = false;
      progress.hidden = true;
    }
  }
  void draw(marked);
}
