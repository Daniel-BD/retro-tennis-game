// Game modes register themselves in the main menu here (tickets 19-27).
import { MODES, ExhibitionScene, MatchScene } from './scenes';
import { Training, FEEDS, SPEEDS, RATES } from './training';
import { app } from './app';
import { charById, ROSTER } from './characters';
import { courtById } from './courts';
import { FORMATS } from './score';
import { cycle } from './ui';

MODES.push({ label: 'EXHIBITION', order: 10, open: () => new ExhibitionScene() });

// ── Training (ticket 22) ──
const trainCfg = { feed: 0, speed: 1, rate: 1 };
function trainingScene() {
  const s = app.save;
  const m = new MatchScene(
    { court: courtById(s.exh.court), chars: [ROSTER[0], charById(s.lastChar)], lefty: [false, s.lastLefty], format: FORMATS[0], names: ['MACHINE', 'YOU'] },
    undefined,
    (g) => { const t = new Training(); Object.assign(t, trainCfg); t.attach(g); },
  );
  const tr = () => m.game.training!;
  m.pauseItems = () => [
    { label: 'FEED', value: () => FEEDS[trainCfg.feed], change: (d) => { trainCfg.feed = tr().feed = cycle(trainCfg.feed, d, FEEDS.length); } },
    { label: 'SPEED', value: () => SPEEDS[trainCfg.speed], change: (d) => { trainCfg.speed = tr().speed = cycle(trainCfg.speed, d, SPEEDS.length); } },
    { label: 'RATE', value: () => `${RATES[trainCfg.rate]}S`, change: (d) => { trainCfg.rate = tr().rate = cycle(trainCfg.rate, d, RATES.length); } },
  ];
  return m;
}
MODES.push({ label: 'TRAINING', order: 40, open: trainingScene });
