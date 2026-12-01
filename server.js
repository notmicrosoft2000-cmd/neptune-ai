'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = Number(process.env.PORT) || 3000;
const ADMIN_KEY = process.env.ADMIN_KEY || 'neptune-admin';
const MAX_BODY_BYTES = 12 * 1024 * 1024;
// A 4 MB raw image grows to about 5.4 MB once base64 encoded.
const MAX_IMAGE_CHARS = 6 * 1024 * 1024;

const PUBLIC_DIR = path.resolve(__dirname, 'public');
const ASSETS_DIR = path.resolve(PUBLIC_DIR, 'assets');
const DATA_DIR = path.resolve(__dirname, 'data');
const STORE_FILE = path.join(DATA_DIR, 'store.json');

const users = new Map();
const conversations = new Map();
const messages = new Map();
const bans = [];
// In-memory operator reply claims. Never persisted.
const claims = new Map();
// In-memory event streams, keyed by visitor userId plus one set for operators.
// Never persisted; subscriptions are removed when a connection closes.
const visitorSubscribers = new Map();
const adminSubscribers = new Set();
const SSE_HEARTBEAT_MS = 20000;
const SSE_HEADERS = {
  'Content-Type': 'text/event-stream; charset=utf-8',
  'Cache-Control': 'no-cache, no-transform',
  Connection: 'keep-alive',
  'X-Accel-Buffering': 'no',
};
const configuredClaimTtl = Number(process.env.CLAIM_TTL_MS);
const CLAIM_TTL_MS = Number.isFinite(configuredClaimTtl) && configuredClaimTtl > 0
  ? configuredClaimTtl
  : 60000;

const DEFAULT_NOTICE_TEXT = 'Neptune AI runs on limited infrastructure. Replies can take a while.';
const DEFAULT_NOTICE_PRESETS = [
  'At this point, Neptune AI can begin to lose context of the chat.',
  'Token limit reached.',
  'Neptune AI is reconnecting to its knowledge base.',
  'That request is outside the current scope.',
  'I need a moment to check that.',
  'The connection dropped. Please send that again.',
  'Longer answers may arrive in parts.',
  'Neptune AI has paused this chat to conserve resources.',
];
const MAX_NOTICE_PRESETS = 24;

const settings = {
  noticeText: DEFAULT_NOTICE_TEXT,
  noticePresets: DEFAULT_NOTICE_PRESETS.slice(),
};

const IDENTITIES = [
  { id: 'neptune', name: 'Neptune AI - MAIN', role: 'main' },
  { id: 'kasa', name: 'Kasa AI', role: 'operator' },
  { id: 'leo', name: 'Leo AI', role: 'operator' },
];
const IDENTITY_BY_ID = new Map(IDENTITIES.map((identity) => [identity.id, identity]));
const OPERATOR_IDS = IDENTITIES.filter((identity) => identity.role === 'operator').map((identity) => identity.id);
// Only operator tokens live here; the MAIN token always comes from ADMIN_KEY.
const operators = {};

let writeCounter = 0;

const CONTENT_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function fail(status, message) {
  throw new HttpError(status, message);
}

function sendJson(res, status, payload) {
  if (res.headersSent) return;
  const body = Buffer.from(JSON.stringify(payload));
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': body.length,
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function sendText(res, status, text) {
  if (res.headersSent) return;
  const body = Buffer.from(text);
  res.writeHead(status, {
    'Content-Type': 'text/plain; charset=utf-8',
    'Content-Length': body.length,
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let settled = false;

    req.on('data', (chunk) => {
      if (settled) return;
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        settled = true;
        reject(new HttpError(413, 'Request body too large'));
        req.resume();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (settled) return;
      settled = true;
      resolve(Buffer.concat(chunks));
    });
    req.on('error', (err) => {
      if (settled) return;
      settled = true;
      reject(err);
    });
  });
}

async function readJsonBody(req) {
  const buffer = await readBody(req);
  let value;
  try {
    value = JSON.parse(buffer.toString('utf8'));
  } catch {
    fail(400, 'Invalid JSON body');
  }
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    fail(400, 'JSON body must be an object');
  }
  return value;
}

function identityForKey(value) {
  if (typeof value !== 'string' || !value) return null;
  if (value === ADMIN_KEY) return IDENTITY_BY_ID.get('neptune');
  for (const id of OPERATOR_IDS) {
    const entry = operators[id];
    if (entry && typeof entry.token === 'string' && entry.token === value) {
      return IDENTITY_BY_ID.get(id) || null;
    }
  }
  return null;
}

function suppliedKeys(req, url) {
  const header = req.headers['x-admin-key'];
  return [Array.isArray(header) ? header[0] : header, url.searchParams.get('key')];
}

function requireAdmin(req, url) {
  for (const value of suppliedKeys(req, url)) {
    const identity = identityForKey(value);
    if (identity) return identity;
  }
  fail(401, 'Unauthorized');
}

function requireMainAdmin(req, url) {
  const identity = requireAdmin(req, url);
  if (identity.id !== 'neptune') fail(401, 'Unauthorized');
  return identity;
}

function publicIdentity(identity) {
  return { id: identity.id, name: identity.name, role: identity.role };
}

function validImage(image) {
  if (typeof image !== 'string' || !image.startsWith('data:image/')) return false;
  if (image.length > MAX_IMAGE_CHARS) return false;
  const comma = image.indexOf(',');
  if (comma < 0 || !image.slice(0, comma).endsWith(';base64')) return false;
  const payload = image.slice(comma + 1);
  return payload.length > 0 && /^[A-Za-z0-9+/=\s]+$/.test(payload);
}

function normalizeImages(value) {
  if (value === undefined) return [];
  if (!Array.isArray(value)) fail(400, 'images must be an array');
  if (value.some((image) => !validImage(image))) {
    fail(400, 'images must be base64 image data URLs under 6MB each');
  }
  return value.slice();
}

function validateTextAndImages(textValue, imagesValue) {
  if (textValue !== undefined && textValue !== null && typeof textValue !== 'string') {
    fail(400, 'text must be a string');
  }
  const text = typeof textValue === 'string' ? textValue.trim() : '';
  const images = normalizeImages(imagesValue);
  if (!text && images.length === 0) {
    fail(400, 'text or at least one image is required');
  }
  return { text, images };
}

