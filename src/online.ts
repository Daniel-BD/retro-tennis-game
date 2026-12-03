// Online play screens (ticket 29): menu, lobby with invite codes, the lockstep match.
import { VIEW, unseedRng } from './config';
import { app, persist } from './app';
import { Scene, Menu, Item, UI, INK, center, backdrop } from './ui';
import { InputFrame } from './input';
import { drawText, drawTextOutlined, textWidth } from './font';
import { render } from './render';
import { Game, MatchOptions } from './game';
import { FORMATS } from './score';
import { courtById } from './courts';
import { charById } from './characters';
import { MODES, ResultsScene, playableCourt } from './scenes';
import { CharSelectScene } from './charselect';
import { Lockstep, NetMsg, Setup, Pick, NET_VERSION, delayFor, seedFor, sides } from './net';
import { Transport, TabTransport, RtcTransport, inviteLink, linkCode } from './transport';

// ───────────────────────────── DOM panel for codes ─────────────────────────────

function panelEl(): HTMLDivElement {
  let el = document.getElementById('net') as HTMLDivElement | null;
  if (!el) {
    el = document.createElement('div');
    el.id = 'net';
    document.getElementById('wrap')!.appendChild(el);
  }
  return el;
}
export function hidePanel() { document.getElementById('net')?.remove(); }

async function copy(text: string, btn: HTMLButtonElement) {
  try { await navigator.clipboard.writeText(text); btn.textContent = 'COPIED!'; } catch { btn.textContent = 'SELECT + COPY'; }
}

// ───────────────────────────── session ─────────────────────────────

/** One connection to one opponent; survives rematches. */
class Session {
  me: Pick;
  them: Pick | null = null;
  rtt = 0;
  private pings = 0;
  match: OnlineMatchScene | null = null;
  status = 'CONNECTING...';
  ended = false;

  constructor(public t: Transport, public isHost: boolean) {
    const s = app.save;
    this.me = { char: s.lastChar, lefty: s.lastLefty };
    t.onMessage = (m) => this.receive(m);
    t.onClose = () => this.end('OPPONENT LEFT');
  }

  /** The channel is open: say hello and measure the round trip. */
  connected() {
    this.status = 'CONNECTED!';
    this.t.send({ t: 'hello', v: NET_VERSION, pick: this.me });
    this.t.send({ t: 'ping', at: performance.now() });
  }

  private receive(m: NetMsg) {
    if (this.match && (m.t === 'in' || m.t === 'hash' || m.t === 'resync' || m.t === 'state' || m.t === 'ping' || m.t === 'pong')) {
      this.match.ls.receive(m, performance.now());
      return;
    }
    switch (m.t) {
      case 'hello':
        if (m.v !== NET_VERSION) { this.end('VERSION MISMATCH: UPDATE BOTH GAMES'); return; }
        this.them = m.pick;
        this.status = 'OPPONENT FOUND';
        if (this.isHost) this.t.send({ t: 'ping', at: performance.now() });
        break;
      case 'ping': this.t.send({ t: 'pong', at: m.at }); break;
      case 'pong':
        this.rtt = this.pings ? (this.rtt + (performance.now() - m.at)) / 2 : performance.now() - m.at;
        this.pings++;
        if (this.isHost && this.them && this.pings >= 3 && !this.match) this.startMatch();
        else if (this.pings < 3) this.t.send({ t: 'ping', at: performance.now() });
        break;
      case 'start': this.begin(m.setup); break;
      case 'bye': this.end('OPPONENT LEFT'); break;
    }
  }

  /** Host: pick the match and tell the guest. */
  startMatch() {
    const s = app.save;
    const setup: Setup = {
      seed: (Math.random() * 2 ** 32) >>> 0, format: s.lastFormat, court: playableCourt().id,
      host: this.me, guest: this.them!, delay: delayFor(this.rtt),
    };
    this.t.send({ t: 'start', setup });
    this.begin(setup);
  }

