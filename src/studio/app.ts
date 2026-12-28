import './style.css';
import './responsive.css';
import packed from 'virtual:nobody-mesh';
import { decodeMesh, type Mesh } from './model.ts';
import { original, validate, parseRecipe, parseSetup, applySetup, shotSetup, newId, upgrade, MAX_BYTES, type Recipe } from '../identity/recipe.ts';
import { LINEUP, lineup, MAX_DOCUMENT, parseDocument, type Lineup } from '../identity/lineup.ts';
import { shapeFrom } from '../identity/shape.ts';
import { preset, shotPreset } from '../identity/shots.ts';
import { History } from './history.ts';
import { preview } from './preview.ts';
import { decodeRig, type Rig } from './rig.ts';
import { motionPanel } from './motion-panel.ts';
import { takeDialog } from './take-dialog.ts';
import { TAKE, parseTake } from '../motion/take.ts';
import { studyCast } from '../motion/study.ts';
import { compareMotion } from './compare-motion.ts';
import './motion.css';
import { builderPanel } from '../builder/panel.ts';
import '../builder/picker.css';
import { growthPanel } from './growth-panel.ts';
import { dials } from './panels.ts';
import { addReference } from './measure.ts';
import { exportDialog, simulationDialog, helpDialog } from './export.ts';
import { filename } from './pack.ts';
import { appendCredits } from '../credits.ts';
import { modal, btn, download, errorText, get, input, jsonBlob, notice, select } from './ui.ts';

