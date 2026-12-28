import type { Picture } from './render.ts';

export function get<T extends HTMLElement = HTMLElement>(id: string) {
  const el = document.getElementById(id);
  if (!el) throw Error('Missing control ' + id);
  return el as T;
}
export const input = (id: string) => get<HTMLInputElement>(id);
export const select = (id: string) => get<HTMLSelectElement>(id);
export const btn = (id: string) => get<HTMLButtonElement>(id);
export const el = <T extends keyof HTMLElementTagNameMap>(tag: T, value?: string, className?: string) => {
  const element = document.createElement(tag);
  if (value !== undefined) element.textContent = value;
  if (className) element.className = className;
  return element;
};
export function button(text: string, fn: () => void, className?: string) {
  const b = el('button', text, className);
  b.onclick = fn;
  return b;
}
export function show(canvas: HTMLCanvasElement, frame: Picture) {
  if (canvas.width !== frame.width) canvas.width = frame.width;
  if (canvas.height !== frame.height) canvas.height = frame.height;
  const c = canvas.getContext('2d');
  if (!c) throw Error('Your browser does not support Canvas 2D.');
  c.putImageData(new ImageData(frame.data, frame.width, frame.height), 0, 0);
}
export function download(blob: Blob, filename: string) {
  const a = el('a');
  a.download = filename;
  const href = URL.createObjectURL(blob);
  a.href = href;
  a.click();
  setTimeout(() => URL.revokeObjectURL(href), 10000);
}
export function jsonBlob(value: unknown) {
  return new Blob([JSON.stringify(value, null, 2) + '\n'], { type: 'application/json' });
}
export function imageBlob(frame: Picture) {
  const canvas = el('canvas');
  show(canvas, frame);
  return new Promise<Blob>((resolve, reject) => canvas.toBlob(file => {
    canvas.width = canvas.height = 1;
    if (file) resolve(file);
    else reject(Error('This browser could not encode a PNG.'));
  }, 'image/png'));
}
export const errorText = (e: unknown) => e instanceof Error ? e.message : String(e);
let timer: ReturnType<typeof setTimeout>;
export function notice(text: string, error = false) {
  const t = get('toast');
  t.textContent = text;
  t.classList.toggle('error', error);
  t.hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => { t.hidden = true; }, error ? 7000 : 3400);
}
export function modal(title: string, className = '') {
  const dialog = get<HTMLDialogElement>('modal'), content = get('content');
  get('modal-title').textContent = title;
  dialog.className = className;
  dialog.scrollTop = 0;
  content.replaceChildren();
  const cancel = new AbortController();
  const close = () => { if (dialog.open) dialog.close(); };
  btn('close').onclick = close;
  dialog.addEventListener('close', () => {
    cancel.abort();
    content.replaceChildren();
  }, { once: true });
  dialog.showModal();
  return { content, close, signal: cancel.signal };
}

export function slider(parent: HTMLElement, id: string, text: string, min: number, max: number,
                       change: (value: number, dragging: boolean) => void, zero = min < 0 ? 0 : min) {
  const box = el('div', undefined, 'slider');
  const label = el('label', text), value = el('input'), range = el('input');
  range.id = id;
  label.htmlFor = id;
  range.type = 'range';
  value.type = 'number'; value.id = id + '-value';
  value.setAttribute('aria-label', text + ' value');
  for (const c of [range, value]) {
    c.min = String(min); c.max = String(max); c.step = '1';
  }
  const sync = (v: number) => {
    // Replayed captures include one decimal place for exact blended controls.
    // Keep the full value at rest. A new manual adjustment uses whole steps.
    range.step = value.step = Number.isInteger(v) ? '1' : '0.1';
    const a = Math.max(min, 0);
    const percent = (n: number) => 100 * (n - min) / (max - min) + '%';
    range.style.setProperty('--start', percent(Math.min(a, v)));
    range.style.setProperty('--end', percent(Math.max(a, v)));
    range.value = value.value = String(v);
  };
  range.oninput = () => change(range.valueAsNumber, true);
  range.onchange = () => change(range.valueAsNumber, false);
  range.ondblclick = () => change(zero, false);
  value.onkeydown = e => { if (e.key === 'Enter') value.blur(); };
  value.onchange = () => {
    if (!value.value || !value.validity.valid) {
      notice(text + (value.step === '1' ? ' needs a whole number from ' : ' needs a number in tenths from ') + min + ' to ' + max + '.', true);
      sync(range.valueAsNumber);
    } else change(value.valueAsNumber, false);
  };
  box.append(label, value, range);
  parent.append(box);
  return { box, sync };
}
