import { degrees, plan, PRESETS, preset, type Shot } from '../identity/shots.ts';
import { original, resolve, type Recipe, type Identity } from '../identity/recipe.ts';
import type { Mesh } from './model.ts';
import { surface, type Surface } from './surface.ts';
import { render } from './render.ts';
import { playback } from './playback.ts';
import type { Rig } from './rig.ts';
import { btn, button, el, get, show } from './ui.ts';

type ChangeView = (yaw: number, pitch: number, dragging: boolean) => void;
export function preview(mesh: Mesh, rig: Rig, setView: ChangeView, choose: (shot: Shot, index: number) => void,
                        replace: (value: Recipe) => void) {
  const canvas = get<HTMLCanvasElement>('preview'), strip = get('frames');
  const originalPerson = resolve(original());
  let current: Recipe, compare = false, quick = false;
  let lastStrip = '', cacheKey = '', framesJob = 0;
  let cache: Surface;
  const player = playback(mesh, rig, canvas);
  const modelKey = (face: Identity, age: number) => JSON.stringify([{ ...face, motion: undefined }, age]);
  function refresh() {
    const who = compare ? { ...originalPerson, motion: current.motion } : resolve(current);
    const key = modelKey(who, current.view.age);
    if (cacheKey !== key) {
      cache = surface(mesh, who, current.view.age);
      cacheKey = key;
    }
    player.sync(current, who, cache, quick);
  }

  // One frame at a time. Discard obsolete thumbnails when the recipe changes.
  function updateStrip() {
    const out = plan(current);
    const key = JSON.stringify(out.shots, (key, value) => key === 'motion' ? undefined : value);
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
        const sig = modelKey(person, view.age);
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
    refresh();
    if (!drag) updateStrip();
  }
  function toggle(on: boolean) {
    compare = on;
    get('original-tag').hidden = !on;
    btn('compare').setAttribute('aria-pressed', String(on));
    btn('compare').textContent = on ? 'Return to edits' : 'Compare original';
    refresh();
  }
  btn('compare').onclick = () => toggle(!compare);
  for (const b of document.querySelectorAll<HTMLElement>('[data-turn]'))
    b.onclick = () => setView(Number(b.dataset.turn), 0, false);
  let start: { id: number; x: number; y: number; yaw: number; pitch: number } | undefined;
  const yaw = (y: number) => Math.max(-180, Math.min(180, Math.round(y)));
  const pitch = (p: number) => Math.max(-40, Math.min(40, Math.round(p)));
  canvas.onpointerdown = e => {
    if (e.button !== 0 || start) return;
    if (player.touching()) { player.hit(e); return; }
    canvas.setPointerCapture(e.pointerId);
    start = { id: e.pointerId, x: e.clientX, y: e.clientY, yaw: current.view.yaw, pitch: current.view.pitch };
  };
  canvas.onpointermove = e => {
    if (!start || start.id !== e.pointerId) { player.move(e); return; }
    const dx = e.clientX - start.x, dy = e.clientY - start.y;
    setView(yaw(start.yaw + 200 * dx / canvas.clientWidth), pitch(start.pitch - 100 * dy / canvas.clientHeight), true);
  };
  canvas.onlostpointercapture = () => {
    if (!start) { player.endTouch(); return; }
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
  return Object.assign(sync,{react:player.react});
}
