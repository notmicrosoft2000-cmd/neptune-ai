# Neptune AI architecture

Neptune AI is a human-answered chat app. There is no model and no external service: a visitor posts a question, the server creates a pending assistant placeholder, and an operator writes the answer later. Three operator identities share the same queue. This file documents the backend and the end-to-end flows. For the browser implementation, read [FRONTEND.md](FRONTEND.md). For hosting, read [OPERATIONS.md](OPERATIONS.md).

## Big picture

```text
Visitor browser                  Node process (single)                Operator browser
  /  ──────── POST /api/... ───▶  server.js                 ◀──── /admin + x-admin-key
                                  ├── users Map
                                  ├── conversations Map              3 identities share
                                  ├── messages Map                   the same queue
                                  ├── bans []
                                  ├── settings
                                  ├── operators (kasa/leo tokens)
                                  └── claims Map (in memory only)
                                          │
                                          └── data/store.json  (write-through JSON)
```

- One Node process, Node 18+, zero npm dependencies. `npm install` is a no-op. `npm start` runs `node server.js`.
- All state lives in memory as Maps/arrays and is serialized to one JSON file after every mutation.
- `/` and `/admin` serve the **same** `index.html`. The gate and operator controls are entirely client-side; the server does not serve a different page for `/admin`.
- Visitors are identified by a `userId` they hold in their browser. There is no visitor password. Operator auth is a token sent as `x-admin-key` or `?key=`.

## File map

| Path | Role |
|---|---|
| `server.js` | Entire backend: HTTP router, validation, store, auth, claims, static files |
| `public/index.html` | Single-page shell, gate screens, sidebar, transcript, composer, landing, modals |
| `public/assets/app.js` | All client state, rendering, API calls, polling, claims, notifications |
| `public/assets/styles.css` | All styling, themes, motion, reduced-motion |
| `public/assets/markdown.js` | Message text rendering |
| `public/assets/neptune-mark.png`, `neptune-lockup.png` | Logo assets |
| `data/store.json` | The whole database. Not in Git. |
| `README.md`, `docs/*.md` | User and developer documentation |

## Configuration

| Variable | Used at | Default | Meaning |
|---|---|---|---|
| `PORT` | `server.js:8` | `3000` | TCP port, always bound to `0.0.0.0` |
| `ADMIN_KEY` | `server.js:9` | `neptune-admin` | MAIN identity token. Env-only; never stored in the JSON file |
| `CLAIM_TTL_MS` | `server.js:25-28` | `60000` | Reply-claim lifetime in ms; mainly useful for tests |
| `DATA_DIR` | **not read from env** | — | Fixed at `path.resolve(__dirname, 'data')`; store is always next to `server.js` |
| `NODE_ENV` | not used | — | No behavior depends on it |

Startup prints the MAIN key in plaintext (`:1285`). That is current intentional behavior, but it means console screenshots must be handled carefully.

## Data model

Root of `data/store.json` (`:566-573`):

```json
{
  "users": [],
  "conversations": [],
  "messages": [],
  "bans": [],
  "settings": { "noticeText": "...", "noticePresets": [] },
  "operators": {
    "kasa": { "token": "...", "updatedAt": "ISO string | null" },
    "leo":  { "token": "...", "updatedAt": "ISO string | null" }
  }
}
```

There is no `neptune` entry in `operators`. MAIN is always `ADMIN_KEY`.

### `users[]`

`{ id: UUID string, username: string }`. Only these two fields are written. A visitor is created by `POST /api/register`; operator-created chats use the pseudo-user id `'operator'` and never appear here.

### `conversations[]`

Created by `makeConversation` (`:410-424`):

| Field | Type | Notes |
|---|---|---|
| `id` | UUID | Primary key |
| `userId` | string | Owner id, or `'operator'` for operator-created chats |
| `username` | string | Display name; `'You'` for operator chats |
| `title` | string | Default `'New conversation'`; optional title on create |
| `pinned` | boolean | Default `false` |
| `archived` | boolean | Default `false`; archive is a view filter, not deletion |
| `model` | string | Default `'human'`; client sends `'Standard'` |
| `thinkingText` | string | Default `''`; only the thinking endpoint writes it |
| `createdAt`, `updatedAt` | ISO strings | `touch()` (`:346-348`) refreshes `updatedAt` on changes |

### `messages[]`