function isKnownUser(userId) {
  return typeof userId === 'string' && (users.has(userId) || userId === 'operator');
}

function normalizedUsername(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

function findBan(username) {
  const normalized = normalizedUsername(username);
  if (!normalized) return null;
  return bans.find((entry) => normalizedUsername(entry.username) === normalized) || null;
}

function requireActiveUser(userId, conversation) {
  if (userId === 'operator') return;
  const user = typeof userId === 'string' ? users.get(userId) : null;
  let username = user && typeof user.username === 'string' ? user.username : '';
  if (!username) {
    const source = conversation
      || (typeof userId === 'string'
        ? Array.from(conversations.values()).find((entry) => entry.userId === userId)
        : null);
    if (source && typeof source.username === 'string') username = source.username;
  }
  if (findBan(username)) fail(403, 'This session is no longer available.');
}

function publicConversation(conversation) {
  return {
    id: conversation.id,
    userId: conversation.userId,
    username: conversation.username,
    title: conversation.title,
    pinned: conversation.pinned,
    archived: conversation.archived,
    model: conversation.model,
    thinkingText: conversation.thinkingText,
    createdAt: conversation.createdAt,
    updatedAt: conversation.updatedAt,
  };
}

function publicMessage(message) {
  return {
    id: message.id,
    conversationId: message.conversationId,
    replyId: message.replyId,
    role: message.role,
    kind: message.kind,
    text: message.text,
    images: message.images.slice(),
    pending: message.pending,
    vote: message.vote,
    createdAt: message.createdAt,
    answeredAt: message.answeredAt,
  };
}

function publicClaim(claim) {
  if (!claim) return null;
  return {
    messageId: claim.messageId,
    identityId: claim.identityId,
    identityName: claim.identityName,
    expiresAt: claim.expiresAt,
  };
}

function makeClaim(messageId, identity) {
  return {
    messageId,
    identityId: identity.id,
    identityName: identity.name,
    expiresAt: Date.now() + CLAIM_TTL_MS,
  };
}

function purgeExpiredClaims() {
  const now = Date.now();
  for (const [messageId, claim] of claims) {
    if (claim.expiresAt <= now) claims.delete(messageId);
  }
}

function getClaim(messageId) {
  purgeExpiredClaims();
  return claims.get(messageId) || null;
}

function publicClaimForMessage(messageId) {
  return publicClaim(getClaim(messageId));
}

// ---------- Live event streams ----------

function sendSseChunk(res, chunk) {
  if (res.destroyed || res.writableEnded) return false;
  try {
    res.write(chunk);
    return true;
  } catch {
    return false;
  }
}

function registerVisitorStream(userId, res) {
  let subscribers = visitorSubscribers.get(userId);
  if (!subscribers) {
    subscribers = new Set();
    visitorSubscribers.set(userId, subscribers);
  }
  subscribers.add(res);
  return () => {
    const current = visitorSubscribers.get(userId);
    if (!current) return;
    current.delete(res);
    if (!current.size && visitorSubscribers.get(userId) === current) {
      visitorSubscribers.delete(userId);
    }
  };
}

function registerAdminStream(res) {
  adminSubscribers.add(res);
  return () => adminSubscribers.delete(res);
}

// Operator streams see every event. Visitor streams only see events for a
// conversation they own, and claim events never pass a conversationId here.
function broadcastEvent(event, options) {
  const payload = `data: ${JSON.stringify(event)}\n\n`;
  for (const res of Array.from(adminSubscribers)) {
    if (!sendSseChunk(res, payload)) adminSubscribers.delete(res);
  }

  const conversationId = options && options.conversationId;
  if (!conversationId) return;
  const conversation = conversations.get(conversationId);
  const ownerUserId = options && 'ownerUserId' in options ? options.ownerUserId : conversation && conversation.userId;
  if (!ownerUserId) return;
  const subscribers = visitorSubscribers.get(ownerUserId);
  if (!subscribers) return;
  for (const res of Array.from(subscribers)) {
    if (!sendSseChunk(res, payload)) {
      subscribers.delete(res);
      if (!subscribers.size && visitorSubscribers.get(ownerUserId) === subscribers) {
        visitorSubscribers.delete(ownerUserId);
      }
    }
  }
}

function broadcastClaim(conversationId, messageId, claim) {
  broadcastEvent({ type: 'claim', conversationId: conversationId || null, messageId, claim });
}

function openEventStream(req, res, unregister) {
  res.writeHead(200, SSE_HEADERS);
  res.write('data: {"type":"hello"}\n\n');
  const heartbeat = setInterval(() => {
    if (!sendSseChunk(res, ': ping\n\n')) cleanup();
  }, SSE_HEARTBEAT_MS);
  let cleaned = false;
  function cleanup() {
    if (cleaned) return;
    cleaned = true;
    clearInterval(heartbeat);
    unregister();
  }
  req.on('close', cleanup);
  res.on('close', cleanup);
}

function handleVisitorEvents(req, res, url) {
  const userId = url.searchParams.get('userId');
  if (typeof userId !== 'string' || !userId || !isKnownUser(userId)) fail(400, 'userId is required');
  requireActiveUser(userId);
  openEventStream(req, res, registerVisitorStream(userId, res));
}

function handleAdminEvents(req, res, url) {
  requireAdmin(req, url);
  openEventStream(req, res, registerAdminStream(res));
}

function claimConflict(claim) {
  return {
    error: `${claim.identityName} is replying to this message.`,
    claim: publicClaim(claim),
  };
}

function requireClaimMessageId(body) {
  if (!body || typeof body.messageId !== 'string' || !body.messageId) {
    fail(400, 'messageId is required');
  }
  return body.messageId;
}

function requirePendingAssistantMessageId(body) {
  const messageId = requireClaimMessageId(body);
  const message = messages.get(messageId);
  if (!message || message.role !== 'assistant' || !message.pending) {
    fail(400, 'messageId must refer to a pending assistant message');
  }
  return messageId;
}

function indexedValues(map) {
  return Array.from(map.values(), (value, index) => ({ value, index }));
}

function newestFirst(entries, field) {
  return entries
    .sort((a, b) => String(b.value[field]).localeCompare(String(a.value[field])) || b.index - a.index)
    .map((entry) => entry.value);
}

function oldestFirst(entries, field) {
  return entries
    .sort((a, b) => String(a.value[field]).localeCompare(String(b.value[field])) || a.index - b.index)
    .map((entry) => entry.value);
}

function touch(conversation) {
  conversation.updatedAt = new Date().toISOString();
}

function getConversation(id) {
  const conversation = conversations.get(id);
  if (!conversation) fail(404, 'Unknown conversation id');
  return conversation;
}

function requireConversationOwner(id, userId) {
  if (typeof userId !== 'string' || !userId) fail(400, 'userId is required');
  const conversation = getConversation(id);
  if (conversation.userId !== userId && !(conversation.userId === 'operator' && userId === 'operator')) {
    fail(403, 'Forbidden');
  }
  return conversation;
}

function getMessage(id) {
  const message = messages.get(id);
  if (!message) fail(404, 'Unknown message id');
  return message;
}

function requireMessageOwner(id, userId) {
  if (typeof userId !== 'string' || !userId) fail(400, 'userId is required');
  const message = getMessage(id);
  const conversation = conversations.get(message.conversationId);
  if (!conversation) fail(404, 'Unknown conversation for message');
  if (conversation.userId !== userId && !(conversation.userId === 'operator' && userId === 'operator')) {
    fail(403, 'Forbidden');
  }
  return message;
}

function findQuestion(replyId) {
  const entries = indexedValues(messages);
  return oldestFirst(
    entries.filter((entry) => entry.value.role === 'user' && entry.value.replyId === replyId),
    'createdAt'
  )[0] || null;
}

function resetPending(reply) {
  reply.text = '';
  reply.pending = true;
  reply.vote = null;
  reply.answeredAt = null;
}

function decodeSegment(segment) {
  try {
    return decodeURIComponent(segment);
  } catch {
    fail(400, 'Invalid id');
  }
}

function matchId(pathname, pattern) {
  const match = pathname.match(pattern);
  return match ? decodeSegment(match[1]) : null;
}

function makeConversation(userId, username, title, model) {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    userId,
    username,
    title,
    pinned: false,
    archived: false,
    model,
    thinkingText: '',
    createdAt: now,
    updatedAt: now,
  };
}

