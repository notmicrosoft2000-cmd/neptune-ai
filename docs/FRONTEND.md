# Neptune AI frontend

All browser behavior lives in `public/assets/app.js`, a strict-mode IIFE with no exports and no build step. `public/index.html` is the same page for visitors (`/`) and operators (`/admin`); mode is decided by the URL path. This document maps the client state and flows. For the server and API, read [ARCHITECTURE.md](ARCHITECTURE.md).

## Load order and global contract

`index.html` loads the scripts with `defer` in this order:

```text
public/assets/markdown.js  →  window.NeptuneMarkdown.renderInto(container, source)
public/assets/app.js       →  consumes that global at render time
```

`app.js` otherwise depends only on browser globals: `localStorage`, `fetch`, `Notification`, `AudioContext`/`webkitAudioContext`, `requestAnimationFrame`, `matchMedia`, `FileReader`, `Image`, `Blob`, and `URL.createObjectURL`. There are no npm packages, no framework, and no bundler.

Mode detection is a single constant:

```js
const IS_OPERATOR = window.location.pathname === '/admin';
```

The body class `is-operator` is set once at bootstrap. CSS uses it for operator-only controls. Operator identity and claim identity never appear in visitor-visible message surfaces.

## Constants

| Constant | Value | Purpose |
|---|---|---|
| `IS_OPERATOR` | `pathname === '/admin'` | Operator/visitor mode |
| `USER_ID_KEY`, `USERNAME_KEY` | `neptune.userId`, `neptune.username` | Visitor identity in localStorage |
| `THEME_KEY` | `neptune.theme` | `light` / `dark` / `system`; only the Settings select writes it |
| `ADMIN_KEY` | `neptune.adminKey` | Operator token in localStorage |
| `COLLAPSED_KEY` | `neptune.sidebarCollapsed` | Sidebar state, only applied above 720 px |
| `NOTIFY_SOUNDS_KEY` | `neptune.notifySounds` | `'1'` / `'0'`; all users |
| `TEXT_SIZE_KEY` | `neptune.textSize` | `normal` / `large` |
| `DENSITY_KEY` | `neptune.density` | `comfortable` / `compact` |
| `AVATAR_KEY` | `neptune.avatar` | Local profile photo as a data URL |
| `QUICK_REPLIES_KEY` | `neptune.quickReplies` | Operator replies, JSON array, max 20 of 500 characters |
| `QUEUE_FILTER_KEY` | `neptune.queueFilter` | `all` / `pending` / `unclaimed` / `mine` |
| `CLAIM_HEARTBEAT_MS` | `15000` | Claim refresh interval |
| `POLL_MS` | `2000` | Main refresh interval |
| `MODELS` | `Standard`, `Concise`, `Detailed` | Model picker labels and reveal profiles |
| `GENERATING_IMAGE` | `Preparing image…` | Pending label for operator image replies |
| `GREETINGS` | 8 lines | Random new-chat greeting; `{name}` falls back to `there` |
| `HERO_SUBTITLES` | 8 lines | Random welcome/hero subtitle, chosen once per new chat |
| `THINKING_LINES` | 5 lines | Rotating visitor thinking text when no custom message is set |
| `THINKING_PRESETS` | 4 strings | Chips above the operator thinking textarea |
| `MODEL_PROFILES` | chunk/interval settings | Standard, Concise, and Detailed reveal behavior |
| `AVATAR_PALETTE` | 6 pairs | Deterministic initials avatar colors |
| `DEFAULT_NOTICE` | Limited-infrastructure notice | Client fallback |
| `NOTICE_PRESETS` | 8 strings | Mirrors server defaults |
| `MIN_THINKING_MS` | `1200` | Minimum visible thinking time |
| `MAX_IMAGE_BYTES` | 4 MiB | Pre-upload image cap, reused by profile photos |
| `SAFE_IMAGE`, `IMAGE_TYPE` | regex | Data-URL whitelist and MIME check |
| `ICONS` | SVG path data | `copy`, `retry`, `up`, `down`, `edit`, `pin`, `archive`, `trash`, `link` |

API routes are inline string literals at their call sites, not constants.

## Cached DOM references

