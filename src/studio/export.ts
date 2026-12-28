import { appendCredits, creditedFiles } from '../credits.ts';
import { detailedPath, type DetailedViews } from '../identity/detail.ts';
import { resolve, shotSetup, type DetailOptions, type Recipe } from '../identity/recipe.ts';
import { LINEUP_FILE, lineupSetup, planLineup, type Lineup } from '../identity/lineup.ts';
import { plan, type Plan } from '../identity/shots.ts';
import { toOBJ, type Mesh } from './model.ts';
import { portrait, emptySheet, place } from './print.ts';
import { filename, manifest, sequenceName, zip } from './pack.ts';
import { modal, button, download, el, show, imageBlob, jsonBlob, errorText } from './ui.ts';

const formats = {
  pack: ['Reference pack', 'ZIP with separate PNGs, the sheet, recipe, setup and a manifest of every shot. Includes reference fingerprints and measurements.'],
  sheet: ['Reference sheet', 'One PNG with the current sequence and optional captions.'],
  portrait: ['Current portrait', 'One 4∶5 PNG using the current pose, lighting and material.'],
  obj: ['Head surface', 'Neutral OBJ at this age, in metres. No eyes, separate hair, materials, animation or rig.'],
} as const;
type Format = keyof typeof formats;
const tick = () => new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
export function describe(out: Plan) {
  return out.shots.length + (out.shots.length === 1 ? ' view' : ' views') + '  ·  ' + out.width + ' × ' + out.height + ' px';
}
export function exportDialog(mesh: Mesh, recipe: Recipe, initial?: Format | 'preview', group?: Lineup, inMotion?: () => void) {
  const { content, signal, close } = modal(group ? 'Identity comparison' : initial === 'preview' ? 'Sheet preview' : 'Export references',
    initial === 'preview' ? 'sheet-dialog' : 'export-dialog');
  const out = group ? planLineup(group) : plan(recipe);
  const name = group ? group.members.map((m, i) => '0' + (i + 1) + ' ' + m.name).join('  /  ') : recipe.name;
  const description = el('p', name + '  ·  ' + describe(out), 'mono quiet');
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
    const stem = group ? 'nobody-lineup' : filename(recipe.name);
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
        const files = creditedFiles();
        const sheet = emptySheet(out);
        for (let i = 0; i < out.shots.length; i++) {
          if (signal.aborted) return;
          status.textContent = 'Drawing ' + (i + 1) + ' of ' + out.shots.length + ' · ' + out.shots[i].title;
          await tick();
          if (signal.aborted) return;
          const tile = portrait(mesh, out.shots[i], out.scale);
          place(sheet, out, i, tile);
          if (format === 'pack' || group) files.set(sequenceName(i), await imageBlob(tile));
          progress.value = i + 1;
        }
        if (signal.aborted) return;
        async function savePack(png: Blob) {
          files.set('sheet.png', png);
          files.set(group ? LINEUP_FILE : 'identity.nobody.json', jsonBlob(group ?? recipe));
          files.set('setup.nobody-shots.json', jsonBlob(group ? lineupSetup(group) : shotSetup(recipe)));
          files.set('manifest.json', jsonBlob(manifest(recipe, out, group)));
          const blob = await zip(files);
          if (!signal.aborted) download(blob, stem + '-references.zip');
        }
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
          if (group) {
            const info = 'The ZIP includes every recipe, name and reference measurement. Reopen lineup.nobody.json with Open recipe. The sheet uses numbers for names.';
            status.textContent = info;
            const saveGroup = button('Save comparison ZIP', async () => {
              saveGroup.disabled = true;
              try {
                const png = await imageBlob(sheet);
                if (!signal.aborted) await savePack(png);
              } catch (e) { status.textContent = errorText(e); }
              finally { saveGroup.disabled = false; }
            });
            options.append(saveGroup);
            if (inMotion) options.prepend(button('See in motion', () => {
              content.closest('dialog')!.addEventListener('close',inMotion,{once:true});
              close();
            }, 'primary'));
          }
          return;
        }
        status.textContent = 'Encoding…';
        const png = await imageBlob(sheet);
        if (signal.aborted) return;
        if (format === 'pack') await savePack(png);
        else download(png, stem + '-sheet.png');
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

