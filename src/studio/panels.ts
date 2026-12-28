import { upgrade, MAX_REFERENCES, VIEW_LIMITS, resolve, type Recipe, type NumericView } from '../identity/recipe.ts';
import { traitsFrom, traitKeys, TRAITS, GROOM, trimKeys, UNCUT } from '../identity/traits.ts';
import { SHAPES, AXES } from '../identity/shape.ts';
import { appliedError, fit } from '../identity/reference.ts';
import { plan } from '../identity/shots.ts';
import { btn, button, el, get, input, select, slider, notice } from './ui.ts';
import { describe } from './export.ts';

type Change = (mutate: (r: Recipe) => void, group?: string) => void;

export function dials(change: Change) {
  const controls: ((r: Recipe) => void)[] = [];
  const dial = (parent: string, key: string, label: string, min: number, max: number,
                read: (r: Recipe) => number, write: (r: Recipe, n: number) => void, reset?: number) => {
    const control = slider(get(parent), key, label, min, max,
      (n, drag) => change(r => write(r, n), drag ? key : undefined), reset);
    controls.push(r => control.sync(read(r)));
    return control.box;
  };
  dial('core', 'variation', 'Seed variation %', 0, 100, r => r.variation, (r, n) => r.variation = n);
  dial('core', 'age', 'Age', 8, 90, r => r.view.age, (r, n) => r.view.age = n, 58);
  const mix = dial('mix', 'influence', 'Reference influence %', 0, 100, r => r.influence, (r, n) => r.influence = n, 100);
  for (const key of AXES)
    dial('features', key, SHAPES[key], -100, 100, r => r.shape[key], (r, n) => r.shape[key] = n);
  for (const key of traitKeys)
    dial('traits', key, TRAITS[key], -100, 100, r => r.traits?.[key] ?? 0, (r,n) => {
      const fields = upgrade(r).traits ??= traitsFrom(() => 0);
      fields[key] = n;
    });
  for (const key of trimKeys) {
    const [label,min,max] = GROOM[key];
    dial('groom', key, label + ' %', min, max, r => r.groom?.[key] ?? 100, (r,n) => {
      const fields = upgrade(r).groom ??= { ...UNCUT };
      fields[key] = n;
    }, 100);
  }
  dial('skin', 'pigment', 'Pigment', -100, 100, r => r.pigment, (r, n) => r.pigment = n);
  dial('skin', 'flush', 'Flush', -100, 100, r => r.flush, (r, n) => r.flush = n);
  const view = (parent: string, key: keyof NumericView, label: string, reset = 0) =>
    dial(parent, key, label, key === 'lens' ? 35 : VIEW_LIMITS[key][0], VIEW_LIMITS[key][1],
      r => key === 'lens' && r.view.lens === 0 ? 85 : r.view[key], (r, n) => r.view[key] = n, reset);
  view('camera', 'yaw', 'Turn °'); view('camera', 'pitch', 'Tilt °');
  view('camera', 'zoom', 'Zoom %', 100);
  const lens = view('camera', 'lens', 'Lens · mm', 85);
  view('light', 'light', 'Key direction °', -38); view('light', 'elevation', 'Key height °', 32);
  view('light', 'fill', 'Fill %', 34);
  dial('count', 'variants', 'Number of seeds', 2, 8, r => r.sheet.count, (r, n) => r.sheet.count = n, 4);

  const useFit = button('Use fitted proportions', () => change(r => {
    for (const key of fit(r.references).keys) r.shape[key] = 0;
    r.influence = 100;
  }), 'text');
  useFit.title = 'Clear trims on measured features and set reference influence to 100%.';
  get('ref-info').after(useFit);
  let oldRefs = '', refControls: ReturnType<typeof slider>[] = [];
  function refs(r: Recipe) {
    const count = r.references.length;
    btn('add').disabled = count >= MAX_REFERENCES;
    mix.hidden = !count;
    get('ref-count').textContent = count + ' / ' + MAX_REFERENCES;
    const ids = JSON.stringify(r.references.map(v => [v.id, v.age, v.sha256, v.kind]));
    if (oldRefs !== ids) {
      oldRefs = ids;
      const parent = get('ref-items');
      parent.replaceChildren();
      refControls = r.references.map((v, i) => {
        const item = el('div', undefined, 'ref'), row = el('div', undefined, 'row');
        const name = el('span', (v.kind === 'profile' ? 'Profile' : 'Front') + ' · ' + v.age + 'y · ' + v.sha256.slice(0, 6));
        name.title = v.sha256;
        const remove = button('Remove', () => change(x => x.references.splice(i, 1)), 'text');
        remove.setAttribute('aria-label', 'Remove reference ' + (i + 1));
        row.append(name, remove);
        item.append(row);
        const key = 'weight-' + i;
        const c = slider(item, key, 'Weight', 0, 100,
          (n, drag) => change(x => x.references[i].weight = n, drag ? key : undefined), 100);
        parent.append(item);
        return c;
      });
    }
    for (let i = 0; i < count; i++) refControls[i].sync(r.references[i].weight);
    const detail = get('ref-info'), { limited, keys } = fit(r.references);
    const person = resolve(r), error = appliedError(r.references, person.shape, person.traits);
    useFit.hidden = error === null;
    useFit.disabled = r.influence === 100 && keys.every(k => !r.shape[k]);
    for (const key of AXES) {
      const total = person.shape[key];
      const label = SHAPES[key] + ' after blending · ' + (total > 0 ? '+' : '') + total;
      input(key).title = label;
      input(key).setAttribute('aria-valuetext', r.shape[key] + ' trim, ' + total + ' combined');
    }
    detail.textContent = !count ? 'Mark a front view or profile to guide proportions. Images stay on this device.'
      : error === null || !r.influence ? 'Reference guidance is off. Raise influence and at least one weight to enable it.'
      : 'Current error ' + (error * 100).toFixed(1) + '% of the reference baseline.' + (limited.length ?
        '\nAt limit · ' + limited.map(k => SHAPES[k].toLowerCase()).join(', ') + '.' : '');
    detail.title = 'Weighted error after seed mixing and trims. Front views use pupil spacing. Profiles use the distance from the nose root to the upper lip.';
  }
  const tips = {
    turn: 'Use the same face and lighting across a sequence of angles.',
    ages: 'Keep the camera fixed and vary the age of one identity.',
    matrix: 'One row per age and one column per angle, in the order below.',
    lights: 'Move the key light around the current pose. Set Key height in Look.',
    variants: 'Start at the current seed and advance by one per view. Raise seed variation for stronger changes.',
  };
  function sequence(r: Recipe, key: 'angles' | 'ages') {
    const values = r.sheet[key], angles = key === 'angles';
    const label = angles ? r.sheet.layout === 'lights' ? 'Key angles' : 'Turn angles' : 'Ages';
    const parent = get('sequence'), fields = el('div', undefined, 'sequence');
    const low = angles ? -180 : 8, high = angles ? 180 : 90;
    const defaults = angles ? [-90, -45, 0, 45, 90] : [8, 24, 38, 58, 90];
    const row = el('div', undefined, 'row group-head');
    const less = button('−', () => change(s => s.sheet[key].pop()), 'text');
    const more = button('+', () => change(s => {
      const a = s.sheet[key];
      const next = defaults.find(n => !a.includes(n));
      if (next !== undefined) a.push(next);
    }), 'text');
    less.disabled = values.length === 1; more.disabled = values.length >= 5;
    less.setAttribute('aria-label', 'Remove last ' + key + ' value');
    more.setAttribute('aria-label', 'Add ' + key + ' value');
    row.append(el('span', label + (angles ? ' °' : '')), less, more);
    parent.append(row, fields);
    values.forEach((n, i) => {
      const field = el('input');
      field.type = 'number'; field.min = String(low); field.max = String(high); field.value = String(n);
      field.setAttribute('aria-label', label + ' ' + (i + 1));
      field.onkeydown = e => { if (e.key === 'Enter') field.blur(); };
      field.onchange = () => {
        const value = field.valueAsNumber;
        if (!field.validity.valid || !Number.isInteger(value) || (value !== n && values.includes(value))) {
          field.value = String(n);
          notice('Use a distinct whole number between ' + low + ' and ' + high + '.', true);
        } else change(x => x.sheet[key][i] = value);
      };
      fields.append(field);
    });
  }
  let previous = '';
  function sheet(r: Recipe) {
    const { layout, size, labels, ages, angles } = r.sheet;
    select('layout').value = layout;
    select('size').value = String(size);
    input('labels').checked = labels;
    get('count').hidden = layout !== 'variants';
    get('sheet-tip').textContent = layout === 'variants' && !r.variation ? 'Seed variation is zero. Raise it to generate different face proportions.' : tips[layout];
    const sig = JSON.stringify([layout, ages, angles]);
    if (previous !== sig) {
      previous = sig;
      get('sequence').replaceChildren();
      if (['turn', 'matrix', 'lights'].includes(layout)) sequence(r, 'angles');
      if (['ages', 'matrix'].includes(layout)) sequence(r, 'ages');
    }
    const out = plan(r);
    get('dimensions').textContent = describe(out) + '\n' + out.columns + ' across × ' + out.rows + ' down' +
      (out.scale < size ? '\nTiles reduced to ' + out.scale + ' px to stay within 12 MP and 4,096 px per side.' : '');
  }
  return (r: Recipe, dragging: boolean) => {
    input('name').value = r.name;
    input('seed').value = String(r.seed);
    select('finish').value = r.view.finish;
    select('iris').value = r.iris;
    select('hair').value = r.hair ?? 'natural';
    select('backdrop').value = r.view.background;
    input('ortho').checked = lens.hidden = r.view.lens === 0;
    controls.forEach(sync => sync(r));
    refs(r);
    if (!dragging) sheet(r);
  };
}
