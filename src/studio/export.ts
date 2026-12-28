import { resolve, viewerPath, type Recipe } from '../identity/recipe.ts';
import { plan, type Plan } from '../identity/shots.ts';
import { toOBJ, type Mesh } from './model.ts';
import { portrait, emptySheet, place } from './print.ts';
import { filename, manifest, sequenceName, zip } from './pack.ts';
import { modal, button, download, el, show, imageBlob, jsonBlob, errorText } from './ui.ts';

const formats = {
  pack: ['Reference pack', 'ZIP with separate PNGs, the sheet, recipe and a manifest of every shot. Includes reference fingerprints and measurements.'],
  sheet: ['Reference sheet', 'One PNG with the current sequence and optional captions.'],
  portrait: ['Current portrait', 'One 4∶5 PNG using the current pose, lighting and material.'],
  obj: ['Head surface', 'Neutral OBJ at this age, in metres. No eyes, separate hair, materials, animation or rig.'],
} as const;
type Format = keyof typeof formats;
const tick = () => new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
export function describe(out: Plan) {
  return out.shots.length + (out.shots.length === 1 ? ' view' : ' views') + '  ·  ' + out.width + ' × ' + out.height + ' px';
}
export function exportDialog(mesh: Mesh, recipe: Recipe, initial?: Format | 'preview') {
  const { content, signal, close } = modal(initial === 'preview' ? 'Sheet preview' : 'Export references',
    initial === 'preview' ? 'sheet-dialog' : 'export-dialog');
  const out = plan(recipe);
  const description = el('p', recipe.name + '  ·  ' + describe(out), 'mono quiet');
  const options = el('div', undefined, 'export-options');
  const status = el('p', '', 'subtle');
  const progress = el('progress');
  progress.hidden = true;
  progress.max = out.shots.length;
  status.setAttribute('role', 'status');
  content.append(description, options, progress, status);

  async function run(format: Format | 'preview') {
    options.replaceChildren();
    progress.hidden = format === 'portrait' || format === 'obj';
    const stem = filename(recipe.name);
    try {
      status.textContent = 'Preparing ' + recipe.name + '…';
      await tick();
      if (signal.aborted) return;
      if (format === 'obj') {
        download(new Blob([toOBJ(mesh, resolve(recipe), recipe.view.age)], { type: 'text/plain' }), stem + '.obj');
      } else if (format === 'portrait') {
        const frame = portrait(mesh, { person: resolve(recipe), view: recipe.view, title: recipe.name }, recipe.sheet.size);
        const blob = await imageBlob(frame);
        if (!signal.aborted) download(blob, stem + '.png');
      } else {
        const files = new Map<string, Blob>();
        const sheet = emptySheet(out);
        for (let i = 0; i < out.shots.length; i++) {
          if (signal.aborted) return;
          status.textContent = 'Drawing ' + (i + 1) + ' of ' + out.shots.length + ' · ' + out.shots[i].title;
          await tick();
          if (signal.aborted) return;
          const tile = portrait(mesh, out.shots[i], out.scale);
          place(sheet, out, i, tile);
          if (format === 'pack') files.set(sequenceName(i), await imageBlob(tile));
          progress.value = i + 1;
        }
        if (signal.aborted) return;
        if (format === 'preview') {
          const preview = el('canvas', undefined, 'checkered');
          show(preview, sheet);
          progress.hidden = true;
          signal.addEventListener('abort', () => { preview.width = preview.height = 1; });
          const save = button('Save sheet PNG', () => {
            save.disabled = true;
            imageBlob(sheet).then(b => { if (!signal.aborted) download(b, stem + '-sheet.png'); })
              .catch(e => { status.textContent = errorText(e); })
              .finally(() => { save.disabled = false; });
          }, 'primary');
          content.insertBefore(preview, options);
          options.append(save);
          status.textContent = '';
          return;
        }
        status.textContent = 'Encoding…';
        const png = await imageBlob(sheet);
        if (signal.aborted) return;
        if (format === 'pack') {
          files.set('sheet.png', png);
          files.set('identity.nobody.json', jsonBlob(recipe));
          files.set('manifest.json', jsonBlob(manifest(recipe, out)));
          const blob = await zip(files);
          if (!signal.aborted) download(blob, stem + '-references.zip');
        } else download(png, stem + '-sheet.png');
      }
      if (!signal.aborted) close();
    } catch (e) {
      if (signal.aborted) return;
      status.textContent = errorText(e);
      status.classList.add('error');
      progress.hidden = true;
    }
  }
  if (initial) void run(initial);
  else for (const key of Object.keys(formats) as Format[]) {
    const [name, info] = formats[key];
    const b = button('', () => void run(key), 'format');
    b.append(el('strong', name), el('span', info, 'subtle'));
    options.append(b);
  }
}

export function simulationDialog(r: Recipe) {
  const { content, close } = modal('Detailed simulation');
  const a = el('a', 'Launch simulation ↗', 'button primary');
  a.href = viewerPath(r); a.target = '_blank'; a.rel = 'noopener noreferrer';
  a.onclick = close;
  const full = el('input'), mode = el('label','', 'check');
  full.type = 'checkbox';
  mode.append(full, 'Use full detail and more memory');
  full.onchange = () => { a.href = viewerPath(r, full.checked ? 'full' : 'reduced'); };
  content.append(el('p', 'Open ' + r.name + ' at age ' + r.view.age + ' in the original WebGPU viewer. This carries over shape, iris, skin adjustments and seed. The simulation uses its own camera, hair and lighting.'),
    el('p', 'The viewer can take tens of seconds and several GB of memory. The default uses reduced settings and two compute workers. Place index.html next to studio.html and use a WebGPU browser.', 'subtle'),
    el('p', 'The link contains the resolved dials. It excludes the name, source images, fingerprints and reference marks. Use Save frame PNG once the face and selected age are ready.', 'subtle'), mode, a);
}

export function helpDialog() {
  const { content } = modal('Working with identities');
  for (const [title, info] of [
    ['Start with a face', 'Choose a starting face, then use New to change the seed while keeping your trims, references and shot setup. Variation controls the strength of the seed. Duplicate keeps the appearance and assigns a new identity ID.'],
    ['Work from references', 'Add up to four front views of the same subject. Mark the eleven points from your left to right. Weight sets each view’s contribution. Influence blends the fitted widths and chin length with the seed. A single template limits the likeness.'],
    ['Compose the shot', 'Drag the head, use the arrow keys or pick a frame below it. Change lens, iris, skin and lighting in Look. Shape trims always apply after the reference blend. Compare original temporarily shows the upstream head at the selected age.'],
    ['Save a repeatable result', 'Save recipe stores this identity and the shot settings as JSON. Open recipe restores them. Save before closing the page. Nothing is saved automatically. Export uses your edits even when comparing the original.'],
    ['Credits', 'Adapted from Nobody by Ediz Ege Mercan, © 2026, MIT. The offline preview uses his measured geometry with a separate surface renderer. License and third-party notices are included in this HTML file.'],
  ]) content.append(el('h3', title), el('p', info));
}