function start(mesh: Mesh, rig: Rig) {
  const state = new History(preset('Rowan'));
  const current = () => state.value;
  const syncDials = dials(change);
  const syncBuilder = builderPanel(mesh,current,replace);
  const syncGrowth = growthPanel(change,l=>compare(l));
  const syncMotion = motionPanel(change,()=>syncPreview.react());
  const syncPreview = preview(mesh, rig,
    (yaw, pitch, drag) => change(r => Object.assign(r.view, { yaw, pitch }), drag ? 'orbit' : undefined),
    shot => change(r => {
      if (r.seed !== shot.person.seed) {
        r.id = newId();
        r.seed = shot.person.seed;
        r.name = 'Study ' + r.seed;
      }
      r.view = shot.view;
    }), r => replace(r));
  function sync(drag = false) {
    const r = current();
    syncDials(r, drag);
    syncMotion(r);
    syncGrowth(r);
    syncBuilder(r);
    syncPreview(r, drag);
    btn('undo').disabled = !state.canUndo; btn('redo').disabled = !state.canRedo;
  }
  function replace(next: Recipe, group?: string) {
    try { state.apply(next, group); } catch (e) { notice(errorText(e), true); }
    sync(!!group);
  }
  function change(mutate: (r: Recipe) => void, group?: string) {
    const copy = structuredClone(current());
    mutate(copy);
    replace(copy, group);
  }
  const tabs = ['motion', 'shape', 'look', 'sheet'];
  function tab(which: string) {
    tabs.forEach(id => {
      const active = id === which;
      get(id).hidden = !active;
      btn('tab-' + id).setAttribute('aria-selected', String(active));
      btn('tab-' + id).tabIndex = active ? 0 : -1;
    });
    get('shape').parentElement!.scrollTop = 0;
  }
  tabs.forEach((name, i) => {
    const t = btn('tab-' + name);
    t.onclick = () => tab(name);
    t.onkeydown = e => {
      if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
      e.preventDefault();
      const next = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
      tab(next); btn('tab-' + next).focus();
    };
  });
  btn('undo').onclick = () => { state.undo(); sync(); };
  btn('redo').onclick = () => { state.redo(); sync(); };
  window.addEventListener('keydown', e => {
    if ((!e.metaKey && !e.ctrlKey) || get<HTMLDialogElement>('modal').open || e.target instanceof HTMLInputElement) return;
    const key = e.key.toLowerCase();
    if (key === 'z' || key === 'y') {
      e.preventDefault();
      btn(e.shiftKey || key === 'y' ? 'redo' : 'undo').click();
    }
    if (key === 's') { e.preventDefault(); btn('save').click(); }
  });
  input('name').onchange = () => change(r => r.name = input('name').value.trim());
  input('seed').onchange = () => change(r => r.seed = input('seed').valueAsNumber);
  for (const id of ['name','seed']) input(id).onkeydown = e => { if (e.key === 'Enter') input(id).blur(); };
  btn('shuffle').onclick = () => change(r => {
    r.id = newId();
    r.seed = (r.seed + 1 + crypto.getRandomValues(new Uint32Array(1))[0] % 999999) % 1_000_000;
    r.name = 'Study ' + r.seed;
    if (!r.variation) r.variation = 50;
  });
  btn('duplicate').onclick = () => change(r => { r.id = newId(); r.name = r.name.slice(0, 41) + ' copy'; });
  btn('zero').onclick = () => change(r => { r.shape = shapeFrom(() => 0); delete r.traits; });
  btn('center').onclick = () => change(r => Object.assign(r.view, { yaw: 0, pitch: 0, zoom: 100, lens: 85 }));
  btn('reset-look').onclick = () => change(r => {
    r.pigment = r.flush = 0; r.iris = 'hazel';
    if (r.hair) r.hair = 'natural';
    delete r.groom;
    r.view = { ...original(r.id).view, age: r.view.age };
  });
  select('hair').onchange = () => change(r => upgrade(r).hair = select('hair').value as Recipe['hair']);
  select('iris').onchange = () => change(r => r.iris = select('iris').value as Recipe['iris']);
  select('finish').onchange = () => change(r => r.view.finish = select('finish').value as Recipe['view']['finish']);
  select('backdrop').onchange = () => change(r => r.view.background = select('backdrop').value as Recipe['view']['background']);
  let lastLens = 85;
  input('ortho').onchange = () => change(r => {
    if (r.view.lens) lastLens = r.view.lens;
    r.view.lens = input('ortho').checked ? 0 : lastLens;
  });
  select('layout').onchange = () => {
    change(r => r.sheet.layout = select('layout').value as Recipe['sheet']['layout']);
    tab('sheet');
  };
  select('size').onchange = () => change(r => r.sheet.size = Number(select('size').value));
  input('labels').onchange = () => change(r => r.sheet.labels = input('labels').checked);
  btn('add').onclick = () => addReference(mesh, current().view.age, (ref,look) => {
    const next = structuredClone(current());
    next.references.push(ref);
    if (look) Object.assign(upgrade(next),look);
    replace(validate(next));
  });
  function sheet(group: Lineup) {
    exportDialog(mesh,group.members[0],'preview',group,() => compare(group));
  }
  function compare(saved?: Lineup, generate = false, study = false) {
    compareMotion(mesh,rig,saved?.members[0] ?? current(),{
      saved, generate, sheet, study,
      edit(r) { replace(r); tab('motion'); notice('Editing ' + r.name + '. Save the recipe to keep this identity.'); },
    });
  }
  btn('study-cast').onclick = () => compare(studyCast(),false,true);
  btn('generate-cast').onclick = () => compare(undefined,true);
  btn('save').onclick = () => download(jsonBlob(current()), filename(current().name) + '.nobody.json');
  btn('open').onclick = () => input('file').click();
  input('file').onchange = async () => {
    const f = input('file').files?.[0];
    input('file').value = '';
    if (!f) return;
    try {
      if (f.size > MAX_DOCUMENT) throw Error('File exceeds the document limit.');
      const source = await f.text();
      if (f.size <= 4096 && JSON.parse(source)?.schema === TAKE) {
        takeDialog(mesh, rig, current(), parseTake(source));
        return;
      }
      const loaded = parseDocument(source);
      if (loaded.schema === LINEUP) {
        sheet(loaded);
        return;
      }
      replace(loaded);
      notice('Opened ' + loaded.name + '.');
    } catch (e) {
      notice('Recipe unchanged. ' + (e instanceof SyntaxError ? 'Choose a valid JSON file.' : errorText(e)), true);
    }
  };
  select('setup').onchange = () => {
    const k = select('setup').value;
    if (k) replace(applySetup(current(), shotPreset(k, current().view.age)));
    select('setup').value = '';
  };
  btn('save-setup').onclick = () => download(jsonBlob(shotSetup(current())), current().sheet.layout + '.nobody-shots.json');
  btn('load-setup').onclick = () => input('setup-file').click();
  input('setup-file').onchange = async () => {
    const f = input('setup-file').files?.[0];
    input('setup-file').value = '';
    if (!f) return;
    try {
      if (f.size > MAX_BYTES) throw Error('Setup exceeds 16 KiB.');
      const setup = parseSetup(await f.text());
      replace(applySetup(current(), setup));
      notice('Applied shot settings to ' + current().name + '.');
    } catch (e) {
      notice('Setup unchanged. ' + (e instanceof SyntaxError ? 'Choose a valid JSON file.' : errorText(e)), true);
    }
  };
  btn('lineup').onclick = () => input('lineup-files').click();
  input('lineup-files').onchange = async () => {
    const files = Array.from(input('lineup-files').files ?? []);
    input('lineup-files').value = '';
    if (!files.length) return;
    try {
      if (files.length > 4 || files.some(f => f.size > MAX_BYTES)) throw Error('Select up to four individual recipes, each up to 16 KiB.');
      const lead = current();
      const turns = input('turns').checked, ages = input('own-ages').checked;
      const others = await Promise.all(files.map(async f => parseRecipe(await f.text())));
      sheet(lineup([lead, ...others], turns, ages));
    } catch (e) {
      notice('Cannot compare. ' + (e instanceof SyntaxError ? 'Choose saved recipe files.' : errorText(e)), true);
    }
  };
  btn('export').onclick = () => exportDialog(mesh, current());
  btn('save-sheet').onclick = () => exportDialog(mesh, current(), 'sheet');
  btn('sheet-preview').onclick = () => exportDialog(mesh, current(), 'preview');
  btn('open-detail').onclick = () => simulationDialog(current(), detail => change(r => upgrade(r).detail = detail));
  btn('help').onclick = helpDialog;
  btn('credits').onclick = () => appendCredits(modal('The original Nobody').content);
  btn('take').onclick = () => takeDialog(mesh, rig, current());
  btn('compare-motion').onclick = () => compare();
  btn('perform').onclick = () => {
    tab('motion');
    if (matchMedia('(max-width: 1000px)').matches) get('motion').scrollIntoView({ block: 'start' });
  };
  tab('motion');
  sync();
  get('loading').hidden = true;
  if (__STUDIO_ONLY__) {
    const panel = get('open-detail').parentElement!;
    panel.replaceChildren();
    const note = document.createElement('p');
    note.className = 'subtle';
    note.textContent = 'Standalone Studio · use the paired offline kit to open the full WebGPU simulation.';
    panel.append(note);
  }
  if (location.hash === '#builder') btn('builder').click();
  else if (__STUDIO_ONLY__ || location.hash === '#study' || location.hash === '#reactions') btn('study-cast').click();
}

async function main() {
  if (!globalThis.crypto?.randomUUID || !globalThis.crypto?.subtle)
    throw Error('Open the downloaded file locally or use localhost or HTTPS to enable identity and image controls.');
  const bytes = Uint8Array.from(atob(packed), c => c.charCodeAt(0));
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  const mesh = decodeMesh(await new Response(stream).arrayBuffer());
  start(mesh, await decodeRig(mesh));
}
main().catch(e => {
  get('loading').textContent = 'Could not open the studio. ' + errorText(e);
  console.error(e);
});
