import { SimplePool } from 'nostr-tools/pool';
import { finalizeEvent, generateSecretKey, getPublicKey, type Event } from 'nostr-tools/pure';
import { bytesToHex, hexToBytes } from 'nostr-tools/utils';
import { nip19 } from 'nostr-tools';
import { APP, MAX_MESSAGE, SCORE_KIND, replay, TOMBSTONE, dTag, removalFromEvent, scoreFromEvent, type CommunityScore, type ScorePayload } from '@/lib/scoreEvent';
import { STORAGE_KEYS, loadHighscores, readBest, saveHighscore, setMessage } from '@/lib/profile';
import { NICKNAME_RE, loadSettings } from '@/lib/communityStorage';

export const RELAYS = ['wss://relay.damus.io', 'wss://nos.lol', 'wss://relay.primal.net'];
const KEY = STORAGE_KEYS.key;
let pool: SimplePool | null = null;
const getPool = () => (pool ??= new SimplePool());

function getSecretKey(): Uint8Array | null { // creates the key on first use
  if (typeof window === 'undefined') return null;
  try {
    let hex = localStorage.getItem(KEY);
    if (!hex) { hex = bytesToHex(generateSecretKey()); localStorage.setItem(KEY, hex); }
    return hexToBytes(hex);
  } catch { return null; }
}
export const getMyPubkey = () => { const sk = getSecretKey(); return sk ? getPublicKey(sk) : null; };
export const exportKey = () => { const sk = getSecretKey(); return sk ? nip19.nsecEncode(sk) : null; };
export function importKey(nsec: string): boolean {
  try {
    const d = nip19.decode(nsec.trim());
    if (d.type !== 'nsec') return false;
    localStorage.setItem(KEY, bytesToHex(d.data));
    return true;
  } catch { return false; }
}

// A replaceable event keeps the highest created_at (ties go to the lowest id): republishing within the same second must still win
const lastPublished = new Map<string, number>();

export function publishScore(url: string, payload: Omit<ScorePayload, 'v'>): void {
  const sk = getSecretKey();
  if (!sk) return;
  const created_at = Math.max(Math.floor(Date.now() / 1000), (lastPublished.get(url) ?? 0) + 1);
  lastPublished.set(url, created_at);
  const event = finalizeEvent(
    { kind: SCORE_KIND, created_at,
      tags: [['d', dTag(url)], ['t', APP]], content: JSON.stringify({ v: 1, ...payload }) }, sk);
  getPool().publish(RELAYS, event).forEach(p => p.catch(() => {})); // best effort, one relay is enough
}

// Attaches a note to the current record of this grid and publishes the record again with it. False if there is nothing to publish.
export function postMessage(url: string, message: string): boolean {
  const text = message.trim().slice(0, MAX_MESSAGE);
  const { nickname } = loadSettings();
  const h = loadHighscores().find(x => x.url === url);
  if (!text || !nickname || !h?.inputs?.length) return false;
  setMessage(url, text);
  publishScore(url, { nickname, inputs: h.inputs, ...(h.times ? { times: h.times, end: h.end } : {}), ...(h.tries ? { tries: h.tries } : {}), message: text });
  return true;
}

const BOT_LETTERS = { u: 'up', r: 'right', d: 'down', l: 'left' } as const;

// The solver page posts its best solution as `the-bot`, with the key of NEXT_PUBLIC_BOT_NSEC (.env.local, never committed).
// Only a solution that beats the bot's published score of that grid is sent: the event is replaceable.
export async function publishBotScore(url: string, solution: string): Promise<void> {
  const nsec = process.env.NEXT_PUBLIC_BOT_NSEC;
  if (!nsec) return;
  try {
    const d = nip19.decode(nsec);
    if (d.type !== 'nsec') return;
    const inputs = [...solution].map(l => BOT_LETTERS[l as keyof typeof BOT_LETTERS]);
    const mine = replay(url, inputs);
    if (!mine?.won) return;
    const pubkey = getPublicKey(d.data);
    const events = await getPool().querySync(RELAYS, { kinds: [SCORE_KIND], authors: [pubkey], '#d': [dTag(url)] }, { maxWait: 3000 });
    const known = events.map(e => scoreFromEvent(e, url)).filter((s): s is CommunityScore => s !== null);
    if (known.some(s => s.rank <= mine.rank)) return;
    const event = finalizeEvent(
      { kind: SCORE_KIND, created_at: Math.floor(Date.now() / 1000),
        tags: [['d', dTag(url)], ['t', APP]], content: JSON.stringify({ v: 1, nickname: 'the-bot', inputs }) }, d.data);
    getPool().publish(RELAYS, event).forEach(p => p.catch(() => {}));
  } catch {}
}

// Removes a score: overwrites it with a tombstone (what relays reliably honour), then asks for a NIP-09 deletion too.
export function unpublishScore(url: string): void {
  const sk = getSecretKey();
  if (!sk) return;
  const now = Math.floor(Date.now() / 1000);
  const d = dTag(url);
  const events = [
    finalizeEvent({ kind: SCORE_KIND, created_at: now, tags: [['d', d], ['t', APP]], content: JSON.stringify(TOMBSTONE) }, sk),
    finalizeEvent({ kind: 5, created_at: now, tags: [['a', `${SCORE_KIND}:${getPublicKey(sk)}:${d}`], ['k', String(SCORE_KIND)]], content: '' }, sk),
  ];
  events.forEach(e => getPool().publish(RELAYS, e).forEach(p => p.catch(() => {})));
}