function normalizeStoreValue(value) {
  if (!value || typeof value !== 'object') return [];
  if (Array.isArray(value)) return value;
  if (typeof value === 'object') return Object.values(value);
  return [];
}

function validNoticeText(value) {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  if (!text || text.length > 300) return null;
  return text;
}

function validNoticePresets(value) {
  if (!Array.isArray(value)) return null;
  const presets = [];
  for (const entry of value) {
    if (typeof entry !== 'string') continue;
    const text = entry.trim();
    if (!text || text.length > 500) continue;
    presets.push(text);
    if (presets.length >= MAX_NOTICE_PRESETS) break;
  }
  return presets.length ? presets : null;
}

function publicSettings() {
  return {
    noticeText: settings.noticeText,
    noticePresets: settings.noticePresets.slice(),
  };
}

function loadStore() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    if (!fs.existsSync(STORE_FILE)) return;
    const raw = JSON.parse(fs.readFileSync(STORE_FILE, 'utf8'));
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      throw new Error('store root must be an object');
    }

    for (const entry of normalizeStoreValue(raw.users)) {
      if (entry && typeof entry.id === 'string' && typeof entry.username === 'string') {
        users.set(entry.id, { id: entry.id, username: entry.username });
      }
    }

    for (const entry of normalizeStoreValue(raw.conversations)) {
      if (!entry || typeof entry.id !== 'string' || typeof entry.userId !== 'string') continue;
      conversations.set(entry.id, {
        id: entry.id,
        userId: entry.userId,
        username: typeof entry.username === 'string' ? entry.username : '',
        title: typeof entry.title === 'string' ? entry.title : 'New conversation',
        pinned: entry.pinned === true,
        archived: entry.archived === true,
        model: typeof entry.model === 'string' ? entry.model : 'human',
        thinkingText: typeof entry.thinkingText === 'string' ? entry.thinkingText : '',
        createdAt: typeof entry.createdAt === 'string' ? entry.createdAt : new Date().toISOString(),
        updatedAt: typeof entry.updatedAt === 'string' ? entry.updatedAt : new Date().toISOString(),
      });
    }

    for (const entry of normalizeStoreValue(raw.messages)) {
      if (
        !entry ||
        typeof entry.id !== 'string' ||
        typeof entry.conversationId !== 'string' ||
        (entry.role !== 'user' && entry.role !== 'assistant')
      ) continue;
      messages.set(entry.id, {
        id: entry.id,
        conversationId: entry.conversationId,
        replyId: typeof entry.replyId === 'string' ? entry.replyId : null,
        role: entry.role,
        kind: typeof entry.kind === 'string' ? entry.kind : null,
        text: typeof entry.text === 'string' ? entry.text : '',
        images: Array.isArray(entry.images) ? entry.images.filter((image) => typeof image === 'string') : [],
        pending: entry.pending === true,
        vote: entry.vote === 'up' || entry.vote === 'down' ? entry.vote : null,
        createdAt: typeof entry.createdAt === 'string' ? entry.createdAt : new Date().toISOString(),
        answeredAt: typeof entry.answeredAt === 'string' ? entry.answeredAt : null,
      });
    }

    for (const entry of normalizeStoreValue(raw.bans)) {
      if (entry && typeof entry.username === 'string' && typeof entry.createdAt === 'string') {
        bans.push({ username: entry.username, createdAt: entry.createdAt });
      }
    }

    const stored = raw.settings && typeof raw.settings === 'object' && !Array.isArray(raw.settings)
      ? raw.settings
      : {};
    settings.noticeText = validNoticeText(stored.noticeText) ?? DEFAULT_NOTICE_TEXT;
    settings.noticePresets = validNoticePresets(stored.noticePresets) ?? DEFAULT_NOTICE_PRESETS.slice();

    const storedOperators = raw.operators && typeof raw.operators === 'object' && !Array.isArray(raw.operators)
      ? raw.operators
      : {};
    for (const id of OPERATOR_IDS) {
      const entry = storedOperators[id];
      if (
        !entry ||
        typeof entry !== 'object' ||
        Array.isArray(entry) ||
        typeof entry.token !== 'string' ||
        !entry.token ||
        entry.token.length > 100
      ) {
        delete operators[id];
        continue;
      }
      operators[id] = {
        token: entry.token,
        updatedAt: typeof entry.updatedAt === 'string' ? entry.updatedAt : null,
      };
    }
  } catch (err) {
    console.warn(`Warning: could not load ${STORE_FILE}: ${err.message}. Starting with empty data.`);
    users.clear();
    conversations.clear();
    messages.clear();
    bans.length = 0;
    settings.noticeText = DEFAULT_NOTICE_TEXT;
    settings.noticePresets = DEFAULT_NOTICE_PRESETS.slice();
    for (const id of OPERATOR_IDS) delete operators[id];
  }
}