| Field | Type | Notes |
|---|---|---|
| `id` | UUID | Primary key |
| `conversationId` | string | Foreign key to `conversations[].id` |
| `replyId` | string \| null | On a **user** message: the paired assistant message id. On an assistant message: `null` |
| `role` | `'user'` \| `'assistant'` | |
| `kind` | string \| null | `'notice'` for proactive/fake notices, `'ai-gen'` for assistant messages that include images, otherwise `null` |
| `text` | string | Empty string while an assistant reply is pending |
| `images` | string[] | Base64 image data URLs, max 6 MB of characters each |
| `pending` | boolean | `true` on unanswered assistant placeholders |
| `vote` | `'up'` \| `'down'` \| null | Feedback on assistant answers |
| `createdAt`, `answeredAt` | ISO string \| null | Assistant placeholder is created 1 ms after its user message so it sorts second |

`findQuestion` (`:382-388`) resolves the question for a pending reply by matching `user.replyId === assistant.id`. This pairing is load-bearing for the operator pending queue.

### `bans[]`

`{ username: string, createdAt: ISO string }`. Matching is case-insensitive and name-based, not id-based. A banned session gets `403 This session is no longer available.`; a banned name gets `403 This name is not available.`

### `settings`

`{ noticeText: string (max 300 chars), noticePresets: string[] (max 24 entries, each max 500 chars) }`. Public `GET /api/settings` exposes only `noticeText`; admin settings expose both. Notice presets are editable by any operator.

### `operators`

Keyed strictly by `kasa` and `leo`. Token length on set is 8–100 chars; generated tokens are `<id>-<24 hex chars>`. Regenerating invalidates the old token immediately. Load is more permissive (1–100 chars) for backward compatibility.

### Ephemeral state — never persisted

- `claims` Map: keyed by assistant message id, value `{ messageId, identityId, identityName, expiresAt }`. A restart drops all claims.
- Projection fields added only to responses: `pending` count and `claim` on admin conversations; `claim`, `conversation`, `question` on admin pending messages; health counters; `thinkingText` on message-list responses.

## Identity and authorization

Three fixed identities (`IDENTITIES`, `:48-52`):

| id | name | role | token source |
|---|---|---|---|
| `neptune` | Neptune AI - MAIN | `main` | `ADMIN_KEY` env var |
| `kasa` | Kasa AI | `operator` | `operators.kasa.token` in store |
| `leo` | Leo AI | `operator` | `operators.leo.token` in store |

- `identityForKey` (`:157-167`) checks MAIN first, then kasa, then leo, with strict string equality. The identity object is always `{ id, name, role }`.
- `suppliedKeys` (`:169-172`) reads `x-admin-key` header first, then `?key=`. No cookies, no body token, no Bearer scheme.
- `requireAdmin` accepts any of the three. `requireMainAdmin` additionally requires `id === 'neptune'` and is used only for listing/setting operator tokens. Non-Main admins get `401`, not `403`.
- `POST /api/admin/login` is public: it validates a token and echoes `{ ok, identity, token }` so the browser can confirm who signed in. The browser then sends the token as `x-admin-key` on every API request.
- `/admin` itself has no server-side gate. The token gate is a full-screen client overlay. Clearing `localStorage['neptune.adminKey']` returns to the gate.

Visitor auth is possession of `userId`; there is no secret. The `'operator'` sentinel bypasses ban checks and is only valid for operator-owned conversations.

## HTTP API

All JSON responses use `application/json; charset=utf-8` and `Cache-Control: no-store`. Errors are `{ "error": "..." }`; claim conflicts additionally include `claim`.

### Visitor endpoints