`els` is a flat snapshot of `document.getElementById(...)` taken at startup. A missing or renamed ID makes the corresponding value `null`, and `bindEvents()` will throw. Treat every ID in `index.html` as a hard contract; every `$('...')` reference must have exactly one matching ID.

Groups:

- **Shell:** `app-shell`, `main`, `sidebar-toggle`, `mobile-menu`, `sidebar-scrim`
- **Sidebar:** `new-chat`, `search`, `search-button`, `visitor-filter-wrap`, `visitor-filter`, `queue-filter-wrap`, `queue-filter`, `claim-next`, `conversation-groups`, `sidebar-empty`, `archive-toggle`, `operator-stats`, `stat-pending`, `stat-unclaimed`, `stat-answered-today`, `stat-avg-reply`, `settings-button`, `profile-button`, `profile-avatar`, `profile-name`, `profile-sub`
- **Topbar:** `conversation-title`, `conversation-subtitle`, `operator-badge`, `claim-chip`, `topbar-thinking`, `topbar-notice`, `topbar-claim-next`, `model-button`, `model-label`, `share-button`, `more-button`
- **Chat:** `notice-text`, `transcript-wrap`, `transcript`, `welcome`, `welcome-title`, `welcome-subtitle`, `suggestions`, `message-list`, `scroll-bottom`, `composer-error`, `claim-note`
- **Profile view:** `profile-view`, `profile-close`, `profile-view-title`, `profile-view-sub`, `profile-view-avatar`, `profile-change-photo`, `profile-remove-photo`, `profile-photo-input`, `profile-view-name`, `profile-view-session`, `profile-role-card`, `profile-view-role`, `profile-token-card`, `profile-view-token`, `profile-view-theme`, `profile-open-settings`, `profile-use-other-name`, `profile-sign-out`, `profile-clear-device`
- **Settings view:** `settings-view`, `settings-close`, `settings-theme`, `settings-text-size`, `settings-density`, `settings-view-mode`, `settings-model`, `settings-notify-sounds`, `settings-browser-notify-row`, `settings-notify-enable`, `settings-quick-replies-group`, `settings-quick-replies`, `settings-quick-replies-save`, `settings-copy-id`, `settings-operator-accounts-row`, `settings-operator-accounts`, `settings-session-action-label`, `settings-session-action`, `settings-clear-device`, `settings-note`
- **Composer:** `composer-form`, `attachments`, `composer-box`, `composer-drop`, `composer-area`, `attach-button`, `file-input`, `draft`, `send-button`, `send-icon`, `send-label`, `composer-model`, `composer-mode`
- **Landing:** `landing`, `hero-lockup`, `hero-mark`, `hero-title`, `hero-subtitle`, `composer-slot`, `suggestions-slot`
- **Gates:** `visitor-gate`, `register-form`, `username`, `register-error`, `register-button`, `admin-gate`, `admin-form`, `admin-key`, `admin-error`, `admin-button`
- **Overlays and feedback:** `modal`, `modal-panel`, `modal-title`, `modal-help`, `modal-input`, `modal-textarea`, `modal-extra`, `modal-error`, `modal-cancel`, `modal-primary`, `lightbox`, `lightbox-image`, `lightbox-close`, `toast`, `announcer`

Removed action surfaces: there is no mobile quickbar, no sidebar Theme foot button, no `#new-operator-chat`, and no topbar search/archive/settings/profile/notifications/theme controls. Search and archive stay in the sidebar; Settings and Profile stay in the sidebar foot. Theme is only changed through `#settings-theme`.

Three composer nodes are deliberately separate: `#composer-drop` owns drag/drop listeners, `#composer-box` gets the `is-dragging` class, and `#composer-area` is the form footer that moves during the landing animation. Never merge them.

## State model

`state` is a single object. It is never reset wholesale; scoped resets happen in `clearChatState()`, `selectConversation()`, `resetVisitor()`, and `forgetAdminKey()`.