// Grid urls of every score this identity still has on the relays, also the ones this device never played
export async function listMyScoreUrls(): Promise<string[]> {
  const pk = getMyPubkey();
  if (!pk) return [];
  try {
    const events = await getPool().querySync(RELAYS, { kinds: [SCORE_KIND], authors: [pk], '#t': [APP], limit: 500 }, { maxWait: 3000 });
    const live = new Map<string, Event>(); // newest event per grid
    for (const e of events) {
      const d = e.tags.find(t => t[0] === 'd' && t[1]?.startsWith(`${APP}:`))?.[1];
      if (d && (!live.has(d) || live.get(d)!.created_at < e.created_at)) live.set(d, e);
    }
    return [...live].filter(([d, e]) => removalFromEvent(e, d.slice(APP.length + 1)) === null).map(([d]) => d.slice(APP.length + 1));
  } catch { return []; }
}

// Brings the scores this identity published from another device onto this one (only missing or better ones). True if something changed.
export async function syncMyScores(): Promise<boolean> {
  const pk = getMyPubkey();
  if (!pk) return false;
  try {
    const events = await getPool().querySync(RELAYS, { kinds: [SCORE_KIND], authors: [pk], '#t': [APP], limit: 500 }, { maxWait: 3000 });
    const live = new Map<string, Event>(); // newest event per grid
    for (const e of events) {
      const d = e.tags.find(t => t[0] === 'd' && t[1]?.startsWith(`${APP}:`))?.[1];
      if (d && (!live.has(d) || live.get(d)!.created_at < e.created_at)) live.set(d, e);
    }
    let changed = false;
    for (const [d, e] of live) {
      const url = d.slice(APP.length + 1);
      const s = scoreFromEvent(e, url); // null for a removed or invalid score
      const best = readBest(url);
      if (!s || (best !== null && best <= s.rank)) continue;
      const end = JSON.parse(e.content).end;
      saveHighscore(url, s.rank, s.times ? { inputs: s.inputs, times: s.times, end } : s.inputs, s.message, undefined, s.tries);
      changed = true;
    }
    return changed;
  } catch { return false; }
}

// After a stay offline: pulls what other devices published, then publishes what only this device has (a score played without network
// never reached the relays). Only a grid with no live score on the relays, or a worse one, is sent: the event is replaceable, so
// a stale local score must never overwrite a better one published elsewhere. A removed score is left alone.
export async function publishPendingScores(): Promise<boolean> {
  const pk = getMyPubkey();
  const { nickname } = loadSettings();
  if (!pk || !nickname || (typeof navigator !== 'undefined' && !navigator.onLine)) return false;
  let events: Event[];
  try { events = await getPool().querySync(RELAYS, { kinds: [SCORE_KIND], authors: [pk], '#t': [APP], limit: 500 }, { maxWait: 3000 }); }
  catch { return false; }
  const live = new Map<string, Event>();
  for (const e of events) {
    const d = e.tags.find(t => t[0] === 'd' && t[1]?.startsWith(`${APP}:`))?.[1];
    if (d && (!live.has(d) || live.get(d)!.created_at < e.created_at)) live.set(d, e);
  }
  let sent = false;
  for (const h of loadHighscores()) {
    if (!h.inputs?.length) continue;
    const remote = live.get(dTag(h.url));
    if (remote) {
      const s = scoreFromEvent(remote, h.url);
      if (!s || s.rank <= h.rank) continue; // removed or invalid there, or already as good
    }
    publishScore(h.url, { nickname, inputs: h.inputs, ...(h.times ? { times: h.times, end: h.end } : {}), ...(h.tries ? { tries: h.tries } : {}), ...(h.message ? { message: h.message } : {}) });
    sent = true;
  }
  return sent;
}

// Nickname of the newest score this identity published (the key alone does not carry it), null if none
export async function fetchMyNickname(): Promise<string | null> {
  const pk = getMyPubkey();
  if (!pk) return null;
  try {
    const events = await getPool().querySync(RELAYS, { kinds: [SCORE_KIND], authors: [pk], '#t': [APP], limit: 500 }, { maxWait: 3000 });
    for (const e of events.sort((a, b) => b.created_at - a.created_at)) {
      const n = JSON.parse(e.content)?.nickname;
      if (typeof n === 'string' && NICKNAME_RE.test(n)) return n;
    }
  } catch {}
  return null;
}

// A new identity, the old key is not kept anywhere
export function resetKey(): string | null {
  try { localStorage.removeItem(KEY); } catch { return null; }
  return getMyPubkey();
}

// One subscription for several grids (a month of daily grids): the 200 limit is per grid, the relays may cap it lower.
export function subscribeScores(urls: string[], authors: string[] | null, onScore: (s: CommunityScore) => void, onRemoved?: (url: string, pubkey: string, at: number) => void) {
  const sub = getPool().subscribeMany(RELAYS,
    { kinds: [SCORE_KIND], '#d': urls.map(dTag), ...(authors ? { authors } : { limit: 200 * urls.length }) },
    { onevent(event: Event) {
        if (authors && !authors.includes(event.pubkey)) return; // a relay may return something else
        const d = event.tags.find(t => t[0] === 'd')?.[1];
        const url = urls.find(u => dTag(u) === d);
        if (!url) return;
        const s = scoreFromEvent(event, url);
        if (s) return onScore(s);
        const at = removalFromEvent(event, url);
        if (at !== null) onRemoved?.(url, event.pubkey, at);
    } });
  return () => sub.close();
}