| Method + path | Purpose | Key params | Notable responses |
|---|---|---|---|
| `GET /api/health` | Health and counters | — | `{ok, uptime, users, conversations, messages, pending}` |
| `GET /api/settings` | Public notice text | — | `{noticeText}` |
| `GET /api/events?userId=<id>` | Visitor live event stream | `?userId` | `text/event-stream`; hello, heartbeat, and scoped message/answer/conversation events |
| `POST /api/register` | Register a name | `{username}` | `{userId, username}`; 403 if banned |
| `GET /api/conversations` | List visitor chats | `?userId`, `?view=archived` | `{conversations}`, newest by `updatedAt` |
| `POST /api/conversations` | Create chat | `{userId, title?, model?}` | `{conversation}` |
| `PATCH /api/conversations/:id` | Rename/pin/archive/model | `{userId, title?, pinned?, archived?, model?}` | `{conversation}` |
| `DELETE /api/conversations/:id` | Delete chat and its messages | `?userId` | `{ok:true}` |
| `GET /api/conversations/:id/messages` | Read transcript | `?userId` | `{messages, thinkingText}` |
| `POST /api/conversations/:id/messages` | Ask a question | `{userId, text?, images?}` | `{userMessage, assistantMessage}` — assistant is pending; `409` if that conversation already has a pending reply |
| `PATCH /api/messages/:id` | Edit a user question | `{userId, text}` | `{message, reply}`; resets paired reply |
| `POST /api/messages/:id/regenerate` | Re-ask an assistant placeholder | `{userId}` | `{message}`; resets pending state in place |
| `POST /api/messages/:id/feedback` | Vote on an answer | `{userId, vote}` | `{ok, vote}` |

### Operator endpoints — any identity

| Method + path | Purpose | Notable responses |
|---|---|---|
| `POST /api/admin/login` | Validate token (public) | `{ok, identity, token}`; 401 on bad token |
| `GET /api/admin/events?key=<token>` | Operator live event stream | `?key` | `text/event-stream`; hello, heartbeat, and all message/answer/conversation/claim events |
| `GET /api/admin/identity` | Current identity | `{identity}` |
| `GET /api/admin/settings` | Full settings | `{settings:{noticeText, noticePresets}}` |
| `PUT /api/admin/settings` | Partial settings update | `{settings}`; validates limits |
| `POST /api/admin/ban` | Ban/unban by name | `{ok, username, banned}` |
| `GET /api/admin/bans` | Banned names | `{bans}`, newest first |
| `POST /api/admin/notice` | Insert a fake notice message | `{message}` with `kind:'notice'` |
| `POST /api/admin/thinking` | Set custom thinking text (≤140) | `{thinkingText}` |
| `GET /api/admin/claims` | List active claims | `{claims}` |
| `POST /api/admin/claims` | Claim a pending reply | `{claim}`; 409 if another operator holds it |
| `POST /api/admin/claims/heartbeat` | Extend own claim | `{claim}`; 409 conflict, 404 if none |
| `POST /api/admin/claims/release` | Release a claim | `{ok:true}` always |
| `POST /api/admin/claims/next` | Claim the oldest unclaimed pending reply | `{conversationId, messageId, claim}`; 404 if none |
| `GET /api/admin/pending` | Newest pending replies | `{pending:[{...message, claim, conversation, question}]}` |
| `GET /api/admin/stats` | Operator session counters | `{pending, claimed, unclaimed, answeredToday, averageResponseMs}`; average is over replies answered today, `null` when none |
| `POST /api/admin/reply` | Write an answer | `{id, answer, images?, replace?}`; `answer` may be empty when `images` are present; assistant image replies get `kind:'ai-gen'`; `{message}`; 409 if another operator holds the claim |
| `POST /api/admin/send` | Proactive operator message | `{conversationId, text?, images?}`; text may be empty when images are present; image messages get `kind:'ai-gen'`; `{message}` |
| `GET /api/admin/conversations` | All chats, grouped by client | `{conversations:[{...conv, pending, claim}]}`; operator chat creation is not available |
| `GET /api/admin/messages` | Transcript | `?conversationId`; `{messages, thinkingText}` |

### MAIN-only

| Method + path | Purpose |
|---|---|
| `GET /api/admin/operators` | `{operators:[{id,name,role,hasToken,updatedAt}]}` |
| `POST /api/admin/operators/token` | `{id, token}`; body `{id:'kasa'\|'leo', token?}`. Omit token to generate one. |

### Static

`GET`/`HEAD` `/` and `/admin` → `public/index.html`. `/assets/<file>` → file under `public/assets`. Everything else → plain-text `404 Not found`. Unknown `/api/...` → JSON 404.

### Validation and error conventions

- Body capped at 12 MiB (`413 Request body too large`); invalid JSON → 400; arrays/null as root → 400.
- Malformed id escape → `400 Invalid id`.
- Ownership helpers: `400 userId is required`, `404 Unknown conversation id` / `Unknown message id`, `403 Forbidden`.
- Image data URLs: must start with `data:image/`, header before comma ends with `;base64`, payload non-empty and base64-like, ≤6 MB of characters. `POST /api/admin/reply` and `POST /api/admin/send` accept `images` via the same validation; text may be empty when at least one image is present. The same limits and error messages apply.
- Unhandled errors → JSON `500 {error:'Internal server error'}` for API paths, plain text otherwise.

