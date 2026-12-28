import { castDefaults, castFrom } from '../identity/cast.ts';
import { newId, type Recipe } from '../identity/recipe.ts';
import { el, button } from './ui.ts';

export function castPanel(source: Recipe, update: () => void) {
  const element = el('div', undefined, 'cast-picker live-options');
  const seed = el('input'), spread = el('input'), amount = el('output');
  const base = castDefaults(source);
  let ids = [newId(), newId(), newId()];
  element.hidden = true;
  function label(title: string, control: HTMLInputElement) {
    const text = el('label', title + ' ');
    text.append(control);
    element.append(text);
    return text;
  }
  seed.type = 'number'; seed.id = 'cast-seed'; seed.min = '0'; seed.max = '999999'; seed.required = true;
  seed.value = String(base.seed);
  seed.onchange = () => {
    if (!seed.validity.valid) { seed.value = String(base.seed); return; }
    if (seed.valueAsNumber !== base.seed) {
      base.seed = seed.valueAsNumber;
      ids = [newId(), newId(), newId()];
      update();
    }
  };
  label('Cast seed',seed);
  const next = button('Next cast', () => {
    seed.value = String((base.seed + 1) % 1000000);
    seed.dispatchEvent(new Event('change'));
  });
  next.id = 'cast-next'; element.append(next);
  spread.id = 'cast-spread'; spread.type = 'range'; spread.min = '0'; spread.max = '100'; spread.value = String(base.spread);
  label('Spread',spread).append(amount);
  amount.htmlFor.add(spread.id);
  amount.value = spread.value + '%';
  spread.oninput = () => { amount.value = spread.value + '%'; };
  spread.onchange = () => { base.spread = spread.valueAsNumber; update(); };
  for (const [key,title] of [['appearance','Complexion & eyes'],['grooming','Grooming'],['behavior','Idle styles']] as const) {
    const c = el('input'); c.type = 'checkbox'; c.checked = base[key]; c.id = 'cast-' + key;
    const text = label(title,c); text.prepend(c);
    c.onchange = () => { base[key] = c.checked; update(); };
  }
  return { element, members: () => [source, ...castFrom(source,base,ids)] };
}
