import { newId, resolve } from '../identity/recipe.ts';
import { landmarks, MARKS, measure, type Point, type Reference } from '../identity/reference.ts';
import { preset } from '../identity/shots.ts';
import { camera, render } from './render.ts';
import { surface } from './surface.ts';
import type { Mesh } from './model.ts';
import { source } from './image.ts';
import { modal, button, el, errorText, imageBlob } from './ui.ts';

const hints = [
  'Use the center of the pupil on your left.', 'Use the center of the pupil on your right.',
  'Mark the widest part of the cheekbone, excluding the ear.', 'Match the height of the first cheek.',
  'Where the side of the jaw turns toward the chin.', 'Use the other corner of the jaw.',
  'Mark the outside of the nostril, not the dark opening.', 'Use the opposite outer edge.',
  'Where the lips meet at the corner.', 'Mark the opposite end of the closed lips.',
  'Lowest point of the chin, centered below the mouth.',
];

export function addReference(mesh: Mesh, age: number, accept: (ref: Reference) => void) {
  const { content, close, signal } = modal('Measure a front view', 'measurement');
  const file = el('input');
  file.type = 'file'; file.accept = 'image/png,image/jpeg,image/webp'; file.hidden = true;
  const upload = button('Choose image', () => file.click(), 'primary');
  const practice = button('Try a sample', () => void load(), '');
  const intro = el('div', undefined, 'intro');
  const actions = el('div', undefined, 'actions');
  actions.append(upload, practice);
  intro.append(el('p', 'Choose a straight-on portrait, drawing, or render you have permission to use. Both eyes, jaw edges and the chin should be visible. Keep the expression neutral.'),
    actions, el('p','PNG, JPEG or WebP · 8 MiB · 16 megapixels maximum', 'subtle'),
    el('p','Only the image fingerprint, age, weight and five ratios enter the recipe. The editor discards the picture when you close this window.', 'subtle'));
  const body = el('div', undefined, 'mark-body'), tools = el('div', undefined, 'mark-tools');
  const canvas = el('canvas'), original = el('canvas');
  canvas.tabIndex = 0;
  canvas.setAttribute('aria-label', 'Mark the indicated point. Use arrow keys to move and Enter to place.');
  body.hidden = true;
  const next = el('h2'), count = el('div', '', 'eyebrow'), hint = el('p'), progress = el('progress');
  progress.max = MARKS.length;
  const ageInput = el('input'), ageLabel = el('label', 'Age in image', 'row field');
  ageInput.type = 'number'; ageInput.min = '8'; ageInput.max = '90'; ageInput.value = String(age);
  ageLabel.append(ageInput);
  const error = el('p', '', 'error');
  error.setAttribute('role', 'alert');
  let sha = '', points: Point[] = [], targets: Point[] = [], cursor: Point | undefined;
  const back = button('Undo point', () => { points.pop(); update(); });
  const clear = button('Clear', () => { points = []; update(); });
  const guide = button('Place sample marks', () => { points = targets.slice(); update(); });
  const apply = button('Use measurements', () => {
    try {
      if (!ageInput.value || !ageInput.validity.valid) throw Error('Enter the age shown, from 8 to 90.');
      const ratios = measure(points);
      accept({ id: newId(), sha256: sha, age: ageInput.valueAsNumber, weight: 100, ratios });
      close();
    } catch (e) { error.textContent = errorText(e); }
  }, 'primary wide');
  const row = el('div', undefined, 'row');
  row.append(back, clear);
  tools.append(count, progress, next, hint, el('p', 'Left and right are as you see the image. Select a placed mark to move it.', 'subtle'),
    row, guide, ageLabel, apply);
  body.append(canvas, tools);
  content.append(file, intro, body, error);
  signal.addEventListener('abort', () => {
    canvas.width = canvas.height = original.width = original.height = 1;
    file.value = '';
  });
  function draw() {
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(original, 0, 0);
    const k = canvas.width / Math.max(120, canvas.clientWidth);
    const tick = (point: Point, active: boolean) => {
      const [x, y] = point;
      ctx.beginPath(); ctx.arc(x, y, 4.5 * k, 0, Math.PI * 2);
      ctx.lineWidth = 1.5 * k; ctx.strokeStyle = '#031322';
      ctx.fillStyle = active ? '#00f3ff' : '#ffcd6b'; ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(x, y, 1.2 * k, 0, Math.PI * 2); ctx.fillStyle = '#051321'; ctx.fill();
    };
    for (const p of points) tick(p, false);
    if (targets.length && points.length < MARKS.length) {
      const [x, y] = targets[points.length];
      ctx.beginPath(); ctx.arc(x, y, 9 * k, 0, Math.PI * 2); ctx.lineWidth = 1.5 * k; ctx.strokeStyle = '#00f3ff'; ctx.stroke();
    }
    if (cursor) tick(cursor, true);
  }
  const observer = new ResizeObserver(() => { if (!body.hidden) draw(); });
  observer.observe(canvas);
  signal.addEventListener('abort', () => observer.disconnect());
  function update() {
    error.textContent = '';
    const i = points.length;
    count.textContent = i + ' of ' + MARKS.length + ' points';
    progress.value = i;
    next.textContent = MARKS[i] ?? 'Review the marks';
    hint.textContent = hints[i] ?? 'Check the image age and positions before applying the fit.';
    clear.disabled = back.disabled = i === 0;
    guide.hidden = !targets.length;
    apply.disabled = i !== MARKS.length;
    cursor = undefined;
    draw();
  }
  async function load(blob?: Blob) {
    error.textContent = '';
    upload.disabled = practice.disabled = true;
    try {
      if (!blob) {
        const r = preset('Sen'), who = resolve(r);
        const view = { ...r.view, yaw: 0, lens: 0, light: -20, fill: 55 };
        const image = render(surface(mesh, who, view.age), view, 640);
        const c = camera(view, image.width, image.height);
        const marks = c.project(c.rotate(landmarks(view.age, who.shape), true));
        targets = MARKS.map((_, i) => [marks[3 * i] + .5, marks[3 * i + 1] + .5]);
        ageInput.value = String(view.age);
        blob = await imageBlob(image);
      } else targets = [];
      const result = await source(blob, original, signal);
      if (!result || signal.aborted) return;
      sha = result;
      intro.hidden = true;
      body.hidden = false;
      canvas.width = original.width; canvas.height = original.height;
      update();
    } catch (e) {
      error.textContent = errorText(e);
    } finally {
      upload.disabled = practice.disabled = false;
    }
  }
  file.onchange = () => { const f = file.files?.[0]; file.value = ''; if (f) void load(f); };
  const position = (e: PointerEvent): Point => {
    const rect = canvas.getBoundingClientRect();
    return [Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)) * canvas.width,
      Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)) * canvas.height];
  };
  let dragging = -1;
  canvas.onpointerdown = e => {
    if (!e.isPrimary || e.button !== 0) return;
    const p = position(e);
    dragging = points.findIndex(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < 8 * canvas.width / canvas.clientWidth);
    if (dragging < 0 && points.length < MARKS.length) dragging = points.length;
    if (dragging < 0) return;
    canvas.setPointerCapture(e.pointerId);
    points[dragging] = p;
    update();
  };
  canvas.onpointermove = e => {
    if (dragging < 0 || !canvas.hasPointerCapture(e.pointerId)) return;
    points[dragging] = position(e);
    draw();
  };
  canvas.onlostpointercapture = () => { dragging = -1; };
  canvas.onkeydown = e => {
    if (!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Enter','Backspace'].includes(e.key)) return;
    e.preventDefault();
    if (e.key === 'Backspace') { points.pop(); update(); return; }
    if (points.length >= MARKS.length) return;
    const [x, y] = cursor ?? targets[points.length] ?? [canvas.width * .5, canvas.height * .5];
    if (e.key === 'Enter') { points.push([x, y]); update(); return; }
    const step = e.shiftKey ? 10 : 1;
    cursor = [Math.max(0, Math.min(canvas.width, x + (e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0))),
      Math.max(0, Math.min(canvas.height, y + (e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0)))];
    draw();
  };
}