function persist() {
  const storedOperators = {};
  for (const id of OPERATOR_IDS) {
    const entry = operators[id];
    if (entry && typeof entry.token === 'string' && entry.token) {
      storedOperators[id] = { token: entry.token, updatedAt: entry.updatedAt };
    }
  }
  const payload = JSON.stringify({
    users: Array.from(users.values()),
    conversations: Array.from(conversations.values()),
    messages: Array.from(messages.values()),
    bans: bans.slice(),
    settings: publicSettings(),
    operators: storedOperators,
  });
  const temp = path.join(DATA_DIR, `.store.${process.pid}.${++writeCounter}.tmp`);
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(temp, payload, 'utf8');
    fs.renameSync(temp, STORE_FILE);
  } catch (err) {
    try {
      fs.unlinkSync(temp);
    } catch {
      // Nothing to clean up.
    }
    console.error(`Could not write ${STORE_FILE}: ${err.message}`);
  }
}

// ---------- Visitor API ----------

async function handleRegister(req, res) {
  const body = await readJsonBody(req);
  if (typeof body.username !== 'string') fail(400, 'username must be a string');
  const username = body.username.trim();
  if (!username) fail(400, 'username is required');
  if (username.length > 40) fail(400, 'username must be at most 40 characters');
  if (findBan(username)) fail(403, 'This name is not available.');

  const user = { id: crypto.randomUUID(), username };
  users.set(user.id, user);
  persist();
  sendJson(res, 200, { userId: user.id, username: user.username });
}

function handleListConversations(res, url) {
  const userId = url.searchParams.get('userId');
  if (!userId) fail(400, 'userId is required');
  requireActiveUser(userId);
  const archivedOnly = url.searchParams.get('view') === 'archived';
  const found = indexedValues(conversations).filter(
    (entry) => entry.value.userId === userId && entry.value.archived === archivedOnly
  );
  sendJson(res, 200, { conversations: newestFirst(found, 'updatedAt').map(publicConversation) });
}

function optionalTitle(value) {
  if (value === undefined) return 'New conversation';
  if (typeof value !== 'string') fail(400, 'title must be a string');
  const title = value.trim();
  return title || 'New conversation';
}

function optionalModel(value) {
  if (value === undefined) return 'human';
  if (typeof value !== 'string') fail(400, 'model must be a string');
  const model = value.trim();
  return model || 'human';
}

async function handleCreateConversation(req, res) {
  const body = await readJsonBody(req);
  if (body.userId === 'operator') fail(403, 'Operators cannot create chats.');
  if (!isKnownUser(body.userId)) fail(400, 'Unknown userId');
  requireActiveUser(body.userId);
  const username = users.get(body.userId).username;
  const conversation = makeConversation(body.userId, username, optionalTitle(body.title), optionalModel(body.model));
  conversations.set(conversation.id, conversation);
  persist();
  sendJson(res, 200, { conversation: publicConversation(conversation) });
}

async function handlePatchConversation(req, res, id) {
  const body = await readJsonBody(req);
  const conversation = requireConversationOwner(id, body.userId);
  requireActiveUser(body.userId, conversation);
  if (body.title !== undefined) {
    if (typeof body.title !== 'string' || !body.title.trim()) fail(400, 'title must be a non-empty string');
    conversation.title = body.title.trim();
  }
  if (body.pinned !== undefined) {
    if (typeof body.pinned !== 'boolean') fail(400, 'pinned must be a boolean');
    conversation.pinned = body.pinned;
  }
  if (body.archived !== undefined) {
    if (typeof body.archived !== 'boolean') fail(400, 'archived must be a boolean');
    conversation.archived = body.archived;
  }
  if (body.model !== undefined) {
    if (typeof body.model !== 'string' || !body.model.trim()) fail(400, 'model must be a non-empty string');
    conversation.model = body.model.trim();
  }
  touch(conversation);
  persist();
  sendJson(res, 200, { conversation: publicConversation(conversation) });
  broadcastEvent({ type: 'conversation', conversationId: id }, { conversationId: id });
}

function handleDeleteConversation(res, id, url) {
  const userId = url.searchParams.get('userId');
  const conversation = requireConversationOwner(id, userId);
  requireActiveUser(userId, conversation);
  const ownerUserId = conversation.userId;
  conversations.delete(id);
  for (const message of Array.from(messages.values())) {
    if (message.conversationId === id) messages.delete(message.id);
  }
  persist();
  sendJson(res, 200, { ok: true });
  broadcastEvent({ type: 'conversation', conversationId: id }, { conversationId: id, ownerUserId });
}

function handleListMessages(res, id, url) {
  const userId = url.searchParams.get('userId');
  const conversation = requireConversationOwner(id, userId);
  requireActiveUser(userId, conversation);
  const found = indexedValues(messages).filter((entry) => entry.value.conversationId === id);
  sendJson(res, 200, {
    messages: oldestFirst(found, 'createdAt').map(publicMessage),
    thinkingText: conversation.thinkingText,
  });
}

