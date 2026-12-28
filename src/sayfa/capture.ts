/** Pull a single clean, presented frame from the existing renderer on request.
 * Keep the source page's normal interface unchanged outside a studio launch. */
export function captureControl(readFrame: () => Promise<unknown>, seed: number) {
  const control = document.createElement('button');
  control.id = 'save-frame';
  control.hidden = true;
  control.textContent = 'Save frame PNG';
  control.title = 'Save the detailed viewer image without the controls';
  control.style.cssText = 'position:fixed;z-index:3;top:calc(env(safe-area-inset-top) + 14px);left:50%;transform:translateX(-50%);border:1px solid #f6c96d75;border-radius:7px;padding:8px 12px;background:#101927db;color:#f6d697;font:500 13px system-ui;cursor:pointer';
  control.onclick = async () => {
    if (control.disabled) return;
    control.disabled = true;
    control.textContent = 'Saving…';
    try {
      const frame = await readFrame();
      if (!(frame instanceof Blob) || frame.type !== 'image/png') throw Error('No detailed frame.');
      const a = document.createElement('a');
      a.download = 'nobody-' + seed + '-frame.png';
      a.href = URL.createObjectURL(frame);
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
      control.textContent = 'Save frame PNG';
    } catch (e) {
      control.textContent = 'Capture failed · retry';
      console.error(e);
    } finally {
      control.disabled = false;
    }
  };
  document.body.append(control);
  return control;
}
