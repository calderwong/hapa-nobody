import { readPerformanceLink } from '../motion/launch.ts';

// Browser history can replace the fragment without creating a new document.
// The live mesh and GPU caches still belong to the first actor. Keep it
// explicit which face would be exported. Never auto-reload a heavy scene.
export function guardFaceSwitch() {
  const active = location.hash, originalURL = location.href;
  let prompt: HTMLDialogElement | undefined;
  const restore = () => {
    history.replaceState(history.state,'',originalURL);
    prompt?.close();
  };
  window.addEventListener('hashchange', () => {
    if (location.hash === active) { prompt?.close(); return; }
    if (!/^#face/i.test(location.hash) && !/^#face/i.test(active)) return;
    if (!prompt) {
      prompt = document.createElement('dialog');
      prompt.id = 'change-face';
      prompt.setAttribute('aria-label','Switch simulation');
      prompt.style.cssText = 'max-width:min(410px,80vw);padding:22px;color:#f3e7d1;background:#101927;border:1px solid #b49c75;border-radius:12px;font:15px/1.5 system-ui';
      prompt.oncancel = e => { e.preventDefault(); restore(); };
      prompt.addEventListener('keydown',e => e.stopPropagation());
      document.body.append(prompt);
    }
    const note = document.createElement('p');
    note.style.cssText = 'margin:0 0 18px';
    const button = (text:string, click:() => void) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = text;
      b.style.cssText = 'padding:8px 11px;border-radius:6px;cursor:pointer;margin:3px;color:#101927;background:#f6d697;font:14px system-ui';
      b.onclick = click;
      return b;
    };
    prompt.replaceChildren(note,button('Keep current face',restore));
    try {
      const { face } = readPerformanceLink(location.hash);
      const label = face ? 'seed ' + face.seed : 'the original face';
      note.textContent = 'The link changed. You are still looking at the previous simulation. Load ' +
        label + ' to use the new settings. This restarts WebGPU and clears unsaved changes in this tab.';
      prompt.append(button('Load linked face',() => location.reload()));
    } catch {
      note.textContent = 'That link contains invalid settings. Your current simulation is unchanged.';
    }
    if (!prompt.open) prompt.showModal();
  });
}
