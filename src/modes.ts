// Game modes register themselves in the main menu here (tickets 19-27).
import { MODES, MatchSetupScene } from './scenes';

MODES.push({ label: 'QUICK MATCH', order: 10, open: () => new MatchSetupScene() });