| Area | Fields |
|---|---|
| Identity and prefs | `theme`, `textSize`, `density`, `userId`, `username`, `adminKey`, `adminIdentity`, `avatar`, `notifySounds`, `ready` |
| Navigation | `model`, `view` (`active`/`archived`), `search`, `visitorFilter`, `queueFilter`, `collapsedUserGroups`, `needsRestore` |
| Conversation data | `conversations`, `activeId`, `messages`, `byId`, `scrollPositions` |
| Message lifecycle | `knownIds`, `newMessageIds`, `animatedMessageIds`, `pendingIds`, `pendingVisual`, `imageGenerating`, `thinkingSince`, `timers`, `msgNodes`, `reveal`, `replaceTarget`, `awaitingMessages` |
| Thinking/reveal | `thinkingText`, `thinkingCustom`, `randomThinking`, `thinkingCycleTimer`, `responseStage`, `responseStageTimer`, `responseStageDoneTimer`, `greeting`, `elapsedTimer` |
| Composer | `sending`, `attachments`, `stickToBottom`, `lastAiGenImage` |
| Layout/UI | `emptyLayout`, `layoutToken`, `activePanel`, `menu`, `menuTimer`, `modal`, `modalCloseTimer`, `lastFocus`, `toastTimer`, `toastAction` |
| Loading guards | `loadingList`, `refreshing` |
| Notifications | `notifiedPendingIds`, `pendingBaselineReady`, `pendingPolling`, `audioCtx` |
| Claims | `activeClaim`, `activeClaimOther`, `claimBusy`, `heartbeatBusy` |
| Operator data | `quickReplies`, `stats`, `statsLoading`, `adminSettings`, `adminSettingsLoaded` |
| Events | `eventSource`, `eventSourceKey`, `eventReconnectTimer`, `eventBackoff` |

IDs are consistently normalized with `String(...)`; `state.activeId` is always a string. `adoptMessages()` rebuilds `byId` keyed by `String(id)` and filters only on `m.id !== undefined`.

### localStorage

Helpers wrap `getItem`/`setItem`/`removeItem` in `try/catch` and silently no-op when storage is unavailable. Storage writes are best effort; a failed photo save shows a toast instead of crashing.

| Key | Written by | Effect |
|---|---|---|
| `neptune.userId`, `neptune.username` | `register()` | Visitor stays identified on this device |
| `neptune.adminKey` | `setAdminSession()` | Operator token restored on this device |
| `neptune.theme` | Settings theme select only | Applied before first paint |
| `neptune.sidebarCollapsed` | `setCollapsed()` | Only honored above 720 px |
| `neptune.notifySounds` | Settings sounds checkbox | Sound preference for all users |
| `neptune.textSize` | Settings text-size select | `normal` or `large` text scale |
| `neptune.density` | Settings spacing select | `comfortable` or `compact` spacing |
| `neptune.avatar` | Profile photo change/remove | Cropped 128×128 JPEG data URL; initials are used when absent |
| `neptune.quickReplies` | Settings quick replies / save-draft modal | Operator-only JSON array, max 20 replies of 500 characters |
| `neptune.queueFilter` | Queue filter select | Operator-only queue view |

Draft keys matching `/^neptune\..*[Dd]raft/` are removed by the visitor clear-device flow. `state.lastAiGenImage` is memory-only and is never written to localStorage.

There are no cookies. Clearing site data or switching browsers means registering again.

## Bootstrap sequence

1. Bind listeners and intervals in `bindEvents()`.
2. Set `body.is-operator` from `IS_OPERATOR`.
3. Apply theme, text size, spacing, collapsed sidebar, and model presentation.
4. Choose a random greeting once; render suggestion chips.
5. Install the hero fallback `useHeroMark()`.
6. Branch on mode:
   - Operator: show `admin-gate`, hide visitor gate and app shell. If a token is stored, `resolveAdminSession()` validates it via `GET /api/admin/identity`.
   - Visitor: if `userId` stored, `startChat()` immediately; otherwise keep the app shell hidden and focus the name field.
7. `startChat()` sets `ready = true`, chooses a greeting, applies display/model presentation, refreshes local avatars, renders Profile/Settings, sizes the composer, then loads conversations, the public notice, and operator stats.

`openSharedConversation()` reads `?c=` after fresh registration/login. `restoreInitialConversation()` returns early when `?c` is present.

## API wrapper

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