## Live event streams

`GET /api/events?userId=<id>` and `GET /api/admin/events?key=<token>` return `text/event-stream` with `no-cache, no-transform`, `Connection: keep-alive`, and `X-Accel-Buffering: no`. Each stream starts with `data: {"type":"hello"}` and sends a `: ping` comment every 20 seconds. Subscriptions are in-memory only and are removed on `req`/`res` close; nothing is persisted.

Events are JSON frames:

| Type | Payload | Delivery |
|---|---|---|
| `message` | `{conversationId, messageId}` | admins; owner visitor |
| `answer` | `{conversationId, messageId}` | admins; owner visitor |
| `conversation` | `{conversationId}` | admins; owner visitor |
| `claim` | `{conversationId, messageId, claim}` | admins only |

Visitor streams are scoped to conversations they own. Claim events never reach visitor streams and never carry identity data there; `claim` is `null` after a release or answered reply. `POST /api/admin/claims/next` purges expired claims, picks the oldest pending assistant message without an active claim, creates a claim for the caller, broadcasts a claim event, and returns 404 when none is available. Polling remains a fallback, not the primary live path.

## End-to-end reply flow

```text
1. Visitor posts POST /api/conversations/:id/messages
2. Server rejects with 409 "Wait for the current reply before sending another message."
   if that conversation already has an assistant message with pending:true; no
   messages are created on rejection. Pending is per conversation, not per visitor.
3. Server stores user message and an assistant placeholder with pending:true
   and replyId link; assistant createdAt = user createdAt + 1ms; persist()
4. Operator UI polls GET /api/admin/pending and GET /api/admin/conversations
5. Operator opens the chat -> client POST /api/admin/claims {messageId}
6. Other operators see "<name> is replying" and cannot send
7. Operator types the answer -> POST /api/admin/reply {id, answer, images?} (text may be empty when images are present)
8. Server verifies claim, sets text/pending=false/answeredAt, clears claim, persist()
9. Visitor's poll sees the answer; thinking animation stops and Send re-enables
```

Visitors wait for the pending reply rather than cancelling it: there is no
visitor cancel/stop-generation action. Only a MAIN operator can force-release a
claim, and edit/regenerate reset a placeholder in place; none of those create a
second pending reply. Operator endpoints (`/api/admin/reply`, `/api/admin/send`,
claims) do not run this guard.

Notification behavior is client-side: the operator loop records a baseline of pending ids on first fetch, then alerts only for genuinely new ids, with in-app toasts plus optional Web Notification and sound.

## Reply claims

- In-memory `Map` keyed by assistant message id, TTL 60 s by default.
- `purgeExpiredClaims()` runs on reads and on claim checks; expired claims disappear without touching the store.
- Conflict response: `409 {error:'<IdentityName> is replying to this message.', claim}`.
- Create is idempotent for the owner (refreshes expiry). Heartbeat refreshes an existing own claim; MAIN may release anyone's claim.
- Reply checks the claim **before** the already-answered check, and a failed reply never consumes the claim.
- `replace: true` on reply deliberately allows overwriting an already-answered message; keep that override if the client replace flow depends on it.
- Claims appear only in admin responses. Visitor message payloads never expose them.
- Regenerate and conversation deletion do **not** clean up claims, so orphan claims can survive until TTL expiry.

## Persistence

- `loadStore()` (`:460-556`) runs once at startup. Missing file → defaults. Bad JSON/root → warning + empty state. Individual malformed records are skipped; invalid settings fall back to defaults.
- Collections accept arrays or objects (`Object.values`) for backward compatibility.
- `persist()` (`:558-587`) writes `.store.<pid>.<counter>.tmp` then `renameSync` to `store.json`. Same-filesystem atomic rename, no fsync, no lock. Writes are synchronous and block the event loop, which is what makes mutation safe within the single process.
- Called after every mutation (16 sites: register, conversation CRUD, message post/edit/regenerate/feedback, token set, ban, settings, notice, thinking, reply, send, admin create). Not called for reads, login, health, or claims.
- Write failures are logged but do not fail the HTTP response. There is no store reload after startup.