  private begin(setup: Setup) {
    hidePanel();
    seedFor(setup);
    const scene = new OnlineMatchScene(this, setup);
    if (this.match) app.stack.replace(scene);
    else app.stack.push(scene);
    this.match = scene;
  }

  end(why: string) {
    if (this.ended) return;
    this.ended = true;
    this.t.close();
    unseedRng();
    hidePanel();
    // Back to the online menu with the reason.
    while (app.stack.scenes.length > 1 && !(app.stack.top instanceof OnlineMenuScene)) app.stack.pop();
    if (app.stack.top instanceof OnlineMenuScene) app.stack.top.note = why;
  }
}

// ───────────────────────────── scenes ─────────────────────────────

export class OnlineMenuScene implements Scene {
  t = 0;
  menu: Menu;
  note = '';
  constructor() {
    const s = app.save;
    this.menu = new Menu([
      { label: 'HOST GAME', a: () => app.stack.push(new LobbyScene(true, 'rtc')) },
      { label: 'JOIN GAME', a: () => app.stack.push(new LobbyScene(false, 'rtc')) },
      { label: 'HOST (2 TABS)', a: () => app.stack.push(new LobbyScene(true, 'tab')) },
      { label: 'JOIN (2 TABS)', a: () => app.stack.push(new LobbyScene(false, 'tab')) },
      { label: 'PLAYER', value: () => charById(s.lastChar).name + (s.lastLefty ? ' (L)' : ''),
        a: () => app.stack.push(new CharSelectScene(1, ([p]) => { s.lastChar = p.char.id; s.lastLefty = p.lefty; persist(); app.stack.pop(); })) },
      { label: 'BACK', a: () => app.stack.pop() },
    ], 120);
    // Opened from an invite link: go straight to joining.
    const code = linkCode();
    if (code) queueMicrotask(() => app.stack.push(new LobbyScene(false, 'rtc', code)));
  }
  update(dt: number, inp: InputFrame) {
    this.t += dt;
    hidePanel();
    const before = app.stack.top;
    this.menu.update(inp.nav);
    if (app.stack.top !== before) this.note = '';
    if (inp.nav.b) app.stack.pop();
  }
  render(g: CanvasRenderingContext2D) {
    backdrop(g, this.t);
    center(g, 'ONLINE', 8, UI.hi, 2);
    this.menu.render(g, 34, this.t);
    const help = this.note || (this.menu.i < 2 ? 'PLAY A FRIEND OVER THE INTERNET WITH AN INVITE CODE' : this.menu.i < 4 ? 'TRY IT IN TWO TABS OF THIS BROWSER' : '');
    let y = 110;
    for (const line of wrapText(help, 28)) { center(g, line, y, this.note ? '#f86060' : UI.dim); y += 9; }
    center(g, 'HOST: BOTTOM  GUEST: TOP', 146, '#505878');
  }
}

function wrapText(s: string, n: number) {
  const out: string[] = [];
  let line = '';
  for (const w of s.split(' ')) {
    if ((line + ' ' + w).trim().length > n) { out.push(line); line = w; } else line = (line + ' ' + w).trim();
  }
  if (line) out.push(line);
  return out;
}

class LobbyScene implements Scene {
  t = 0;
  session: Session | null = null;
  status = '';
  error = '';

  constructor(public isHost: boolean, public kind: 'rtc' | 'tab', invite?: string) {
    if (kind === 'tab') this.tabs();
    else if (isHost) void this.host();
    else this.guest(invite);
  }

  private tabs() {
    const t = new TabTransport('lobby');
    this.session = new Session(t, this.isHost);
    this.status = this.isHost ? 'WAITING FOR A SECOND TAB...' : 'LOOKING FOR THE HOST TAB...';
    // Whoever arrives second says hello; both do, the hello exchange is idempotent.
    this.session.connected();
    const hello = setInterval(() => {
      if (!this.session || this.session.ended || this.session.them) { clearInterval(hello); return; }
      this.session.connected();
    }, 700);
  }

