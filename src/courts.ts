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
  stands: 'crowd' | 'trees' | 'sea' | 'city' | 'snow';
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
];

export const courtById = (id: string) => COURTS.find((c) => c.id === id) ?? COURTS[0];