- `loadConversations()` fetches `/api/admin/conversations` or `/api/conversations?userId=…`, renders the sidebar, updates the header, and once tries `restoreInitialConversation()`.
- `renderSidebar()` shows operator stats/visitor filter/queue filter only for operators. The queue filter uses `conv.pending` and `claim.identityId`: `pending` and `unclaimed` keep only pending conversations, `mine` keeps claims matching the current identity, and `all` shows everything. Filtered pending lists sort oldest-updated first; other views sort newest-first.
- `renderUserGroups()` groups operator conversations by visitor name and supports collapsing.
- `conversationRow()` now has an actions menu in both modes. `conversationMenu()` includes Rename, Pin/Unpin, Archive/Restore, Copy link, Export transcript, and Delete; operator rows also include ban/notice/claim controls through `operatorMenuItems()`.
- `selectConversation()` saves scroll position, clears per-conversation collections, loads messages, and triggers a claim in operator mode.
- `refreshMessages()` polls for changes, calls `handleAnswer()` for newly answered assistant messages, and re-renders.
- `sortMessages()` copies before sorting ascending by `timeValue(createdAt)`; it relies on stable `Array.sort` to keep server order for equal timestamps.
- `renderMessages()` rebuilds every message node, maintains `msgNodes`, applies markdown via `window.NeptuneMarkdown.renderInto`, starts/stops the elapsed timer, and applies left/right alignment through CSS.

### Message alignment and avatars

- Assistant messages render on the left with the Neptune mark in a circular left rail. The stack sits to its right.
- User messages render on the right with the user avatar in a circular right rail. The stack sits to its left and right-aligns.
- Notices span the transcript with no avatar and no bubble centering.
- The grid uses `28px minmax(0, 1fr)` on desktop and `24px minmax(0, 1fr)` on phones, with `min-width: 0` and `overflow-wrap: anywhere` to prevent horizontal overflow.
- Initials avatars use the first uppercase letter and a deterministic color from `AVATAR_PALETTE`. Operators viewing visitor messages use `message.username` or the conversation username. Visitors only ever see their own initials/photo and the Neptune mark.
- The AI avatar is always `assets/neptune-mark.png`; profile photos never replace it.

### Answer reveal and pending states

`handleAnswer()` only reacts to assistant messages that are no longer pending, have text, and were previously pending in the current view. It waits at least `MIN_THINKING_MS` (1200 ms), then runs a model-specific reveal unless reduced motion is requested. While an answer is revealing, Send stays disabled with the label `Receiving`; visitors have no pause, stop, or cancel action.

Reveal profiles:

- **Standard:** roughly `length / 70` characters per step and a 22 ms base interval with ±30% jitter.
- **Concise:** roughly `length / 34` characters per step and a 10 ms base interval, so the total reveal is shorter.
- **Detailed:** roughly `length / 110` characters per step, a 40 ms base interval, and an extra 40–110 ms pause every 6–10 steps.

`applyModelPresentation()` adds `model-standard`, `model-concise`, or `model-detailed` to the body and `data-model` to `#transcript`. Pending indicators follow the model: Standard uses three pulsing dots, Concise uses one blinking caret, Detailed uses slower staggered dots. Each animation step is at or below 360 ms. Reduced motion renders the full text immediately and disables the indicators.

Operator image replies pass through a 600–1800 ms `imageGenerating` phase before the image appears; reduced motion skips that wait. While any pending/generating bubble is visible, `.thinking__elapsed` shows seconds since the placeholder `createdAt`. One interval updates it each second; answer completion, conversation switch, and panel changes stop it.

### Thinking text and presets

- `state.thinkingCustom` is derived from the raw server `thinkingText`; custom text is shown exactly.
- Without custom text, `startThinkingCycle()` picks a random line every 2400–3200 ms and updates both the pending bubble and `#composer-mode` through `syncResponseStageUi()`. It stops as soon as no pending reply exists.
- The operator topbar **Thinking** button opens the existing `setThinkingMessage()` flow. The modal uses a textarea with four preset chips above it, keeps the 140-character limit, and resets when submitted empty.
- The operator topbar **Notice** button opens the existing `noticeModal()` flow. Notices remain server-side messages rendered as full-width rows.

### New-chat greeting

`chooseGreeting()` picks one of eight name-aware greeting lines and one of eight subtitle lines. `state.username` falls back to `there`. The choice is applied to both the welcome block and the landing hero by `applyGreetingText()`, which returns early while a conversation is active so the text does not change mid-chat. A new visitor chat calls `clearChatState()` and chooses a fresh pair.