  private async host() {
    const t = new RtcTransport();
    this.session = new Session(t, true);
    t.onOpen = () => this.session!.connected();
    this.status = 'MAKING YOUR INVITE...';
    try {
      const code = await t.invite();
      this.status = 'SEND THE INVITE, THEN PASTE THEIR REPLY';
      const el = panelEl();
      el.innerHTML = `
        <label>1. SEND THIS INVITE TO YOUR FRIEND</label>
        <textarea readonly rows="2"></textarea>
        <div class="row"><button data-k="code">COPY CODE</button><button data-k="link">COPY LINK</button></div>
        <label>2. PASTE THEIR REPLY CODE</label>
        <div class="row"><input placeholder="PA1.A..." /><button data-k="go">CONNECT</button></div>`;
      el.querySelector('textarea')!.value = code;
      el.querySelector<HTMLButtonElement>('[data-k=code]')!.onclick = (e) => copy(code, e.target as HTMLButtonElement);
      el.querySelector<HTMLButtonElement>('[data-k=link]')!.onclick = (e) => copy(inviteLink(code), e.target as HTMLButtonElement);
      el.querySelector<HTMLButtonElement>('[data-k=go]')!.onclick = async () => {
        try {
          await t.accept(el.querySelector('input')!.value);
          this.status = 'CONNECTING...';
          this.error = '';
        } catch (err) { this.error = (err as Error).message.toUpperCase(); }
      };
    } catch (err) { this.error = `WEBRTC FAILED: ${(err as Error).message}`.toUpperCase(); }
  }

  private guest(invite?: string) {
    const t = new RtcTransport();
    this.session = new Session(t, false);
    t.onOpen = () => this.session!.connected();
    this.status = 'PASTE YOUR FRIEND\'S INVITE';
    const el = panelEl();
    el.innerHTML = `
      <label>1. PASTE THE INVITE CODE</label>
      <div class="row"><input placeholder="PA1.O..." /><button data-k="join">JOIN</button></div>
      <label class="reply" hidden>2. SEND THIS REPLY BACK TO THE HOST</label>
      <textarea class="reply" readonly rows="2" hidden></textarea>
      <div class="row reply" hidden><button data-k="copy">COPY REPLY</button></div>`;
    const input = el.querySelector('input')!;
    const join = async () => {
      try {
        this.status = 'MAKING YOUR REPLY...';
        const reply = await t.join(input.value);
        el.querySelectorAll<HTMLElement>('.reply').forEach((x) => (x.hidden = false));
        el.querySelector('textarea')!.value = reply;
        el.querySelector<HTMLButtonElement>('[data-k=copy]')!.onclick = (e) => copy(reply, e.target as HTMLButtonElement);
        this.status = 'SEND THE REPLY, THEN WAIT...';
        this.error = '';
      } catch (err) { this.error = (err as Error).message.toUpperCase(); this.status = 'PASTE YOUR FRIEND\'S INVITE'; }
    };
    el.querySelector<HTMLButtonElement>('[data-k=join]')!.onclick = join;
    if (invite) { input.value = invite; void join(); history.replaceState(null, '', location.pathname + location.search); }
  }

  update(dt: number, inp: InputFrame) {
    this.t += dt;
    if (inp.nav.b || inp.nav.start) {
      this.session?.t.close();
      hidePanel();
      app.stack.pop();
    }
  }

