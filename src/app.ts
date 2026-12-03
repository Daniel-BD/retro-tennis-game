// Shared app state: scene stack, save data, dev flags.
import { Stack } from './ui';
import { loadSave, writeSave, applySettings } from './save';
import { setVolumes } from './audio';

const search = globalThis.location?.search ?? '';

export const app = {
  stack: new Stack(),
  save: loadSave(),
  /** Dev tools (T tuning, H hitboxes, L CPU level) in dev builds or with ?dev in the URL. */
  dev: !!(import.meta.env?.DEV || search.includes('dev')),
  debug: false,
  time: 0,
  /** Set by main: re-fit the canvas and LCD filter after display settings change. */
  refreshDisplay: () => {},
};

export function persist() {
  writeSave(app.save);
}

export function applyAll() {
  const s = app.save.settings;
  applySettings(s);
  setVolumes(s.sfxVol / 10, s.musicVol / 10);
  app.refreshDisplay();
}
