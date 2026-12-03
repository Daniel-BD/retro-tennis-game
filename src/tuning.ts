import { DEFAULT_TUNE, TUNE, TUNE_TOGGLES, Tune, resetTune, saveTune } from './config';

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
    const val = document.createElement('span');
    val.className = 'val';
    if (TUNE_TOGGLES.has(key)) {
      input.type = 'checkbox';
      input.checked = TUNE[key] >= 0.5;
      val.textContent = input.checked ? 'on' : 'off';
      input.addEventListener('input', () => {
        TUNE[key] = input.checked ? 1 : 0;
        val.textContent = input.checked ? 'on' : 'off';
        saveTune();
      });
    } else {
      input.type = 'range';
      input.min = '0';
      input.max = String(Math.max(1, def * 3));
      input.step = String(Math.max(0.001, def / 100));
      input.value = String(TUNE[key]);
      val.textContent = String(TUNE[key]);
      input.addEventListener('input', () => {
        TUNE[key] = parseFloat(input.value);
        val.textContent = (+input.value).toFixed(2);
        saveTune();
      });
    }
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
      const v = TUNE[k as keyof Tune];
      inputs[k][0].value = String(v);
      inputs[k][0].checked = v >= 0.5;
      inputs[k][1].textContent = TUNE_TOGGLES.has(k as keyof Tune) ? (v >= 0.5 ? 'on' : 'off') : String(v);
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