  render(g: CanvasRenderingContext2D) {
    backdrop(g, this.t);
    center(g, this.isHost ? 'HOST' : 'JOIN', 8, UI.hi, 2);
    const s = this.session;
    let y = 40;
    for (const line of wrapText(s?.them ? s.status : this.status, 26)) { center(g, line, y, UI.text); y += 10; }
    if (s?.them) {
      center(g, `VS ${charById(s.them.char).name}`, 70, '#f8d048', 2);
      if (s.rtt) center(g, `PING ${Math.round(s.rtt)} MS`, 92, UI.dim);
      if (!this.isHost) center(g, 'HOST IS STARTING THE MATCH', 104, UI.dim);
    } else if (Math.floor(this.t * 2) % 2) center(g, '...', 70, UI.dim);
    y = 120;
    for (const line of wrapText(this.error, 28)) { center(g, line, y, '#f86060'); y += 9; }
    center(g, 'B: CANCEL', 148, '#505878');
  }
}

class OnlineMatchScene implements Scene {
  music = 'match';
  game: Game;
  ls: Lockstep;
  opts: Partial<MatchOptions>;

  constructor(public session: Session, public setup: Setup) {
    const host = setup.host, guest = setup.guest;
    const meHost = session.isHost;
    this.opts = {
      format: FORMATS[setup.format] ?? FORMATS[1], court: courtById(setup.court), humans: [true, true],
      chars: [charById(guest.char), charById(host.char)], lefty: [guest.lefty, host.lefty],
      names: meHost ? [charById(guest.char).name, 'YOU'] : ['YOU', charById(host.char).name],
    };
    this.game = new Game(this.opts);
    this.ls = new Lockstep(this.game, sides(meHost), (m) => session.t.send(m), meHost, setup.delay);
  }

  update(_dt: number, inp: InputFrame) {
    if (inp.nav.start) {
      app.stack.push(new QuitScene(this.session));
      return;
    }
    this.ls.tick(inp.p[0], performance.now());
    const g = this.game;
    if (g.phase === 'over' && g.deadT <= 0 && app.stack.top === this) {
      const items: Item[] = [
        ...(this.session.isHost ? [{ label: 'REMATCH', a: () => this.session.startMatch() }] : []),
        { label: 'LEAVE', a: () => this.session.end('') },
      ];
      app.stack.push(new ResultsScene(g, this.opts, items));
    }
  }

  render(g: CanvasRenderingContext2D) {
    render(g, this.game);
    const ls = this.ls;
    if (ls.stallT > 0.4) {
      g.fillStyle = 'rgba(8,8,16,0.6)';
      g.fillRect(0, 70, VIEW, 20);
      const w = 'WAITING FOR OPPONENT...';
      drawTextOutlined(g, w, Math.round((VIEW - textWidth(w)) / 2), 77, '#f8f8f8', INK);
    }
    const p = `${Math.round(ls.rtt)}MS`;
    drawText(g, p, VIEW - 2 - textWidth(p), VIEW - 7, ls.rtt > 150 ? '#f86060' : '#506080');
    if (ls.resyncs) drawText(g, `SYNC ${ls.resyncs}`, 2, VIEW - 7, '#506080');
  }
}

/** START during an online match: you can't pause your friend, only leave. */
class QuitScene implements Scene {
  overlay = true;
  t = 0;
  menu: Menu;
  constructor(session: Session) {
    this.menu = new Menu([
      { label: 'KEEP PLAYING', a: () => app.stack.pop() },
      { label: 'LEAVE MATCH', a: () => session.end('YOU LEFT THE MATCH') },
    ], 90);
  }
  update(dt: number, inp: InputFrame) {
    this.t += dt;
    this.menu.update(inp.nav);
    if (inp.nav.b || (inp.nav.start && this.t > 0.2)) app.stack.pop();
  }
  render(g: CanvasRenderingContext2D) {
    g.fillStyle = 'rgba(8,8,16,0.55)';
    g.fillRect(0, 0, VIEW, VIEW);
    center(g, 'LEAVE?', 50, UI.hi, 2);
    center(g, 'YOUR OPPONENT WAITS WHILE THIS IS OPEN', 70, UI.dim);
    this.menu.render(g, 90, this.t);
  }
}

MODES.push({ label: 'ONLINE', order: 50, open: () => new OnlineMenuScene() });
