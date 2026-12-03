// Game modes register themselves in the main menu here (tickets 19-27).
import { MODES, ExhibitionScene } from './scenes';

MODES.push({ label: 'EXHIBITION', order: 10, open: () => new ExhibitionScene() });
