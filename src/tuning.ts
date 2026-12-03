import { DEFAULT_TUNE, TUNE, TUNE_TOGGLES, Tune, resetTune, saveTune } from './config';
import { ROSTER, Stats, modsOf } from './characters';
import type { Game } from './game';

/** Live character + stat editing for the current match (ticket 15). */
function charSection(root: HTMLElement) {
  const h = document.createElement('h3');
  h.textContent = 'Characters (live match)';
  root.append(h);
  const game = () => (globalThis as unknown as { game?: Game }).game;
  for (const side of [1, 0] as const) {
    const row = document.createElement('div');
    row.className = 'row';
    const label = document.createElement('span');
    label.textContent = side ? 'near' : 'far';
    const sel = document.createElement('select');
    for (const c of ROSTER) sel.add(new Option(`${c.name} (${c.arch})`, c.id));
    const val = document.createElement('span');
    val.className = 'val';
    row.append(label, sel, val);
    root.append(row);
    const sliders: Partial<Record<keyof Stats, HTMLInputElement>> = {};
    const apply = () => {
      const p = game()?.players[side];
      if (!p) return;
      const stats = Object.fromEntries(Object.entries(sliders).map(([k, el]) => [k, +el!.value])) as unknown as Stats;
      p.char = { ...p.char, stats };
      p.mod = modsOf(p.char);
      val.textContent = Object.values(stats).join('');
    };
    for (const k of ['speed', 'power', 'spin', 'control'] as (keyof Stats)[]) {
      const r = document.createElement('div');
      r.className = 'row';
      const l = document.createElement('span');
      l.textContent = `  ${k}`;
      const inp = document.createElement('input');
      inp.type = 'range'; inp.min = '1'; inp.max = '5'; inp.step = '1';
      inp.addEventListener('input', apply);
      inp.addEventListener('change', () => inp.blur());
      sliders[k] = inp;
      r.append(l, inp, document.createElement('span'));
      root.append(r);
    }
    const load = () => {
      const p = game()?.players[side];
      if (!p) return;
      sel.value = p.char.id;
      for (const [k, el] of Object.entries(sliders)) el!.value = String(p.char.stats[k as keyof Stats]);
      val.textContent = Object.values(p.char.stats).join('');
    };
    sel.addEventListener('change', () => {
      const p = game()?.players[side];
      const c = ROSTER.find((x) => x.id === sel.value);
      if (p && c) p.setChar(c, p.lefty);
      load();
      sel.blur();
    });
    root.addEventListener('pointerenter', load);
  }
}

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
  charSection(root);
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
