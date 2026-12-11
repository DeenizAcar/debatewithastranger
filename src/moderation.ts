// Message filtering, identity hashing and rate-limit settings.
import { MAX_MSG_LEN } from './protocol';

export const LIMITS = {
  msgPerSecond: 2,
  msgPerMinute: 20,
  joinPerMinute: 10,
  reportWindowMs: 60 * 60 * 1000,
  banMs: 24 * 60 * 60 * 1000,
} as const;

// ---------- identity ----------

export function dayKey(now: number): string {
  return new Date(now).toISOString().slice(0, 10);
}

/** ipHash = sha256(secret + day + ip), first 128 bits as hex. The raw IP is never stored. */
export async function hashIp(ip: string, secret: string, day: string): Promise<string> {
  const data = new TextEncoder().encode(`${secret}|${day}|${ip}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(digest).slice(0, 16)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// ---------- room tokens (signed, single use enforced by the Room) ----------

async function hmac(secret: string, msg: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(msg));
  return [...new Uint8Array(sig).slice(0, 16)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function signRoomToken(secret: string, roomId: string, slot: 0 | 1, exp: number): Promise<string> {
  return `${slot}.${exp}.${await hmac(secret, `${roomId}.${slot}.${exp}`)}`;
}

/** Returns the slot the token grants, or null if invalid/expired. */
export async function verifyRoomToken(secret: string, roomId: string, token: string, now: number): Promise<0 | 1 | null> {
  const [slotS, expS, sig] = token.split('.');
  if ((slotS !== '0' && slotS !== '1') || !expS || !sig) return null;
  const exp = Number(expS);
  if (!Number.isFinite(exp) || exp < now) return null;
  const slot = slotS === '0' ? 0 : 1;
  const expected = await hmac(secret, `${roomId}.${slot}.${exp}`);
  return expected === sig ? slot : null;
}

// ---------- message filter ----------

const URL_RE = /\b(?:https?:\/\/|www\.)\S+/i;
const DOMAIN_RE =
  /\b[a-z0-9-]{2,}\s?(?:\.|\(dot\)|\[dot\])\s?(?:com|net|org|io|gg|me|co|tr|xyz|app|dev|ly|tv|ru|de|uk|info|biz|link|site|online|shop|live|chat|club|fun|top|to|cc|in|us)\b/i;
const EMAIL_RE = /[a-z0-9._%+-]+\s?(?:@|\(at\))\s?[a-z0-9.-]+\.[a-z]{2,}/i;
const HANDLE_RE = /(?:^|[\s(])@[a-z0-9_.]{2,}/i;
const PHONE_RE = /\+?\d[\d\s().-]{5,}\d/;

function looksLikePhone(text: string): boolean {
  const m = text.match(new RegExp(PHONE_RE.source, 'g'));
  return !!m?.some((s) => s.replace(/\D/g, '').length >= 7);
}

// Masked words (exact words after normalization) and prefixes (word starts with).
// English + Turkish; Turkish users are expected to be a big share of traffic.
const BAD_WORDS = new Set([
  // EN
  'fuck', 'fucks', 'fucked', 'fucker', 'fuckers', 'fucking', 'fuckin', 'fck', 'fk', 'motherfucker', 'shit', 'shitty', 'bullshit',
  'bitch', 'bitches', 'cunt', 'cunts', 'dick', 'dicks', 'dickhead', 'cock', 'cocks', 'pussy', 'asshole', 'assholes', 'arsehole',
  'bastard', 'slut', 'sluts', 'whore', 'whores', 'wanker', 'twat', 'retard', 'retarded', 'fag', 'fags', 'faggot', 'faggots',
  'nigger', 'niggers', 'nigga', 'niggas', 'kys', 'stfu',
  // TR
  'amk', 'aq', 'amq', 'amına', 'amina', 'aminakoyim', 'amınakoyim', 'amınakoyayım', 'amcık', 'amcik', 'ananı', 'anani',
  'ananın', 'ananin', 'siktir', 'sikerim', 'sikeyim', 'sikik', 'sik', 'sikim', 'sikini', 'siktiğim', 'siktigim', 'yarrak',
  'yarak', 'yarram', 'orospu', 'orosbu', 'oç', 'piç', 'göt', 'götveren', 'gotveren', 'pezevenk', 'kahpe',
  'gavat', 'ibne', 'yavşak', 'yavsak', 'taşak', 'tasak', 'puşt', 'pust', 'kaltak', 'şerefsiz', 'serefsiz',
]);
const BAD_PREFIXES = ['fuck', 'motherf', 'nigg', 'faggot', 'siktir', 'sikey', 'siker', 'amına', 'amina', 'amcık', 'amcik', 'orospu', 'yarra', 'pezeven', 'yavşa'];

const LEET: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '@': 'a', $: 's' };

function normalizeWord(w: string): string {
  let out = '';
  for (const ch of w.toLowerCase()) out += LEET[ch] ?? ch;
  // collapse long repeats: "fuuuuck" → "fuck"
  return out.replace(/(.)\1{2,}/g, '$1').replace(/[^\p{L}]/gu, '');
}

function isBad(word: string): boolean {
  const n = normalizeWord(word);
  if (!n) return false;
  if (BAD_WORDS.has(n)) return true;
  return BAD_PREFIXES.some((p) => n.startsWith(p));
}

export type FilterResult = { ok: true; text: string } | { ok: false; reason: 'empty' | 'contact' };

export function filterMessage(raw: string): FilterResult {
  const text = raw.replace(/\s+/g, ' ').trim().slice(0, MAX_MSG_LEN);
  if (!text) return { ok: false, reason: 'empty' };
  if (URL_RE.test(text) || DOMAIN_RE.test(text) || EMAIL_RE.test(text) || HANDLE_RE.test(text) || looksLikePhone(text)) {
    return { ok: false, reason: 'contact' };
  }
  // Mask tokens made of letters/digits/leet symbols.
  const masked = text.replace(/[\p{L}\p{N}@$]+/gu, (w) => (isBad(w) ? '***' : w));
  return { ok: true, text: masked };
}

export function sanitizeCountry(c: unknown): string {
  return typeof c === 'string' && /^[A-Z]{2}$/.test(c) ? c : 'XX';
}
