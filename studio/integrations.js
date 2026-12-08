// OnlineBroadcast Studio - alert connections (runs in the main process).
// Every source is normalised into one event shape and emitted as 'event':
//   { id, kind, platform, user, amount, currency, display, count, months, message, ts }
//   kind: follow | sub | resub | giftsub | bits | raid | donation | member | superchat | subscriber | custom
// Goal money (fundraiser pages, PayPal, custom server/URL, webhook) is NOT alerted - it is reported
// as running totals via 'fund': { id, source, total, currency, target, label }
// Connection health is emitted as 'status': { id, state: 'connecting'|'connected'|'error'|'off', detail }
const { EventEmitter } = require('events');
const http = require('http');
const crypto = require('crypto');

const UA = 'OnlineBroadcastStudio/1.0';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const num = (v) => { const n = parseFloat(String(v ?? '').replace(/[^0-9.\-]/g, '')); return Number.isFinite(n) ? n : 0; };
const money = (amount, currency) => {
  if (!amount) return '';
  try { return new Intl.NumberFormat('en-US', { style: 'currency', currency: (currency || 'USD').toUpperCase() }).format(amount); }
  catch { return `${amount} ${currency || ''}`.trim(); }
};

// ---------------- Twitch chat (no login): subs, resubs, gift subs, bits, raids ----------------
function unescapeTag(v) { return (v || '').replace(/\\s/g, ' ').replace(/\\:/g, ';').replace(/\\r/g, '\r').replace(/\\n/g, '\n').replace(/\\\\/g, '\\'); }
function parseTags(s) { const t = {}; for (const kv of s.split(';')) { const i = kv.indexOf('='); t[kv.slice(0, i)] = unescapeTag(kv.slice(i + 1)); } return t; }
function makeTwitchIrcParser() {
  const pendingGifts = new Map(); // gifter -> remaining individual subgift lines to swallow after a mass gift
  return function parse(line) {
    const m = line.match(/^@(\S+) :(\S+?)(?:!\S+)? (USERNOTICE|PRIVMSG) #\S+(?: :(.*))?$/);
    if (!m) return null;
    const tags = parseTags(m[1]);
    const text = m[4] || '';
    const user = tags['display-name'] || tags.login || m[2];
    const id = 'tw:' + (tags.id || crypto.randomUUID());
    if (m[3] === 'PRIVMSG') {
      const bits = parseInt(tags.bits, 10) || 0;
      if (!bits) return null;
      return { id, kind: 'bits', platform: 'twitch', user, amount: bits, display: `${bits} bits`, message: text.replace(/\b[a-z]+\d+\b/gi, '').replace(/\s+/g, ' ').trim() };
    }
    const tier = { 1000: 'Tier 1', 2000: 'Tier 2', 3000: 'Tier 3', Prime: 'Prime' }[tags['msg-param-sub-plan']] || '';
    switch (tags['msg-id']) {
      case 'sub': return { id, kind: 'sub', platform: 'twitch', user, months: 1, display: tier, message: text };
      case 'resub': return { id, kind: 'resub', platform: 'twitch', user, months: parseInt(tags['msg-param-cumulative-months'], 10) || 0, display: tier, message: text };
      case 'submysterygift': {
        const n = parseInt(tags['msg-param-mass-gift-count'], 10) || 1;
        pendingGifts.set(user, (pendingGifts.get(user) || 0) + n);
        return { id, kind: 'giftsub', platform: 'twitch', user, count: n, display: tier };
      }
      case 'subgift': {
        const left = pendingGifts.get(user) || 0;
        if (left > 0) { pendingGifts.set(user, left - 1); return null; } // part of a mass gift already alerted
        return { id, kind: 'giftsub', platform: 'twitch', user, count: 1, display: tier, message: tags['msg-param-recipient-display-name'] ? `to ${tags['msg-param-recipient-display-name']}` : '' };
      }
      case 'raid': return { id, kind: 'raid', platform: 'twitch', user: tags['msg-param-displayName'] || user, count: parseInt(tags['msg-param-viewerCount'], 10) || 0 };
      default: return null;
    }
  };
}

// ---------------- Twitch EventSub (login): follows + everything above, authoritative ----------------
const TWITCH_SCOPES = 'moderator:read:followers channel:read:subscriptions bits:read';
function mapEventSub(type, e, msgId) {
  const id = 'tw:' + msgId;
  const anon = (x) => (e.is_anonymous ? 'Anonymous' : x);
  switch (type) {
    case 'channel.follow': return { id, kind: 'follow', platform: 'twitch', user: e.user_name };
    case 'channel.subscribe': return e.is_gift ? null : { id, kind: 'sub', platform: 'twitch', user: e.user_name, months: 1, display: tierName(e.tier) };
    case 'channel.subscription.message': return { id, kind: 'resub', platform: 'twitch', user: e.user_name, months: e.cumulative_months || 0, display: tierName(e.tier), message: e.message && e.message.text || '' };
    case 'channel.subscription.gift': return { id, kind: 'giftsub', platform: 'twitch', user: anon(e.user_name), count: e.total || 1, display: tierName(e.tier) };
    case 'channel.cheer': return { id, kind: 'bits', platform: 'twitch', user: anon(e.user_name), amount: e.bits, display: `${e.bits} bits`, message: (e.message || '').replace(/\b[a-z]+\d+\b/gi, '').replace(/\s+/g, ' ').trim() };
    case 'channel.raid': return { id, kind: 'raid', platform: 'twitch', user: e.from_broadcaster_user_name, count: e.viewers || 0 };
    default: return null;
  }
}
function tierName(t) { return { 1000: 'Tier 1', 2000: 'Tier 2', 3000: 'Tier 3' }[t] || ''; }

async function twitchDeviceStart(clientId) {
  const r = await fetch('https://id.twitch.tv/oauth2/device', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: clientId, scopes: TWITCH_SCOPES }) });
  const j = await r.json();
  if (!r.ok) throw new Error(j.message || 'Twitch rejected the Client ID');
  return j; // { device_code, user_code, verification_uri, interval, expires_in }
}
async function twitchDevicePoll(clientId, deviceCode) {
  const r = await fetch('https://id.twitch.tv/oauth2/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: clientId, scopes: TWITCH_SCOPES, device_code: deviceCode, grant_type: 'urn:ietf:params:oauth:grant-type:device_code' }) });
  const j = await r.json();
  if (r.ok) return { access: j.access_token, refresh: j.refresh_token };
  if (/pending/i.test(j.message || '')) return { pending: true };
  throw new Error(j.message || 'Twitch login failed');
}
async function twitchRefresh(clientId, refresh) {
  const r = await fetch('https://id.twitch.tv/oauth2/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: clientId, grant_type: 'refresh_token', refresh_token: refresh }) });
  const j = await r.json();
  if (!r.ok) throw new Error('Twitch login expired - connect Twitch again');
  return { access: j.access_token, refresh: j.refresh_token };
}

// ---------------- YouTube: members, Super Chats, subscriber count ----------------
function mapYouTubeMessage(item) {
  const s = item.snippet || {}, a = item.authorDetails || {};
  const id = 'yt:' + item.id, user = a.displayName || 'Someone';
  switch (s.type) {
    case 'newSponsorEvent': return { id, kind: 'member', platform: 'youtube', user, display: (s.newSponsorDetails && s.newSponsorDetails.memberLevelName) || '' };
    case 'memberMilestoneChatEvent': { const d = s.memberMilestoneChatDetails || {}; return { id, kind: 'member', platform: 'youtube', user, months: d.memberMonth || 0, display: d.memberLevelName || '', message: d.userComment || '' }; }
    case 'membershipGiftingEvent': { const d = s.membershipGiftingDetails || {}; return { id, kind: 'giftsub', platform: 'youtube', user, count: d.giftMembershipsCount || 1, display: d.giftMembershipsLevelName || '' }; }
    case 'superChatEvent': { const d = s.superChatDetails || {}; return { id, kind: 'superchat', platform: 'youtube', user, amount: (d.amountMicros || 0) / 1e6, currency: d.currency, display: d.amountDisplayString, message: d.userComment || '' }; }
    case 'superStickerEvent': { const d = s.superStickerDetails || {}; return { id, kind: 'superchat', platform: 'youtube', user, amount: (d.amountMicros || 0) / 1e6, currency: d.currency, display: d.amountDisplayString, message: 'Super Sticker' }; }
    default: return null;
  }
}

// ---------------- Streamlabs / StreamElements payloads ----------------
function mapStreamlabs(ev, relay) {
  const out = [];
  const list = Array.isArray(ev.message) ? ev.message : [ev.message];
  const plat = ev.for === 'youtube_account' ? 'youtube' : ev.for === 'twitch_account' ? 'twitch' : 'streamlabs';
  for (const m of list) {
    if (!m || typeof m !== 'object') continue;
    const id = 'sl:' + (m._id || m.event_id || m.id || crypto.randomUUID());
    const user = m.name || m.from || m.display_name || 'Someone';
    if (ev.type === 'donation') { out.push({ id, kind: 'donation', platform: 'streamlabs', user, amount: num(m.amount), currency: m.currency, display: m.formatted_amount || money(num(m.amount), m.currency), message: m.message || '' }); continue; }
    if (!relay || plat === 'streamlabs') continue;
    if (ev.type === 'follow') out.push({ id, kind: plat === 'youtube' ? 'subscriber' : 'follow', platform: plat, user });
    else if (ev.type === 'subscription') out.push({ id, kind: plat === 'youtube' ? 'member' : (num(m.months) > 1 ? 'resub' : 'sub'), platform: plat, user, months: num(m.months), message: m.message || '' });
    else if (ev.type === 'resub') out.push({ id, kind: 'resub', platform: plat, user, months: num(m.months), message: m.message || '' });
    else if (ev.type === 'bits') out.push({ id, kind: 'bits', platform: plat, user, amount: num(m.amount), display: `${num(m.amount)} bits`, message: m.message || '' });
    else if (ev.type === 'raid') out.push({ id, kind: 'raid', platform: plat, user, count: num(m.raiders) });
    else if (ev.type === 'superchat') out.push({ id, kind: 'superchat', platform: plat, user, amount: num(m.amount) / 1e6, currency: m.currency, display: m.displayString, message: m.comment || '' });
  }
  return out;
}
function mapStreamElements(ev, relay) {
  const d = ev.data || {};
  const id = 'se:' + (ev._id || d.tipId || crypto.randomUUID());
  const user = d.displayName || d.username || d.name || 'Someone';
  const plat = ev.provider === 'youtube' ? 'youtube' : ev.provider === 'twitch' ? 'twitch' : 'streamelements';
  if (ev.type === 'tip') return { id, kind: 'donation', platform: 'streamelements', user, amount: num(d.amount), currency: d.currency, display: money(num(d.amount), d.currency), message: d.message || '' };
  if (!relay) return null;
  switch (ev.type) {
    case 'follower': return { id, kind: plat === 'youtube' ? 'subscriber' : 'follow', platform: plat, user };
    case 'subscriber': return d.gifted ? null : { id, kind: num(d.amount) > 1 ? 'resub' : 'sub', platform: plat, user, months: num(d.amount), message: d.message || '' };
    case 'cheer': return { id, kind: 'bits', platform: plat, user, amount: num(d.amount), display: `${num(d.amount)} bits`, message: d.message || '' };
    case 'raid': return { id, kind: 'raid', platform: plat, user, count: num(d.amount) };
    case 'superchat': return { id, kind: 'superchat', platform: plat, user, amount: num(d.amount), currency: d.currency, display: money(num(d.amount), d.currency), message: d.message || '' };
    case 'sponsor': return { id, kind: 'member', platform: plat, user, months: num(d.amount) };
    default: return null;
  }
}

// ---------------- custom JSON (WebSocket / polled URL / webhook) ----------------
const KIND_ALIASES = {
  tip: 'donation', donation: 'donation', donate: 'donation', follower: 'follow', follow: 'follow', sub: 'sub', subscriber: 'sub', subscription: 'sub',
  resub: 'resub', giftsub: 'giftsub', gift: 'giftsub', cheer: 'bits', bits: 'bits', raid: 'raid', host: 'raid', member: 'member', membership: 'member',
  superchat: 'superchat', subscriber_youtube: 'subscriber', custom: 'custom',
};
/** Reads a money total from custom JSON: a bare number, or { total | current | raised | amount, goal | target, currency } */
function parseFund(o) {
  if (typeof o === 'number' || (typeof o === 'string' && o.trim() !== '' && !isNaN(+o))) return { total: +o };
  if (!o || typeof o !== 'object') return null;
  const pick = (...keys) => { for (const k of keys) if (o[k] != null && o[k] !== '') return o[k]; return undefined; };
  const t = pick('total', 'current', 'raised', 'amount', 'amountRaised', 'value', 'sum');
  if (t == null) return null;
  const target = pick('goal', 'target', 'max');
  return { total: num(typeof t === 'object' ? t.amount ?? t.value : t), target: target != null ? num(target) : undefined, currency: pick('currency', 'currency_code') || undefined, label: pick('label', 'title', 'name') || undefined };
}
function fromCustom(o, source = 'custom') {
  if (!o || typeof o !== 'object') return null;
  const rawKind = String(o.kind || o.type || o.event || 'custom').toLowerCase().replace(/[^a-z_]/g, '');
  const kind = KIND_ALIASES[rawKind] || 'custom';
  const amount = num(o.amount ?? o.value ?? o.bits);
  const currency = o.currency || '';
  const idBase = o.id || o._id || crypto.createHash('sha1').update(JSON.stringify(o)).digest('hex');
  return {
    id: `${source}:${idBase}`, kind, platform: String(o.platform || source).toLowerCase(),
    user: String(o.user || o.username || o.name || o.from || o.displayName || 'Someone').slice(0, 60),
    amount, currency, display: o.display || (kind === 'bits' ? `${amount} bits` : currency ? money(amount, currency) : amount ? String(amount) : ''),
    count: num(o.count ?? o.viewers), months: num(o.months), message: String(o.message || o.text || o.comment || '').slice(0, 300),
  };
}

// ---------------- fundraiser pages (GoFundMe, PayPal fundraisers, anything with a "raised" total) ----------------
function extractRaised(html) {
  const patterns = [
    /"amountRaised"\s*:\s*\{[^}]*?"amount"\s*:\s*"?([\d.]+)/i,
    /"amountRaised"\s*:\s*"?([\d.]+)/i,
    /"current_amount"\s*:\s*"?([\d.]+)/i,
    /"currentAmount"\s*:\s*"?([\d.]+)/i,
    /"total_raised"\s*:\s*"?([\d.]+)/i,
    /"raisedAmount"\s*:\s*"?([\d.]+)/i,
    /"amount_raised"\s*:\s*"?([\d.]+)/i,
    /[$£€]\s?([\d,]+(?:\.\d{1,2})?)\s*(?:<[^>]*>\s*)*(?:USD|GBP|EUR|CAD|AUD)?\s*(?:<[^>]*>\s*)*raised/i,
  ];
  for (const re of patterns) { const m = html.match(re); if (m) return num(m[1]); }
  return null;
}
const firstNum = (html, res) => { for (const re of res) { const m = html.match(re); if (m) return num(m[1]); } return undefined; };
const firstStr = (html, res) => { for (const re of res) { const m = html.match(re); if (m) return m[1]; } return undefined; };
/** Reads { total, target, currency } from a fundraising page. kind: generic | kofi | kickstarter | indiegogo */
function extractPage(html, kind = 'generic') {
  if (kind === 'kickstarter') {
    const total = firstNum(html, [/data-pledged="([\d.]+)"/i, /"pledged"\s*:\s*"?([\d.]+)/i, /"usd_pledged"\s*:\s*"?([\d.]+)/i]);
    if (total == null) return null;
    return { total, target: firstNum(html, [/data-goal="([\d.]+)"/i, /"goal"\s*:\s*"?([\d.]+)/i]), currency: firstStr(html, [/data-currency="([A-Z]{3})"/, /"currency"\s*:\s*"([A-Z]{3})"/]) };
  }
  if (kind === 'indiegogo') {
    const total = firstNum(html, [/"funds_raised_amount"\s*:\s*"?([\d.]+)/i, /"collected_funds"\s*:\s*"?([\d.]+)/i, /"raised_amount"\s*:\s*"?([\d.]+)/i]);
    if (total == null) return null;
    return { total, target: firstNum(html, [/"goal"\s*:\s*"?([\d.]+)/i, /"funding_goal"\s*:\s*"?([\d.]+)/i]), currency: firstStr(html, [/"currency_code"\s*:\s*"([A-Z]{3})"/, /"currency"\s*:\s*"([A-Z]{3})"/]) };
  }
  if (kind === 'kofi') {
    // Ko-fi only shows money totals when a goal is turned on for the page
    let total = firstNum(html, [/"goalRaised"\s*:\s*"?([\d.]+)/i, /"raisedAmount"\s*:\s*"?([\d.]+)/i, /data-goal-raised="([\d.]+)"/i]);
    let target = firstNum(html, [/"goalAmount"\s*:\s*"?([\d.]+)/i, /"goalTarget"\s*:\s*"?([\d.]+)/i, /data-goal-target="([\d.]+)"/i]);
    const text = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    if (total == null) {
      const m = text.match(/[$£€]\s?([\d,]+(?:\.\d{1,2})?)\s*(?:raised\s*)?of\s*(?:a\s*)?[$£€]\s?([\d,]+(?:\.\d{1,2})?)\s*goal/i);
      if (m) { total = num(m[1]); target = num(m[2]); }
    }
    // Ko-fi's public page only shows a whole percentage ("1% of $1200 goal"),
    // never the amount, so keep the percentage as the real value and mark the
    // dollar figure as an estimate.
    let percent = null;
    if (total == null) {
      const m = text.match(/(\d{1,3}(?:\.\d+)?)\s*%\s*of\s*(?:a\s*)?[$£€]\s?([\d,]+(?:\.\d{1,2})?)\s*goal/i);
      if (m) { percent = num(m[1]); target = num(m[2]); total = +(percent / 100 * target).toFixed(2); }
    }
    const currency = text.includes('£') ? 'GBP' : text.includes('€') ? 'EUR' : 'USD';
    return total == null ? null : percent == null ? { total, target, currency } : { total, target, currency, percent, approx: true };
  }
  const total = extractRaised(html);
  return total == null ? null : { total, target: firstNum(html, [/"goalAmount"\s*:\s*\{[^}]*?"amount"\s*:\s*"?([\d.]+)/i, /"goal_amount"\s*:\s*"?([\d.]+)/i]) };
}

// ======================================================================
class Integrations extends EventEmitter {
  constructor() {
    super();
    this.cfg = {};
    this.stops = [];
    this.seen = [];
    this.statuses = {};
    this.live = false;
    this.funds = {};
  }
  fund(id, source, data) {
    const f = { id, source, currency: 'USD', ...this.funds[id], ...data, ts: Date.now() };
    this.funds[id] = f;
    this.emit('fund', f);
  }
  status(id, state, detail = '') { this.statuses[id] = { state, detail }; this.emit('status', { id, state, detail }); }
  push(e) {
    if (!e) return;
    const ev = { amount: 0, currency: '', display: '', count: 0, months: 0, message: '', user: 'Someone', ...e, ts: Date.now() };
    ev.id = ev.id || crypto.randomUUID();
    if (this.seen.includes(ev.id)) return; // the same event from two routes
    this.seen.push(ev.id); if (this.seen.length > 500) this.seen.splice(0, 250);
    this.emit('event', ev);
  }
  setLive(v) { this.live = !!v; }
  configure(cfg) {
    for (const stop of this.stops) { try { stop(); } catch {} }
    this.stops = [];
    for (const k of Object.keys(this.statuses)) this.status(k, 'off');
    this.cfg = cfg || {};
    this.funds = {};
    this.emit('fund-reset');
    const c = this.cfg;
    const add = (fn) => { try { const stop = fn(); if (stop) this.stops.push(stop); } catch (e) { console.error(e); } };
    const twitchLoggedIn = c.twitchClientId && c.twitchAccessSecret;
    if (twitchLoggedIn) add(() => this.startEventSub());
    else if (c.twitchChannel) add(() => this.startTwitchIrc(c.twitchChannel));
    if (c.youtubeKeySecret && c.youtubeChannel) add(() => this.startYouTube());
    if (c.streamlabsSecret) add(() => this.startStreamlabs());
    if (c.streamelementsSecret) add(() => this.startStreamElements());
    if (c.paypalClientId && c.paypalSecret) add(() => this.startPayPal());
    const isUrl = (u) => /^https?:\/\//.test(String(u || '').trim());
    const pages = String(c.fundraiserUrls || '').split(/\s+/).filter(isUrl).map((url) => ({ url, kind: 'generic', source: 'pages' }));
    if (isUrl(c.kofiUrl)) pages.push({ url: c.kofiUrl.trim(), kind: 'kofi', source: 'kofi' });
    if (isUrl(c.kickstarterUrl)) pages.push({ url: c.kickstarterUrl.trim(), kind: 'kickstarter', source: 'kickstarter' });
    if (isUrl(c.indiegogoUrl)) pages.push({ url: c.indiegogoUrl.trim(), kind: 'indiegogo', source: 'indiegogo' });
    if (pages.length) add(() => this.startPageWatch(pages));
    if (c.bmacSecret) add(() => this.startBuyMeACoffee());
    if (c.patreonSecret) add(() => this.startPatreon());
    if (c.ghSponsorsSecret) add(() => this.startGithubSponsors());
    if (c.tiltifyClientId && c.tiltifySecret && c.tiltifyCampaign) add(() => this.startTiltify());
    if (c.givebutterSecret && c.givebutterCampaign) add(() => this.startGivebutter());
    if (c.customWsUrl) add(() => this.startCustomWs(c.customWsUrl));
    if (c.customPollUrl) add(() => this.startCustomPoll(c.customPollUrl));
    if (c.webhookEnabled) add(() => this.startWebhook());
  }

  // ---- Twitch chat ----
  startTwitchIrc(channel) {
    channel = String(channel).toLowerCase().replace(/^#/, '').trim();
    const parse = makeTwitchIrcParser();
    let ws, closed = false, timer;
    const connect = () => {
      this.status('twitch', 'connecting', `#${channel}`);
      ws = new WebSocket('wss://irc-ws.chat.twitch.tv:443');
      ws.onopen = () => {
        ws.send('CAP REQ :twitch.tv/tags twitch.tv/commands');
        ws.send('PASS SCHMOOPIIE'); ws.send('NICK justinfan' + (10000 + Math.floor(Math.random() * 80000)));
        ws.send('JOIN #' + channel);
        this.status('twitch', 'connected', `#${channel} - subs, gift subs, bits and raids (connect Twitch for follows)`);
      };
      ws.onmessage = (m) => {
        for (const line of String(m.data).split('\r\n')) {
          if (!line) continue;
          if (line.startsWith('PING')) { ws.send('PONG :tmi.twitch.tv'); continue; }
          this.push(parse(line));
        }
      };
      ws.onerror = () => {};
      ws.onclose = () => { if (closed) return; this.status('twitch', 'error', 'Reconnecting to Twitch…'); timer = setTimeout(connect, 4000); };
    };
    connect();
    return () => { closed = true; clearTimeout(timer); try { ws.close(); } catch {} };
  }

  // ---- Twitch EventSub ----
  startEventSub() {
    const c = this.cfg;
    let ws, closed = false, timer, keepaliveTimer;
    const helix = async (path, opts = {}) => {
      const r = await fetch('https://api.twitch.tv/helix' + path, { ...opts, headers: { 'Client-Id': c.twitchClientId, Authorization: `Bearer ${c.twitchAccessSecret}`, 'Content-Type': 'application/json', ...(opts.headers || {}) } });
      if (r.status === 401) { const e = new Error('unauthorized'); e.status = 401; throw e; }
      return r.json();
    };
    const ensureToken = async () => {
      const r = await fetch('https://id.twitch.tv/oauth2/validate', { headers: { Authorization: `OAuth ${c.twitchAccessSecret}` } });
      if (r.ok) return r.json();
      if (!c.twitchRefreshSecret) throw new Error('Twitch login expired - connect Twitch again');
      const t = await twitchRefresh(c.twitchClientId, c.twitchRefreshSecret);
      c.twitchAccessSecret = t.access; c.twitchRefreshSecret = t.refresh;
      this.emit('tokens', { twitchAccessSecret: t.access, twitchRefreshSecret: t.refresh });
      const v = await fetch('https://id.twitch.tv/oauth2/validate', { headers: { Authorization: `OAuth ${t.access}` } });
      return v.json();
    };
    const subscribe = async (sessionId, uid) => {
      const subs = [
        ['channel.follow', '2', { broadcaster_user_id: uid, moderator_user_id: uid }],
        ['channel.subscribe', '1', { broadcaster_user_id: uid }],
        ['channel.subscription.message', '1', { broadcaster_user_id: uid }],
        ['channel.subscription.gift', '1', { broadcaster_user_id: uid }],
        ['channel.cheer', '1', { broadcaster_user_id: uid }],
        ['channel.raid', '1', { to_broadcaster_user_id: uid }],
      ];
      const failed = [];
      for (const [type, version, condition] of subs) {
        const res = await helix('/eventsub/subscriptions', { method: 'POST', body: JSON.stringify({ type, version, condition, transport: { method: 'websocket', session_id: sessionId } }) }).catch((e) => ({ error: e.message }));
        if (res.error) failed.push(type.replace('channel.', ''));
      }
      return failed;
    };
    const connect = async (url = 'wss://eventsub.wss.twitch.tv/ws') => {
      this.status('twitch', 'connecting', 'Twitch events');
      let me;
      try { me = await ensureToken(); } catch (e) { this.status('twitch', 'error', e.message); return; }
      if (closed) return;
      ws = new WebSocket(url);
      const resetKeepalive = (secs) => { clearTimeout(keepaliveTimer); keepaliveTimer = setTimeout(() => { try { ws.close(); } catch {} }, (secs + 10) * 1000); };
      ws.onmessage = async (m) => {
        let msg; try { msg = JSON.parse(m.data); } catch { return; }
        const type = msg.metadata && msg.metadata.message_type;
        if (type === 'session_welcome') {
          resetKeepalive(msg.payload.session.keepalive_timeout_seconds || 10);
          if (url.includes('reconnect')) return; // subscriptions carry over on reconnect
          const failed = await subscribe(msg.payload.session.id, me.user_id).catch(() => ['all']);
          this.status('twitch', failed.length ? 'error' : 'connected', failed.length ? `Connected as ${me.login}, but could not listen for: ${failed.join(', ')}` : `Connected as ${me.login} - follows, subs, gifts, bits, raids`);
        } else if (type === 'session_keepalive') resetKeepalive(10);
        else if (type === 'notification') { resetKeepalive(10); this.push(mapEventSub(msg.payload.subscription.type, msg.payload.event, msg.metadata.message_id)); }
        else if (type === 'session_reconnect') { const next = msg.payload.session.reconnect_url; closed = false; ws.onclose = null; try { ws.close(); } catch {} connect(next); }
        else if (type === 'revocation') this.status('twitch', 'error', 'Twitch revoked access - connect Twitch again');
      };
      ws.onerror = () => {};
      ws.onclose = () => { clearTimeout(keepaliveTimer); if (closed) return; this.status('twitch', 'error', 'Reconnecting to Twitch…'); timer = setTimeout(() => connect(), 5000); };
    };
    connect();
    return () => { closed = true; clearTimeout(timer); clearTimeout(keepaliveTimer); try { ws.close(); } catch {} };
  }

  // ---- YouTube ----
  startYouTube() {
    const c = this.cfg, key = c.youtubeKeySecret;
    let closed = false, chatId = null, pageToken = null, channelId = null, lastSubs = null, timer, subTimer, lastSearch = 0;
    const yt = async (path, params) => {
      const r = await fetch(`https://www.googleapis.com/youtube/v3/${path}?` + new URLSearchParams({ ...params, key }), { headers: { 'User-Agent': UA } });
      const j = await r.json();
      if (!r.ok) { const e = new Error((j.error && j.error.message) || `YouTube error ${r.status}`); e.status = r.status; throw e; }
      return j;
    };
    const resolveChannel = async () => {
      const ch = String(c.youtubeChannel).trim();
      if (/^UC[\w-]{20,}$/.test(ch)) return ch;
      const handle = ch.replace(/^https?:\/\/(www\.)?youtube\.com\//, '').replace(/^@?/, '@').split('/')[0];
      const j = await yt('channels', { part: 'id', forHandle: handle });
      if (!j.items || !j.items.length) throw new Error(`YouTube channel "${ch}" not found`);
      return j.items[0].id;
    };
    const videoIdFrom = (s) => { const m = String(s || '').match(/(?:v=|youtu\.be\/|\/live\/)([\w-]{11})/); return m ? m[1] : (/^[\w-]{11}$/.test(s || '') ? s : null); };
    const findChat = async () => {
      let vid = videoIdFrom(c.youtubeVideo);
      if (!vid) {
        // search costs 100 quota units, so only look while you're live, at most every 3 minutes
        if (!this.live || Date.now() - lastSearch < 180000) return null;
        lastSearch = Date.now();
        const s = await yt('search', { part: 'id', channelId, eventType: 'live', type: 'video', maxResults: '1' });
        vid = s.items && s.items[0] && s.items[0].id.videoId;
        if (!vid) return null;
      }
      const v = await yt('videos', { part: 'liveStreamingDetails', id: vid });
      return v.items && v.items[0] && v.items[0].liveStreamingDetails && v.items[0].liveStreamingDetails.activeLiveChatId || null;
    };
    const pollSubs = async () => {
      try {
        const j = await yt('channels', { part: 'statistics', id: channelId });
        const st = j.items && j.items[0] && j.items[0].statistics;
        if (st && !st.hiddenSubscriberCount) {
          const n = num(st.subscriberCount);
          if (lastSubs != null && n > lastSubs) this.push({ kind: 'subscriber', platform: 'youtube', user: 'New subscriber', count: n, amount: n - lastSubs, display: `${n.toLocaleString()} subscribers` });
          lastSubs = n;
        }
      } catch {}
      if (!closed) subTimer = setTimeout(pollSubs, 5 * 60000);
    };
    const loop = async () => {
      if (closed) return;
      let wait = 30000;
      try {
        if (!channelId) { channelId = await resolveChannel(); pollSubs(); }
        if (!chatId) {
          chatId = await findChat();
          pageToken = null;
          this.status('youtube', 'connected', chatId ? 'Watching live chat for members and Super Chats' : 'Waiting for your YouTube stream to go live');
        }
        if (chatId) {
          const j = await yt('liveChat/messages', { liveChatId: chatId, part: 'snippet,authorDetails', ...(pageToken ? { pageToken } : {}) });
          if (pageToken) for (const item of j.items || []) this.push(mapYouTubeMessage(item)); // skip backlog on first read
          pageToken = j.nextPageToken;
          wait = Math.max(10000, j.pollingIntervalMillis || 10000);
          if (j.offlineAt) { chatId = null; this.status('youtube', 'connected', 'Stream ended - waiting for the next one'); }
        }
      } catch (e) {
        if (e.status === 403 && /quota/i.test(e.message)) { this.status('youtube', 'error', 'YouTube daily quota used up - resets at midnight Pacific'); wait = 30 * 60000; }
        else if (e.status === 403 || e.status === 401) { this.status('youtube', 'error', `YouTube refused: ${e.message}`); wait = 10 * 60000; }
        else if (e.status === 404) { chatId = null; wait = 60000; }
        else { this.status('youtube', 'error', e.message); wait = 60000; }
      }
      timer = setTimeout(loop, wait);
    };
    this.status('youtube', 'connecting');
    loop();
    return () => { closed = true; clearTimeout(timer); clearTimeout(subTimer); };
  }

  // ---- Streamlabs ----
  startStreamlabs() {
    const io = require('socket.io-client');
    this.status('streamlabs', 'connecting');
    const s = io(`https://sockets.streamlabs.com?token=${encodeURIComponent(this.cfg.streamlabsSecret)}`, { transports: ['websocket'], reconnection: true, reconnectionDelay: 3000 });
    s.on('connect', () => this.status('streamlabs', 'connected', this.cfg.streamlabsRelay ? 'Donations + your Twitch/YouTube events via Streamlabs' : 'Donations'));
    s.on('disconnect', () => this.status('streamlabs', 'error', 'Reconnecting to Streamlabs…'));
    s.on('connect_error', () => this.status('streamlabs', 'error', "Can't connect - check your Socket API token"));
    s.on('event', (ev) => { for (const e of mapStreamlabs(ev, !!this.cfg.streamlabsRelay)) this.push(e); });
    return () => s.close();
  }

  // ---- StreamElements ----
  startStreamElements() {
    const io = require('socket.io-client');
    this.status('streamelements', 'connecting');
    const s = io('https://realtime.streamelements.com', { transports: ['websocket'], reconnection: true, reconnectionDelay: 3000 });
    s.on('connect', () => s.emit('authenticate', { method: 'jwt', token: this.cfg.streamelementsSecret }));
    s.on('authenticated', () => this.status('streamelements', 'connected', this.cfg.streamelementsRelay ? 'Tips + your Twitch/YouTube events via StreamElements' : 'Tips'));
    s.on('unauthorized', () => this.status('streamelements', 'error', 'StreamElements rejected the JWT token'));
    s.on('disconnect', () => this.status('streamelements', 'error', 'Reconnecting to StreamElements…'));
    s.on('connect_error', () => this.status('streamelements', 'error', "Can't reach StreamElements"));
    s.on('event', (ev) => this.push(mapStreamElements(ev, !!this.cfg.streamelementsRelay)));
    return () => s.close();
  }

  // ---- PayPal (business REST API, Transaction Search) ----
  startPayPal() {
    const c = this.cfg;
    const base = c.paypalSandbox ? 'https://api-m.sandbox.paypal.com' : 'https://api-m.paypal.com';
    let closed = false, timer, token = null, tokenExp = 0;
    const since = c.paypalSince && !isNaN(Date.parse(c.paypalSince)) ? new Date(c.paypalSince) : new Date(Date.now() - 30 * 86400000);
    const auth = async () => {
      if (token && Date.now() < tokenExp) return token;
      const r = await fetch(base + '/v1/oauth2/token', { method: 'POST', headers: { Authorization: 'Basic ' + Buffer.from(`${c.paypalClientId}:${c.paypalSecret}`).toString('base64'), 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'grant_type=client_credentials' });
      const j = await r.json();
      if (!r.ok) throw new Error('PayPal rejected the Client ID / Secret');
      token = j.access_token; tokenExp = Date.now() + (j.expires_in - 60) * 1000;
      return token;
    };
    const loop = async () => {
      if (closed) return;
      try {
        const t = await auth();
        // PayPal only allows 31-day windows, so walk from the start date to now
        let total = 0, currency = 'USD', count = 0;
        for (let from = new Date(since); from < new Date(); from = new Date(from.getTime() + 31 * 86400000)) {
          const to = new Date(Math.min(Date.now(), from.getTime() + 31 * 86400000 - 1000));
          for (let page = 1, pages = 1; page <= pages; page++) {
            const q = new URLSearchParams({ start_date: from.toISOString().replace(/\.\d+Z$/, 'Z'), end_date: to.toISOString().replace(/\.\d+Z$/, 'Z'), fields: 'transaction_info', transaction_status: 'S', page_size: '500', page: String(page) });
            const r = await fetch(`${base}/v1/reporting/transactions?${q}`, { headers: { Authorization: `Bearer ${t}` } });
            const j = await r.json();
            if (!r.ok) throw new Error(j.message || j.name || `PayPal error ${r.status}`);
            pages = j.total_pages || 1;
            for (const tx of j.transaction_details || []) {
              const amt = tx.transaction_info && tx.transaction_info.transaction_amount;
              const value = num(amt && amt.value);
              if (value > 0) { total += value; count++; currency = amt.currency_code || currency; } // money coming in only
            }
          }
        }
        this.fund('paypal', 'paypal', { total: +total.toFixed(2), currency, label: 'PayPal' });
        this.status('paypal', 'connected', `${money(total, currency)} received since ${since.toLocaleDateString()} (${count} payments). PayPal can take up to 3 hours to report new payments.`);
      } catch (e) { this.status('paypal', 'error', e.message); }
      timer = setTimeout(loop, 5 * 60000);
    };
    this.status('paypal', 'connecting');
    loop();
    return () => { closed = true; clearTimeout(timer); };
  }

  // ---- fundraiser pages ----
  startPageWatch(items) {
    let closed = false, timer;
    const useBrowser = new Set(items.filter((i) => i.kind === 'kofi').map((i) => i.url));
    const sources = [...new Set(items.map((i) => i.source))];
    const loop = async () => {
      if (closed) return;
      const notes = {}; const bad = {};
      for (const it of items) {
        const host = (() => { try { return new URL(it.url).hostname.replace(/^www\./, ''); } catch { return it.url; } })();
        (notes[it.source] = notes[it.source] || []);
        try {
          let html = null;
          // Sites behind bot protection (Ko-fi and others) refuse plain requests,
          // so those are opened in a hidden built-in browser window instead.
          if (!(this.htmlFetcher && useBrowser.has(it.url))) {
            const r = await fetch(it.url, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) ' + UA, Accept: 'text/html,application/json' } }).catch((e) => ({ ok: false, status: 0, err: e }));
            if (r.ok) html = await r.text();
            else if (!this.htmlFetcher || ![0, 403, 429, 503].includes(r.status)) throw new Error(r.status === 403 ? 'the site blocked the check (403)' : r.err ? r.err.message : `HTTP ${r.status}`);
            else useBrowser.add(it.url);
          }
          if (html == null) html = await this.htmlFetcher(it.url);
          const got = extractPage(html, it.kind);
          if (!got) throw new Error(it.kind === 'kofi' ? 'no goal found - turn on a goal on your Ko-fi page' : 'could not find the raised total');
          this.fund('page:' + it.url, it.source, { total: got.total, target: got.target, currency: got.currency || 'USD', label: host, percent: got.percent ?? null, approx: !!got.approx });
          const goalTxt = got.target ? ' of ' + money(got.target, got.currency || 'USD') : '';
          notes[it.source].push(got.percent != null
            ? `${host}: ${got.percent}%${goalTxt} (this site only shows whole percents)`
            : `${host}: ${money(got.total, got.currency || 'USD')}${goalTxt}`);
        } catch (e) { bad[it.source] = true; notes[it.source].push(`${host}: ${e.message}`); }
      }
      for (const src of sources) this.status(src, bad[src] ? 'error' : 'connected', (notes[src] || []).join(' · ') + ' (checked every minute)');
      timer = setTimeout(loop, 60000);
    };
    for (const src of sources) this.status(src, 'connecting');
    loop();
    return () => { closed = true; clearTimeout(timer); };
  }

  // ---- helper for API sources that report a total on a timer ----
  pollFund(id, source, everyMs, fetchTotal) {
    let closed = false, timer;
    const loop = async () => {
      if (closed) return;
      try {
        const r = await fetchTotal();
        this.fund(id, source, { total: +(+r.total || 0).toFixed(2), target: r.target, currency: r.currency || 'USD', label: r.label });
        this.status(source, 'connected', r.detail || money(r.total, r.currency || 'USD'));
      } catch (e) { this.status(source, 'error', e.message); }
      timer = setTimeout(loop, everyMs);
    };
    this.status(source, 'connecting');
    loop();
    return () => { closed = true; clearTimeout(timer); };
  }
  async getJson(url, opts = {}, what = 'request') {
    const r = await fetch(url, { ...opts, headers: { 'User-Agent': UA, Accept: 'application/json', ...(opts.headers || {}) } });
    const text = await r.text();
    let j; try { j = JSON.parse(text); } catch { j = null; }
    if (r.status === 401 || r.status === 403) throw new Error(`${what}: the token was rejected`);
    if (!r.ok) throw new Error(`${what}: ${(j && (j.message || j.error || (j.errors && j.errors[0] && (j.errors[0].detail || j.errors[0].message)))) || 'HTTP ' + r.status}`);
    return j;
  }

  // ---- Buy Me a Coffee: one-time supports (+ shop extras) since a date ----
  startBuyMeACoffee() {
    const c = this.cfg, auth = { Authorization: `Bearer ${c.bmacSecret}` };
    const since = c.bmacSince && !isNaN(Date.parse(c.bmacSince)) ? Date.parse(c.bmacSince) : 0;
    const sumPages = async (path, amountOf, dateOf) => {
      let total = 0, n = 0, currency;
      for (let page = 1, last = 1; page <= last && page <= 50; page++) {
        const j = await this.getJson(`https://developers.buymeacoffee.com/api/v1/${path}?page=${page}`, { headers: auth }, 'Buy Me a Coffee');
        last = j.last_page || 1;
        for (const it of j.data || []) {
          const t = Date.parse(dateOf(it) || '');
          if (since && t && t < since) continue;
          total += amountOf(it); n++; currency = currency || it.support_currency || it.currency;
        }
      }
      return { total, n, currency };
    };
    return this.pollFund('bmac', 'bmac', 5 * 60000, async () => {
      const sup = await sumPages('supporters', (s) => num(s.support_coffee_price) * (num(s.support_coffees) || 1), (s) => s.support_created_on);
      let ext = { total: 0, n: 0 };
      if (c.bmacExtras) ext = await sumPages('extras', (e) => num(e.purchase_amount ?? e.purchased_amount ?? e.amount), (e) => e.purchased_on || e.created_at).catch(() => ext);
      const total = sup.total + ext.total, currency = sup.currency || 'USD';
      return { total, currency, label: 'Buy Me a Coffee', detail: `${money(total, currency)} from ${sup.n + ext.n} supports${since ? ' since ' + new Date(since).toLocaleDateString() : ''}` };
    });
  }

  // ---- Patreon: current monthly pledges of active patrons ----
  startPatreon() {
    const auth = { Authorization: `Bearer ${this.cfg.patreonSecret}` };
    return this.pollFund('patreon', 'patreon', 10 * 60000, async () => {
      const camps = await this.getJson('https://www.patreon.com/api/oauth2/v2/campaigns?fields%5Bcampaign%5D=patron_count,creation_name', { headers: auth }, 'Patreon');
      const camp = camps.data && camps.data[0];
      if (!camp) throw new Error('Patreon: no campaign found for this token');
      let cents = 0, patrons = 0;
      let url = `https://www.patreon.com/api/oauth2/v2/campaigns/${camp.id}/members?fields%5Bmember%5D=currently_entitled_amount_cents,patron_status&page%5Bcount%5D=500`;
      for (let i = 0; url && i < 40; i++) {
        const j = await this.getJson(url, { headers: auth }, 'Patreon');
        for (const m of j.data || []) if (m.attributes && m.attributes.patron_status === 'active_patron') { cents += m.attributes.currently_entitled_amount_cents || 0; patrons++; }
        url = j.links && j.links.next;
      }
      return { total: cents / 100, currency: 'USD', label: 'Patreon', detail: `${money(cents / 100, 'USD')} per month from ${patrons} active patrons` };
    });
  }

  // ---- GitHub Sponsors: estimated monthly sponsorship ----
  startGithubSponsors() {
    return this.pollFund('ghsponsors', 'ghsponsors', 10 * 60000, async () => {
      const j = await this.getJson('https://api.github.com/graphql', {
        method: 'POST', headers: { Authorization: `Bearer ${this.cfg.ghSponsorsSecret}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: '{ viewer { login monthlyEstimatedSponsorsIncomeInCents sponsors { totalCount } } }' }),
      }, 'GitHub Sponsors');
      if (j.errors && j.errors.length) throw new Error('GitHub Sponsors: ' + j.errors[0].message);
      const v = j.data.viewer;
      const total = (v.monthlyEstimatedSponsorsIncomeInCents || 0) / 100;
      return { total, currency: 'USD', label: 'GitHub Sponsors', detail: `${v.login}: ${money(total, 'USD')} per month from ${v.sponsors.totalCount} sponsors` };
    });
  }

  // ---- Tiltify (charity streams): campaign amount raised + goal ----
  startTiltify() {
    const c = this.cfg;
    let token = null, tokenExp = 0;
    const auth = async () => {
      if (token && Date.now() < tokenExp) return token;
      const j = await this.getJson('https://v5api.tiltify.com/oauth/token', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ client_id: c.tiltifyClientId, client_secret: c.tiltifySecret, grant_type: 'client_credentials', scope: 'public' }) }, 'Tiltify');
      token = j.access_token; tokenExp = Date.now() + ((j.expires_in || 3600) - 60) * 1000;
      return token;
    };
    const campaignPath = () => {
      const v = String(c.tiltifyCampaign).trim();
      const m = v.match(/tiltify\.com\/@([^/]+)\/([^/?#]+)/i);
      return m ? `campaigns/by/slugs/${m[1]}/${m[2]}` : `campaigns/${encodeURIComponent(v)}`;
    };
    return this.pollFund('tiltify', 'tiltify', 2 * 60000, async () => {
      const t = await auth();
      const j = await this.getJson(`https://v5api.tiltify.com/api/public/${campaignPath()}`, { headers: { Authorization: `Bearer ${t}` } }, 'Tiltify');
      const d = j.data || {};
      const total = num(d.amount_raised && d.amount_raised.value), target = d.goal ? num(d.goal.value) : undefined;
      const currency = (d.amount_raised && d.amount_raised.currency) || 'USD';
      return { total, target, currency, label: d.name || 'Tiltify', detail: `${d.name || 'Campaign'}: ${money(total, currency)}${target ? ' of ' + money(target, currency) : ''}` };
    });
  }

  // ---- Givebutter: campaign raised + goal ----
  startGivebutter() {
    const c = this.cfg;
    return this.pollFund('givebutter', 'givebutter', 2 * 60000, async () => {
      const j = await this.getJson(`https://api.givebutter.com/v1/campaigns/${encodeURIComponent(String(c.givebutterCampaign).trim())}`, { headers: { Authorization: `Bearer ${c.givebutterSecret}` } }, 'Givebutter');
      const d = j.data || j;
      const total = num(d.raised), target = d.goal ? num(d.goal) : undefined, currency = d.currency || 'USD';
      return { total, target, currency, label: d.title || 'Givebutter', detail: `${d.title || 'Campaign'}: ${money(total, currency)}${target ? ' of ' + money(target, currency) : ''}` };
    });
  }

  // ---- custom WebSocket ----
  startCustomWs(url) {
    let ws, closed = false, timer;
    const connect = () => {
      this.status('customWs', 'connecting');
      try { ws = new WebSocket(url); } catch (e) { this.status('customWs', 'error', e.message); return; }
      ws.onopen = () => this.status('customWs', 'connected', url);
      ws.onmessage = (m) => {
        let data; try { data = JSON.parse(m.data); } catch { data = m.data; }
        const f = parseFund(data);
        if (f) this.fund('custom-ws', 'custom', f);
      };
      ws.onerror = () => {};
      ws.onclose = () => { if (closed) return; this.status('customWs', 'error', 'Reconnecting…'); timer = setTimeout(connect, 5000); };
    };
    connect();
    return () => { closed = true; clearTimeout(timer); try { ws.close(); } catch {} };
  }

  // ---- custom polled JSON URL ----
  startCustomPoll(url) {
    let closed = false, timer;
    const loop = async () => {
      if (closed) return;
      try {
        const r = await fetch(url, { headers: { Accept: 'application/json, text/plain', 'User-Agent': UA } });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const text = await r.text();
        let j; try { j = JSON.parse(text); } catch { j = text.trim(); }
        const f = parseFund(j);
        if (!f) throw new Error('no total found - return a number or {"total": 123, "goal": 500}');
        this.fund('custom-poll', 'custom', f);
        this.status('customPoll', 'connected', `Checking ${url} every ${Math.max(5, +this.cfg.customPollSeconds || 15)}s`);
      } catch (e) { this.status('customPoll', 'error', e.message); }
      timer = setTimeout(loop, Math.max(5, +this.cfg.customPollSeconds || 15) * 1000);
    };
    loop();
    return () => { closed = true; clearTimeout(timer); };
  }

  // ---- local webhook: other apps / scripts / bots can send alerts to Studio ----
  startWebhook() {
    const c = this.cfg;
    const port = Math.max(1024, Math.min(65535, +c.webhookPort || 4747));
    // '::1' = localhost over IPv6 (some PCs' security software breaks IPv4 loopback); '::' = whole network, dual-stack
    const host = c.webhookLan ? '::' : '::1';
    const server = http.createServer((req, res) => {
      const url = new URL(req.url, 'http://x');
      const reply = (code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }); res.end(JSON.stringify(obj)); };
      if (url.pathname !== '/fund') return reply(404, { error: 'POST to /fund' });
      const token = req.headers['x-token'] || url.searchParams.get('token');
      if (!c.webhookSecret || token !== c.webhookSecret) return reply(401, { error: 'wrong or missing token' });
      const finish = (o) => {
        const cur = (this.funds.webhook && this.funds.webhook.total) || 0;
        if (o && o.add != null) { const total = +(cur + num(o.add)).toFixed(2); this.fund('webhook', 'custom', { total }); return reply(200, { ok: true, total }); }
        const f = parseFund(o);
        if (!f) return reply(400, { error: 'send {"total": 123} to set the amount, or {"add": 5} to add to it' });
        this.fund('webhook', 'custom', f); reply(200, { ok: true, total: f.total });
      };
      if (req.method === 'GET') return finish(Object.fromEntries(url.searchParams));
      if (req.method !== 'POST') return reply(405, { error: 'use POST or GET' });
      let body = '';
      req.on('data', (d) => { body += d; if (body.length > 20000) req.destroy(); });
      req.on('end', () => { try { finish(JSON.parse(body || '{}')); } catch { reply(400, { error: 'body must be JSON' }); } });
    });
    server.on('error', (e) => this.status('webhook', 'error', e.code === 'EADDRINUSE' ? `Port ${port} is already in use` : e.message));
    server.listen(port, host, () => this.status('webhook', 'connected', `http://${c.webhookLan ? '<this-pc-ip>' : 'localhost'}:${port}/fund`));
    return () => server.close();
  }
}

module.exports = { Integrations, twitchDeviceStart, twitchDevicePoll, TWITCH_SCOPES, _test: { parseFund, extractPage, makeTwitchIrcParser, mapEventSub, mapYouTubeMessage, mapStreamlabs, mapStreamElements, fromCustom, extractRaised } };
