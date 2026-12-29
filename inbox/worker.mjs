// Private, temporary capture queue; Shrike's board remains on the device.
// No token or user content belongs in GitHub.
import { DurableObject } from 'cloudflare:workers';
import { BoardStore } from './board.mjs';

const BOARD_ORIGIN = 'https://w6zwj6jvc9-png.github.io';
const RETENTION = 7 * 86400 * 1000;
const MAX_BODY = 1_500_000;
const MAX_IMAGE = 1_400_000;
const encoder = new TextEncoder();
const json = (value, status = 200) => Response.json(value, { status, headers: {
  'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff'
}});
function cors(response, origin) {
  if (origin !== BOARD_ORIGIN) return response;
  const headers = new Headers(response.headers);
  headers.set('Access-Control-Allow-Origin', BOARD_ORIGIN);
  headers.set('Access-Control-Allow-Headers', 'Authorization, Content-Type');
  headers.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  headers.set('Vary', 'Origin');
  return new Response(response.body, {status: response.status, headers});
}
async function authorized(request, token) {
  if (typeof token !== 'string' || token.length < 32) return false;
  const auth = request.headers.get('Authorization') ?? '';
  if (!auth.startsWith('Bearer ') || auth.length > 512) return false;
  const [a, b] = await Promise.all([auth.slice(7), token].map(async v =>
    new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(v)))));
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}
async function readJson(request) {
  if (!request.headers.get('Content-Type')?.toLowerCase().startsWith('application/json'))
    throw new Error('expected JSON');
  if (Number(request.headers.get('Content-Length')) > MAX_BODY) throw new Error('capture too large');
  if (!request.body) throw new Error('empty capture');
  const reader = request.body.getReader(), chunks = [];
  let size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BODY) { await reader.cancel(); throw new Error('capture too large'); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(size); let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  return JSON.parse(new TextDecoder().decode(bytes));
}
function text(value, max) {
  if (value == null) return '';
  if (typeof value !== 'string' || value.length > max) throw new Error('invalid text');
  return value.trim();
}
function httpUrl(value) {
  const v = text(value, 8192);
  if (!v) return '';
  let url;
  try { url = new URL(v); } catch { throw new Error('invalid URL'); }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) throw new Error('invalid URL');
  return url.href;
}
function normalize(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error('invalid input');
  const id = text(body.id, 80) || crypto.randomUUID();
  if (!/^[a-zA-Z0-9_-]{1,80}$/.test(id)) throw new Error('invalid id');
  const title = text(body.title, 600);
  const content = text(body.text, 32_000);
  const source = httpUrl(body.source);
  let direct='';
  try{direct=httpUrl(content)}catch{}
  const type = body.type || (body.image?'photo':body.url||direct?'link':source?'quote':'memo');
  if (type === 'photo') {
    let image = text(body.image, MAX_IMAGE);
    if(/^[A-Za-z0-9+/]+={0,2}$/.test(image))image='data:image/jpeg;base64,'+image;
    if (!/^data:image\/(?:jpeg|png|webp|gif);base64,[A-Za-z0-9+/]+={0,2}$/.test(image)) throw new Error('invalid image');
    return {id, type, text: content, title, source, image};
  }
  if (type === 'link') {
    return {id, type, text: httpUrl(body.url || content) || (() => {throw new Error('missing URL')})(), title, source};
  }
  if (!['memo','quote'].includes(type) || !content) throw new Error('missing text');
  return {id, type: source ? 'quote' : 'memo', text: content, title, source};
}
export class ShrikeInbox extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.ctx = ctx;
    this.sql = ctx.storage.sql;
    this.sql.exec('CREATE TABLE IF NOT EXISTS captures (seq INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT UNIQUE NOT NULL, ts INTEGER NOT NULL, payload TEXT NOT NULL)');
    this.sql.exec('CREATE INDEX IF NOT EXISTS captures_ts ON captures(ts)');
    this.boardStore=new BoardStore(this.sql,json,readJson);
  }
  prune(now) {
    this.sql.exec('DELETE FROM captures WHERE ts <= ?', now - RETENTION);
    this.boardStore.prune(now,RETENTION);
  }
  async schedule() {
    const row = this.sql.exec('SELECT MIN(ts) AS oldest FROM captures').one();
    if (row.oldest != null) {
      const next = Math.max(Date.now() + 1000, Number(row.oldest) + RETENTION);
      const current = await this.ctx.storage.getAlarm();
      if (current == null || Math.abs(current - next) > 1000) await this.ctx.storage.setAlarm(next);
    }
  }
  async alarm() { this.prune(Date.now()); await this.schedule(); }
  async fetch(request) {
    const url = new URL(request.url);
    const now = Date.now();
    this.prune(now);
    if(url.pathname==='/v1/board')return this.boardStore.board(request,url);
    if(url.pathname.startsWith('/v1/asset/'))return this.boardStore.asset(request,url);
    if (request.method === 'POST' && url.pathname === '/v1/capture') {
      let entry;
      try { entry = normalize(await readJson(request)); }
      catch (e) { return json({ok:false,error:e.message === 'capture too large' ? 'capture_too_large' : 'invalid_capture'}, e.message === 'capture too large' ? 413 : 400); }
      this.sql.exec('INSERT OR IGNORE INTO captures(id, ts, payload) VALUES (?, ?, ?)', entry.id, now, JSON.stringify(entry));
      const row = this.sql.exec('SELECT seq FROM captures WHERE id = ?', entry.id).one();
      this.boardStore.capture(JSON.parse(this.sql.exec('SELECT payload FROM captures WHERE id=?',entry.id).one().payload));
      await this.schedule();
      return json({ok:true,id:entry.id,seq:Number(row.seq)});
    }
    if (request.method === 'GET' && url.pathname === '/v1/inbox') {
      const after = Number(url.searchParams.get('after') || 0);
      const limit = Number(url.searchParams.get('limit') || 5);
      if (!Number.isSafeInteger(after) || after < 0 || !Number.isSafeInteger(limit) || limit < 1 || limit > 10) return json({ok:false,error:'invalid_cursor'},400);
      const rows = this.sql.exec('SELECT seq, ts, payload FROM captures WHERE seq > ? ORDER BY seq LIMIT ?', after, limit + 1).toArray();
      const items = rows.slice(0, limit).map(row => ({...JSON.parse(row.payload),seq:Number(row.seq),createdAt:Number(row.ts)}));
      return json({ok:true,items,next:items.at(-1)?.seq ?? after,more:rows.length > limit});
    }
    return json({ok:false,error:'not_found'},404);
  }
}
export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin');
    if (origin && origin !== BOARD_ORIGIN) return json({ok:false,error:'forbidden_origin'},403);
    const url = new URL(request.url);
    if (request.method === 'OPTIONS') return cors(new Response(null,{status:204}),origin);
    if (request.method === 'GET' && ['/', '/health'].includes(url.pathname)) {
      return cors(json({ok:true,service:'shrike-inbox',protocol:2,spikeProtection:true,configured:typeof env.INBOX_TOKEN === 'string' && env.INBOX_TOKEN.length >= 32}),origin);
    }
    if (!((request.method === 'POST' && url.pathname === '/v1/capture') || (request.method === 'GET' && url.pathname === '/v1/inbox') ||
          (['GET','POST'].includes(request.method) && (url.pathname==='/v1/board'||url.pathname.startsWith('/v1/asset/'))))) {
      return cors(json({ok:false,error:'not_found'},404),origin);
    }
    if (typeof env.INBOX_TOKEN !== 'string' || env.INBOX_TOKEN.length < 32) return cors(json({ok:false,error:'not_configured'},503),origin);
    if (!await authorized(request, env.INBOX_TOKEN)) return cors(json({ok:false,error:'unauthorized'},401),origin);
    try {
      const target = env.INBOX.get(env.INBOX.idFromName('private-inbox-v1'));
      return cors(await target.fetch(request),origin);
    } catch {return cors(json({ok:false,error:'temporary_failure'},503),origin);}
  }
};