## Static serving

`resolveStatic` (`:1106-1126`) decodes the path once, rejects NUL and backslashes, maps only exact `/` and `/admin` to `index.html`, and serves `/assets/*` only if the resolved path stays under `public/assets`. Encoded traversal is blocked. `serveStatic` sets content type from a fixed map (`text/html`, `text/css`, `text/javascript`, `image/png`, etc.), `Content-Length`, and `no-store`. No ETag or cache validation.

## Startup

`loadStore()` → `http.createServer` → `server.listen(PORT, '0.0.0.0')`. The console logs the user URL, operator URL, MAIN key, and bind address with the store path. A `clientError` handler returns a raw 400 for malformed sockets. WispByte's GitHub feature should deploy code into `/home/container`; the startup command only starts Node because there are no npm dependencies.

## Invariants an AI editor must not break

1. Keep `replyId` pairing: user message holds the assistant id; assistant placeholder has `null`. `GET /api/admin/pending` depends on it.
2. Keep stable ISO-string ordering and insertion-index tie-breaks in `newestFirst`/`oldestFirst` (`:334-344`). The +1 ms assistant timestamp guarantees question-first order.
3. `resetPending` (`:390-395`) mutates in place: clears text, sets `pending:true`, resets `vote` and `answeredAt`. Edit and regenerate rely on keeping the same message ids.
4. `'operator'` is a sentinel, not a real user: it bypasses bans, is always known, uses username `'You'`, and only accesses operator-owned chats.
5. Keep the three identity ids/names/roles exact; conflict messages and the MAIN-only check use them.
6. MAIN token stays env-only and out of `store.json`; `operators` stays keyed only by `kasa` and `leo`.
7. Settings PUT is partial; an empty body still persists and returns 200. Load validation is more permissive than PUT validation.
8. `GET /api/settings` intentionally exposes only `noticeText`, never presets.
9. `thinkingText` is capped at 140 on write but unvalidated on load.
10. Atomic write must stay on one filesystem; temp name uses PID + monotonic counter.
11. Error routing depends on the path starting with `/api/`: API errors are JSON, static errors are text.
12. Method routing is exact: e.g. `HEAD /api/health` is a 404, and `/api/conversations/:id` only accepts PATCH/DELETE.
13. Visitor endpoints have no real auth — any holder of `userId` can act as that visitor. Tightening this must preserve the operator sentinel.
14. `?key=` is accepted by every admin endpoint; removing it breaks any client or test using query auth.
15. Claims are not persisted and must never be written into `store.json`.
16. At most one assistant reply with `pending === true` per conversation. `handlePostMessage` (`:689`) checks before creating either message and answers `409` with the wait message; the client disables Send with `Waiting` instead of offering a cancel action. The limit is per conversation, so a visitor may have pending replies in other conversations at the same time. Operator reply/send and edit/regenerate paths are exempt.
17. SSE subscribers are ephemeral. Never persist them, never skip cleanup on connection close, and never send claim events or identity names to visitor streams. Admin streams may use `?key=` because `EventSource` cannot set headers.
18. `POST /api/admin/claims/next` claims only unclaimed pending replies and must not bypass MAIN takeover or the claim TTL.
19. Assistant messages with images use `kind:'ai-gen'` for operator reply/send image responses. Visitor/public message payloads include `kind` and `images` but must never expose operator identity, token, claim identity, or operator name. The client applies any AI-gen watermark; server/API does not document or implement that client behavior.

## How to extend safely

- **New endpoint:** add a handler near related handlers, register the exact `pathname`/`method` pair in the router (`:1160+`), apply `requireAdmin` or `requireMainAdmin` where appropriate, and return the standard error envelope.
- **New store field:** add defaults in the initializer, validation/defaulting in `loadStore`, serialization in `persist`, and a projection function if clients should see it. Existing stores without the field must load cleanly.
- **New identity:** add to `IDENTITIES`, decide whether its token is env or stored, and update `OPERATOR_IDS`/`operators` handling. Remember that every admin check except token management should keep working for it.
- **UI change:** coordinate with [FRONTEND.md](FRONTEND.md); `/` and `/admin` share one HTML file and all operator controls are hidden from visitors with `body:not(.is-operator)`.
- **Verification:** run `node --check server.js`, exercise the endpoint against an isolated `DATA_DIR` copy, and never seed the real `data/store.json` with test data.