### Images and watermark

- Chat image CSS is `width: auto; height: auto; max-width: min(100%, 420px); max-height: 420px; object-fit: contain` with a thin border and small radius. Clicking opens the lightbox; alt text remains `Attached image`.
- Composer previews stay compact at 62×48 px (76×64 px on coarse pointers).
- Operator attachments are watermarked in `watermarkImage()`: the source image is drawn to a canvas, then `assets/neptune-mark.png` is tinted twice and drawn at bottom-right as a 1 px dark offset followed by the white mark. Logo size is 15% of the smaller image dimension, clamped to 28–96 px, with proportionally small padding. There is no box, text, shadow, glow, or gradient. PNG output is rechecked against `MAX_IMAGE_BYTES`; a failed logo load or oversized result rejects with `Could not prepare that image.`
- The last operator-sent image is stored only in `state.lastAiGenImage`. **More → Reuse last AI Gen image** adds one attachment with `aiGen: true`; nothing base64 is persisted.

## Composer

`sendMessage()` ensures a conversation exists for visitors, validates text/images, and posts to the visitor or operator endpoint, then clears the composer. Operator replies go through `sendOperator()` and can answer a pending question, replace an existing answer, or send a proactive message via `/api/admin/send`. On a 409 with a claim, the client adopts the claim and updates the UI instead of showing an error toast.

An operator with no active conversation cannot create one: the sidebar New chat button is hidden and both the button handler and `sendMessage()` toast exactly `Open a visitor chat first.`

### One pending reply per conversation (visitors)

`visitorHasPendingReply()` checks the active conversation's `state.messages` for an assistant message with `pending === true`, mirroring the server's guard. While true, Send is disabled with label `Waiting`; submit, Enter, and click all early-return with the same inline `#composer-error` message and no API call. The visitor can keep typing and attaching. Switching chats restores Send when that chat has no pending reply. While an answer is revealing, Send stays disabled with label `Receiving` and submissions show a wait toast. Custom thinking text is untouched.

Attachments are read as data URLs with `readImage()`, capped at 4 MiB, and filtered by `IMAGE_TYPE`; `safeImage()` re-checks the data-URL whitelist at render time and in the lightbox.

## Operator controls

- **Topbar:** compact Thinking, Notice, and Claim next buttons appear only for operators; the sidebar also keeps Claim next. The rest of the topbar is title/subtitle, model, share, and more. No duplicate theme/search/settings/profile/notifications buttons remain.
- **Sidebar stats:** `renderStats()` fills Pending, Unclaimed, Answered today, and Avg reply from `GET /api/admin/stats`. Average seconds render as `18s`, or `—` when unavailable. Stats load on operator ready, after replies/sends, and alongside each pending poll.
- **Queue filter:** compact operator-only select with All / Pending / Unclaimed / Mine. It reads `pending` and `claim` from `/api/admin/conversations`, compares `claim.identityId` with the current identity, and persists the choice to `neptune.queueFilter`. There is no second sort control.
- **Quick replies:** operator-only Settings textarea, one reply per line, max 20 replies of 500 characters. **More** lists saved replies; clicking inserts at the draft cursor and focuses the composer. **Save current draft as quick reply…** appears when the draft is non-empty. With no saved replies, the menu opens Settings.
- **Export transcript:** available from the conversation menu in both modes. `transcriptMarkdown()` skips pending placeholders, writes notices as blockquotes, images as `[image]`, and downloads `neptune-<slug>.md` through a Blob/object URL that is revoked after the click.
- **More menu:** rare or destructive actions only: copy link/ID, rename, export, replace/release/takeover claim, bans, banned names, notice settings, operator accounts, and quick-reply management. Thinking and Notice live in the topbar.

## Profile and Settings

