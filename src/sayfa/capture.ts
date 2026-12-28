import { creditedFiles } from '../credits.ts';
import type { PerformanceLink } from '../motion/launch.ts';
import { CURVES_FILE, motionCurves } from '../motion/curves.ts';
import { detailedPoses, TAKE_FILE } from '../motion/poses.ts';
import { poseManifest } from '../studio/pose-print.ts';
import { jsonBlob } from '../studio/ui.ts';
import { FPS, TAKE, type Take } from '../motion/take.ts';
import { motionSeed, NATURAL } from '../identity/motion.ts';
import { motionControls } from './motion-controls.ts';
import { captureRecipe, detailShots, type DetailedViews } from '../identity/detail.ts';
import { applySetup, DETAIL_SCHEMA, original, type Identity } from '../identity/recipe.ts';
import { plan, type Plan } from '../identity/shots.ts';
import { emptySheet, place } from '../studio/print.ts';
import { sequenceName, zip } from '../studio/pack.ts';
import { icYas } from '../yas/yas.ts';

type Command = (op: string, ...params: unknown[]) => Promise<unknown>;
type TurnOutput = { images: Blob[]; age: number };
function save(blob: Blob, filename: string) {
  const a = document.createElement('a');
  a.download = filename;
  a.href = URL.createObjectURL(blob);
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}
function shownAge(age: number) {
  let closest = 8;
  for (let i = 9; i <= 90; i++) if (Math.abs(icYas(i) - age) < Math.abs(icYas(closest) - age)) closest = i;
  return closest;
}

// Use the same captions, ordering and bounding rules as the editor. Preserve
// full resolution in the individual files when a wide sheet needs smaller tiles.
async function contactSheet(images: Blob[], layout: Plan, stopped: () => boolean) {
  const sheet = emptySheet(layout);
  const c = document.createElement('canvas');
  c.width = layout.scale;
  c.height = layout.scale * 1.25;
  const context = c.getContext('2d', { willReadFrequently: true })!;
  for (let i = 0; i < images.length; i++) {
    if (stopped()) return;
    const bmp = await createImageBitmap(images[i]);
    try {
      context.drawImage(bmp, 0, 0, c.width, c.height);
      const tile = context.getImageData(0, 0, c.width, c.height);
      place(sheet, layout, i, tile);
    } finally { bmp.close(); }
  }
  c.width = sheet.width; c.height = sheet.height;
  context.putImageData(new ImageData(sheet.data, c.width, c.height), 0, 0);
  const png = await new Promise<Blob>((resolve, reject) => c.toBlob(b => {
    if (b) resolve(b);
    else reject(Error('Could not encode the detailed sheet.'));
  }, 'image/png'));
  c.width = c.height = 1;
  return { png, width: sheet.width, height: sheet.height, scale: layout.scale, labelHeight: layout.labelHeight };
}

/** Active only for studio launches. A single readback saves the current frame.
 * A set is an explicit, bounded request to the same renderer on the same tab. */
