# Neptune AI frontend

All browser behavior lives in one file: `public/assets/app.js`, a strict-mode IIFE with no exports and no build step. `public/index.html` is the same page for visitors (`/`) and operators (`/admin`); mode is decided by the URL path. This document maps the client state and flows. For the server and API, read [ARCHITECTURE.md](ARCHITECTURE.md).

## Load order and global contract

`index.html` loads the scripts with `defer` in this order:

```text
public/assets/markdown.js  →  window.NeptuneMarkdown.renderInto(container, source)
public/assets/app.js       →  consumes that global at render time
```

`app.js` otherwise depends only on browser globals: `localStorage`, `fetch`, `Notification`, `AudioContext`/`webkitAudioContext`, `requestAnimationFrame`, and `matchMedia`. There are no npm packages, no framework, and no bundler.

Mode detection is a single constant:

```js
const IS_OPERATOR = window.location.pathname === '/admin';
```

Everything keys off that, not off the signed-in identity. The body class `is-operator` is set once at bootstrap (`:2494`).

## Constants (`:4-42`)

| Constant | Value | Purpose |
|---|---|---|
| `IS_OPERATOR` | `pathname === '/admin'` | Operator/visitor mode |
| `USER_ID_KEY`, `USERNAME_KEY` | `neptune.userId`, `neptune.username` | Visitor identity in localStorage |
| `THEME_KEY` | `neptune.theme` | `light` / `dark` / `system` |
| `ADMIN_KEY` | `neptune.adminKey` | Operator token in localStorage |
| `COLLAPSED_KEY` | `neptune.sidebarCollapsed` | Sidebar state, only applied above 720 px |
| `NOTIFY_SOUNDS_KEY` | `neptune.notifySounds` | `'1'` / `'0'` |
| `TEXT_SIZE_KEY` | `neptune.textSize` | `normal` / `large` |
| `DENSITY_KEY` | `neptune.density` | `comfortable` / `compact` |
| `CLAIM_HEARTBEAT_MS` | `15000` | Claim refresh interval |
| `POLL_MS` | `2000` | Main refresh interval |
| `MODELS` | `Standard`, `Concise`, `Detailed` | Model picker labels |
| `DEFAULT_THINKING` | `Neptune AI is thinking.` | Thinking placeholder |
| `DEFAULT_NOTICE` | Limited-infrastructure notice | Client fallback |
| `NOTICE_PRESETS` | 8 strings | Mirrors server defaults |
| `MIN_THINKING_MS` | `1200` | Minimum visible thinking time |
| `MAX_IMAGE_BYTES` | 4 MiB | Pre-upload image cap |
| `SAFE_IMAGE`, `IMAGE_TYPE` | regex | Data-URL whitelist and MIME check |
| `ICONS` | SVG path data | `copy`, `retry`, `up`, `down`, `edit`, `pin`, `archive`, `trash`, `link` |