export function simulationDialog(r: Recipe, remember: (value: DetailOptions) => void) {
  const { content, close } = modal('Detailed simulation');
  const a = el('a', 'Launch simulation ↗', 'button primary');
  a.target = '_blank'; a.rel = 'noopener noreferrer';
  a.onclick = close;
  const full = el('input'), mode = el('label','', 'check');
  full.type = 'checkbox';
  full.checked = r.detail?.full ?? false;
  mode.append(full, 'Use full detail and more memory');
  const samples = el('select'), label = el('label','Samples per detailed still', 'row field');
  samples.add(new Option('4 · draft', '4'));
  samples.add(new Option('12 · standard', '12', true, true));
  samples.add(new Option('32 · fine', '32'));
  samples.value = String(r.detail?.samples ?? 12);
  label.append(samples);
  function sync() { a.href = detailedPath(r, full.checked, Number(samples.value) as DetailedViews['samples']); }
  full.onchange = samples.onchange = () => {
    remember({ full: full.checked, samples: Number(samples.value) as DetailedViews['samples'] });
    sync();
  };
  sync();
  const type = r.sheet.layout === 'lights' ? 'light directions' : 'angles';
  content.append(el('p', 'Open ' + r.name + ' at age ' + r.view.age + ' in the WebGPU simulation. It can take tens of seconds and several GB of memory. The default uses reduced settings and two compute workers. Keep index.html beside studio.html.'),
    el('h3', 'Capture without reloading'),
    el('p', 'Use Motion to change the idle, direct a gesture or load a saved take and export a silent WebM. Choose Studio camera & light for matching clips. Detailed poses ZIP samples exact frames or finds expressions automatically.'),
    el('p', 'Save the live frame, or freeze one expression and render ' + r.sheet.angles.length + ' ' + type + ' at ' + r.sheet.size + ' px wide. The ZIP includes PNGs, a sheet and a new identity with the exact blended settings. It uses the current age, studio shot settings and the simulation’s own skin, hair and backdrop.', 'subtle'),
    el('p', 'For age or seed sweeps, use Export in the studio. The simulation link contains numeric settings and excludes names, images, fingerprints and measurements.', 'subtle'),
    label, mode, el('p', 'Changes carry into Save recipe. Open a detailed ZIP’s manifest.json in the studio to edit the captured face. Gaze and expression are live.', 'subtle'), a);
}

export function helpDialog() {
  const { content } = modal('Working with identities');
  for (const [title, info] of [
    ['Start with a face', 'Choose a starting face, then use New to change the seed while keeping your trims, references and shot setup. Variation controls the strength of the seed. Duplicate keeps the appearance and assigns a new identity ID.'],
    ['Generate a cast', 'Keep your current face and generate three alternatives. Adjust Spread and turn off categories to keep their settings. Next cast changes the seed. Save lineup before choosing Edit under a person.'],
    ['Direct the performance', 'Motion controls gesture and timing. Idle start skips ahead in the original behavior. Side by side compares an idle or a saved take. Pose sheet finds distinct expressions and accepts exact frame numbers.'],
    ['Watch four faces', 'Compare the original with Ari, Mika and Jules using the two example takes. Drag the timeline to compare a single expression, or try Individual performances.'],
    ['Record a take', 'Save the timing as JSON. Load it on another identity for an animated clip or in the detailed viewer under Motion. Each face keeps its own structure.'],
    ['Work from references', 'Add up to four front views or profiles of the same subject. Mark the indicated points. Weight sets the contribution of each view to its measured features. Influence blends fitted proportions with the seed. A single template limits the likeness.'],
    ['Compose the shot', 'Drag the head, use the arrow keys or pick a frame below it. Change lens, iris, hair tone, skin and lighting in Look. Shape trims always apply after the reference blend. Compare original temporarily shows the upstream head at the selected age.'],
    ['Compare identities', 'In Sheet, compare up to four saved faces with the current one using its light and camera. Select individual ages to retain the age on each recipe. Open a saved lineup to repeat the comparison.'],
    ['Reuse a setup', 'In Sheet, load or save the camera, lighting, age, style and layout independently of the face. Choose a shot preset to try a modeling, lighting or age study.'],
    ['Save a repeatable result', 'Save recipe stores this identity and the shot settings as JSON. Open recipe restores them. Save before closing the page. Nothing is saved automatically. Export uses your edits even when comparing the original.'],
    ['Credits', 'Adapted from Nobody by Ediz Ege Mercan, © 2026, MIT. The offline preview uses his measured geometry with a separate surface renderer. License and third-party notices are included in this HTML file.'],
  ]) content.append(el('h3', title), el('p', info));
  appendCredits(content);
}