export function captureControl(command: Command, person: Identity, config?: DetailedViews, full = false, initial?: PerformanceLink) {
  const root = document.createElement('div');
  const style = document.createElement('style');
  root.id = 'save-frame';
  root.hidden = true;
  style.textContent = `
    #save-frame { position: fixed; z-index: 3; top: calc(env(safe-area-inset-top) + 14px);
      inset-inline: 0; width: fit-content; margin-inline: auto; white-space: nowrap; text-align: center; }
    #save-frame button, #save-frame output:not(:empty), #save-frame dialog {
      border: 1px solid #f6c96d75; border-radius: 7px; padding: 8px 12px;
      background: #101927eb; color: #f6d697; font: 500 13px system-ui; }
    #save-frame button { cursor: pointer; margin: 0 2px; }
    #save-frame button:disabled { opacity: .6; cursor: wait; }
    #save-frame output:not(:empty) { display: block; max-width: 70vw; white-space: normal; margin: 5px auto; }
    #save-frame dialog { padding: 20px; white-space: normal; line-height: 1.6; max-width: 80vw; }
    #save-frame dialog::backdrop { background: #05091177; }
    #save-frame progress { display: block; width: 100%; margin: 14px auto; accent-color: #f6c96d; }
    @media(max-width: 420px) { #save-frame button { padding: 8px 6px; font-size: 11px; } }
  `;
  const frame = document.createElement('button'), series = document.createElement('button');
  const status = document.createElement('output');
  const dialog = document.createElement('dialog'), message = document.createElement('div');
  const progress = document.createElement('progress'), cancel = document.createElement('button');
  dialog.setAttribute('aria-label', 'Detailed references');
  frame.textContent = 'Save frame PNG';
  frame.title = 'Save the detailed viewer image without the controls';
  const lock = (busy: boolean) => { frame.disabled = series.disabled = busy; motion.lock(busy); };
  const report = (e: unknown) => {
    status.textContent = e instanceof Error ? e.message.split('\n')[0].slice(0, 160) : 'Capture failed.';
  };
  frame.onclick = async () => {
    if (frame.disabled) return;
    lock(true);
    status.textContent = '';
    try {
      const image = await command('resim');
      if (!(image instanceof Blob) || image.type !== 'image/png') throw Error('No detailed frame.');
      save(image, 'nobody-' + person.seed + '-frame.png');
    } catch (e) { report(e); } finally { lock(false); }
  };
  root.append(style, frame);
  let cancelled = false, movie = false;
  dialog.append(message, progress, cancel);
  root.append(dialog);
  const requestStop = () => {
    cancelled = true;
    cancel.disabled = true;
    message.textContent = movie ? 'Stopping after this frame…' : 'Stopping after this view…';
    void command('cancelViews').catch(report);
  };
  dialog.oncancel = e => { e.preventDefault(); requestStop(); };
  cancel.onclick = requestStop;
  const begin = (clip: boolean, total: number) => {
    lock(true);
    movie = clip;
    cancel.disabled = cancelled = false;
    cancel.textContent = 'Cancel';
    status.textContent = '';
    message.textContent = movie ? 'Preparing a detailed take…' : 'Preparing detailed views…';
    progress.max = total;
    progress.value = 0;
    dialog.showModal();
  };
  const end = () => {
    if (cancelled) status.textContent = 'Capture cancelled.';
    dialog.close();
    lock(false);
  };
  async function poses(take: Take, frames: string) {
    if (!config) throw Error('Open a Studio face first.');
    const { setup, replay, layout } = detailedPoses(person,config,full,take,frames.trim() || undefined);
    progress.max = Math.max(...layout.moments)+1;
    const images = await command('motionFilm',JSON.stringify(take),JSON.stringify(config),layout.moments.join(','));
    if (!images || cancelled) { cancelled = true; return; }
    if (!Array.isArray(images) || images.length !== layout.moments.length ||
        !images.every(item => item instanceof Blob && item.type === 'image/png'))
      throw Error('The detailed pose set did not finish.');
    message.textContent = 'Assembling the pose sheet…';
    const sheet = await contactSheet(images,layout,() => cancelled);
    if (!sheet || cancelled) return;
    const files = creditedFiles();
    images.forEach((image,i) => files.set(sequenceName(i),image));
    files.set('sheet.png',sheet.png);
    files.set('identity.nobody.json',jsonBlob(replay));
    files.set('setup.nobody-shots.json',jsonBlob(setup));
    files.set(TAKE_FILE,jsonBlob(take));
    files.set(CURVES_FILE,jsonBlob(motionCurves(person,take)));
    files.set('manifest.json',jsonBlob({ ...poseManifest(replay,layout), renderer:'WebGPU',
      samples:config.samples, replay }));
    message.textContent = 'Packing detailed poses…';
    const archive = await zip(files);
    if (!cancelled) save(archive,'nobody-' + person.seed + '-age-' + take.age + '-poses-' + take.motion.seed + '.zip');
  }
  async function film(loaded?: Take, match?: boolean, frames?: string) {
    if (dialog.open) return;
    begin(true, (loaded?.seconds ?? 4) * FPS);
    try {
      const rawAge = await command('yas');
      if (typeof rawAge !== 'number') throw Error('Wait for the age control to finish loading.');
      const take: Take = loaded ?? {
        schema: TAKE, seconds: 4, age: shownAge(rawAge), first: null, second: null,
        motion: { ...(person.motion ?? NATURAL), seed: motionSeed(person.motion, person.seed) },
      };
      if (cancelled) return;
      if (frames !== undefined) return await poses(take,frames);
      const clip = await command('motionFilm', JSON.stringify(take), match && config ? JSON.stringify(config) : undefined);
      if (cancelled) return;
      if (!clip) { cancelled = true; return; }
      if (!(clip instanceof Blob) || clip.type !== 'video/webm') throw Error('No detailed clip.');
      save(clip, 'nobody-' + person.seed + '-age-' + take.age + '-motion-' + take.motion.seed + '.webm');
    } catch (e) { report(e); }
    finally { end(); }
  }
  if (config) {
    const shots = detailShots(config), size = config.setup.sheet.size;
    series.textContent = shots.length + (config.setup.sheet.layout === 'lights' ? ' lights' : ' angles') + ' ZIP';
    series.title = 'Freeze this expression and render ' + size + ' px stills at ' + config.samples + ' samples each';
    root.append(series);
    series.onclick = async () => {
      if (series.disabled) return;
      begin(false, shots.length * config.samples);
      try {
        const result = await command('referenceViews', JSON.stringify(config)) as TurnOutput | null;
        if (!result || cancelled) return;
        if (result.images.length !== shots.length) throw Error('The requested set did not finish.');
        const files = creditedFiles();
        result.images.forEach((image,i) => files.set(sequenceName(i), image));
        const age = shownAge(result.age);
        const setup = structuredClone(config.setup);
        setup.view.age = age;
        setup.sheet.ages = [age];
        message.textContent = 'Assembling the sheet…';
        const sheet = await contactSheet(result.images, plan(applySetup(original(), setup)), () => cancelled);
        if (!sheet || cancelled) return;
        files.set('sheet.png', sheet.png);
        files.set('setup.nobody-shots.json', new Blob([JSON.stringify(setup, null, 2) + '\n'], { type: 'application/json' }));
        const replay = captureRecipe(person, setup, full, config.samples);
        files.set('identity.nobody.json', new Blob([JSON.stringify(replay, null, 2) + '\n'], { type: 'application/json' }));
        const info = {
          schema: DETAIL_SCHEMA, renderer: 'WebGPU', replay, internalAge: result.age,
          width: size, height: size * 1.25, samples: config.samples,
          setup: 'setup.nobody-shots.json',
          sheet: { file: 'sheet.png', width: sheet.width, height: sheet.height, scale: sheet.scale, labelHeight: sheet.labelHeight },
          frames: shots.map((shot,i) => ({ file: sequenceName(i), ...shot })),
        };
        files.set('manifest.json', new Blob([JSON.stringify(info, null, 2) + '\n'], { type: 'application/json' }));
        message.textContent = 'Packing PNG files…';
        const archive = await zip(files);
        if (!cancelled) save(archive, 'nobody-' + person.seed + '-age-' + age + '-detailed.zip');
      } catch (e) { report(e); }
      finally { end(); }
    };
  }
  const motion = motionControls(root, person, command, report, film, !!config, initial);
  root.append(status);
  document.body.append(root);
  return {
    show(ages: boolean) {
      const first = root.hidden;
      root.hidden = false;
      series.hidden = !ages;
      if (first && initial) motion.reveal();
    },
    update(view: number, sample: number) {
      if (!dialog.open || cancel.disabled) return;
      if (movie && config && view < -1) {
        message.textContent = 'Pose at frame ' + (-view-2) + ' · ' + sample + ' / ' + config.samples + ' samples';
        return;
      }
      if (movie && view === -1) {
        progress.value = sample;
        message.textContent = 'Detailed take · frame ' + sample + ' / ' + progress.max;
        return;
      }
      if (!config || view < 0) return;
      progress.value = view * config.samples + sample;
      message.textContent = 'View ' + (view + 1) + ' of ' + config.setup.sheet.angles.length +
        ' · ' + sample + ' / ' + config.samples + ' samples';
    },
  };
}