async function handlePostMessage(req, res, id) {
  const body = await readJsonBody(req);
  const conversation = requireConversationOwner(id, body.userId);
  requireActiveUser(body.userId, conversation);
  // A visitor gets one pending assistant reply per conversation. Check before
  // creating anything so a rejected post cannot leave an orphan user message.
  const existingPending = indexedValues(messages).find((entry) =>
    entry.value.conversationId === id && entry.value.role === 'assistant' && entry.value.pending === true);
  if (existingPending) fail(409, 'Wait for the current reply before sending another message.');
  const { text, images } = validateTextAndImages(body.text, body.images);
  const now = new Date().toISOString();
  const assistantAt = new Date(Date.now() + 1).toISOString();
  const assistantId = crypto.randomUUID();

  const userMessage = {
    id: crypto.randomUUID(),
    conversationId: id,
    replyId: assistantId,
    role: 'user',
    kind: null,
    text,
    images,
    pending: false,
    vote: null,
    createdAt: now,
    answeredAt: null,
  };
  const assistantMessage = {
    id: assistantId,
    conversationId: id,
    replyId: null,
    role: 'assistant',
    kind: null,
    text: '',
    images: [],
    pending: true,
    vote: null,
    createdAt: assistantAt,
    answeredAt: null,
  };

  messages.set(userMessage.id, userMessage);
  messages.set(assistantMessage.id, assistantMessage);
  touch(conversation);
  persist();
  sendJson(res, 200, {
    userMessage: publicMessage(userMessage),
    assistantMessage: publicMessage(assistantMessage),
  });
  broadcastEvent({ type: 'message', conversationId: id, messageId: userMessage.id }, { conversationId: id });
  broadcastEvent({ type: 'conversation', conversationId: id }, { conversationId: id });
}

async function handlePatchMessage(req, res, id) {
  const body = await readJsonBody(req);
  const message = requireMessageOwner(id, body.userId);
  requireActiveUser(body.userId, conversations.get(message.conversationId));
  if (message.role !== 'user') fail(400, 'Only user messages can be edited');
  if (typeof body.text !== 'string' || !body.text.trim()) fail(400, 'text is required');
  message.text = body.text.trim();

  const reply = message.replyId ? messages.get(message.replyId) : null;
  if (reply && reply.role === 'assistant') resetPending(reply);
  const conversation = conversations.get(message.conversationId);
  if (conversation) touch(conversation);
  persist();
  sendJson(res, 200, { message: publicMessage(message), reply: reply ? publicMessage(reply) : null });
  broadcastEvent({ type: 'conversation', conversationId: message.conversationId }, { conversationId: message.conversationId });
}

async function handleRegenerate(req, res, id) {
  const body = await readJsonBody(req);
  const message = requireMessageOwner(id, body.userId);
  requireActiveUser(body.userId, conversations.get(message.conversationId));
  if (message.role !== 'assistant') fail(400, 'Only assistant messages can be regenerated');
  resetPending(message);
  const conversation = conversations.get(message.conversationId);
  if (conversation) touch(conversation);
  persist();
  sendJson(res, 200, { message: publicMessage(message) });
  broadcastEvent({ type: 'conversation', conversationId: message.conversationId }, { conversationId: message.conversationId });
}

async function handleFeedback(req, res, id) {
  const body = await readJsonBody(req);
  const message = requireMessageOwner(id, body.userId);
  requireActiveUser(body.userId, conversations.get(message.conversationId));
  if (message.role !== 'assistant') fail(400, 'Only assistant messages can receive feedback');
  if (body.vote !== 'up' && body.vote !== 'down') fail(400, "vote must be 'up' or 'down'");
  message.vote = body.vote;
  const conversation = conversations.get(message.conversationId);
  if (conversation) touch(conversation);
  persist();
  sendJson(res, 200, { ok: true, vote: message.vote });
  broadcastEvent({ type: 'conversation', conversationId: message.conversationId }, { conversationId: message.conversationId });
}

// ---------- Operator API ----------

async function readOptionalJsonBody(req) {
  const buffer = await readBody(req);
  if (!buffer.length) return {};
  try {
    const value = JSON.parse(buffer.toString('utf8'));
    if (value && typeof value === 'object' && !Array.isArray(value)) return value;
  } catch {
    // Treat an unusable body as a missing token for the login endpoint.
  }
  return {};
}

async function handleAdminLogin(req, res) {
  const body = await readOptionalJsonBody(req);
  const token = typeof body.token === 'string' ? body.token : null;
  const identity = token && token.length <= 100 ? identityForKey(token) : null;
  if (!identity) fail(401, 'That token is not valid.');
  sendJson(res, 200, { ok: true, identity: publicIdentity(identity), token });
}

function handleAdminListOperators(res) {
  sendJson(res, 200, {
    operators: IDENTITIES.map((identity) => {
      const base = publicIdentity(identity);
      if (identity.id === 'neptune') return { ...base, hasToken: true, updatedAt: null };
      const entry = operators[identity.id];
      const hasToken = !!(entry && typeof entry.token === 'string' && entry.token);
      const updatedAt = entry && typeof entry.updatedAt === 'string' ? entry.updatedAt : null;
      return { ...base, hasToken, updatedAt };
    }),
  });
}

async function handleAdminSetOperatorToken(req, res) {
  const body = await readJsonBody(req);
  if (typeof body.id !== 'string') fail(400, 'id must be a string');
  if (!OPERATOR_IDS.includes(body.id)) fail(400, 'id must be kasa or leo');

  let token;
  if (body.token === undefined) {
    token = `${body.id}-${crypto.randomBytes(12).toString('hex')}`;
  } else {
    if (typeof body.token !== 'string') fail(400, 'token must be a string');
    token = body.token.trim();
    if (token.length < 8 || token.length > 100) fail(400, 'token must be between 8 and 100 characters');
  }

  operators[body.id] = { token, updatedAt: new Date().toISOString() };
  persist();
  sendJson(res, 200, { id: body.id, token });
}

async function handleAdminBan(req, res) {
  const body = await readJsonBody(req);
  if (typeof body.username !== 'string') fail(400, 'username must be a string');
  const username = body.username.trim();
  if (!username) fail(400, 'username is required');
  if (username.length > 40) fail(400, 'username must be at most 40 characters');
  if (typeof body.banned !== 'boolean') fail(400, 'banned must be a boolean');

  const existing = findBan(username);
  if (body.banned && !existing) {
    bans.push({ username, createdAt: new Date().toISOString() });
  } else if (!body.banned && existing) {
    bans.splice(bans.indexOf(existing), 1);
  }
  persist();
  sendJson(res, 200, { ok: true, username: existing ? existing.username : username, banned: body.banned });
}

function handleAdminBans(res) {
  sendJson(res, 200, { bans: newestFirst(indexedValues(bans), 'createdAt') });
}

function handleAdminGetSettings(res) {
  sendJson(res, 200, { settings: publicSettings() });
}