- **Profile view:** avatar, name, session text, theme label, and session actions for both roles. Operators also see role/token status on this device. Profile photo changes use the same `MAX_IMAGE_BYTES` and `IMAGE_TYPE` checks, crop to a 128×128 JPEG, write `neptune.avatar`, update the sidebar avatar, and show quota/validation failures as toasts. Remove photo returns to initials.
- **Settings view:** the single panel for theme, text size, spacing, conversation view, model, notification sounds, browser notifications (operators), quick replies (operators), and session actions. The limited-infrastructure notice remains visible in `#notice` and is mirrored in `#settings-note`.
- **Clear this device:** uses the existing modal confirmation. Visitors lose `neptune.avatar`, `neptune.textSize`, `neptune.density`, `neptune.theme`, `neptune.notifySounds`, `neptune.sidebarCollapsed`, `neptune.queueFilter`, `neptune.userId`, `neptune.username`, and draft keys, then reload to the gate. Operators keep `neptune.adminKey` and `neptune.quickReplies` and lose only display preferences.
- **Panels:** `setPanel()` hides transcript/composer/landing while a panel is open and restores chat layout on close. It stops the elapsed timer while a panel is open.

## Polling and live events

Every 2 seconds, if `ready`:

- `refreshMessages()` when a conversation is active (every tick).
- `loadConversations()` every third tick (~6 s).
- `pollPending()` every tick in operator mode, which also refreshes stats.

Re-entrancy is guarded by `refreshing`, `loadingList`, `pendingPolling`, and `statsLoading`. Window `focus` and `visibilitychange` trigger immediate refreshes. A separate 15-second interval sends claim heartbeats.

`connectEventStream()` opens one `EventSource` after auth. Visitors use `/api/events?userId=<encoded>`; operators use `/api/admin/events?key=<encoded adminKey>` because `EventSource` cannot set headers. `message` and `answer` events refresh messages and the list; an active visitor answer also sets the `arriving` stage. `conversation` events refresh only the list. Operator `claim` events patch claim state and refresh claim views. Streams reconnect with backoff (1 s doubling to 10 s), skip duplicates by URL and `readyState`, and close on sign-out/reset/`pagehide`.

## Reply claims (operator only)

1. `loadMessages(true)` calls `claimPending(id)` after the initial transcript renders.
2. `claimPending()` posts `{messageId}` for the first pending assistant message. A 409 means another operator holds it; the client adopts that claim and updates the UI.
3. `updateClaimUI()` shows `#claim-chip` and `#claim-note`; `claimLabel()` returns `You’re replying` or `<name> is replying`. The sidebar row gets a `conv-claim` chip with `is-mine` when owned by the current identity.
4. `activeClaimOther` disables Send with the label `Waiting` and aria-label `Waiting for the other operator to finish`. A hard guard in `sendMessage()` blocks sending too.
5. `heartbeatClaim()` refreshes the claim every 15 seconds while it is still the active conversation.
6. Claims are released on conversation switch, leaving an empty chat, replace, successful reply, sign-out, `pagehide` (with `keepalive`), and via More → Release reply claim… MAIN can release anyone's claim; others only their own.
7. `syncClaimFromList()` reconciles claim data coming from `/api/admin/conversations` after each list load.
8. MAIN-only override: when another identity holds the active claim, More → Take over reply… force-releases that claim, then claims it as MAIN. The other operator sees MAIN's claim and is blocked by the normal polling path.
9. `#claim-next` and `#topbar-claim-next` both call `POST /api/admin/claims/next`, select the returned conversation, and adopt the returned claim directly. A 404 shows `No pending replies right now.`

Do not remove the 409 handling or the release list: the server enforces the claim independently, so a stale client would otherwise get rejected replies.

## Notifications

- Notification sounds are available to everyone in Settings and use an offline WebAudio blip (640 → 880 Hz, ~0.18 s). No audio files.
- Browser notifications are operator-only and enabled from the Settings row. `Notification.requestPermission()` is called from the button click. There is no `window.confirm` or `prompt`.
- The first successful `/api/admin/pending` response records every pending id in `notifiedPendingIds` and does not alert.
- Later polls alert only for assistant messages that are still pending, have a new id, and were not authored by the current operator. The id is marked before the alert to avoid duplicates.
- Alerts use a toast (`New from <name>: <preview>`) with an Open action that selects the conversation, plus a Web Notification with `tag: messageId` and the Neptune mark as icon. Web Notification failures are swallowed so the toast still works.
- `resetNotificationState()` runs at sign-in/sign-out so a new operator does not inherit suppressed ids.

## Menus, modals, toasts

