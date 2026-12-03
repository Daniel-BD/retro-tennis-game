// Tennis scoring: points, games, sets, tie-breaks and serve rotation. Pure logic, no rendering.
import { Side } from './config';

export interface MatchFormat {
  name: string;
  sets: number; // sets in the match (best of)
  games: number; // games needed to win a set
}

export const FORMATS: MatchFormat[] = [
  { name: 'ONE GAME', sets: 1, games: 1 },
  { name: 'SHORT SET', sets: 1, games: 4 },
  { name: 'ONE SET', sets: 1, games: 6 },
  { name: 'BEST OF 3', sets: 3, games: 6 },
];

export interface PointResult { game: Side | null; set: Side | null; match: Side | null }

export class Score {
  pts = [0, 0];
  games = [0, 0];
  sets = [0, 0];
  history: [number, number][] = []; // finished sets as [far, near] games
  tiebreak = false;
  winner: Side | null = null;
  server: Side;
  private tbFirst: Side = 0;

  constructor(public format: MatchFormat, firstServer: Side) {
    this.server = firstServer;
  }

  get setsToWin() { return Math.ceil(this.format.sets / 2); }

  clone(): Score {
    const s = new Score(this.format, this.server);
    s.pts = [...this.pts]; s.games = [...this.games]; s.sets = [...this.sets];
    s.history = this.history.map((h) => [...h] as [number, number]);
    s.tiebreak = this.tiebreak; s.winner = this.winner; s.tbFirst = this.tbFirst;
    return s;
  }

  /** What winning the next point would give `w`: the match, a set, a game, or nothing yet. */
  stakes(w: Side): 'match' | 'set' | 'game' | null {
    const r = this.clone().point(w);
    return r.match !== null ? 'match' : r.set !== null ? 'set' : r.game !== null ? 'game' : null;
  }

  /** Point score for one side as shown on the score panel. */
  pointText(s: Side): string {
    const a = this.pts[s], b = this.pts[1 - s];
    if (this.tiebreak) return `${a}`;
    if (a >= 3 && b >= 3) return a > b ? 'AD' : a === b ? '40' : '';
    return ['0', '15', '30', '40'][a] ?? '40';
  }

  /** Which half of the court the server serves from: deuce (right) side on even point totals. */
  get deuceSide() { return (this.pts[0] + this.pts[1]) % 2 === 0; }

  point(w: Side): PointResult {
    const res: PointResult = { game: null, set: null, match: null };
    if (this.winner !== null) return res;
    const l = (1 - w) as Side;
    this.pts[w]++;
    if (this.tiebreak) {
      if (this.pts[w] >= 7 && this.pts[w] - this.pts[l] >= 2) this.winGame(w, res);
      // Tie-break rotation: one serve, then two each.
      else if ((this.pts[0] + this.pts[1]) % 2 === 1) this.server = (1 - this.server) as Side;
      return res;
    }
    if (this.pts[w] >= 4 && this.pts[w] - this.pts[l] >= 2) this.winGame(w, res);
    return res;
  }

  private winGame(w: Side, res: PointResult) {
    const l = (1 - w) as Side;
    const wasTb = this.tiebreak;
    res.game = w;
    this.games[w]++;
    this.pts = [0, 0];
    // After a tie-break the player who received first in it serves first in the next set.
    this.server = wasTb ? ((1 - this.tbFirst) as Side) : ((1 - this.server) as Side);
    this.tiebreak = false;
    const n = this.format.games;
    const setWon = wasTb || (this.games[w] >= n && (n === 1 || this.games[w] - this.games[l] >= 2));
    if (setWon) {
      res.set = w;
      this.sets[w]++;
      this.history.push([this.games[0], this.games[1]]);
      this.games = [0, 0];
      if (this.sets[w] >= this.setsToWin) {
        this.winner = w;
        res.match = w;
      }
    } else if (n > 1 && this.games[0] === n && this.games[1] === n) {
      this.tiebreak = true;
      this.tbFirst = this.server;
    }
  }

  /** Point call from `me`'s point of view, e.g. "30-15", "DEUCE", "AD IN", "5-3" in a tie-break. */
  label(me: Side, meName = 'YOU', themName = 'CPU') {
    const a = this.pts[me], b = this.pts[1 - me];
    if (this.tiebreak) return `${a}-${b}`;
    const names = ['0', '15', '30', '40'];
    if (a >= 3 && b >= 3) return a === b ? 'DEUCE' : a > b ? `AD ${meName}` : `AD ${themName}`;
    return `${names[a]}-${names[b]}`;
  }
}