async function handleAdminPutSettings(req, res) {
  const body = await readJsonBody(req);
  let noticeText;
  if (body.noticeText !== undefined) {
    noticeText = validNoticeText(body.noticeText);
    if (noticeText === null) {
      if (typeof body.noticeText !== 'string') fail(400, 'noticeText must be a string');
      if (!body.noticeText.trim()) fail(400, 'noticeText is required');
      fail(400, 'noticeText must be at most 300 characters');
    }
  }
  let noticePresets;
  if (body.noticePresets !== undefined) {
    if (!Array.isArray(body.noticePresets)) fail(400, 'noticePresets must be an array');
    if (body.noticePresets.length > MAX_NOTICE_PRESETS) {
      fail(400, `noticePresets must have at most ${MAX_NOTICE_PRESETS} entries`);
    }
    noticePresets = [];
    for (const entry of body.noticePresets) {
      if (typeof entry !== 'string') fail(400, 'noticePresets must contain only strings');
      const text = entry.trim();
      if (!text) fail(400, 'noticePresets entries must be non-empty');
      if (text.length > 500) fail(400, 'noticePresets entries must be at most 500 characters');
      noticePresets.push(text);
    }
  }

  if (noticeText !== undefined) settings.noticeText = noticeText;
  if (noticePresets !== undefined) settings.noticePresets = noticePresets;
  persist();
  sendJson(res, 200, { settings: publicSettings() });
}

async function handleAdminNotice(req, res) {
  const body = await readJsonBody(req);
  if (typeof body.conversationId !== 'string' || !body.conversationId) fail(400, 'conversationId is required');
  const conversation = getConversation(body.conversationId);
  if (typeof body.text !== 'string') fail(400, 'text must be a string');
  const text = body.text.trim();
  if (!text) fail(400, 'text is required');
  if (text.length > 500) fail(400, 'text must be at most 500 characters');

  const now = new Date().toISOString();
  const message = {
    id: crypto.randomUUID(),
    conversationId: conversation.id,
    replyId: null,
    role: 'assistant',
    kind: 'notice',
    text,
    images: [],
    pending: false,
    vote: null,
    createdAt: now,
    answeredAt: now,
  };
  messages.set(message.id, message);
  touch(conversation);
  persist();
  sendJson(res, 200, { message: publicMessage(message) });
  broadcastEvent({ type: 'conversation', conversationId: conversation.id }, { conversationId: conversation.id });
}

async function handleAdminThinking(req, res) {
  const body = await readJsonBody(req);
  if (typeof body.conversationId !== 'string' || !body.conversationId) fail(400, 'conversationId is required');
  const conversation = getConversation(body.conversationId);
  if (typeof body.text !== 'string') fail(400, 'text must be a string');
  if (body.text.length > 140) fail(400, 'text must be at most 140 characters');
  conversation.thinkingText = body.text.trim();
  touch(conversation);
  persist();
  sendJson(res, 200, { thinkingText: conversation.thinkingText });
  broadcastEvent({ type: 'conversation', conversationId: conversation.id }, { conversationId: conversation.id });
}

function handleAdminStats(res) {
  purgeExpiredClaims();
  const dayStart = new Date();
  dayStart.setHours(0, 0, 0, 0);
  const startMs = dayStart.getTime();
  let pending = 0;
  let claimed = 0;
  let answeredToday = 0;
  let responseSum = 0;
  let responseCount = 0;
  for (const message of messages.values()) {
    if (message.role !== 'assistant') continue;
    if (message.pending) {
      pending += 1;
      if (getClaim(message.id)) claimed += 1;
      continue;
    }
    if (!message.answeredAt) continue;
    const answeredAt = Date.parse(message.answeredAt);
    if (!Number.isFinite(answeredAt) || answeredAt < startMs) continue;
    answeredToday += 1;
    const createdAt = Date.parse(message.createdAt);
    if (Number.isFinite(createdAt) && answeredAt >= createdAt) {
      responseSum += answeredAt - createdAt;
      responseCount += 1;
    }
  }
  sendJson(res, 200, {
    pending,
    claimed,
    unclaimed: Math.max(0, pending - claimed),
    answeredToday,
    averageResponseMs: responseCount ? Math.round(responseSum / responseCount) : null,
  });
}

function handleAdminPending(res) {
  purgeExpiredClaims();
  const found = indexedValues(messages).filter((entry) => entry.value.role === 'assistant' && entry.value.pending);
  const pending = newestFirst(found, 'createdAt').map((message) => {
    const conversation = conversations.get(message.conversationId);
    const question = findQuestion(message.id);
    return {
      ...publicMessage(message),
      claim: publicClaimForMessage(message.id),
      conversation: conversation
        ? { id: conversation.id, title: conversation.title, username: conversation.username, model: conversation.model }
        : null,
      question: question
        ? { id: question.id, text: question.text, images: question.images.slice(), createdAt: question.createdAt }
        : null,
    };
  });
  sendJson(res, 200, { pending });
}

function handleAdminListClaims(res) {
  purgeExpiredClaims();
  const list = Array.from(claims.values(), (claim) => publicClaim(claim));
  sendJson(res, 200, { claims: list });
}

async function handleAdminCreateClaim(req, res, identity) {
  const body = await readJsonBody(req);
  const messageId = requirePendingAssistantMessageId(body);
  const existing = getClaim(messageId);
  if (existing && existing.identityId !== identity.id) {
    return sendJson(res, 409, claimConflict(existing));
  }
  const claim = makeClaim(messageId, identity);
  claims.set(messageId, claim);
  sendJson(res, 200, { claim: publicClaim(claim) });
  const message = messages.get(messageId);
  broadcastClaim(message ? message.conversationId : null, messageId, publicClaim(claim));
}

async function handleAdminClaimHeartbeat(req, res, identity) {
  const body = await readJsonBody(req);
  const messageId = requireClaimMessageId(body);
  const existing = getClaim(messageId);
  if (existing && existing.identityId !== identity.id) {
    return sendJson(res, 409, claimConflict(existing));
  }
  if (!existing) fail(404, 'No active claim.');
  existing.expiresAt = Date.now() + CLAIM_TTL_MS;
  sendJson(res, 200, { claim: publicClaim(existing) });
  const message = messages.get(messageId);
  broadcastClaim(message ? message.conversationId : null, messageId, publicClaim(existing));
}

