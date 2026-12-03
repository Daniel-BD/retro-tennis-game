import { DEFAULT_TUNE, TUNE, Tune, resetTune, saveTune } from './config';

export function buildTuning(root: HTMLElement) {
  const inputs: Record<string, [HTMLInputElement, HTMLSpanElement]> = {};
  root.innerHTML = '<h3>Feel tuning (saved locally)</h3>';
  for (const key of Object.keys(DEFAULT_TUNE) as (keyof Tune)[]) {
    const def = DEFAULT_TUNE[key];
    const row = document.createElement('div');
    row.className = 'row';
    const label = document.createElement('span');
    label.textContent = key;
    const input = document.createElement('input');
    input.type = 'range';
    input.min = '0';
    input.max = String(Math.max(1, def * 3));
    input.step = String(Math.max(0.001, def / 100));
    input.value = String(TUNE[key]);
    const val = document.createElement('span');
    val.className = 'val';
    val.textContent = String(TUNE[key]);
    input.addEventListener('input', () => {
      TUNE[key] = parseFloat(input.value);
      val.textContent = (+input.value).toFixed(2);
      saveTune();
    });
    // Don't let sliders keep keyboard focus: arrows should move the player.
    input.addEventListener('change', () => input.blur());
    row.append(label, input, val);
    root.append(row);
    inputs[key] = [input, val];
  }
  const reset = document.createElement('button');
  reset.textContent = 'Reset';
  reset.onclick = () => {
    resetTune();
    for (const k of Object.keys(inputs)) {
      inputs[k][0].value = String(TUNE[k as keyof Tune]);
      inputs[k][1].textContent = String(TUNE[k as keyof Tune]);
    }
  };
  const copy = document.createElement('button');
  copy.textContent = 'Copy JSON';
  copy.onclick = () => navigator.clipboard.writeText(JSON.stringify(TUNE, null, 2));
  root.append(reset, copy);
  return {
    toggle() {
      root.hidden = !root.hidden;
    },
  };
}