- `openMenu`/`closeMenu` manage `state.menu` and `menuTimer`; removal is animated for 180 ms, or immediate under reduced motion. Escape and outside pointerdown close menus; focus moves to the first item.
- `openModal`/`closeModal` manage `state.modal` and a modal session token. Async content loaders check that the session still matches before rendering. `submitModal()` keeps the modal open when the handler returns `false`, and re-enables the button in `finally`. Close animation is 220 ms (0 ms under reduced motion).
- Thinking modal chips are moved before the textarea in the DOM while that modal is open, so visual and tab order both put the presets above the textarea. Other modals put `#modal-extra` back after the textarea.
- `showToast()` replaces toast children, optionally stores an action runner in `state.toastAction`, and auto-hides after 2200 ms. The global click handler dispatches the stored action.

## Empty-chat landing

`emptyLayoutWanted()` is true when there are no messages and no load in flight. `setEmptyLayout()` runs on every render and once at bootstrap:

- **Empty:** moves `#suggestions` into `#suggestions-slot` and `#composer-area` into `#composer-slot`; toggles `body.is-empty-chat`.
- **Non-empty:** returns the nodes to `#welcome` and `main`, preserving the normal docked composer.
- **FLIP:** captures the composer rect before and after the move, applies an inverse translate and reduced opacity, then clears inline styles on the next frames. `state.layoutToken` invalidates stale animations. FLIP is skipped for the initial render, reduced motion, and hidden shell.
- Nodes are moved, never cloned, so focus, listeners, and form state survive the transition.
- `useHeroMark()` falls back from `neptune-lockup.png` to `neptune-mark.png` if the lockup fails to load.
- Suggestions are generated once by `renderSuggestions()`; clicking one fills the draft, resizes it, and focuses the composer.

## Theming and motion

`applyTheme()` sets `data-theme` on `<html>` and updates the `theme-color` meta tag (`#171717` dark, `#FAFAF9` light). It also serves as the `prefers-color-scheme` listener. The only theme control is `#settings-theme`; Profile shows a read-only label.

`reducedMotion()` checks `prefers-reduced-motion: reduce` and disables the FLIP, typewriter reveal, image-generating delay, thinking-text animation, modal close delay, and menu exit animation. CSS independently zeroes transitions and animations under the same query.

Visual rules: neutral palette, thin borders, flat surfaces, no gradients, no box-shadow, no text-shadow, no drop-shadow, no glow, no blobs. `backdrop-filter: blur(6px)` appears only on `.menu` and `.modal-panel`. Image contrast/inversion filters are used only to keep the existing lockup legible in dark themes. No new runtime dependencies are allowed.

## Validation

Run these from the repository root. The checks are read-only; they do not start the real server or touch `data/`.

```sh
node --check public/assets/app.js
node --check server.js
python3 - <<'PY'
import re, pathlib
html = pathlib.Path('public/index.html').read_text()
js = pathlib.Path('public/assets/app.js').read_text()
ids = re.findall(r'\bid="([^"]+)"', html)
refs = re.findall(r"\$\('([^']+)'\)", js)
dup = sorted(x for x in set(ids) if ids.count(x) > 1)
missing = sorted(set(refs) - set(ids))
print(f'html_ids={len(ids)} html_unique={len(set(ids))}')
print(f'js_refs={len(refs)} js_unique={len(set(refs))}')
print(f'duplicate_ids={dup}')
print(f'missing_refs={missing}')
PY
grep -nEi 'gradient|box-shadow|text-shadow|drop-shadow|glow|blob' public/assets/styles.css
grep -n 'backdrop-filter' public/assets/styles.css
```

