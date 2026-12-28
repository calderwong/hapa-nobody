import { applySetup, original, parseSetup, SETUP_SCHEMA, shotSetup, upgrade, validate, viewerPath, type Identity, type Recipe, type Setup } from './recipe.ts';

/** One frozen expression at the current simulation age. The GPU can vary
 * the camera or key light. Seed and age sweeps remain separate studio jobs. */
export interface DetailedViews {
  setup: Setup;
  samples: 4 | 12 | 32;
}
export function detailedPath(r: Recipe, full: boolean, samples: DetailedViews['samples']) {
  const setup = shotSetup(r);
  // Keep the shared URL small and strip unused settings. The detailed pass
  // has its own materials and backdrop and uses the age visible at capture.
  setup.view.finish = 'portrait';
  setup.view.background = 'slate';
  setup.sheet.ages = [r.view.age];
  if (setup.sheet.layout !== 'lights') setup.sheet.layout = 'turn';
  const data = JSON.stringify({ setup, samples });
  return viewerPath(r, full ? 'full' : 'reduced')
    .replace('#face1=', '&views1=' + encodeURIComponent(data) + '#face1=');
}
export function readDetailed(text: string): DetailedViews {
  if (typeof text !== 'string' || text.length > 1500) throw Error('Invalid detailed settings.');
  const v = JSON.parse(text);
  if (!v || typeof v !== 'object' || Object.keys(v).length !== 2 || ![4, 12, 32].includes(v.samples))
    throw Error('Choose 4, 12 or 32 samples.');
  const setup = parseSetup(JSON.stringify(v.setup));
  if (setup.schema !== SETUP_SCHEMA || !['turn','lights'].includes(setup.sheet.layout))
    throw Error('Choose an angle or lighting study.');
  return { setup, samples: v.samples };
}
// A capture creates its own reusable identity. The simulation knows only the
// resolved controls. Avoid seeding or fitting a second time on replay.
export function captureRecipe(face: Identity, setup: Setup, full: boolean, samples: DetailedViews['samples']) {
  const r = upgrade(applySetup(original(), setup));
  Object.assign(r, face);
  r.name = 'Detail ' + face.seed;
  r.detail = { full, samples };
  return validate(r);
}
export function detailShots({ setup }: DetailedViews) {
  const { view, sheet } = setup;
  return sheet.angles.map(angle => ({
    yaw: sheet.layout === 'turn' ? angle : view.yaw, pitch: view.pitch, zoom: view.zoom, lens: view.lens,
    light: sheet.layout === 'lights' ? angle : view.light, elevation: view.elevation, fill: view.fill,
  }));
}
