import { type Mesh } from './model.ts';
import { type Surface } from './surface.ts';
import { render, camera } from './render.ts';
import { reduce2 } from './print.ts';
import { LiveSurface, type Rig } from './rig.ts';
import type { Identity, Recipe, View } from '../identity/recipe.ts';
import { motionSeed } from '../identity/motion.ts';
import { Player, type Touch } from '../motion/player.ts';
import { ACTIONS, isCue, type Cue } from '../motion/behavior.ts';
import { btn, input, get, select, download, imageBlob, show, notice, errorText } from './ui.ts';
import { filename } from './pack.ts';
import type { V3 } from '../sozlesme/kafa.ts';

const names: Record<string,string> = { ...ACTIONS, merak: 'Curious', sakin: 'Relaxed', bekle: 'Resting',
  hos: 'Content', huysuz: 'Pensive', bosta: 'At rest', tani: 'Recognizing', dal: 'Daydreaming' };

export function playback(mesh: Mesh, rig: Rig, canvas: HTMLCanvasElement) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const modal = get<HTMLDialogElement>('modal');
  let running = !reduced.matches, neutral = reduced.matches, touchMode = false;
  let player: Player, live: LiveSurface, rest: Surface, who: Identity, recipe: Recipe;
  let quick = false, job = 0, then = 0, active = true, stale = true, gesture = '';
  let skin: Surface;
  let touch: Touch | undefined;
  let down: { id: number; x: number; y: number } | undefined;
  let lastW = 0;
  function schedule() {
    if (!job && !document.hidden && !modal.open && active && player)
      job = requestAnimationFrame(draw);
  }
  function invalidate() { stale = true; then = 0; schedule(); }
  const canRun = () => running && !neutral && active && !document.hidden && !modal.open;
  function draw(now: number) {
    job = 0;
    if (!active || document.hidden || modal.open || !player) { then = 0; return; }
    const playing = canRun();
    const dt = then ? Math.min(.12, (now - then) / 1000) : 0;
    if (playing && then && !stale && dt < 1 / 30 - .0015) { schedule(); return; }
    if (playing && dt > 0) player.advance(dt);
    then = playing ? now : 0;
    const w = Math.max(224, Math.min(800, 4 * Math.round(canvas.clientWidth * Math.min(2, devicePixelRatio) / 4)));
    // The neutral mesh is always immutable. A held frame can be relit,
    // reoriented and exported at full resolution without changing its pose.
    const size = quick ? Math.min(w, 324) : playing ? Math.min(w, 496) : w;
    if (stale || playing || lastW !== size) {
      skin = neutral ? rest : live.update(player.frame, touch);
      const img = !playing && !quick && size < 600
        ? reduce2(render(skin, recipe.view, 2 * size)) : render(skin, recipe.view, size, quick);
      show(canvas, img);
      stale = false;
      lastW = size;
      const h = player.frame.c.huy;
      const activity = neutral ? 'Neutral pose' : !running ? 'Paused' :
        touch ? 'Touch' : h.is.map(s => names[s]).filter(Boolean).join(' · ') ||
        (player.frame.goz.kirpma > .45 ? 'Blink' : names[h.durum] || 'At rest');
      if (activity !== gesture) { get('feeling').textContent = activity; gesture = activity; }
      const clock = get('elapsed'), time = neutral ? '' : player.seconds.toFixed(1) + ' s';
      if (clock.textContent !== time) clock.textContent = time;
    }
    if (playing) schedule();
  }
  function sync(r: Recipe, person: Identity, base: Surface, drag: boolean) {
    recipe = r; quick = drag;
    if (base !== rest) {
      rest = base;
      live = new LiveSurface(mesh, rig, base);
      endTouch();
    }
    if (!player || motionSeed(person.motion, person.seed) !== motionSeed(who.motion, who.seed) ||
        (person.motion?.offset ?? 0) !== (who.motion?.offset ?? 0)) {
      player = new Player(person, r.view.age);
      then = 0;
    } else {
      if (JSON.stringify(who.motion) !== JSON.stringify(person.motion)) player.tune(person.motion);
      if (Math.abs(playerAge - r.view.age) > 0) player.age(r.view.age);
    }
    playerAge = r.view.age;
    who = person;
    stale = true;
    schedule();
  }
  let playerAge = 0;
  function reset() {
    endTouch();
    player = new Player(who, playerAge);
    invalidate();
  }
  function controls() {
    btn('play').textContent = running ? 'Pause' : 'Play';
    btn('play').setAttribute('aria-pressed', String(running));
    btn('rest').setAttribute('aria-pressed', String(neutral));
    btn('interact').setAttribute('aria-pressed', String(touchMode));
    get('stage').classList.toggle('touch', touchMode);
    get('hint').textContent = touchMode ? 'Pull a cheek' : 'Drag to rotate';
    invalidate();
  }
  function begin() { neutral = false; running = true; controls(); }
  function pause() { running = false; controls(); }
  function cue(name: string) {
    if (!isCue(name)) return;
    player.cue(name);
    begin();
  }
  function react() { player.actor.replayReactions(); begin(); }
  btn('play').onclick = () => running ? pause() : begin();
  btn('restart').onclick = () => { reset(); begin(); };
  btn('rest').onclick = () => {
    if (neutral) { begin(); return; }
    endTouch(); touchMode = false; neutral = true; pause();
  };
  btn('interact').onclick = () => {
    endTouch();
    touchMode = !touchMode;
    if (touchMode) begin(); else controls();
  };
  btn('motion-frame').onclick = async () => {
    try {
      const label = filename(recipe.name) + (neutral ? '-neutral' : '-frame-' + player.ticks);
      const output = neutral ? rest : live.update(player.frame, touch);
      const picture = reduce2(render(output, recipe.view, Math.min(2048, recipe.sheet.size * 2)));
      download(await imageBlob(picture), label + '.png');
    } catch (e) { notice(errorText(e), true); }
  };
  for (const b of document.querySelectorAll<HTMLButtonElement>('[data-cue]'))
    b.onclick = () => cue(b.dataset.cue!);
  btn('cue').onclick = () => cue(select('action').value);
  function aim(e: PointerEvent) {
    if (!running || !input('follow').checked || e.buttons || e.pointerType === 'touch') return;
    const box = canvas.getBoundingClientRect();
    const x = (e.clientX - box.left) / box.width - .5;
    const y = .5 - (e.clientY - box.top) / box.height;
    player.gaze([x * .33, .018 + y * .33, .38]);
  }
  function endTouch() {
    if (touch) player.hold();
    down = undefined;
    touch = undefined;
    if (player) { player.gaze(null); stale = true; schedule(); }
  }
  function hit(e: PointerEvent) {
    if (!touchMode || !skin || down) return;
    if (neutral || !running) begin();
    const box = canvas.getBoundingClientRect(), frame = camera(recipe.view, box.width, box.height);
    const vertices = frame.project(frame.rotate(skin.pos, true));
    const x = e.clientX - box.left, y = e.clientY - box.top;
    let best = -1, distance = Infinity;
    for (let j = 0; j < skin.skinCount * 3; j += 3) {
      const gap = (vertices[j] - x) ** 2 + (vertices[j+1] - y) ** 2;
      const score = gap - vertices[j+2] * 300;
      if (gap <= 196 && score < distance) { best = j; distance = score; }
    }
    if (best < 0) return;
    touch = { x: rest.pos[best], y: rest.pos[best+1], z: rest.pos[best+2], dx: 0, dy: 0, dz: -.001 };
    down = { id: e.pointerId, x, y };
    player.hold(touch);
    canvas.setPointerCapture(e.pointerId);
  }
  function move(e: PointerEvent) {
    if (!down || !touch || down.id !== e.pointerId) { aim(e); return; }
    const box = canvas.getBoundingClientRect();
    const scale = .319 * 100 / box.height / recipe.view.zoom;
    const dx = (e.clientX - box.left - down.x) * scale, dy = (down.y - e.clientY + box.top) * scale;
    const w = .017 / (.017 + Math.hypot(dx, dy));
    const [x,y,z] = unrotate(dx*w, dy*w, .002, recipe.view);
    touch.dx = x; touch.dy = y; touch.dz = z;
    player.hold(touch);
  }
  input('follow').onchange = () => player.gaze(null);
  canvas.onpointerleave = () => player.gaze(null);
  canvas.onpointercancel = endTouch;
  canvas.addEventListener('keydown', e => {
    if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) btn('play').click(); }
    if (e.key === 'Escape') endTouch();
  });
  reduced.onchange = () => { if (reduced.matches) pause(); };
  document.addEventListener('visibilitychange', () => { endTouch(); invalidate(); });
  new MutationObserver(() => { endTouch(); invalidate(); }).observe(modal, { attributes: true, attributeFilter: ['open'] });
  new ResizeObserver(invalidate).observe(canvas);
  new IntersectionObserver(([e]) => { active = e.isIntersecting; invalidate(); }).observe(canvas);
  controls();
  return { sync, react, hit, move, endTouch, touching: () => touchMode,
    selected: () => select('action').value as Cue };
}

function unrotate(x: number, y: number, z: number, view: View): V3 {
  const u = view.yaw * Math.PI / 180, v = view.pitch * Math.PI / 180;
  const f = Math.sin(v) * y + Math.cos(v) * z;
  return [Math.cos(u)*x - Math.sin(u)*f, Math.cos(v)*y - Math.sin(v)*z, Math.sin(u)*x + Math.cos(u)*f];
}