Expected results: both syntax checks exit `0`; `duplicate_ids` and `missing_refs` are empty; the forbidden-effects grep finds nothing and exits `1`; the backdrop-filter grep only reports `.menu` and `.modal-panel` declarations. Browser checks should be run against a copy of `server.js` and `public` in a temporary directory with a unique port and a temporary `ADMIN_KEY`, never the real `data/store.json`. Check 1280 px and 390 px for assistant-left/user-right geometry, no horizontal overflow, operator-only topbar actions, hidden operator New chat, stats, quick-reply insertion, export menu, image size, and elapsed timer.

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
11. Preserve `MIN_THINKING_MS` and the pending/reveal pipeline; do not add a visitor stop, pause, or cancel control.
12. Preserve notification baseline semantics; do not replace them with a timestamp check.
13. Preserve modal session guards and menu lifecycle timing.
14. Keep image validation, the lightbox whitelist, and the watermark failure message intact.
15. Keep scroll thresholds distinct: 120 px for `stickToBottom`, 240 px for the scroll-to-bottom button.
16. Keep validation limits aligned with the server and client contracts: thinking ≤140, notice ≤500, public notice ≤300, ≤24 presets of ≤500, quick replies ≤20 of ≤500, name ≤40.
17. UI strings are exact where tests may depend on them: `Open a visitor chat first.`, `Could not prepare that image.`, `You’re replying` (curly apostrophe), `Neptune AI / <model>`, and share links `origin + (/admin|/) + '?c=' + id`.
18. Keep the visitor single-pending-reply guard: Waiting + disabled Send (and Receiving while an answer reveals), an inline error with no API call on submit, and refresh through `renderMessages()`. Never add a visitor cancel, pause, or stop action for pending questions or reveals.
19. Polling is the fallback, not the only update path. Keep `connectEventStream()` working for both roles and keep visitor streams free of claim identity data.
20. `syncResponseStageFromState()` must still call `updateComposerMode()` in operator mode; visitor stages must remain Neptune-branded and respect custom `thinkingText`.
21. Keep assistant-left/user-right alignment at desktop, tablet, and phone widths with no horizontal overflow.
22. Keep `state.lastAiGenImage` in memory only; never persist base64 image data to localStorage.
23. Keep the limited-infrastructure notice visible in `#notice` for both roles.

## DOM reference

`index.html` is one shell plus overlays:

```text
#app-shell
├── #sidebar                         brand, collapse, new chat, search, filters,
│   ├── #claim-next                  operator-only claim next pending
│   ├── #operator-stats              operator-only stats
│   ├── #conversation-groups         JS-generated groups/rows
│   └── #settings-button #profile-button
├── #sidebar-scrim                   mobile drawer overlay
└── #main
    ├── header.topbar                title/subtitle, operator badge, claim chip,
    │                                operator Thinking/Notice/Claim next,
    │                                model, share, more
    ├── #notice / #notice-text       limited-infrastructure notice, always visible
    ├── #profile-view                profile panel (hidden by default)
    ├── #settings-view               single settings panel (hidden by default)
    ├── #transcript-wrap             transcript, welcome, suggestions, message list, scroll button
    ├── #composer-area               composer error, claim note, form, attachments
    └── #landing                     hero logo/title/subtitle, composer slot, suggestions slot

#toast  #announcer  #visitor-gate  #admin-gate  #modal  #lightbox
```

Static elements hidden by default include: `#visitor-filter-wrap`, `#queue-filter-wrap`, `#claim-next`, `#operator-stats`, `#sidebar-empty`, `#sidebar-scrim`, `#operator-badge`, `#claim-chip`, `#topbar-thinking`, `#topbar-notice`, `#topbar-claim-next`, `#settings-browser-notify-row`, `#settings-quick-replies-group`, `#settings-operator-accounts-row`, `#profile-role-card`, `#profile-token-card`, `#profile-sign-out`, `#profile-view`, `#settings-view`, `#scroll-bottom`, `#composer-error`, `#claim-note`, `#attachments`, `#file-input`, `#hero-mark`, `#hero-title`, `#hero-subtitle`, `#toast`, `#register-error`, `#admin-gate`, `#admin-error`, `#modal`, `#modal-input`, `#modal-textarea`, `#modal-error`, `#lightbox`.

`[hidden] { display: none !important; }` is load-bearing for overlays. Never remove it.

### Body state classes

| Class | Set by | Effect |
|---|---|---|
| `is-operator` | bootstrap, pathname | Shows operator controls/notes; operator identity stays off visitor-visible surfaces |
| `is-collapsed` | `setCollapsed()` | Desktop sidebar collapse; swaps lockup for mark |
| `is-drawer-open` | drawer handlers | Mobile sidebar drawer |
| `is-empty-chat` | `setEmptyLayout()` / `setPanel()` | Shows landing when chat is empty and no panel is open |
| `is-panel-open` | `setPanel()` | Hides transcript/composer/landing while profile or settings panel is open |
| `model-standard`, `model-concise`, `model-detailed` | `applyModelPresentation()` | Selects pending-indicator behavior |
