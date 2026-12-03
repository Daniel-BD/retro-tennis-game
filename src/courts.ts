// Courts: surface physics + look. Themed courts (ticket 26) add backdrops and gimmicks.

export interface Surface {
  speed: number; // ball speed kept on bounce (× the normal value)
  bounce: number; // bounce height (× restitution)
  slide: number; // player braking friction (× TUNE.friction): lower = longer slides
  marks: boolean; // ball leaves marks (clay)
}

export interface CourtLook {
  court: string; court2: string; // court colour + stripe/dither colour
  pattern: 'flat' | 'stripes' | 'dither' | 'noise';
  apron: string; apron2: string;
  out: string; out2: string;
  line: string;
  stands: 'crowd' | 'trees' | 'sea' | 'city' | 'snow' | 'warehouse';
  standsBg: string; wall: string; wallTop: string;
  net?: string;
}

export interface Court {
  id: string;
  name: string;
  surfaceName: string;
  surface: Surface;
  look: CourtLook;
  /** Themed-court rule tweak (ticket 26). */
  gimmick?: 'wind' | 'ice' | 'night' | 'bumpers';
  unlock?: string;
}

const crowd = { stands: 'crowd' as const, standsBg: '#2a2034', wall: '#203048', wallTop: '#f8d048' };

export const COURTS: Court[] = [
  {
    id: 'hard', name: 'CITY HARD', surfaceName: 'HARD', surface: { speed: 1.0, bounce: 1.08, slide: 1.0, marks: false },
    look: { court: '#3a6ec2', court2: '#3a6ec2', pattern: 'flat', apron: '#4f9a46', apron2: '#4a9242', out: '#2f6a34', out2: '#2b6330', line: '#f8f8f8', ...crowd },
  },
  {
    id: 'grass', name: 'GREEN LAWN', surfaceName: 'GRASS', surface: { speed: 1.06, bounce: 0.84, slide: 1.1, marks: false },
    look: { court: '#58b048', court2: '#4ca040', pattern: 'stripes', apron: '#58b048', apron2: '#4ca040', out: '#3a7a30', out2: '#36722c', line: '#f8f8f8',
      stands: 'trees', standsBg: '#1c3a20', wall: '#2c5a2c', wallTop: '#f8f8f8' },
  },
  {
    id: 'clay', name: 'RED CLAY', surfaceName: 'CLAY', surface: { speed: 0.86, bounce: 0.88, slide: 0.6, marks: true },
    look: { court: '#c8683a', court2: '#bc6034', pattern: 'noise', apron: '#c8683a', apron2: '#bc6034', out: '#3a6a34', out2: '#366230', line: '#f8f0e0',
      ...crowd, wall: '#305030', wallTop: '#f8f0e0' },
  },
  {
    id: 'carpet', name: 'INDOOR CARPET', surfaceName: 'CARPET', surface: { speed: 1.12, bounce: 1.0, slide: 1.15, marks: false },
    look: { court: '#7848a8', court2: '#6c409c', pattern: 'dither', apron: '#384068', apron2: '#343c60', out: '#242840', out2: '#20243a', line: '#f8f8f8',
      stands: 'crowd', standsBg: '#181828', wall: '#101020', wallTop: '#58b8f8' },
  },
  // ── Themed courts (ticket 26): unlocked through mini-games and the tour ──
  {
    id: 'beach', name: 'SUNNY BEACH', surfaceName: 'SAND', unlock: 'court-beach', gimmick: 'wind',
    surface: { speed: 0.8, bounce: 0.78, slide: 0.75, marks: true },
    look: { court: '#e8c878', court2: '#dcb868', pattern: 'noise', apron: '#e8c878', apron2: '#e0c070', out: '#f0d890', out2: '#e8d088', line: '#3878c8',
      stands: 'sea', standsBg: '#88c8f8', wall: '#c89858', wallTop: '#f8f8f8', net: '#283858' },
  },
  {
    id: 'roof', name: 'ROOFTOP NIGHT', surfaceName: 'HARD', unlock: 'court-roof', gimmick: 'night',
    surface: { speed: 1.04, bounce: 1.04, slide: 1.0, marks: false },
    look: { court: '#2c7a70', court2: '#2c7a70', pattern: 'flat', apron: '#3a4458', apron2: '#364054', out: '#262c3c', out2: '#232838', line: '#f8f8f8',
      stands: 'city', standsBg: '#101830', wall: '#384058', wallTop: '#f8d048' },
  },
  {
    id: 'ice', name: 'FROZEN LAKE', surfaceName: 'ICE', unlock: 'court-ice', gimmick: 'ice',
    surface: { speed: 1.16, bounce: 0.74, slide: 0.32, marks: false },
    look: { court: '#b8e0f8', court2: '#a8d4f0', pattern: 'dither', apron: '#d8f0f8', apron2: '#d0e8f8', out: '#f0f8f8', out2: '#e8f4f8', line: '#3058a8',
      stands: 'snow', standsBg: '#486890', wall: '#6080a8', wallTop: '#f8f8f8' },
  },
  {
    id: 'warehouse', name: 'BUMPER DEPOT', surfaceName: 'WOOD', unlock: 'court-warehouse', gimmick: 'bumpers',
    surface: { speed: 1.08, bounce: 1.1, slide: 1.1, marks: false },
    look: { court: '#c08848', court2: '#b07c40', pattern: 'stripes', apron: '#806048', apron2: '#785a44', out: '#4a4040', out2: '#443a3a', line: '#f8f8f8',
      stands: 'warehouse', standsBg: '#282428', wall: '#584848', wallTop: '#f87838' },
  },
];

export const courtById = (id: string) => COURTS.find((c) => c.id === id) ?? COURTS[0];
