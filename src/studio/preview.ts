import { degrees, plan, PRESETS, preset, type Shot } from '../identity/shots.ts';
import { original, resolve, type Recipe, type Identity } from '../identity/recipe.ts';
import type { Mesh } from './model.ts';
import { surface, type Surface } from './surface.ts';
import { render } from './render.ts';
import { reduce2 } from './print.ts';
import { btn, button, el, get, show } from './ui.ts';

type ChangeView = (yaw: number, pitch: number, dragging: boolean) => void;
export function preview(mesh: Mesh, setView: ChangeView, choose: (shot: Shot, index: number) => void,
                        replace: (value: Recipe) => void) {
  const canvas = get<HTMLCanvasElement>('preview'), strip = get('frames');
  const originalPerson = resolve(original());
  let current: Recipe, compare = false, quick = false;
  let last = '', lastStrip = '', cacheKey = '';
  let cache: Surface;
  let job = 0, framesJob = 0;
  function redraw() {
    job = 0;
    const { view } = current;
    const who = compare ? originalPerson : resolve(current);
    const key = JSON.stringify([who, view.age]);
    const w = Math.max(240, Math.min(800, 4 * Math.round(canvas.clientWidth * Math.min(2, devicePixelRatio) / 4)));
    const size = quick ? Math.min(w, 340) : w;
    const next = JSON.stringify([key, view, size, quick]);
    if (last === next) return;
    if (cacheKey !== key) {
      cache = surface(mesh, who, view.age);
      cacheKey = key;
    }
    show(canvas, !quick && size < 600 ? reduce2(render(cache, view, 2 * size)) : render(cache, view, size, quick));
    last = next;
  }
  function schedule() { if (!job) job = requestAnimationFrame(redraw); }
  new ResizeObserver(schedule).observe(canvas);

  // One frame at a time. Discard obsolete thumbnails when the recipe changes.
  function updateStrip() {
    const out = plan(current);
    const key = JSON.stringify(out.shots);
    if (lastStrip !== key) {
      cancelAnimationFrame(framesJob);
      lastStrip = key;
      const scroll = strip.scrollLeft;
      strip.replaceChildren();
      const tiles = out.shots.map((shot, i) => {
        const tile = el('canvas');
        tile.width = 144; tile.height = 180;
        const b = button('', () => choose(shot, i), shot.title.length > 10 ? 'long' : '');
        b.title = 'Use ' + shot.title + ' in the preview';
        b.append(tile, el('span', shot.title));
        strip.append(b);
        return tile;
      });
      strip.scrollLeft = scroll;
      let index = 0, previous = '', model: Surface;
      const draw = () => {
        const { person, view } = out.shots[index];
        const sig = JSON.stringify([person, view.age]);
        if (sig !== previous) {
          model = cacheKey === sig ? cache : surface(mesh, person, view.age);
          previous = sig;
        }
        show(tiles[index], render(model, view, 144));
        if (++index < tiles.length) framesJob = requestAnimationFrame(draw);
      };
      framesJob = requestAnimationFrame(draw);
    }
    out.shots.forEach((shot, i) => {
      const selected = shot.person.seed === current.seed && JSON.stringify(shot.view) === JSON.stringify(current.view);
      strip.children[i].classList.toggle('active', selected);
      strip.children[i].setAttribute('aria-pressed', String(selected));
    });
  }
  function sync(r: Recipe, drag = false) {
    current = r; quick = drag;
    if (compare) toggle(false);
    get('stage').dataset.bg = r.view.background;
    get('pose').textContent = degrees(r.view.yaw) + ' / ' + degrees(r.view.pitch);
    canvas.setAttribute('aria-label', r.name + ', age ' + r.view.age + ', yaw ' + degrees(r.view.yaw) +
      ', pitch ' + degrees(r.view.pitch) + '. Drag or use arrow keys to rotate.');
    for (const b of document.querySelectorAll<HTMLElement>('[data-turn]'))
      b.classList.toggle('active', Number(b.dataset.turn) === r.view.yaw && r.view.pitch === 0);
    for (const b of document.querySelectorAll<HTMLElement>('#presets button'))
      b.classList.toggle('active', b.dataset.person === JSON.stringify(resolve(r)));
    schedule();
    if (!drag) updateStrip();
  }
  function toggle(on: boolean) {
    compare = on;
    get('original-tag').hidden = !on;
    btn('compare').setAttribute('aria-pressed', String(on));
    btn('compare').textContent = on ? 'Return to edits' : 'Compare original';
    schedule();
  }
  btn('compare').onclick = () => toggle(!compare);
  for (const b of document.querySelectorAll<HTMLElement>('[data-turn]'))
    b.onclick = () => setView(Number(b.dataset.turn), 0, false);
  let start: { id: number; x: number; y: number; yaw: number; pitch: number } | undefined;
  const yaw = (y: number) => Math.max(-180, Math.min(180, Math.round(y)));
  const pitch = (p: number) => Math.max(-40, Math.min(40, Math.round(p)));
  canvas.onpointerdown = e => {
    if (e.button !== 0 || start) return;
    canvas.setPointerCapture(e.pointerId);
    start = { id: e.pointerId, x: e.clientX, y: e.clientY, yaw: current.view.yaw, pitch: current.view.pitch };
  };
  canvas.onpointermove = e => {
    if (!start || start.id !== e.pointerId) return;
    const dx = e.clientX - start.x, dy = e.clientY - start.y;
    setView(yaw(start.yaw + 200 * dx / canvas.clientWidth), pitch(start.pitch - 100 * dy / canvas.clientHeight), true);
  };
  canvas.onlostpointercapture = () => {
    start = undefined;
    setView(current.view.yaw, current.view.pitch, false);
  };
  canvas.onkeydown = e => {
    const step = e.shiftKey ? 15 : 5;
    const { yaw: y, pitch: p } = current.view;
    if (!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)) return;
    e.preventDefault();
    setView(yaw(y + (e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0)),
      pitch(p + (e.key === 'ArrowDown' ? -step : e.key === 'ArrowUp' ? step : 0)), false);
  };
  function swatch(person: Identity, age: number) {
    const tile = el('canvas');
    const v = { ...original().view, age, yaw: -10, zoom: 110 };
    show(tile, render(surface(mesh, person, age), v, 128));
    return tile;
  }
  PRESETS.forEach(name => {
    const p = preset(name), who = resolve(p);
    const b = button('', () => replace(preset(name)));
    b.dataset.person = JSON.stringify(who);
    b.append(swatch(who, p.view.age), el('span', name));
    get('presets').append(b);
  });
  return sync;
}
