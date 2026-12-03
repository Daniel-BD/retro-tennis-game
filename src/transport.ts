// Message transports for online play (ticket 29).
// - WebRTC data channel: peer-to-peer over the internet. No signalling server: the host's invite code
//   (or link) carries the WebRTC offer, and the guest sends back a reply code with the answer.
// - BroadcastChannel: two tabs of the same browser, for trying it out on one machine.
// - Memory: an in-process pair with simulated latency, for tests.
import type { NetMsg } from './net';

export interface Transport {
  send(m: NetMsg): void;
  onMessage: (m: NetMsg) => void;
  onClose: () => void;
  close(): void;
  readonly open: boolean;
}

// ───────────────────────────── memory (tests) ─────────────────────────────

/** Two connected ends. Messages arrive `latency` calls of `pump()` later, in order. */
export function memoryPair(latency = 0) {
  type End = Transport & { inbox: { at: number; m: NetMsg }[] };
  let clock = 0;
  const mk = (): End => ({
    inbox: [], open: true,
    send(m) { other(this).inbox.push({ at: clock + latency, m: JSON.parse(JSON.stringify(m)) }); },
    onMessage: () => {}, onClose: () => {},
    close() { (this as { open: boolean }).open = false; },
  });
  const a = mk(), b = mk();
  const other = (e: End) => (e === a ? b : a);
  const pump = () => {
    clock++;
    for (const e of [a, b]) {
      while (e.inbox.length && e.inbox[0].at <= clock) e.onMessage(e.inbox.shift()!.m);
    }
  };
  return { a: a as Transport, b: b as Transport, pump };
}

// ───────────────────────────── BroadcastChannel ─────────────────────────────

export class TabTransport implements Transport {
  private ch: BroadcastChannel;
  private id = Math.random().toString(36).slice(2);
  open = true;
  onMessage: (m: NetMsg) => void = () => {};
  onClose: () => void = () => {};
  constructor(room: string) {
    this.ch = new BroadcastChannel(`pixel-ace-${room}`);
    this.ch.onmessage = (e) => {
      const d = e.data as { from: string; m: NetMsg };
      if (d.from === this.id) return;
      if (d.m.t === 'bye') { this.open = false; this.onClose(); }
      this.onMessage(d.m);
    };
  }
  send(m: NetMsg) { if (this.open) this.ch.postMessage({ from: this.id, m }); }
  close() {
    this.send({ t: 'bye' });
    this.open = false;
    this.ch.close();
  }
}

// ───────────────────────────── WebRTC ─────────────────────────────

const ICE: RTCConfiguration = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun.cloudflare.com:3478' }] };

/** Wait for ICE gathering so the description holds every candidate (no trickle: codes are one-shot). */
function gathered(pc: RTCPeerConnection, ms = 4000) {
  return new Promise<void>((res) => {
    if (pc.iceGatheringState === 'complete') return res();
    const t = setTimeout(res, ms);
    pc.addEventListener('icegatheringstatechange', () => {
      if (pc.iceGatheringState === 'complete') { clearTimeout(t); res(); }
    });
  });
}

export class RtcTransport implements Transport {
  pc = new RTCPeerConnection(ICE);
  dc: RTCDataChannel | null = null;
  onMessage: (m: NetMsg) => void = () => {};
  onClose: () => void = () => {};
  onOpen: () => void = () => {};
  get open() { return this.dc?.readyState === 'open'; }

  private wire(dc: RTCDataChannel) {
    this.dc = dc;
    dc.onopen = () => this.onOpen();
    dc.onclose = () => this.onClose();
    dc.onmessage = (e) => this.onMessage(JSON.parse(e.data as string));
  }

  /** Host: make the invite code. */
  async invite(): Promise<string> {
    this.wire(this.pc.createDataChannel('game', { ordered: true }));
    await this.pc.setLocalDescription(await this.pc.createOffer());
    await gathered(this.pc);
    return encodeCode('O', this.pc.localDescription!.sdp);
  }

  /** Host: finish with the guest's reply code. */
  async accept(reply: string) {
    const { kind, sdp } = await decodeCode(reply);
    if (kind !== 'A') throw new Error('THAT IS NOT A REPLY CODE');
    await this.pc.setRemoteDescription({ type: 'answer', sdp });
  }

  /** Guest: take the invite code, return the reply code for the host. */
  async join(inviteCode: string): Promise<string> {
    const { kind, sdp } = await decodeCode(inviteCode);
    if (kind !== 'O') throw new Error('THAT IS NOT AN INVITE CODE');
    this.pc.ondatachannel = (e) => this.wire(e.channel);
    await this.pc.setRemoteDescription({ type: 'offer', sdp });
    await this.pc.setLocalDescription(await this.pc.createAnswer());
    await gathered(this.pc);
    return encodeCode('A', this.pc.localDescription!.sdp);
  }

  send(m: NetMsg) { if (this.open) this.dc!.send(JSON.stringify(m)); }
  close() {
    try { this.send({ t: 'bye' }); } catch { /* already gone */ }
    this.dc?.close();
    this.pc.close();
  }
}

// ───────────────────────────── codes ─────────────────────────────

const PREFIX = 'PA1';
const b64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

async function squash(data: Uint8Array, mode: 'compress' | 'decompress') {
  const CS = mode === 'compress' ? globalThis.CompressionStream : globalThis.DecompressionStream;
  if (!CS) return null;
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(new CS('deflate-raw') as unknown as TransformStream<Uint8Array, Uint8Array>);
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** "PA1.<kind><z|p>.<base64url>": kind O = offer (invite), A = answer (reply); z = deflated, p = plain. */
export async function encodeCode(kind: 'O' | 'A', sdp: string): Promise<string> {
  const raw = new TextEncoder().encode(sdp);
  const z = await squash(raw, 'compress');
  return z ? `${PREFIX}.${kind}z.${b64url(z)}` : `${PREFIX}.${kind}p.${b64url(raw)}`;
}

export async function decodeCode(code: string): Promise<{ kind: 'O' | 'A'; sdp: string }> {
  const m = /PA1\.([OA])([zp])\.([A-Za-z0-9_-]+)/.exec(code.trim());
  if (!m) throw new Error('CODE NOT RECOGNISED');
  let bytes = unb64url(m[3]);
  if (m[2] === 'z') {
    const out = await squash(bytes, 'decompress');
    if (!out) throw new Error('THIS BROWSER CANNOT READ THAT CODE');
    bytes = out;
  }
  return { kind: m[1] as 'O' | 'A', sdp: new TextDecoder().decode(bytes) };
}

/** Invite link: the page URL with the code in the hash (never sent to any server). */
export const inviteLink = (code: string) => `${location.origin}${location.pathname}#join=${code}`;
export const linkCode = () => /#join=(PA1\.[^&]+)/.exec(location.hash)?.[1] ?? null;