async function handleAdminClaimRelease(req, res, identity) {
  const body = await readJsonBody(req);
  const messageId = requireClaimMessageId(body);
  const existing = getClaim(messageId);
  if (existing && (identity.id === 'neptune' || existing.identityId === identity.id)) {
    claims.delete(messageId);
  }
  sendJson(res, 200, { ok: true });
  const message = messages.get(messageId);
  broadcastClaim(message ? message.conversationId : null, messageId, null);
}

function handleAdminClaimsNext(res, identity) {
  purgeExpiredClaims();
  const found = indexedValues(messages).filter(
    (entry) => entry.value.role === 'assistant' && entry.value.pending && !claims.has(entry.value.id)
  );
  const message = oldestFirst(found, 'createdAt')[0];
  if (!message) fail(404, 'No pending replies available.');
  const claim = makeClaim(message.id, identity);
  claims.set(message.id, claim);
  sendJson(res, 200, {
    conversationId: message.conversationId,
    messageId: message.id,
    claim: publicClaim(claim),
  });
  broadcastClaim(message.conversationId, message.id, publicClaim(claim));
}

async function handleAdminReply(req, res, identity) {
  const body = await readJsonBody(req);
  if (typeof body.id !== 'string') fail(400, 'id is required');
  const message = getMessage(body.id);
  if (message.role !== 'assistant') fail(400, 'id must refer to an assistant message');
  const { text, images } = validateTextAndImages(body.answer, body.images);
  const claim = getClaim(message.id);
  if (claim && claim.identityId !== identity.id) {
    return sendJson(res, 409, claimConflict(claim));
  }
  if (!message.pending && body.replace !== true) fail(409, 'Message already answered');

  message.text = text;
  message.images = images;
  if (images.length > 0) message.kind = 'ai-gen';
  message.pending = false;
  message.vote = null;
  message.answeredAt = new Date().toISOString();
  if (claim) claims.delete(message.id);
  const conversation = conversations.get(message.conversationId);
  if (conversation) touch(conversation);
  persist();
  sendJson(res, 200, { message: publicMessage(message) });
  broadcastEvent({ type: 'answer', conversationId: message.conversationId, messageId: message.id }, { conversationId: message.conversationId });
  broadcastEvent({ type: 'conversation', conversationId: message.conversationId }, { conversationId: message.conversationId });
  if (claim) broadcastClaim(message.conversationId, message.id, null);
}

async function handleAdminSend(req, res) {
  const body = await readJsonBody(req);
  if (typeof body.conversationId !== 'string') fail(400, 'conversationId is required');
  const conversation = getConversation(body.conversationId);
  const { text, images } = validateTextAndImages(body.text, body.images);
  const message = {
    id: crypto.randomUUID(),
    conversationId: conversation.id,
    replyId: null,
    role: 'assistant',
    kind: images.length > 0 ? 'ai-gen' : null,
    text,
    images,
    pending: false,
    vote: null,
    createdAt: new Date().toISOString(),
    answeredAt: new Date().toISOString(),
  };
  messages.set(message.id, message);
  touch(conversation);
  persist();
  sendJson(res, 200, { message: publicMessage(message) });
  broadcastEvent({ type: 'conversation', conversationId: conversation.id }, { conversationId: conversation.id });
}

function handleAdminListConversations(res) {
  purgeExpiredClaims();
  const pendingCounts = new Map();
  const claimsByConversation = new Map();
  const pending = oldestFirst(
    indexedValues(messages).filter((entry) => entry.value.role === 'assistant' && entry.value.pending),
    'createdAt'
  );
  for (const message of pending) {
    pendingCounts.set(message.conversationId, (pendingCounts.get(message.conversationId) || 0) + 1);
    if (!claimsByConversation.has(message.conversationId)) {
      claimsByConversation.set(message.conversationId, publicClaimForMessage(message.id));
    }
  }
  const found = newestFirst(indexedValues(conversations), 'updatedAt').map((conversation) => ({
    ...publicConversation(conversation),
    pending: pendingCounts.get(conversation.id) || 0,
    claim: claimsByConversation.get(conversation.id) || null,
  }));
  sendJson(res, 200, { conversations: found });
}

function handleAdminMessages(res, url) {
  const conversationId = url.searchParams.get('conversationId');
  if (!conversationId) fail(400, 'conversationId is required');
  const conversation = getConversation(conversationId);
  const found = indexedValues(messages).filter((entry) => entry.value.conversationId === conversationId);
  sendJson(res, 200, {
    messages: oldestFirst(found, 'createdAt').map(publicMessage),
    thinkingText: conversation.thinkingText,
  });
}

function handleGetSettings(res) {
  sendJson(res, 200, { noticeText: settings.noticeText });
}

function handleHealth(res) {
  let pending = 0;
  for (const message of messages.values()) {
    if (message.role === 'assistant' && message.pending) pending += 1;
  }
  sendJson(res, 200, {
    ok: true,
    uptime: process.uptime(),
    users: users.size,
    conversations: conversations.size,
    messages: messages.size,
    pending,
  });
}

// ---------- Static files ----------

function resolveStatic(pathname) {
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  if (decoded.includes('\0') || decoded.includes('\\')) return null;

  if (pathname === '/' || pathname === '/admin') {
    return path.resolve(PUBLIC_DIR, 'index.html');
  }
  if (pathname.startsWith('/assets/')) {
    const relative = decoded.slice('/assets/'.length);
    if (!relative || relative.startsWith('/')) return null;
    const target = path.resolve(ASSETS_DIR, relative);
    if (target !== ASSETS_DIR && !target.startsWith(ASSETS_DIR + path.sep)) return null;
    return target;
  }
  return null;
}

function serveStatic(res, pathname) {
  const target = resolveStatic(pathname);
  if (!target) {
    sendText(res, 404, 'Not found');
    return;
  }
  fs.readFile(target, (err, data) => {
    if (err) {
      sendText(res, 404, 'Not found');
      return;
    }
    const type = CONTENT_TYPES[path.extname(target).toLowerCase()] || 'application/octet-stream';
    res.writeHead(200, {
      'Content-Type': type,
      'Content-Length': data.length,
      'Cache-Control': 'no-store',
    });
    res.end(data);
  });
}

// ---------- Router ----------