API routes are inline string literals at their call sites, not constants. There are 30 distinct endpoints used by the client; the complete inventory is in [ARCHITECTURE.md](ARCHITECTURE.md#http-api).

## Cached DOM references

`els` is a flat snapshot of `document.getElementById(...)` taken at startup. A missing or renamed ID makes the corresponding value `null`, and `bindEvents()` will throw, aborting the entire app. Treat every ID in `index.html` as a hard contract.

Groups:

- **Shell:** `app-shell`, `main`, `sidebar`, `sidebar-toggle`, `mobile-menu`, `scrim`
- **Sidebar:** `new-chat`, `search`, `search-button`, `visitor-filter-wrap`, `visitor-filter`, `new-operator-chat`, `claim-next`, `conversation-groups`, `sidebar-empty`, `archive-toggle`, `theme-button`, `settings-button`, `profile-button`, `profile-avatar`, `profile-name`, `profile-sub`
- **Header/topbar actions:** `conversation-title`, `conversation-subtitle`, `operator-badge`, `claim-chip`, `topbar-search`, `topbar-archive`, `topbar-archive-label`, `topbar-claim-next`, `topbar-notifications`, `topbar-theme`, `topbar-settings`, `topbar-profile`, `model-button`, `model-label`, `share-button`, `more-button`
- **Quickbar (narrow screens):** `quickbar`, `quick-search`, `quick-archive`, `quick-claim-next`, `quick-notifications`, `quick-theme`, `quick-settings`, `quick-profile`
- **Chat:** `notice`, `notice-text`, `transcript-wrap`, `transcript`, `welcome`, `welcome-title`, `welcome-subtitle`, `suggestions`, `message-list`, `scroll-bottom`, `composer-error`, `claim-note`, `paused-bar`, `paused-resume`
- **Profile view:** `profile-view`, `profile-close`, `profile-view-title`, `profile-view-sub`, `profile-view-name`, `profile-view-session`, `profile-role-card`, `profile-view-role`, `profile-token-card`, `profile-view-token`, `profile-view-theme`, `profile-open-settings`, `profile-use-other-name`, `profile-sign-out`
- **Settings view:** `settings-view`, `settings-close`, `settings-theme`, `settings-text-size`, `settings-density`, `settings-view-mode`, `settings-model`, `settings-operator-group`, `settings-notify-sounds`, `settings-notify-enable`, `settings-copy-id`, `settings-operator-accounts-row`, `settings-operator-accounts`, `settings-session-action-label`, `settings-session-action`, `settings-note`
- **Composer:** `composer-form`, `attachments`, `composer-box`, `composer-drop`, `composer-area`, `attach-button`, `file-input`, `draft`, `send-button`, `send-icon`, `send-label`, `composer-model`, `composer-mode`
- **Landing:** `landing`, `hero-lockup`, `hero-mark`, `composer-slot`, `suggestions-slot`
- **Gates:** `visitor-gate`, `register-form`, `username`, `register-error`, `register-button`, `admin-gate`, `admin-form`, `admin-key`, `admin-error`, `admin-button`
- **Overlays:** `modal`, `modal-title`, `modal-help`, `modal-input`, `modal-textarea`, `modal-extra`, `modal-error`, `modal-cancel`, `modal-primary`, `lightbox`, `lightbox-image`, `lightbox-close`
- **Feedback:** `toast`, `announcer`

Three composer nodes are deliberately separate: `#composer-drop` owns drag/drop listeners, `#composer-box` gets the `is-dragging` class, and `#composer-area` is the form footer that moves during the landing animation. Never merge them.

## State model

`state` is a single object. It is never reset wholesale; scoped resets happen in `newChat()`, `selectConversation()`, `resetVisitor()`, and `forgetAdminKey()`.

| Area | Fields |
|---|---|
| Identity | `theme`, `textSize`, `density`, `userId`, `username`, `adminKey`, `adminIdentity`, `ready` |
| Navigation | `model`, `view` (`active`/`archived`), `search`, `visitorFilter`, `collapsedUserGroups`, `needsRestore` |
| Conversation data | `conversations`, `activeId`, `messages`, `byId`, `scrollPositions` |
| Message lifecycle | `knownIds`, `newMessageIds`, `animatedMessageIds`, `pendingIds`, `pendingVisual`, `thinkingSince`, `timers`, `msgNodes`, `reveal`, `replaceTarget`, `awaitingMessages` |
| Composer | `sending`, `attachments`, `stickToBottom`, `thinkingText` |
| Layout/UI | `emptyLayout`, `layoutToken`, `activePanel`, `menu`, `menuTimer`, `modal`, `modalCloseTimer`, `lastFocus`, `toastTimer`, `toastAction` |
| Loading guards | `loadingList`, `refreshing` |
| Notifications | `notifiedPendingIds`, `pendingBaselineReady`, `pendingPolling`, `notifySounds`, `audioCtx` |
| Claims | `activeClaim`, `activeClaimOther`, `claimBusy`, `heartbeatBusy` |
| Admin settings | `adminSettings`, `adminSettingsLoaded` |

IDs are consistently normalized with `String(...)`; `state.activeId` is always a string. `adoptMessages` (`:896-899`) rebuilds `byId` keyed by `String(id)` and filters only on `m.id !== undefined`.

### localStorage

Helpers wrap `getItem`/`setItem`/`removeItem` in `try/catch` and silently no-op when storage is unavailable.

| Key | Written by | Effect |
|---|---|---|
| `neptune.userId`, `neptune.username` | `register()` | Visitor stays identified on this device |
| `neptune.adminKey` | `setAdminSession()` | Operator token restored on this device |
| `neptune.theme` | theme controls / settings | Applied before first paint |
| `neptune.sidebarCollapsed` | `setCollapsed()` | Only honored above 720 px |
| `neptune.notifySounds` | notification controls / settings | Sound preference |
| `neptune.textSize` | settings | `normal` or `large` text scale |
| `neptune.density` | settings | `comfortable` or `compact` spacing |

There are no cookies. Clearing site data or switching browsers means registering again.

## Bootstrap sequence (`:2493-2523`)

1. Set `body.is-operator` from `IS_OPERATOR`.
2. Apply sidebar collapsed state and theme; register the `prefers-color-scheme` change listener.
3. Bind all listeners and both intervals in `bindEvents()`.
4. Build the landing hero with `setEmptyLayout(true)`; install the hero fallback `useHeroMark()`.
5. Render suggestion chips with `renderSuggestions()`.
6. Branch on mode:
   - Operator: show `admin-gate`, hide visitor gate and app shell. If a token is stored, `resolveAdminSession()` validates it via `GET /api/admin/identity`.
   - Visitor: if `userId` stored, `startChat()` immediately; otherwise keep the app shell hidden and focus the name field.
7. `startChat()` sets `ready = true`, filler text, notice text, composer sizing, then loads conversations and the public notice.

`openSharedConversation()` reads `?c=` and is called after fresh registration/login, but deliberately **not** on the stored-session restore path. `restoreInitialConversation()` returns early when `?c` is present.

## API wrapper (`:216-236`)

```js
api(path, options)
```

- Clones options and headers so callers are not mutated.
- Adds `Content-Type: application/json` only when a body is present.
- Adds `x-admin-key: state.adminKey` only in operator mode with a token present.
- Network errors become `Could not reach the server.`
- Errors get `.status` and, when present, `.claim`.
- A `403` in visitor mode (except for `/api/register`) calls `bannedSession()`, which wipes visitor identity and shows the registration gate with the server's message.
- 409 claim conflicts are handled by callers, not the wrapper.

## Conversation and message flow

- `loadConversations()` fetches `/api/admin/conversations` or `/api/conversations?userId=…`, merges or replaces `state.conversations`, renders the sidebar, updates the header, and once tries `restoreInitialConversation()`.
- `renderSidebar()` → `renderVisitorFilter()` (operator only) → `renderUserGroups()` → `conversationRow()` for each. Groups are keyed by visitor name, collapsible, and show a count. Pinned items are grouped separately only in the active view.
- `selectConversation()` saves scroll position, clears per-conversation collections, loads messages, and triggers a claim in operator mode.
- `refreshMessages()` polls for changes, calls `handleAnswer()` for newly answered assistant messages, and re-renders.
- `sortMessages()` copies before sorting ascending by `timeValue(createdAt)`; it relies on stable `Array.sort` to keep server order for equal timestamps.
- `renderMessages()` rebuilds every message node, maintains `msgNodes`, applies markdown via `window.NeptuneMarkdown.renderInto`, and applies the visitor-only left alignment through CSS.
- `groupFor()` uses `dayStart(...).getTime()` — a **number** used in a rounded day-difference calculation. Keep it numeric.

### Answer reveal

`handleAnswer()` only reacts to assistant messages that are no longer pending, have text, were previously pending, and are not in `knownIds`. It waits at least `MIN_THINKING_MS` (1200 ms), then runs a typewriter reveal unless reduced motion is requested. While revealing, `state.reveal` makes the Send button a **Stop** control; this takes precedence over claim blocking. `pendingVisual` suppresses the thinking dots during reveal.

### Message alignment and AI Gen images

- Normal user messages render on the left. Assistant/AI messages render on the right, including the avatar/stack layout. Notices span the transcript. This applies in both visitor and operator modes.
- Assistant messages with `kind: 'ai-gen'` show a small `AI Gen` label in the message head. Assistant image attachments render in the same message body as images.
- Operator file attachments are processed before upload: `readImage()` loads the file, `watermarkImage()` draws the original image onto a canvas and adds a visible solid "NEPTUNE AI" / "AI GEN" label, then the data URL is stored in `state.attachments` with `aiGen: true`. The watermark has no shadow/glow and uses solid fills/strokes only.
- Visitor attachments remain plain images and do not get the AI Gen label. Operators can attach images to replies, replacements, and proactive sends; `sendOperator()` includes `images` in reply payloads.

### Visitor response stages

`state.responseStage` drives visitor-visible text in `#composer-mode` and the pending assistant's `.thinking__text`: `Question received` → `Thinking` → `Answer arriving` → `Done`. A successful visitor send sets `received`; a ~700 ms timer advances to `thinking`; `answer` events and `handleAnswer()` set `arriving`; reveal completion or reduced-motion completion sets `done`, then clears it. When set, the operator's `thinkingText` is the text for the `Thinking` stage. Stages are visitor-only and never include operator names. Reveal `Stop` still takes precedence over the Send state.

## Composer

`sendMessage()` ensures a conversation exists (creating one when needed), validates text/images, posts to the visitor or operator endpoint, and clears the composer. Operator replies go through `sendOperator()` which can post a new answer, replace an existing one, or send a proactive message via `/api/admin/send`. On a 409 with a claim, the client adopts the claim and updates the UI instead of showing an error toast.

### One pending reply per conversation (visitors)

`visitorHasPendingReply()` checks the active conversation's `state.messages` for an assistant message with `pending === true`, mirroring the server's guard. While it is true, `#send-button` is disabled with label `Waiting` and aria-label `Waiting for the current reply before sending another message`, even when the draft has content; the visitor can keep typing and attaching but Enter, submit, and click all early-return with the same inline `#composer-error` message and no API call. This is per conversation: switching to another chat with no pending reply restores Send. There is deliberately no visitor cancel/stop-generation control — visitors wait for the reply rather than cancelling it, avoiding a race with operator claims. Reveal playback still takes precedence (`Stop`), and operator claim blocking is unchanged. `renderMessages()` also calls `updateSendState()`, so the disabled state clears as soon as polling (`refreshMessages()`) sees the answer resolve; the reveal `Stop` control is preserved throughout. Custom `thinkingText` is untouched: it remains the thinking/composer-mode label.

Attachments are read as data URLs with `readImage()`, capped at 4 MiB and filtered by `IMAGE_TYPE`; `safeImage()` re-checks the data-URL whitelist at render time and in the lightbox. Do not weaken these regexes.

## Polling (`:2482-2488`)

Every 2 seconds, if `ready`:

- `refreshMessages()` when a conversation is active (every tick).
- `loadConversations()` every third tick (~6 s).
- `pollPending()` every tick in operator mode.

Re-entrancy is guarded by `refreshing`, `loadingList`, and `pendingPolling`. Window `focus` and `visibilitychange` trigger immediate refreshes. A separate 15-second interval sends claim heartbeats.

## Live event streams

`connectEventStream()` opens one `EventSource` after auth. Visitors use `/api/events?userId=<encoded>`; operators use `/api/admin/events?key=<encoded adminKey>` because `EventSource` cannot set headers. `handleEventStreamMessage()` treats `message` and `answer` as triggers for `refreshMessages()` plus `loadConversations()`; for an active visitor answer it also sets the `arriving` stage. `conversation` events refresh only the list. Operator `claim` events patch the conversation/claim state and refresh claim views.

The existing polling interval remains as a fallback. Streams reconnect with backoff (1 s doubling to 10 s), skip duplicates by URL and `readyState`, close on sign-out/reset/`pagehide`, and reconnect on focus/visibility return. Never render claim identity to a visitor.

## Reply claims (operator only)

1. `loadMessages(true)` calls `claimPending(id)` after the initial transcript renders.
2. `claimPending()` posts `{messageId}` for the first pending assistant message. A 409 means another operator holds it; the client adopts that claim and updates the UI.
3. `updateClaimUI()` shows `#claim-chip` and `#claim-note`; `claimLabel()` returns `You’re replying` or `<name> is replying`. The sidebar row gets a `conv-claim` chip with `is-mine` when owned by the current identity.
4. `activeClaimOther` disables Send with the label `Waiting` and aria-label `Waiting for the other operator to finish`. A hard guard in `sendMessage()` blocks sending too.
5. `heartbeatClaim()` refreshes the claim every 15 seconds while it is still the active conversation.
6. Claims are released on conversation switch, new chat, replace, successful reply, sign-out, `pagehide` (with `keepalive`), and via **More → Release reply claim…**. MAIN can release anyone's claim; others only their own.
7. `syncClaimFromList()` reconciles claim data coming from `/api/admin/conversations` after each list load.
8. MAIN-only override: when another identity holds the active claim, More → **Take over reply…** opens an in-app confirmation, force-releases that claim, then claims the reply as MAIN. The other operator sees MAIN's claim and is blocked by the normal polling path; there is no separate queue mechanism.
9. `#claim-next` (operator-only) calls `POST /api/admin/claims/next`, selects the returned conversation, and adopts the returned claim directly. It must not call `claimPending()` again for that claim. A 404 shows `No pending replies right now.`

Do not remove the 409 handling or the release list: the server enforces the claim independently, so a stale client would otherwise get rejected replies.

## Notifications (operator only)

- **Enable flow:** More → Enable notifications… opens an explanatory modal. `Notification.requestPermission()` is called from the primary click so it remains a user gesture. No `window.confirm` or `prompt`.
- **Baseline:** the first successful `/api/admin/pending` response records every pending id in `notifiedPendingIds` and returns without alerting.
- **New items:** later polls alert only for assistant messages that are still pending, have a new id, and were not authored by the current operator. The id is marked before the alert to avoid duplicates.
- **Alerts:** an in-app toast (`New from <name>: <preview>`) with an **Open** action that selects the conversation, plus a Web Notification with `tag: messageId`, `icon: assets/neptune-mark.png`, and a click handler that focuses the window and selects the chat. Web Notification failures are swallowed so the toast still works.
- **Sound:** optional offline WebAudio blip (640 → 880 Hz, ~0.18 s), toggled from More. No audio files.
- `resetNotificationState()` runs at sign-in/sign-out so a new operator does not inherit suppressed ids.

## Profile, settings, and action surfaces

- **Profile view**: `#profile-button`, `#topbar-profile`, and `#quick-profile` open the profile panel via `setPanel('profile')`. Visitors see their session name, local-session status, theme, and "Use another name". Operators see identity/role, token status on this device, and settings access. Operator identity is never rendered on visitor-visible message surfaces.
- **Settings view**: `#settings-button`, `#topbar-settings`, and `#quick-settings` open `setPanel('settings')`. Settings are real controls, not a shallow menu: appearance (theme, text size, spacing), conversation view/archive, model, operator notification controls, and session actions. The limited-infrastructure notice remains visible in `#notice` and is mirrored in `#settings-note`.
- **Visible action surfaces**: common actions are available from sidebar tools, topbar buttons, and a narrow-screen quickbar. Search, archive view, claim next (operators), notifications (operators), theme, settings, and profile are surfaced directly. The More menu keeps less-common or destructive actions: copy link/ID, rename/replace/release/takeover claim, thinking message, notices, bans, operator account management, and notification sound toggle.
- **Panels**: `setPanel()` hides transcript/composer/landing while a panel is open and restores chat layout on close. It keeps the existing one-page shell and does not add routes.

## Menus, modals, toasts

- `openMenu`/`closeMenu` manage `state.menu` and `menuTimer`; removal is animated for 180 ms, or immediate under reduced motion. Escape and outside pointerdown close menus; focus moves to the first item.
- `openModal`/`closeModal` manage `state.modal` and a modal session token. Async content loaders check that the session still matches before rendering. `submitModal()` keeps the modal open when the handler returns `false`, and re-enables the button in `finally`. Close animation is 220 ms (0 ms under reduced motion).
- More menu is for less-common/destructive operator or chat actions. Common actions are surfaced in sidebar/topbar/quickbar and profile/settings panels.
- `showToast()` replaces toast children, optionally stores an action runner in `state.toastAction`, and auto-hides after 2200 ms. The global click handler dispatches the stored action.

## Empty-chat landing

`emptyLayoutWanted()` is true when there are no messages and no load in flight. `setEmptyLayout()` runs on every render and once at bootstrap:

- **Empty:** moves the existing `#suggestions` into `#suggestions-slot` and `#composer-area` into `#composer-slot`; toggles `body.is-empty-chat`.
- **Non-empty:** returns the nodes to `#welcome` and `main`, preserving the normal docked composer.
- **FLIP:** captures the composer rect before and after the move, applies an inverse translate and reduced opacity, then clears inline styles on the next frames. `state.layoutToken` invalidates stale animations. FLIP is skipped for the initial render, reduced motion, and hidden shell.
- Nodes are moved, never cloned, so focus, listeners, and form state survive the transition.
- `useHeroMark()` falls back from `neptune-lockup.png` to `neptune-mark.png` if the lockup fails to load.
- Suggestions are generated once by `renderSuggestions()`; clicking one fills the draft, resizes it, and focuses the composer.

## Theming and motion

`applyTheme()` sets `data-theme` on `<html>` and updates the `theme-color` meta tag (`#171717` dark, `#FAFAF9` light). It also serves as the `prefers-color-scheme` listener.

`reducedMotion()` checks `prefers-reduced-motion: reduce` and disables the FLIP, typewriter reveal, thinking-text animation, modal close delay, and menu exit animation. CSS independently zeroes transitions, animations, and transforms under the same query. Visual rules: neutral palette, no gradients, no shadows, no glow; blur only on menus and modal panels.

## Invariants an AI editor must not break

1. Keep the one-IIFE structure with function declarations; bootstrap calls `bindEvents()` and `renderSuggestions()` before their declarations and relies on hoisting.
2. Keep `window.NeptuneMarkdown.renderInto` available before the first render.
3. Keep `IS_OPERATOR` path-based; identity role must not decide operator vs visitor mode.
4. Every `$('...')` ID must exist in `index.html`, and IDs must stay unique.
5. Keep `composerDrop`, `composerBox`, and `composerArea` separate.
6. `sortMessages()` must copy before sorting and keep stable ordering.
7. Normalize ids with `String(...)` everywhere; keep `activeId` a string.
8. Keep `dayStart(...).getTime()` numeric.
9. Visitor requests carry `userId`; operator requests use `/api/admin/...` plus the header. Do not cross those scopes.
10. Keep the `/api/register` exclusion in the 403 ban handler, or registration bans recurse.
11. Preserve `MIN_THINKING_MS`, the pending/reveal pipeline, and the Stop control during reveal.
12. Preserve notification baseline semantics; do not replace them with a timestamp check.
13. Preserve modal session guards and menu lifecycle timing.
14. Keep image validation and the lightbox whitelist intact.
15. Keep scroll thresholds distinct: 120 px for `stickToBottom`, 240 px for the scroll-to-bottom button.
16. Keep validation limits aligned with the server: thinking ≤140, notice ≤500, public notice ≤300, ≤24 presets of ≤500, name ≤40.
17. UI strings are exact where tests may depend on them: `You’re replying` (curly apostrophe), `Neptune AI / <model>`, and share links `origin + (/admin|/) + '?c=' + id`.
18. Keep the visitor single-pending-reply guard: `Waiting` + disabled Send (except during reveal `Stop`), an inline error with no API call on submit, and refresh of the state via `renderMessages()`. Never add a visitor cancel action for pending questions.
19. Polling is the fallback, not the only update path. Keep `connectEventStream()` working for both roles and keep visitor streams free of claim identity data.
20. `syncResponseStageFromState()` must still call `updateComposerMode()` in operator mode; visitor stages must remain Neptune-branded and respect custom `thinkingText`.

## DOM reference

`index.html` is one shell plus overlays. Key structure:

```text
#app-shell
├── #sidebar                         brand, collapse, new chat, search, filter,
│   ├── #new-operator-chat           operator-only
│   ├── #claim-next                  operator-only claim next pending
│   ├── #conversation-groups         JS-generated visitor groups
│   └── #theme-button #settings-button #profile-button
├── #sidebar-scrim                   mobile drawer overlay
└── #main
    ├── header.topbar                title/subtitle, operator badge, claim chip,
    │                                visible action buttons, model, share, more
    ├── #notice / #notice-text       limited-infrastructure notice, always visible
    ├── #quickbar                    narrow-screen quick actions
    ├── #profile-view                profile panel (hidden by default)
    ├── #settings-view               settings panel (hidden by default)
    ├── #transcript-wrap             transcript, welcome, suggestions, message list, scroll button
    ├── #composer-area               composer error, claim note, paused bar, form, attachments
    └── #landing                     hero logo, composer slot, suggestions slot

#toast  #announcer  #visitor-gate  #admin-gate  #modal  #lightbox
```

Static elements hidden by default include: `#visitor-filter-wrap`, `#new-operator-chat`, `#claim-next`, `#sidebar-empty`, `#sidebar-scrim`, `#operator-badge`, `#claim-chip`, `#topbar-claim-next`, `#topbar-notifications`, `#quick-claim-next`, `#quick-notifications`, `#profile-role-card`, `#profile-token-card`, `#profile-sign-out`, `#settings-operator-group`, `#settings-operator-accounts-row`, `#profile-view`, `#settings-view`, `#scroll-bottom`, `#composer-error`, `#claim-note`, `#paused-bar`, `#attachments`, `#file-input`, `#hero-mark`, `#hero-title`, `#hero-subtitle`, `#toast`, `#register-error`, `#admin-gate`, `#admin-error`, `#modal`, `#modal-input`, `#modal-textarea`, `#modal-error`, `#lightbox`.

`[hidden] { display: none !important; }` (`styles.css:56`) is load-bearing for overlays. Never remove it.

### Body state classes

| Class | Set by | Effect |
|---|---|---|
| `is-operator` | bootstrap, pathname | Shows operator controls/notes; operator identity stays off visitor-visible surfaces |
| `is-collapsed` | `setCollapsed()` | Desktop sidebar collapse; swaps lockup for mark |
| `is-drawer-open` | drawer handlers | Mobile sidebar drawer |
| `is-empty-chat` | `setEmptyLayout()` / `setPanel()` | Shows landing when chat is empty and no panel is open |
| `is-panel-open` | `setPanel()` | Hides transcript/composer/landing while profile or settings panel is open |

JS-generated nodes contractually consumed by CSS:

- Sidebar: `.group-label`, `.user-group`, `.user-group__head`, `.user-group__list`, `.conv-row`, `.conv-open`, `.conv-title`, `.conv-meta`, `.conv-claim`, `.conv-menu`.
- Menus: `.menu[role=menu]`, `.menu__label`, `.menu__item`, `.menu__item--danger`.
- Messages: `.msg`, `.msg--user`, `.msg--assistant`, `.msg--notice`, `.msg--enter`, `.msg__head`, `.msg__body`, `.msg__images`, `.thumb`, `.msg__actions`, `.thinking`, `.thinking__dots`, `.thinking__text`, `.action-btn`, `.preset-row`, `.ban-row`, `.operator-card`.

## CSS reference

### Tokens (`styles.css:3-52`)

`:root` defines `--bg #FAFAF9`, `--sidebar #F3F3F1`, `--surface #FFFFFF`, `--surface-2 #F3F3F1`, `--line #E7E7E5`, `--ink #202020`, `--muted #777777`, `--accent #5B6B66`, `--accent-strong #3F4D48`, `--accent-soft rgba(91,107,102,0.08)`, `--danger #A8443C`, `--sidebar-w 268px`, `--radius 8px`, and `--ease cubic-bezier(0.22, 0.61, 0.36, 1)`. Dark values are set by `:root[data-theme="dark"]` and by `@media (prefers-color-scheme: dark)` for `data-theme="system"`. Fonts are system stacks; no external fonts or images in CSS.

### Layout

- `.app-shell` is a full-height flex row; `.sidebar` is a column with fixed `--sidebar-w`; `.main` is a flex column.
- `.transcript-wrap` is `flex:1` with `.transcript` as the scroll container; `.transcript__inner` is capped at `760px`.
- `.composer-area` is centered at the same `760px` width. In empty state it is moved into `#composer-slot`.
- Overlay z-order: scrim 30, drawer 40, menu 60, gates 70, modal 75, toast 80, lightbox 90.
- Breakpoints: 900 px (compact padding), 720 px (sidebar becomes drawer, mobile menu appears), 480 px (compact header, messages, composer, gate, hero).

### Portrait and touch

Beyond the width breakpoints, `(orientation: portrait) and (max-width: 720px)` makes the hero fluid (`--hero-w: min(216px, 58vw)`) and tightens landing/composer/chip spacing. `(max-height: 480px)` caps the hero at `min(180px, 34vh)`, compacts the topbar/notice, keeps the transcript scrollable, and keeps modals within `100dvh`.

Under `(hover: none) and (pointer: coarse)`, interactive controls get at least 44×44 px tap targets, `touch-action: manipulation`, transparent tap highlight, and flat `:active` feedback. `.transcript`, `.landing`, `.panel-view`, and `.quickbar` use `overscroll-behavior: contain`. Safe-area variables derived from `env(safe-area-inset-*)` are applied to topbar, notice, sidebar foot, composer, landing, gates, modal, toast, lightbox, and panel views. Phone-width inputs use 16 px font to prevent iOS focus zoom. No swipe gestures are added.

Narrow screens expose common actions through `.quickbar`; topbar icon/text actions collapse at smaller widths to avoid overflow.

The keyboard is handled by the `100dvh` shell plus an intact `min-height:0` flex chain; there is no `visualViewport` tracker.

### Operator and visitor scoping

- `body:not(.is-operator)` hides operator-only claim/topbar/quickbar controls and claim notes.
- Message alignment is consistent: `.msg--user` is left, `.msg--assistant` is right, `.msg--notice` spans the transcript. Do not reintroduce visitor-only right-aligned user bubbles.
- Operator-only controls, claim chips, conversation menus, admin More-menu items, and pending polling are gated in JS, not only CSS. Operator identity must not appear on visitor-visible surfaces.

### Assets and fallbacks

`assets/neptune-lockup.png` is used in the sidebar and hero; `assets/neptune-mark.png` is the favicon, profile avatar, assistant avatar, notification icon, and hero fallback. Both lockup images are dark-on-transparent PNGs cropped with absolute positioning; dark mode inverts the lockup but not the mark. `useHeroMark()` swaps `#hero-lockup` for `#hero-mark` on load error or zero natural width.

### Motion inventory

Transitions (all `var(--ease)`):

| Element | Property | Duration |
|---|---|---|
| `.sidebar` | width, flex-basis, transform | 220 ms |
| `.user-group__chevron` | transform | 200 ms |
| `.user-group__list` | grid-template-rows / opacity | 220 / 180 ms |
| `.composer-area` | opacity / transform | 220 / 240 ms |
| `.thinking__text` | opacity, transform | 180 ms |
| `.menu` | opacity / transform | 180 / 220 ms |
| `.modal-layer` | opacity | 200 ms |
| `.modal-panel` | opacity / transform | 200 / 220 ms |

Keyframes: `clusterIn` 240 ms for hero (0 ms delay), composer slot (40 ms), suggestions slot (80 ms); `messageIn` 240 ms for `.msg--enter`; `pulse` 220 ms for thinking dots with 0/70/120 ms delays.

JS timers aligned with CSS: menu close 180 ms, modal close 220 ms, thinking-text swap 180 ms, typewriter 22 ms per chunk, minimum thinking 1200 ms, toast 2200 ms.

Blur exists only on `.menu` and `.modal-panel` at `blur(6px)`. There are **no** gradients, box-shadows, text-shadows, glow, or blob effects.

### Reduced motion

`@media (prefers-reduced-motion: reduce)` (`styles.css:598-608`) zeroes the above transitions/animations and forces neutral opacity/transform. JS `reducedMotion()` independently disables FLIP, typewriter, thinking text animation, modal close delay, and menu exit. Keep both in sync when adding motion.

## How to change the UI safely

- Change one concern at a time. `app.js`, `styles.css`, and `index.html` are tightly coupled through IDs, body classes, and node relocation.
- Add IDs to `index.html` **and** `els` if the code needs them.
- For any new motion, stay within 180–320 ms, use `cubic-bezier(0.22, 0.61, 0.36, 1)`, avoid bounce/overshoot, and add a reduced-motion override.
- Do not add gradients, box-shadows, text-shadows, glow, or extra blur.
- After editing, run `node --check public/assets/app.js`, verify every referenced ID exists, then exercise both `/` and `/admin` in a browser, including an empty chat and a claimed pending reply.