async function handleRequest(req, res) {
  let url;
  let pathname;
  try {
    url = new URL(req.url, 'http://localhost');
    pathname = url.pathname;
  } catch {
    fail(400, 'Invalid request URL');
  }
  const method = req.method;

  if (pathname === '/api/health' && method === 'GET') return handleHealth(res);
  if (pathname === '/api/settings' && method === 'GET') return handleGetSettings(res);
  if (pathname === '/api/events' && method === 'GET') return handleVisitorEvents(req, res, url);
  if (pathname === '/api/register' && method === 'POST') return handleRegister(req, res);

  if (pathname === '/api/conversations') {
    if (method === 'GET') return handleListConversations(res, url);
    if (method === 'POST') return handleCreateConversation(req, res);
  }
  let id = matchId(pathname, /^\/api\/conversations\/([^/]+)$/);
  if (id !== null) {
    if (method === 'PATCH') return handlePatchConversation(req, res, id);
    if (method === 'DELETE') return handleDeleteConversation(res, id, url);
  }
  id = matchId(pathname, /^\/api\/conversations\/([^/]+)\/messages$/);
  if (id !== null) {
    if (method === 'GET') return handleListMessages(res, id, url);
    if (method === 'POST') return handlePostMessage(req, res, id);
  }
  id = matchId(pathname, /^\/api\/messages\/([^/]+)$/);
  if (id !== null && method === 'PATCH') return handlePatchMessage(req, res, id);
  id = matchId(pathname, /^\/api\/messages\/([^/]+)\/regenerate$/);
  if (id !== null && method === 'POST') return handleRegenerate(req, res, id);
  id = matchId(pathname, /^\/api\/messages\/([^/]+)\/feedback$/);
  if (id !== null && method === 'POST') return handleFeedback(req, res, id);

  if (pathname === '/api/admin/login' && method === 'POST') return handleAdminLogin(req, res);
  if (pathname === '/api/admin/events' && method === 'GET') return handleAdminEvents(req, res, url);
  if (pathname === '/api/admin/identity' && method === 'GET') {
    const identity = requireAdmin(req, url);
    return sendJson(res, 200, { identity: publicIdentity(identity) });
  }
  if (pathname === '/api/admin/operators' && method === 'GET') {
    requireMainAdmin(req, url);
    return handleAdminListOperators(res);
  }
  if (pathname === '/api/admin/operators/token' && method === 'POST') {
    requireMainAdmin(req, url);
    return handleAdminSetOperatorToken(req, res);
  }
  if (pathname === '/api/admin/ban' && method === 'POST') {
    requireAdmin(req, url);
    return handleAdminBan(req, res);
  }
  if (pathname === '/api/admin/bans' && method === 'GET') {
    requireAdmin(req, url);
    return handleAdminBans(res);
  }
  if (pathname === '/api/admin/settings') {
    requireAdmin(req, url);
    if (method === 'GET') return handleAdminGetSettings(res);
    if (method === 'PUT') return handleAdminPutSettings(req, res);
  }
  if (pathname === '/api/admin/notice' && method === 'POST') {
    requireAdmin(req, url);
    return handleAdminNotice(req, res);
  }
  if (pathname === '/api/admin/thinking' && method === 'POST') {
    requireAdmin(req, url);
    return handleAdminThinking(req, res);
  }
  if (pathname === '/api/admin/claims') {
    const identity = requireAdmin(req, url);
    if (method === 'GET') return handleAdminListClaims(res);
    if (method === 'POST') return handleAdminCreateClaim(req, res, identity);
  }
  if (pathname === '/api/admin/claims/heartbeat' && method === 'POST') {
    const identity = requireAdmin(req, url);
    return handleAdminClaimHeartbeat(req, res, identity);
  }
  if (pathname === '/api/admin/claims/release' && method === 'POST') {
    const identity = requireAdmin(req, url);
    return handleAdminClaimRelease(req, res, identity);
  }
  if (pathname === '/api/admin/claims/next' && method === 'POST') {
    const identity = requireAdmin(req, url);
    return handleAdminClaimsNext(res, identity);
  }
  if (pathname === '/api/admin/pending' && method === 'GET') {
    requireAdmin(req, url);
    return handleAdminPending(res);
  }
  if (pathname === '/api/admin/stats' && method === 'GET') {
    requireAdmin(req, url);
    return handleAdminStats(res);
  }
  if (pathname === '/api/admin/reply' && method === 'POST') {
    const identity = requireAdmin(req, url);
    return handleAdminReply(req, res, identity);
  }
  if (pathname === '/api/admin/send' && method === 'POST') {
    requireAdmin(req, url);
    return handleAdminSend(req, res);
  }
  if (pathname === '/api/admin/conversations') {
    requireAdmin(req, url);
    if (method === 'GET') return handleAdminListConversations(res);
    if (method === 'POST') fail(403, 'Operators cannot create chats.');
  }
  if (pathname === '/api/admin/messages' && method === 'GET') {
    requireAdmin(req, url);
    return handleAdminMessages(res, url);
  }

  if (pathname.startsWith('/api/')) fail(404, 'Not found');
  if (method !== 'GET' && method !== 'HEAD') {
    sendText(res, 404, 'Not found');
    return;
  }
  serveStatic(res, pathname);
}

loadStore();

const server = http.createServer((req, res) => {
  const isApi = (req.url || '').split('?')[0].startsWith('/api/');
  handleRequest(req, res).catch((err) => {
    const status = err instanceof HttpError ? err.status : 500;
    const message = err instanceof HttpError ? err.message : 'Internal server error';
    if (!(err instanceof HttpError)) console.error(err);
    if (isApi) sendJson(res, status, { error: message });
    else sendText(res, status === 404 ? 'Not found' : 'Internal server error');
  });
});

server.on('clientError', (err, socket) => {
  if (socket.writable) socket.end('HTTP/1.1 400 Bad Request\r\n\r\n');
});

server.listen(PORT, '0.0.0.0', () => {
  console.log('Neptune AI backend running');
  console.log(`User URL:     http://localhost:${PORT}`);
  console.log(`Operator URL: http://localhost:${PORT}/admin`);
  console.log(`Admin key:    ${ADMIN_KEY}`);
  console.log(`Listening on 0.0.0.0:${PORT} (data stored in ${STORE_FILE})`);
});
