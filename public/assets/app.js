(() => {
  'use strict';

  const IS_OPERATOR = window.location.pathname === '/admin';
  const USER_ID_KEY = 'neptune.userId';
  const USERNAME_KEY = 'neptune.username';
  const THEME_KEY = 'neptune.theme';
  const ADMIN_KEY = 'neptune.adminKey';
  const COLLAPSED_KEY = 'neptune.sidebarCollapsed';
  const NOTIFY_SOUNDS_KEY = 'neptune.notifySounds';
  const TEXT_SIZE_KEY = 'neptune.textSize';
  const DENSITY_KEY = 'neptune.density';
  const CLAIM_HEARTBEAT_MS = 15000;
  const MODELS = ['Standard', 'Concise', 'Detailed'];
  const DEFAULT_THINKING = 'Neptune AI is thinking.';
  const DEFAULT_NOTICE = 'Neptune AI runs on limited infrastructure. Replies can take a while.';
  // Same eight defaults the server ships; used when the server has none saved.
  const NOTICE_PRESETS = [
    'At this point, Neptune AI can begin to lose context of the chat.',
    'Token limit reached.',
    'Neptune AI is reconnecting to its knowledge base.',
    'That request is outside the current scope.',
    'I need a moment to check that.',
    'The connection dropped. Please send that again.',
    'Longer answers may arrive in parts.',
    'Neptune AI has paused this chat to conserve resources.'
  ];
  const MIN_THINKING_MS = 1200;
  const POLL_MS = 2000;
  const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
  const SAFE_IMAGE = /^data:image\/(?:png|jpeg|jpg|gif|webp|avif|bmp);base64,[a-z0-9+/=\s]+$/i;
  const IMAGE_TYPE = /^image\/(?:png|jpeg|jpg|gif|webp|avif|bmp)$/i;
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const ICONS = {
    copy: 'M9 9h10v10H9zM5 15H4V5h10v1',
    retry: 'M20 12a8 8 0 11-2.3-5.7M20 4v5h-5',
    up: 'M7 11l5-7 5 7v8H7z',
    down: 'M17 13l-5 7-5-7v-8h10z',
    edit: 'M4 20h4L19 9l-4-4L4 16z',
    pin: 'M9 4h6l-1 5 3 3H7l3-3zM12 12v8',
    archive: 'M4 7h16v4H4zM6 11v9h12v-9M10 15h4',
    trash: 'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13',
    link: 'M10 13a4 4 0 005.7 0l2-2a4 4 0 10-5.7-5.7l-1 1M14 11a4 4 0 00-5.7 0l-2 2a4 4 0 105.7 5.7l1-1'
  };

  const $ = (id) => document.getElementById(id);
  const els = {
    appShell: $('app-shell'), main: $('main'), sidebar: $('sidebar'), sidebarToggle: $('sidebar-toggle'),
    newChat: $('new-chat'), search: $('search'), searchButton: $('search-button'),
    visitorFilterWrap: $('visitor-filter-wrap'), visitorFilter: $('visitor-filter'),
    newOperatorChat: $('new-operator-chat'), claimNext: $('claim-next'), groups: $('conversation-groups'),
    sidebarEmpty: $('sidebar-empty'), archiveToggle: $('archive-toggle'),
    themeButton: $('theme-button'), settingsButton: $('settings-button'),
    profileButton: $('profile-button'), profileAvatar: $('profile-avatar'),
    profileName: $('profile-name'), profileSub: $('profile-sub'), scrim: $('sidebar-scrim'),
    mobileMenu: $('mobile-menu'), title: $('conversation-title'), subtitle: $('conversation-subtitle'),
    operatorBadge: $('operator-badge'), modelButton: $('model-button'), modelLabel: $('model-label'),
    shareButton: $('share-button'), moreButton: $('more-button'), claimChip: $('claim-chip'), notice: $('notice'), noticeText: $('notice-text'),
    quickbar: $('quickbar'), quickSearch: $('quick-search'), quickArchive: $('quick-archive'),
    quickClaimNext: $('quick-claim-next'), quickNotifications: $('quick-notifications'),
    quickTheme: $('quick-theme'), quickSettings: $('quick-settings'), quickProfile: $('quick-profile'),
    topbarSearch: $('topbar-search'), topbarArchive: $('topbar-archive'), topbarArchiveLabel: $('topbar-archive-label'),
    topbarClaimNext: $('topbar-claim-next'), topbarNotifications: $('topbar-notifications'),
    topbarTheme: $('topbar-theme'), topbarSettings: $('topbar-settings'), topbarProfile: $('topbar-profile'),
    profileView: $('profile-view'), profileClose: $('profile-close'), profileViewTitle: $('profile-view-title'),
    profileViewSub: $('profile-view-sub'), profileViewName: $('profile-view-name'), profileViewSession: $('profile-view-session'),
    profileRoleCard: $('profile-role-card'), profileViewRole: $('profile-view-role'),
    profileTokenCard: $('profile-token-card'), profileViewToken: $('profile-view-token'),
    profileViewTheme: $('profile-view-theme'), profileOpenSettings: $('profile-open-settings'),
    profileUseOtherName: $('profile-use-other-name'), profileSignOut: $('profile-sign-out'),
    settingsView: $('settings-view'), settingsClose: $('settings-close'), settingsTheme: $('settings-theme'),
    settingsTextSize: $('settings-text-size'), settingsDensity: $('settings-density'),
    settingsViewMode: $('settings-view-mode'), settingsModel: $('settings-model'),
    settingsOperatorGroup: $('settings-operator-group'), settingsNotifySounds: $('settings-notify-sounds'),
    settingsNotifyEnable: $('settings-notify-enable'), settingsCopyId: $('settings-copy-id'),
    settingsOperatorAccountsRow: $('settings-operator-accounts-row'), settingsOperatorAccounts: $('settings-operator-accounts'),
    settingsSessionActionLabel: $('settings-session-action-label'), settingsSessionAction: $('settings-session-action'),
    settingsNote: $('settings-note'),
    transcriptWrap: $('transcript-wrap'),
    transcript: $('transcript'), welcome: $('welcome'), welcomeTitle: $('welcome-title'),
    welcomeSubtitle: $('welcome-subtitle'), suggestions: $('suggestions'), messageList: $('message-list'),
    scrollBottom: $('scroll-bottom'), composerError: $('composer-error'), claimNote: $('claim-note'), pausedBar: $('paused-bar'),
    pausedResume: $('paused-resume'), composerForm: $('composer-form'), attachments: $('attachments'),
    composerBox: $('composer-box'), composerDrop: $('composer-drop'), composerArea: $('composer-area'),
    landing: $('landing'), heroLockup: $('hero-lockup'), heroMark: $('hero-mark'),
    composerSlot: $('composer-slot'), suggestionsSlot: $('suggestions-slot'),
    attachButton: $('attach-button'), fileInput: $('file-input'),
    draft: $('draft'), sendButton: $('send-button'), sendIcon: $('send-icon'), sendLabel: $('send-label'),
    composerModel: $('composer-model'), composerMode: $('composer-mode'), toast: $('toast'), announcer: $('announcer'),
    visitorGate: $('visitor-gate'), registerForm: $('register-form'), username: $('username'),
    registerError: $('register-error'), registerButton: $('register-button'),
    adminGate: $('admin-gate'), adminForm: $('admin-form'), adminKey: $('admin-key'),
    adminError: $('admin-error'), adminButton: $('admin-button'),
    modal: $('modal'), modalTitle: $('modal-title'), modalHelp: $('modal-help'),
    modalInput: $('modal-input'), modalTextarea: $('modal-textarea'), modalExtra: $('modal-extra'),
    modalError: $('modal-error'), modalCancel: $('modal-cancel'), modalPrimary: $('modal-primary'),
    lightbox: $('lightbox'), lightboxImage: $('lightbox-image'), lightboxClose: $('lightbox-close')
  };

  const state = {
    theme: storageGet(THEME_KEY) || 'system',
    textSize: storageGet(TEXT_SIZE_KEY) === 'large' ? 'large' : 'normal',
    density: storageGet(DENSITY_KEY) === 'compact' ? 'compact' : 'comfortable',
    userId: storageGet(USER_ID_KEY),
    username: storageGet(USERNAME_KEY) || '',
    adminKey: storageGet(ADMIN_KEY) || '',
    adminIdentity: null,
    visitorFilter: 'all',
    collapsedUserGroups: new Set(),
    modalCloseTimer: null,
    newMessageIds: new Set(),
    animatedMessageIds: new Set(),
    model: 'Standard',
    thinkingText: DEFAULT_THINKING,
    conversations: [],
    activeId: null,
    needsRestore: true,
    messages: [],
    byId: new Map(),
    knownIds: new Set(),
    pendingIds: new Set(),
    pendingVisual: new Set(),
    thinkingSince: new Map(),
    timers: new Map(),
    msgNodes: new Map(),
    reveal: null,
    sending: false,
    attachments: [],
    stickToBottom: true,
    scrollPositions: new Map(),
    search: '',
    view: 'active',
    replaceTarget: null,
    loadingList: false,
    refreshing: false,
    ready: false,
    toastTimer: null,
    toastAction: null,
    menu: null,
    menuTimer: null,
    emptyLayout: null,
    layoutToken: 0,
    activePanel: null,
    awaitingMessages: false,
    lastFocus: null,
    modal: null,
    adminSettings: { noticeText: DEFAULT_NOTICE, noticePresets: NOTICE_PRESETS.slice() },
    adminSettingsLoaded: false,
    notifiedPendingIds: new Set(),
    pendingBaselineReady: false,
    pendingPolling: false,
    notifySounds: storageGet(NOTIFY_SOUNDS_KEY) === '1',
    audioCtx: null,
    activeClaim: null,
    activeClaimOther: false,
    claimBusy: false,
    heartbeatBusy: false,
    eventSource: null,
    eventSourceKey: '',
    eventReconnectTimer: null,
    eventBackoff: 1000,
    responseStage: null,
    responseStageTimer: null,
    responseStageDoneTimer: null
  };

  /* ---------- utilities ---------- */

  function storageGet(key) { try { return localStorage.getItem(key); } catch (_) { return null; } }
  function storageSet(key, value) { try { localStorage.setItem(key, value); } catch (_) { /* storage unavailable */ } }
  function storageRemove(key) { try { localStorage.removeItem(key); } catch (_) { /* storage unavailable */ } }

  function el(tag, className, text) {
    const n = document.createElement(tag);
    if (className) n.className = className;
    if (text !== undefined && text !== null) n.textContent = String(text);
    return n;
  }

  function icon(name) {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', ICONS[name] || ICONS.link);
    svg.appendChild(path);
    return svg;
  }

  function safeImage(src) { return typeof src === 'string' && SAFE_IMAGE.test(src); }
  function textOf(message) { return message && message.text != null ? String(message.text) : ''; }

  function markNewMessage(message) {
    if (message && message.id !== undefined) state.newMessageIds.add(String(message.id));
  }

  function timeValue(value) {
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }

  function formatTime(value) {
    const stamp = timeValue(value);
    if (!stamp) return '';
    return new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(stamp));
  }

  function formatRelative(value) {
    const stamp = timeValue(value);
    if (!stamp) return '';
    const minutes = Math.max(0, Math.floor((Date.now() - stamp) / 60000));
    if (minutes < 1) return 'now';
    if (minutes < 60) return minutes + ' min ago';
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return hours + ' hr ago';
    const days = Math.floor(hours / 24);
    if (days < 7) return days + ' days ago';
    return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(new Date(stamp));
  }

  function dayStart(date) { return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime(); }

  function groupFor(value) {
    const stamp = timeValue(value);
    if (!stamp) return 'Older';
    const today = dayStart(new Date());
    const date = dayStart(new Date(stamp));
    const days = Math.round((today - date) / 86400000);
    if (days <= 0) return 'Today';
    if (days === 1) return 'Yesterday';
    if (days <= 7) return 'Previous 7 Days';
    return 'Older';
  }

  function identityName() {
    return state.adminIdentity && String(state.adminIdentity.name || '').trim()
      ? String(state.adminIdentity.name).trim()
      : 'Operator';
  }

  function visitorName(conv) {
    return conv && String(conv.username || '').trim() ? String(conv.username).trim() : 'Visitor';
  }

  function roleLabel(role) {
    return String(role || '').toLowerCase() === 'main' ? 'MAIN' : 'Operator';
  }

  async function api(path, options) {
    const opts = Object.assign({}, options);
    const headers = Object.assign({}, opts.headers || {});
    if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
    if (IS_OPERATOR && state.adminKey) headers['x-admin-key'] = state.adminKey;
    opts.headers = headers;
    let response;
    try { response = await fetch(path, opts); }
    catch (_) { throw new Error('Could not reach the server.'); }
    let data = null;
    try { data = await response.json(); } catch (_) { /* handled below */ }
    if (!response.ok) {
      const message = data && typeof data.error === 'string' ? data.error : 'The server returned ' + response.status + '.';
      const error = new Error(message);
      error.status = response.status;
      if (data && data.claim) error.claim = data.claim;
      if (response.status === 403 && !IS_OPERATOR && path !== '/api/register') bannedSession(message);
      throw error;
    }
    return data || {};
  }

  function hideToast() {
    els.toast.hidden = true;
    state.toastAction = null;
    if (state.toastTimer) { clearTimeout(state.toastTimer); state.toastTimer = null; }
  }

  function showToast(text, options) {
    const config = typeof options === 'string'
      ? { actionLabel: options, action: null }
      : (options || {});
    els.toast.replaceChildren(el('span', 'toast__text', text));
    els.toast.classList.toggle('is-actionable', !!config.action);
    state.toastAction = null;
    if (config.action) {
      const action = el('button', 'toast__action', config.actionLabel || 'Open');
      action.type = 'button';
      const run = (event) => {
        if (event) event.stopPropagation();
        const callback = config.action;
        hideToast();
        if (callback) callback();
      };
      action.addEventListener('click', run);
      els.toast.appendChild(action);
      state.toastAction = run;
    }
    els.toast.hidden = false;
    if (state.toastTimer) clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(hideToast, 2200);
  }

  function announce(text) { els.announcer.textContent = text; }

  function setThinkingText(value, animate) {
    const next = typeof value === 'string' && value.trim() ? value : DEFAULT_THINKING;
    if (next === state.thinkingText) return;
    state.thinkingText = next;
    if (!IS_OPERATOR) {
      if (state.responseStage === 'thinking' || state.responseStage === 'received') syncResponseStageUi();
      else updateComposerMode();
    }
    const nodes = Array.from(document.querySelectorAll('.thinking__text'));
    const shouldShowThinkingText = IS_OPERATOR || state.responseStage === 'received' || state.responseStage === 'thinking';
    if (!nodes.length || !animate || reducedMotion()) {
      nodes.forEach((node) => { if (shouldShowThinkingText) node.textContent = next; });
      return;
    }
    nodes.forEach((node) => {
      node.classList.add('is-changing');
      setTimeout(() => {
        if (!node.isConnected) return;
        if (state.thinkingText === next && (IS_OPERATOR || state.responseStage === 'received' || state.responseStage === 'thinking')) node.textContent = next;
        node.classList.remove('is-changing');
      }, 180);
    });
  }

  function readThinkingFrom(data, animate) {
    if (data && Object.prototype.hasOwnProperty.call(data, 'thinkingText')) {
      setThinkingText(data.thinkingText, animate);
    }
  }

  function setError(target, text) {
    target.textContent = text || '';
    target.hidden = !text;
  }

  /* ---------- reusable in-app modal ---------- */

  function openModal(options) {
    closeMenu();
    if (state.modalCloseTimer) {
      clearTimeout(state.modalCloseTimer);
      state.modalCloseTimer = null;
    }
    const config = Object.assign({
      title: '', helper: '', value: '', placeholder: '', multiline: false,
      showField: true, select: false, maxLength: 0, trigger: null,
      primaryLabel: 'Save', destructive: false, primary: null, extra: null
    }, options);
    const session = { config: config, trigger: config.trigger || document.activeElement, extra: {} };
    state.modal = session;
    els.modalTitle.textContent = config.title;
    els.modalHelp.textContent = config.helper;
    setError(els.modalError, '');
    els.modalInput.hidden = !config.showField || config.multiline;
    els.modalTextarea.hidden = !config.showField || !config.multiline;
    const field = config.multiline ? els.modalTextarea : els.modalInput;
    field.value = config.value == null ? '' : String(config.value);
    field.placeholder = config.placeholder || '';
    if (config.maxLength) field.setAttribute('maxlength', String(config.maxLength));
    else field.removeAttribute('maxlength');
    els.modalExtra.replaceChildren();
    if (typeof config.extra === 'function') config.extra(els.modalExtra, session.extra);
    els.modalPrimary.textContent = config.primaryLabel;
    els.modalPrimary.classList.toggle('tiny-btn--danger', !!config.destructive);
    els.modal.classList.remove('is-closing');
    els.modal.hidden = false;
    requestAnimationFrame(() => {
      if (state.modal !== session) return;
      els.modal.classList.add('is-open');
      if (!field.hidden) {
        field.focus({ preventScroll: true });
        if (config.select) field.select();
      } else {
        const first = els.modalExtra.querySelector('button');
        (first || els.modalCancel).focus({ preventScroll: true });
      }
    });
    return session;
  }

  function closeModal() {
    if (!state.modal || els.modal.hidden) return;
    const trigger = state.modal.trigger;
    state.modal = null;
    els.modal.classList.remove('is-open');
    els.modal.classList.add('is-closing');
    if (state.modalCloseTimer) clearTimeout(state.modalCloseTimer);
    state.modalCloseTimer = setTimeout(() => {
      state.modalCloseTimer = null;
      if (state.modal) return;
      els.modal.hidden = true;
      els.modal.classList.remove('is-closing');
      els.modalExtra.replaceChildren();
      els.modalInput.value = '';
      els.modalTextarea.value = '';
      if (trigger && document.contains(trigger) && typeof trigger.focus === 'function') {
        trigger.focus({ preventScroll: true });
      }
    }, reducedMotion() ? 0 : 220);
  }

  async function submitModal() {
    const session = state.modal;
    if (!session || els.modalPrimary.disabled) return;
    setError(els.modalError, '');
    const field = session.config.multiline ? els.modalTextarea : els.modalInput;
    els.modalPrimary.disabled = true;
    try {
      const result = await session.config.primary(field.value, session.extra);
      if (result === false) return;
      if (state.modal === session) closeModal();
    } catch (error) {
      setError(els.modalError, error.message || 'Could not save that change.');
    } finally {
      els.modalPrimary.disabled = false;
    }
  }

  async function copyToClipboard(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      try { await navigator.clipboard.writeText(text); return true; } catch (_) { /* fallback below */ }
    }
    const helper = el('textarea');
    helper.value = text;
    document.body.appendChild(helper);
    helper.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (_) { ok = false; }
    helper.remove();
    return ok;
  }

  /* ---------- theme, sidebar and menus ---------- */

  function applyTheme() {
    document.documentElement.setAttribute('data-theme', state.theme);
    const dark = state.theme === 'dark' || (state.theme === 'system' &&
      window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', dark ? '#171717' : '#FAFAF9');
    const label = state.theme === 'light' ? 'Light' : state.theme === 'dark' ? 'Dark' : 'System';
    els.themeButton.title = 'Theme: ' + label;
    if (els.settingsTheme) els.settingsTheme.value = state.theme;
    if (els.profileViewTheme) els.profileViewTheme.textContent = label;
  }

  function applyDisplayPrefs() {
    document.documentElement.setAttribute('data-text-size', state.textSize);
    document.documentElement.setAttribute('data-density', state.density);
    if (els.settingsTextSize) els.settingsTextSize.value = state.textSize;
    if (els.settingsDensity) els.settingsDensity.value = state.density;
  }

  function setTextSize(size) {
    state.textSize = size === 'large' ? 'large' : 'normal';
    storageSet(TEXT_SIZE_KEY, state.textSize);
    applyDisplayPrefs();
  }

  function setDensity(density) {
    state.density = density === 'compact' ? 'compact' : 'comfortable';
    storageSet(DENSITY_KEY, state.density);
    applyDisplayPrefs();
  }

  function syncViewControls() {
    const archived = state.view === 'archived';
    const label = archived ? 'Show active chats' : 'Show archived chats';
    const short = archived ? 'Active chats' : 'Archived chats';
    els.archiveToggle.textContent = label;
    if (els.topbarArchiveLabel) els.topbarArchiveLabel.textContent = archived ? 'Active' : 'Archive';
    if (els.topbarArchive) {
      els.topbarArchive.setAttribute('aria-label', label);
      els.topbarArchive.title = label;
    }
    if (els.quickArchive) {
      els.quickArchive.textContent = short;
      els.quickArchive.setAttribute('aria-label', label);
    }
    if (els.settingsViewMode) els.settingsViewMode.value = state.view;
  }

  function setView(view) {
    state.view = view === 'archived' ? 'archived' : 'active';
    syncViewControls();
    loadConversations();
  }

  function setPanel(panel) {
    const next = panel === 'profile' || panel === 'settings' ? panel : null;
    state.activePanel = next;
    els.profileView.hidden = next !== 'profile';
    els.settingsView.hidden = next !== 'settings';
    const hideChat = !!next;
    els.transcriptWrap.hidden = hideChat;
    els.composerArea.hidden = hideChat;
    els.landing.hidden = hideChat || !state.emptyLayout;
    document.body.classList.toggle('is-panel-open', hideChat);
    document.body.classList.toggle('is-empty-chat', !hideChat && state.emptyLayout);
    if (next === 'profile') renderProfile();
    if (next === 'settings') renderSettings();
    if (hideChat) {
      closeMenu();
      closeDrawer();
      const close = next === 'profile' ? els.profileClose : els.settingsClose;
      requestAnimationFrame(() => close.focus({ preventScroll: true }));
    } else if (!hideChat) {
      updateScrollButton();
    }
  }

  function togglePanel(panel) {
    setPanel(state.activePanel === panel ? null : panel);
  }

  function openSearch() {
    setPanel(null);
    setCollapsed(false);
    openDrawer();
    requestAnimationFrame(() => els.search.focus({ preventScroll: true }));
  }

  function renderProfile() {
    const name = IS_OPERATOR ? identityName() : (state.username || 'Visitor');
    els.profileViewTitle.textContent = IS_OPERATOR ? 'Operator profile' : 'Your profile';
    els.profileViewSub.textContent = IS_OPERATOR
      ? 'Your operator identity and session on this device.'
      : 'Your session details for this device.';
    els.profileViewName.textContent = name;
    els.profileViewSession.textContent = IS_OPERATOR ? 'Operator session on this device' : 'Local session on this device';
    els.profileRoleCard.hidden = !IS_OPERATOR;
    els.profileTokenCard.hidden = !IS_OPERATOR;
    if (IS_OPERATOR) {
      els.profileViewRole.textContent = roleLabel(state.adminIdentity && state.adminIdentity.role) + ' (' + name + ')';
      els.profileViewToken.textContent = state.adminKey ? 'Signed in on this device' : 'Not signed in';
    }
    els.profileViewTheme.textContent = state.theme === 'light' ? 'Light' : state.theme === 'dark' ? 'Dark' : 'System';
    els.profileUseOtherName.hidden = IS_OPERATOR;
    els.profileSignOut.hidden = !IS_OPERATOR;
  }

  function renderSettings() {
    applyDisplayPrefs();
    syncViewControls();
    els.settingsTheme.value = state.theme;
    els.settingsModel.value = state.model;
    els.settingsNotifySounds.checked = !!state.notifySounds;
    els.settingsOperatorGroup.hidden = !IS_OPERATOR;
    els.settingsOperatorAccountsRow.hidden = !(IS_OPERATOR && state.adminIdentity && state.adminIdentity.role === 'main');
    els.settingsSessionActionLabel.textContent = IS_OPERATOR ? 'Sign out' : 'Use another name';
    els.settingsSessionAction.textContent = IS_OPERATOR ? 'Sign out' : 'Continue';
    const note = IS_OPERATOR
      ? (els.noticeText.textContent || DEFAULT_NOTICE)
      : (els.noticeText.textContent || DEFAULT_NOTICE);
    els.settingsNote.textContent = note;
  }

  function setCollapsed(collapsed) {
    document.body.classList.toggle('is-collapsed', collapsed);
    els.sidebarToggle.setAttribute('aria-label', collapsed ? 'Expand sidebar' : 'Collapse sidebar');
    storageSet(COLLAPSED_KEY, collapsed ? '1' : '0');
  }

  function openDrawer() {
    document.body.classList.add('is-drawer-open');
    els.scrim.hidden = false;
  }

  function closeDrawer() {
    document.body.classList.remove('is-drawer-open');
    els.scrim.hidden = true;
  }

  function closeMenu() {
    const menu = state.menu;
    state.menu = null;
    if (state.menuTimer) { clearTimeout(state.menuTimer); state.menuTimer = null; }
    if (!menu || !menu.parentNode) return;
    if (reducedMotion()) { menu.remove(); return; }
    menu.classList.remove('is-open');
    state.menuTimer = setTimeout(() => {
      state.menuTimer = null;
      menu.remove();
    }, 180);
  }

  function openMenu(anchor, items) {
    closeMenu();
    const menu = el('div', 'menu');
    menu.setAttribute('role', 'menu');
    items.forEach((item) => {
      if (item.labelText) {
        menu.appendChild(el('div', 'menu__label', item.labelText));
        return;
      }
      if (item.disabled) return;
      const button = el('button', 'menu__item' + (item.danger ? ' menu__item--danger' : '') + (item.selected ? ' is-selected' : ''), item.label);
      button.type = 'button';
      button.setAttribute('role', 'menuitem');
      button.addEventListener('click', () => { closeMenu(); item.action(); });
      menu.appendChild(button);
    });
    document.body.appendChild(menu);
    const rect = anchor.getBoundingClientRect();
    const width = menu.offsetWidth;
    const height = menu.offsetHeight;
    menu.style.left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8)) + 'px';
    menu.style.top = Math.max(8, Math.min(rect.bottom + 5, window.innerHeight - height - 8)) + 'px';
    state.menu = menu;
    requestAnimationFrame(() => { if (state.menu === menu) menu.classList.add('is-open'); });
    const first = menu.querySelector('button');
    if (first) first.focus();
  }

  function themeMenu(anchor) {
    openMenu(anchor, [
      { labelText: 'Theme' },
      { label: 'Light', selected: state.theme === 'light', action: () => { state.theme = 'light'; storageSet(THEME_KEY, state.theme); applyTheme(); } },
      { label: 'Dark', selected: state.theme === 'dark', action: () => { state.theme = 'dark'; storageSet(THEME_KEY, state.theme); applyTheme(); } },
      { label: 'System', selected: state.theme === 'system', action: () => { state.theme = 'system'; storageSet(THEME_KEY, state.theme); applyTheme(); } }
    ]);
  }

  function settingsMenu(anchor) {
    openMenu(anchor, [
      { labelText: 'Settings' },
      { label: 'Open settings', action: () => setPanel('settings') },
      { label: state.view === 'active' ? 'Show archived chats' : 'Show active chats', action: () => setView(state.view === 'active' ? 'archived' : 'active') },
      { label: 'Copy conversation ID', action: () => {
        if (!state.activeId) { showToast('Open a chat first.'); return; }
        copyToClipboard(state.activeId).then((ok) => showToast(ok ? 'ID copied.' : 'Copy failed.'));
      } }
    ]);
  }

  function modelMenu(anchor) {
    const items = MODELS.map((model) => ({
      label: 'Neptune AI / ' + model,
      selected: state.model === model,
      action: () => selectModel(model)
    }));
    openMenu(anchor, items);
  }

  async function selectModel(model) {
    state.model = MODELS.indexOf(model) >= 0 ? model : 'Standard';
    els.modelLabel.textContent = 'Neptune AI / ' + state.model;
    els.composerModel.textContent = 'Neptune AI / ' + state.model;
    if (els.settingsModel) els.settingsModel.value = state.model;
    if (!IS_OPERATOR && state.activeId) {
      try {
        const data = await api('/api/conversations/' + encodeURIComponent(state.activeId), {
          method: 'PATCH', body: JSON.stringify({ userId: state.userId, model: state.model })
        });
        updateConversation(data.conversation);
      } catch (error) { showToast(error.message); }
    }
  }

  function profileMenu(anchor) {
    openMenu(anchor, [
      { labelText: IS_OPERATOR ? 'Operator' : 'Your session' },
      { label: 'Open profile', action: () => setPanel('profile') },
      { label: 'Open settings', action: () => setPanel('settings') }
    ]);
  }

  /* ---------- conversations ---------- */

  function updateConversation(conversation) {
    if (!conversation || !conversation.id) return;
    const index = state.conversations.findIndex((item) => String(item.id) === String(conversation.id));
    if (index >= 0) state.conversations[index] = Object.assign({}, state.conversations[index], conversation);
    else state.conversations.unshift(conversation);
    renderSidebar();
    updateHeader();
  }

  function restoreInitialConversation() {
    if (!state.needsRestore || state.activeId || !state.conversations.length) return;
    if (new URLSearchParams(window.location.search).get('c')) return;
    state.needsRestore = false;
    const recent = state.conversations.slice().sort((a, b) => timeValue(b.updatedAt) - timeValue(a.updatedAt))[0];
    selectConversation(recent.id);
  }

  async function loadConversations() {
    if (state.loadingList || (!IS_OPERATOR && !state.userId) || (IS_OPERATOR && !state.adminKey)) return;
    state.loadingList = true;
    try {
      const path = IS_OPERATOR
        ? '/api/admin/conversations'
        : '/api/conversations?userId=' + encodeURIComponent(state.userId) + (state.view === 'archived' ? '&view=archived' : '');
      const data = await api(path);
      state.conversations = Array.isArray(data.conversations) ? data.conversations : [];
      syncClaimFromList();
      renderSidebar();
      updateHeader();
      restoreInitialConversation();
    } catch (error) {
      if (error.status === 401) { forgetAdminKey(); return; }
      showToast(error.message);
    } finally {
      state.loadingList = false;
    }
  }

  function visibleConversations() {
    const query = state.search.trim().toLowerCase();
    return state.conversations.filter((conv) => {
      if (IS_OPERATOR && state.visitorFilter !== 'all' && visitorName(conv) !== state.visitorFilter) return false;
      if (!query) return true;
      const title = String(conv.title || 'Chat').toLowerCase();
      const username = visitorName(conv).toLowerCase();
      return title.includes(query) || username.includes(query);
    });
  }

  function renderVisitorFilter() {
    const names = Array.from(new Set(state.conversations.map(visitorName))).sort((a, b) => a.localeCompare(b));
    if (state.visitorFilter !== 'all' && !names.includes(state.visitorFilter)) state.visitorFilter = 'all';
    els.visitorFilter.replaceChildren();
    const all = el('option', '', 'All visitors');
    all.value = 'all';
    els.visitorFilter.appendChild(all);
    names.forEach((name) => {
      const option = el('option', '', name);
      option.value = name;
      els.visitorFilter.appendChild(option);
    });
    els.visitorFilter.value = state.visitorFilter;
  }

  function renderSidebar() {
    els.groups.replaceChildren();
    els.visitorFilterWrap.hidden = !IS_OPERATOR;
    if (IS_OPERATOR) renderVisitorFilter();
    const list = visibleConversations().slice().sort((a, b) => timeValue(b.updatedAt) - timeValue(a.updatedAt));
    els.sidebarEmpty.hidden = list.length > 0;
    if (!list.length) {
      els.sidebarEmpty.textContent = state.search ? 'No chats match that search.' : 'No conversations yet.';
      return;
    }
    if (IS_OPERATOR) {
      renderUserGroups(list);
      return;
    }
    const groups = new Map();
    list.forEach((conv) => {
      const key = conv.pinned && state.view === 'active' ? 'Pinned' : groupFor(conv.updatedAt);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(conv);
    });
    const order = ['Pinned', 'Today', 'Yesterday', 'Previous 7 Days', 'Older'];
    order.forEach((name) => {
      const items = groups.get(name);
      if (!items || !items.length) return;
      els.groups.appendChild(el('div', 'group-label', name));
      items.forEach((conv) => els.groups.appendChild(conversationRow(conv)));
    });
  }

  function renderUserGroups(list) {
    const groups = new Map();
    list.forEach((conv) => {
      const name = visitorName(conv);
      if (!groups.has(name)) groups.set(name, []);
      groups.get(name).push(conv);
    });
    const entries = Array.from(groups.entries()).sort((a, b) => {
      const latestA = timeValue(a[1][0] && a[1][0].updatedAt);
      const latestB = timeValue(b[1][0] && b[1][0].updatedAt);
      return latestB - latestA || a[0].localeCompare(b[0]);
    });
    entries.forEach((entry, index) => {
      const name = entry[0];
      const items = entry[1];
      const collapsed = state.collapsedUserGroups.has(name);
      const section = el('section', 'user-group' + (collapsed ? ' is-collapsed' : ''));
      const head = el('button', 'user-group__head');
      head.type = 'button';
      head.setAttribute('aria-expanded', String(!collapsed));
      const chevron = icon('pin');
      chevron.classList.add('user-group__chevron');
      chevron.querySelector('path').setAttribute('d', 'M9 6l6 6-6 6');
      head.appendChild(chevron);
      head.appendChild(el('span', 'user-group__name', name));
      head.appendChild(el('span', 'user-group__count', items.length + (items.length === 1 ? ' chat' : ' chats')));
      const childList = el('div', 'user-group__list');
      childList.id = 'user-group-list-' + index;
      childList.setAttribute('aria-hidden', String(collapsed));
      if ('inert' in childList) childList.inert = collapsed;
      head.setAttribute('aria-controls', childList.id);
      const inner = el('div', 'user-group__inner');
      items.forEach((conv) => inner.appendChild(conversationRow(conv)));
      childList.appendChild(inner);
      head.addEventListener('click', () => {
        const nowCollapsed = !state.collapsedUserGroups.has(name);
        if (nowCollapsed) state.collapsedUserGroups.add(name);
        else state.collapsedUserGroups.delete(name);
        section.classList.toggle('is-collapsed', nowCollapsed);
        head.setAttribute('aria-expanded', String(!nowCollapsed));
        childList.setAttribute('aria-hidden', String(nowCollapsed));
        if ('inert' in childList) childList.inert = nowCollapsed;
      });
      section.appendChild(head);
      section.appendChild(childList);
      els.groups.appendChild(section);
    });
  }

  function conversationRow(conv) {
    const id = String(conv.id);
    const row = el('div', 'conv-row' + (id === String(state.activeId) ? ' is-active' : ''));
    row.setAttribute('data-initial', String(conv.title || 'C').trim().charAt(0).toUpperCase() || 'C');
    const open = el('button', 'conv-open');
    open.type = 'button';
    open.appendChild(el('span', 'conv-title', conv.title || 'Chat'));
    let meta = formatRelative(conv.updatedAt);
    if (IS_OPERATOR) {
      const pending = Number(conv.pending || 0);
      meta = String(conv.username || 'Visitor') + ' · ' + (pending ? pending + ' pending' : 'no pending') + ' · ' + meta;
    }
    open.appendChild(el('span', 'conv-meta', meta));
    open.title = String(conv.title || 'Chat');
    open.addEventListener('click', () => selectConversation(id));
    row.appendChild(open);
    if (IS_OPERATOR) {
      const claim = activeClaimFor(conv);
      if (claim) {
        const chip = el('span', 'conv-claim', claimLabel(claim));
        chip.title = claimLabel(claim);
        chip.classList.toggle('is-mine', isMineClaim(claim));
        row.appendChild(chip);
      }
    }
    if (!IS_OPERATOR) {
      const menu = el('button', 'conv-menu');
      menu.type = 'button';
      menu.setAttribute('aria-label', 'Actions for ' + (conv.title || 'chat'));
      menu.appendChild(icon('link'));
      menu.querySelector('svg').innerHTML = '<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>';
      menu.addEventListener('click', (event) => { event.stopPropagation(); conversationMenu(conv, menu); });
      row.appendChild(menu);
    }
    return row;
  }

  function conversationMenu(conv, anchor) {
    const items = [
      { label: 'Rename', action: () => beginRename(conv, anchor) },
      { label: conv.pinned ? 'Unpin' : 'Pin', action: () => patchConversation(conv, { pinned: !conv.pinned }) },
      { label: state.view === 'archived' ? 'Restore' : 'Archive', action: () => patchConversation(conv, { archived: state.view !== 'archived' }) },
      { label: 'Copy link', action: () => shareConversation(conv) },
      { label: 'Delete', danger: true, action: () => deleteConversation(conv, anchor) }
    ];
    if (IS_OPERATOR) items.push.apply(items, operatorMenuItems(anchor, conv));
    openMenu(anchor, items);
  }

  async function patchConversation(conv, patch) {
    try {
      const owner = conv.userId || (IS_OPERATOR ? 'operator' : state.userId);
      const data = await api('/api/conversations/' + encodeURIComponent(conv.id), {
        method: 'PATCH', body: JSON.stringify(Object.assign({ userId: owner }, patch))
      });
      updateConversation(data.conversation);
      loadConversations();
      if (patch.archived && String(state.activeId) === String(conv.id)) newChat();
      return true;
    } catch (error) { showToast(error.message); return false; }
  }

  function deleteConversation(conv, anchor) {
    openModal({
      title: 'Delete chat',
      helper: 'Delete this chat and its messages? This cannot be undone.',
      showField: false,
      primaryLabel: 'Delete',
      destructive: true,
      trigger: anchor,
      primary: async () => {
        const owner = conv.userId || (IS_OPERATOR ? 'operator' : state.userId);
        try {
          await api('/api/conversations/' + encodeURIComponent(conv.id) + '?userId=' + encodeURIComponent(owner), { method: 'DELETE' });
          if (String(state.activeId) === String(conv.id)) newChat();
          loadConversations();
          return true;
        } catch (error) {
          setError(els.modalError, error.message || 'Could not delete that chat.');
          return false;
        }
      }
    });
  }

  function beginRename(conv, anchor) {
    if (!conv || !conv.id) { showToast('Open a chat first.'); return; }
    openModal({
      title: 'Rename chat',
      helper: 'Choose a name for this chat.',
      value: String(conv.title || ''),
      placeholder: 'Chat name',
      maxLength: 120,
      select: true,
      primaryLabel: 'Rename',
      trigger: anchor,
      primary: async (value) => {
        const title = value.trim();
        if (!title) { setError(els.modalError, 'Enter a chat name.'); return false; }
        return await patchConversation(conv, { title: title });
      }
    });
  }

  async function newChat() {
    if (IS_OPERATOR) releaseActiveClaim();
    cancelReveal();
    clearAllTimers();
    setResponseStage(null);
    setPanel(null);
    state.activeId = null;
    state.awaitingMessages = false;
    state.messages = [];
    state.byId.clear();
    state.knownIds.clear();
    state.pendingIds.clear();
    state.pendingVisual.clear();
    state.newMessageIds.clear();
    state.animatedMessageIds.clear();
    state.thinkingSince.clear();
    state.replaceTarget = null;
    setThinkingText('', false);
    renderMessages({ forceBottom: true });
    updateHeader();
    updateComposerMode();
    closeDrawer();
    if (!IS_OPERATOR) els.draft.focus({ preventScroll: true });
  }

  async function createConversation(title, owner) {
    const payload = { title: title, model: state.model };
    if (!owner) payload.userId = state.userId;
    const path = owner ? '/api/admin/conversations' : '/api/conversations';
    const data = await api(path, { method: 'POST', body: JSON.stringify(payload) });
    updateConversation(data.conversation);
    await loadConversations();
    await selectConversation(String(data.conversation.id));
    return data.conversation;
  }

  function emptyLayoutWanted() {
    return state.messages.length === 0 && !state.awaitingMessages;
  }

  function setEmptyLayout(empty, immediate) {
    const next = !!empty;
    if (state.emptyLayout === next) return;
    const canFlip = !immediate && !reducedMotion() && !els.appShell.hidden;
    const before = canFlip ? els.composerArea.getBoundingClientRect() : null;
    state.emptyLayout = next;
    if (next) {
      els.suggestionsSlot.appendChild(els.suggestions);
      els.composerSlot.appendChild(els.composerArea);
    } else {
      els.welcome.appendChild(els.suggestions);
      els.main.insertBefore(els.composerArea, els.landing);
    }
    document.body.classList.toggle('is-empty-chat', next && !state.activePanel);
    els.landing.hidden = !!state.activePanel || !next;
    if (state.activePanel) {
      els.composerArea.hidden = true;
      els.transcriptWrap.hidden = true;
    }
    if (!before || !before.width || !before.height) return;
    const after = els.composerArea.getBoundingClientRect();
    if (!after.width || !after.height) return;
    const token = ++state.layoutToken;
    els.composerArea.style.transition = 'none';
    els.composerArea.style.transformOrigin = 'top left';
    els.composerArea.style.transform = 'translate(' + (before.left - after.left) + 'px, ' + (before.top - after.top) + 'px)';
    els.composerArea.style.opacity = '0.55';
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (state.layoutToken !== token) return;
      els.composerArea.style.transition = '';
      els.composerArea.style.transformOrigin = '';
      els.composerArea.style.transform = '';
      els.composerArea.style.opacity = '';
    }));
  }

  function updateHeader() {
    const conv = state.conversations.find((item) => String(item.id) === String(state.activeId));
    els.title.textContent = conv ? String(conv.title || 'Chat') : 'New chat';
    els.subtitle.textContent = conv
      ? String(conv.username || state.username || 'You') + ' · ' + formatRelative(conv.updatedAt)
      : 'No messages yet.';
    els.welcomeTitle.textContent = IS_OPERATOR ? (conv ? 'Questions and answers.' : 'Open a chat.') : 'Ask a question.';
    els.welcomeSubtitle.textContent = IS_OPERATOR
      ? "Questions arrive here. Type an answer and it appears in the user's chat."
      : 'Neptune AI answers here. Replies can take a while.';
    updateClaimUI();
  }

  async function selectConversation(id) {
    if (String(id) === String(state.activeId)) { closeDrawer(); setPanel(null); return; }
    if (state.activeId) {
      state.scrollPositions.set(String(state.activeId), els.transcript.scrollTop);
      releaseActiveClaim();
    }
    cancelReveal();
    clearAllTimers();
    setResponseStage(null);
    setPanel(null);
    state.activeId = String(id);
    state.awaitingMessages = true;
    state.messages = [];
    state.byId.clear();
    state.knownIds.clear();
    state.pendingIds.clear();
    state.pendingVisual.clear();
    state.newMessageIds.clear();
    state.animatedMessageIds.clear();
    state.thinkingSince.clear();
    state.replaceTarget = null;
    setThinkingText('', false);
    renderMessages({ forceBottom: true });
    updateHeader();
    updateComposerMode();
    closeDrawer();
    await loadMessages(true);
  }

  function messagesPath() {
    if (IS_OPERATOR) return '/api/admin/messages?conversationId=' + encodeURIComponent(state.activeId);
    return '/api/conversations/' + encodeURIComponent(state.activeId) + '/messages?userId=' + encodeURIComponent(state.userId);
  }

  function sortMessages(list) {
    // Array.sort is stable: equal timestamps keep the order sent by the server.
    return list.slice().sort((a, b) => timeValue(a.createdAt) - timeValue(b.createdAt));
  }

  function adoptMessages(incoming) {
    state.messages = sortMessages(incoming.filter((m) => m && m.id !== undefined));
    state.byId = new Map(state.messages.map((m) => [String(m.id), m]));
  }

  async function loadMessages(initial) {
    if (!state.activeId) return;
    const id = String(state.activeId);
    try {
      const data = await api(messagesPath());
      const incoming = Array.isArray(data.messages) ? data.messages : [];
      if (String(state.activeId) !== id) return;
      readThinkingFrom(data, false);
      if (initial) {
        adoptMessages(incoming);
        incoming.forEach((m) => state.knownIds.add(String(m.id)));
        incoming.forEach((m) => { if (m.role === 'assistant' && m.pending) state.pendingIds.add(String(m.id)); });
      } else {
        await refreshMessages();
        return;
      }
      state.awaitingMessages = false;
      renderMessages({ forceBottom: true });
      syncResponseStageFromState();
      if (IS_OPERATOR) claimPending(id);
      const saved = state.scrollPositions.get(id);
      if (typeof saved === 'number') requestAnimationFrame(() => { els.transcript.scrollTop = saved; });
    } catch (error) {
      if (String(state.activeId) === id) state.awaitingMessages = false;
      if (error.status === 401) { forgetAdminKey(); return; }
      showToast(error.message);
      if (String(state.activeId) === id) renderMessages();
    }
  }

  async function refreshMessages() {
    if (!state.activeId || state.refreshing) return;
    state.refreshing = true;
    const id = String(state.activeId);
    try {
      const data = await api(messagesPath());
      if (String(state.activeId) !== id) return;
      const incoming = Array.isArray(data.messages) ? data.messages : [];
      incoming.forEach((message) => {
        if (message.role !== 'assistant' || message.pending || !textOf(message).trim()) return;
        const key = String(message.id);
        const previous = state.byId.get(key);
        const wasPending = (previous && (previous.pending || state.pendingIds.has(key))) || state.pendingIds.has(key);
        if (wasPending && !state.knownIds.has(key)) handleAnswer(message);
      });
      adoptMessages(incoming);
      incoming.forEach((m) => state.knownIds.add(String(m.id)));
      renderMessages();
      readThinkingFrom(data, true);
    } catch (error) {
      if (error.status === 401) forgetAdminKey();
    } finally {
      state.refreshing = false;
    }
  }

  /* ---------- thinking and typewriter ---------- */

  function clearAllTimers() {
    state.timers.forEach((timer) => clearTimeout(timer));
    state.timers.clear();
  }

  function handleAnswer(message) {
    const key = String(message.id);
    if (!IS_OPERATOR) setResponseStage('arriving');
    state.knownIds.add(key);
    state.pendingIds.delete(key);
    state.pendingVisual.add(key);
    announce('An answer arrived.');
    if (state.reveal) finishReveal();
    const remaining = (state.thinkingSince.get(key) || 0) + MIN_THINKING_MS - Date.now();
    const start = () => {
      state.timers.delete(key);
      if (String(state.activeId) === String(message.conversationId)) startReveal(message);
    };
    if (remaining > 0) state.timers.set(key, setTimeout(start, remaining));
    else start();
  }

  function startReveal(message) {
    const full = textOf(message);
    const key = String(message.id);
    state.pendingVisual.delete(key);
    if (IS_OPERATOR || !full || reducedMotion()) {
      renderMessages();
      if (!IS_OPERATOR) setResponseStage(visitorPendingReply() ? 'thinking' : 'done');
      announce('Answer complete.');
      return;
    }
    if (!IS_OPERATOR) setResponseStage('arriving');
    state.reveal = { id: key, full: full, shown: 0, paused: false, timer: null };
    renderMessages();
    updateSendState();
    stepReveal();
  }

  function reducedMotion() {
    return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  /* ---------- response stages (visitor) ---------- */

  const RESPONSE_STAGES = {
    received: 'Question received',
    thinking: 'Thinking',
    arriving: 'Answer arriving',
    done: 'Done'
  };

  function clearResponseStageTimers() {
    if (state.responseStageTimer) { clearTimeout(state.responseStageTimer); state.responseStageTimer = null; }
    if (state.responseStageDoneTimer) { clearTimeout(state.responseStageDoneTimer); state.responseStageDoneTimer = null; }
  }

  function visitorPendingReply() {
    return !IS_OPERATOR && state.messages.some((m) => m.role === 'assistant' && m.pending === true);
  }

  function stageText(stage) {
    if (stage === 'thinking') return state.thinkingText || RESPONSE_STAGES.thinking;
    return RESPONSE_STAGES[stage] || '';
  }

  function syncResponseStageUi() {
    if (IS_OPERATOR) return;
    const stage = state.responseStage;
    if (!stage) { updateComposerMode(); return; }
    els.composerMode.textContent = stageText(stage);
    const nodes = Array.from(document.querySelectorAll('.thinking__text'));
    nodes.forEach((node) => { node.textContent = stageText(stage); });
  }

  function setResponseStage(stage, options) {
    if (IS_OPERATOR) return;
    const config = options || {};
    if (!stage) {
      clearResponseStageTimers();
      state.responseStage = null;
      updateComposerMode();
      return;
    }
    clearResponseStageTimers();
    state.responseStage = stage;
    syncResponseStageUi();
    if (stage === 'received') {
      state.responseStageTimer = setTimeout(() => {
        state.responseStageTimer = null;
        if (state.responseStage === 'received' && visitorPendingReply()) setResponseStage('thinking');
      }, 700);
    }
    if (stage === 'done') {
      state.responseStageDoneTimer = setTimeout(() => {
        state.responseStageDoneTimer = null;
        if (state.responseStage === 'done' && !visitorPendingReply() && !state.reveal) setResponseStage(null);
      }, config.holdMs || 900);
    }
  }

  function syncResponseStageFromState() {
    if (IS_OPERATOR) { updateComposerMode(); return; }
    if (state.reveal) { setResponseStage('arriving'); return; }
    if (visitorPendingReply()) {
      if (!state.responseStage || state.responseStage === 'done') setResponseStage('thinking');
      else syncResponseStageUi();
      return;
    }
    if (state.responseStage && state.responseStage !== 'done') setResponseStage(null);
  }

  function stepReveal() {
    const reveal = state.reveal;
    if (!reveal || reveal.paused) return;
    const chunk = Math.max(3, Math.ceil(reveal.full.length / 70));
    reveal.shown = Math.min(reveal.full.length, reveal.shown + chunk);
    updateRevealBody();
    if (state.stickToBottom) scrollToBottom();
    if (reveal.shown >= reveal.full.length) { finishReveal(); return; }
    reveal.timer = setTimeout(stepReveal, 22);
  }

  function updateRevealBody() {
    const reveal = state.reveal;
    if (!reveal) return;
    const node = state.msgNodes.get(reveal.id);
    if (!node) return;
    window.NeptuneMarkdown.renderInto(node.body, reveal.full.slice(0, reveal.shown));
    node.body.appendChild(el('span', 'caret'));
  }

  function stopReveal() {
    if (!state.reveal || state.reveal.paused) return;
    state.reveal.paused = true;
    if (state.reveal.timer) clearTimeout(state.reveal.timer);
    els.pausedBar.hidden = false;
    updateSendState();
    announce('Answer paused.');
  }

  function resumeReveal() {
    if (!state.reveal || !state.reveal.paused) return;
    state.reveal.paused = false;
    els.pausedBar.hidden = true;
    updateSendState();
    stepReveal();
  }

  function finishReveal() {
    if (!state.reveal) return;
    if (state.reveal.timer) clearTimeout(state.reveal.timer);
    state.reveal = null;
    els.pausedBar.hidden = true;
    renderMessages();
    updateSendState();
    if (!IS_OPERATOR) setResponseStage(visitorPendingReply() ? 'thinking' : 'done');
    announce('Answer complete.');
  }

  function cancelReveal() {
    if (!state.reveal) return;
    if (state.reveal.timer) clearTimeout(state.reveal.timer);
    state.reveal = null;
    els.pausedBar.hidden = true;
  }

  /* ---------- message rendering ---------- */

  function scrollToBottom() {
    requestAnimationFrame(() => { els.transcript.scrollTop = els.transcript.scrollHeight; });
  }

  function renderMessages(options) {
    const previousScroll = els.transcript.scrollTop;
    const forceBottom = !!(options && options.forceBottom) || state.stickToBottom;
    setEmptyLayout(emptyLayoutWanted());
    els.welcome.hidden = state.messages.length > 0;
    state.msgNodes.clear();
    const fragment = document.createDocumentFragment();
    state.messages.forEach((message) => fragment.appendChild(messageNode(message)));
    els.messageList.replaceChildren(fragment);
    if (forceBottom) scrollToBottom();
    else els.transcript.scrollTop = previousScroll;
    updateScrollButton();
    syncResponseStageFromState();
    // Pending replies resolve through refreshMessages() -> renderMessages();
    // during reveal this keeps the Stop control in place.
    updateSendState();
  }

  function messageNode(message) {
    const id = String(message.id);
    const isUser = message.role === 'user';
    const article = el('article', 'msg ' + (isUser ? 'msg--user' : 'msg--assistant'));
    if (state.newMessageIds.has(id) && !state.animatedMessageIds.has(id)) {
      article.classList.add('msg--enter');
      state.animatedMessageIds.add(id);
    }
    const head = el('div', 'msg__head');
    const actions = el('div', 'msg__actions');
    let body;
    let images;

    if (!isUser && message.kind === 'notice') {
      const entering = article.classList.contains('msg--enter');
      article.className = 'msg msg--notice' + (entering ? ' msg--enter' : '');
      head.appendChild(el('time', '', formatTime(message.createdAt)));
      article.appendChild(head);
      body = el('div', 'msg__body', textOf(message));
      article.appendChild(body);
      state.msgNodes.set(id, { body: body, article: article });
      return article;
    }

    if (isUser) {
      head.appendChild(el('span', '', IS_OPERATOR ? (message.username || state.conversations.find((c) => String(c.id) === String(message.conversationId))?.username || 'Visitor') : (state.username || 'You')));
      head.appendChild(el('time', '', formatTime(message.createdAt)));
      article.appendChild(head);
      body = el('div', 'msg__body', textOf(message));
      images = imageStrip(message.images);
      if (images) {
        body.appendChild(images);
        body.style.whiteSpace = 'normal';
      }
      article.appendChild(body);
      if (!IS_OPERATOR) {
        const edit = actionButton('Edit', ICONS.edit, () => beginEdit(message, body));
        actions.appendChild(edit);
      }
    } else {
      const mark = el('div', 'msg__mark');
      mark.setAttribute('aria-hidden', 'true');
      const markImage = el('img');
      markImage.src = 'assets/neptune-mark.png';
      markImage.alt = '';
      mark.appendChild(markImage);
      article.appendChild(mark);
      const stack = el('div', 'msg__stack');
      head.appendChild(el('span', '', IS_OPERATOR ? 'You' : 'Neptune AI'));
      head.appendChild(el('time', '', formatTime(message.answeredAt || message.createdAt)));
      stack.appendChild(head);
      const pending = message.pending === true || state.pendingVisual.has(id);
      if (message.kind === 'ai-gen') head.appendChild(el('span', 'msg__kind', 'AI Gen'));
      if (pending && !state.reveal) {
        const thinking = el('div', 'thinking');
        const dots = el('span', 'thinking__dots');
        dots.setAttribute('aria-hidden', 'true');
        for (let i = 0; i < 3; i += 1) dots.appendChild(el('i'));
        thinking.appendChild(dots);
        const stage = (!IS_OPERATOR && state.responseStage) ? state.responseStage : 'thinking';
        thinking.appendChild(el('span', 'thinking__text', stageText(stage === 'arriving' ? 'thinking' : stage)));
        stack.appendChild(thinking);
      } else {
        body = el('div', 'msg__body');
        const full = textOf(message);
        const partial = state.reveal && state.reveal.id === id ? full.slice(0, state.reveal.shown) : full;
        window.NeptuneMarkdown.renderInto(body, partial);
        if (state.reveal && state.reveal.id === id && !state.reveal.paused) body.appendChild(el('span', 'caret'));
        stack.appendChild(body);
        images = imageStrip(message.images);
        if (images) body.appendChild(images);
        if (full.trim()) {
          actions.appendChild(actionButton('Copy', ICONS.copy, () => {
            copyToClipboard(full).then((ok) => showToast(ok ? 'Response copied.' : 'Copy failed.'));
          }));
          if (!IS_OPERATOR) {
            actions.appendChild(actionButton('Regenerate', ICONS.retry, () => regenerate(message)));
            actions.appendChild(feedbackButton(message, 'up'));
            actions.appendChild(feedbackButton(message, 'down'));
          }
        }
      }
      stack.appendChild(actions);
      article.appendChild(stack);
      state.msgNodes.set(id, { body: body, article: article });
      return article;
    }

    article.appendChild(actions);
    state.msgNodes.set(id, { body: body, article: article });
    return article;
  }

  function actionButton(label, path, onClick) {
    const button = el('button', 'action-btn', label);
    button.type = 'button';
    button.appendChild(icon('copy'));
    button.querySelector('svg').innerHTML = '<path d="' + path + '"/>';
    button.addEventListener('click', onClick);
    return button;
  }

  function feedbackButton(message, vote) {
    const button = actionButton(vote === 'up' ? 'Good' : 'Poor', ICONS[vote], () => {
      api('/api/messages/' + encodeURIComponent(message.id) + '/feedback', {
        method: 'POST', body: JSON.stringify({ userId: state.userId, vote: vote })
      }).then(() => {
        message.vote = vote;
        renderMessages();
      }).catch((error) => showToast(error.message));
    });
    if (message.vote === vote) button.classList.add('is-selected');
    return button;
  }

  function imageStrip(images) {
    if (!Array.isArray(images) || !images.length) return null;
    const strip = el('div', 'msg__images');
    images.forEach((src) => {
      if (!safeImage(src)) return;
      const thumb = el('button', 'thumb');
      thumb.type = 'button';
      thumb.setAttribute('aria-label', 'View attached image');
      const img = el('img');
      img.src = src;
      img.alt = 'Attached image';
      thumb.appendChild(img);
      thumb.addEventListener('click', () => openLightbox(src, thumb));
      strip.appendChild(thumb);
    });
    return strip.childNodes.length ? strip : null;
  }

  function beginEdit(message, body) {
    const box = el('div', 'edit-box');
    const textarea = el('textarea');
    textarea.value = textOf(message);
    textarea.rows = 3;
    textarea.setAttribute('aria-label', 'Edit message');
    const row = el('div', 'edit-actions');
    const cancel = el('button', 'tiny-btn', 'Cancel');
    cancel.type = 'button';
    const save = el('button', 'tiny-btn tiny-btn--primary', 'Save and retry');
    save.type = 'button';
    row.appendChild(cancel);
    row.appendChild(save);
    box.appendChild(textarea);
    box.appendChild(row);
    body.replaceWith(box);
    textarea.focus();
    cancel.addEventListener('click', () => renderMessages());
    save.addEventListener('click', async () => {
      const text = textarea.value.trim();
      if (!text) { showToast('Enter a message to retry.'); return; }
      try {
        const data = await api('/api/messages/' + encodeURIComponent(message.id), {
          method: 'PATCH', body: JSON.stringify({ userId: state.userId, text: text })
        });
        if (data.message) Object.assign(message, data.message);
        if (data.reply) {
          state.thinkingSince.set(String(data.reply.id), Date.now());
          state.pendingIds.add(String(data.reply.id));
          state.pendingVisual.add(String(data.reply.id));
          markNewMessage(data.reply);
        }
        renderMessages();
        refreshMessages();
      } catch (error) { showToast(error.message); }
    });
  }

  async function regenerate(message) {
    try {
      const data = await api('/api/messages/' + encodeURIComponent(message.id) + '/regenerate', {
        method: 'POST', body: JSON.stringify({ userId: state.userId })
      });
      if (data.message) {
        state.thinkingSince.set(String(data.message.id), Date.now());
        state.pendingIds.add(String(data.message.id));
        state.pendingVisual.add(String(data.message.id));
        markNewMessage(data.message);
      }
      renderMessages();
      refreshMessages();
    } catch (error) { showToast(error.message); }
  }

  /* ---------- composer ---------- */

  // Only the active conversation's messages are held in state.messages.
  function visitorHasPendingReply() {
    return !IS_OPERATOR && state.messages.some((m) => m.role === 'assistant' && m.pending === true);
  }

  function updateSendState() {
    const hasContent = !!els.draft.value.trim() || state.attachments.length > 0;
    const blocked = IS_OPERATOR && state.activeClaimOther;
    if (state.reveal && !state.reveal.paused) {
      els.sendButton.type = 'button';
      els.sendButton.disabled = false;
      els.sendLabel.textContent = 'Stop';
      els.sendIcon.innerHTML = '<svg viewBox="0 0 24 24"><rect x="8" y="8" width="8" height="8"/></svg>';
      els.sendButton.setAttribute('aria-label', 'Stop revealing answer');
      return;
    }
    els.sendButton.type = 'submit';
    els.sendIcon.innerHTML = '<svg viewBox="0 0 24 24"><path d="M5 12h13M13 6l6 6-6 6"/></svg>';
    if (visitorHasPendingReply()) {
      els.sendButton.disabled = true;
      els.sendLabel.textContent = 'Waiting';
      els.sendButton.setAttribute('aria-label', 'Waiting for the current reply before sending another message');
      return;
    }
    els.sendButton.disabled = !hasContent || state.sending || blocked;
    els.sendLabel.textContent = state.sending ? 'Sending' : blocked ? 'Waiting' : 'Send';
    els.sendButton.setAttribute('aria-label', blocked
      ? 'Waiting for the other operator to finish'
      : state.sending ? 'Sending message' : 'Send message');
  }

  function updateComposerMode() {
    if (IS_OPERATOR) {
      const conv = state.conversations.find((item) => String(item.id) === String(state.activeId));
      const name = conv ? String(conv.username || 'Visitor') : 'a visitor';
      const pending = state.messages.some((m) => m.role === 'assistant' && m.pending === true);
      els.composerMode.textContent = state.replaceTarget ? 'Replacing answer to ' + name
        : pending ? 'Replying to ' + name : 'Posting a message';
      return;
    }
    if (state.responseStage) {
      els.composerMode.textContent = stageText(state.responseStage);
      return;
    }
    const pending = state.messages.some((m) => m.role === 'assistant' && m.pending === true);
    els.composerMode.textContent = pending ? state.thinkingText : 'Ask a question';
  }

  function resizeDraft() {
    els.draft.style.height = 'auto';
    els.draft.style.height = Math.min(els.draft.scrollHeight, 180) + 'px';
  }

  function clearComposer() {
    els.draft.value = '';
    state.attachments = [];
    els.fileInput.value = '';
    renderPreviews();
    resizeDraft();
    setError(els.composerError, '');
    updateSendState();
  }

  function renderPreviews() {
    const fragment = document.createDocumentFragment();
    state.attachments.forEach((attachment, index) => {
      const chip = el('div', 'preview');
      const img = el('img');
      img.src = attachment.src;
      img.alt = '';
      chip.appendChild(img);
      const remove = el('button', 'preview__remove', '×');
      remove.type = 'button';
      remove.setAttribute('aria-label', 'Remove ' + attachment.name);
      remove.addEventListener('click', () => {
        state.attachments.splice(index, 1);
        renderPreviews();
        updateSendState();
      });
      chip.appendChild(remove);
      if (attachment.aiGen) chip.appendChild(el('span', 'preview__badge', 'AI Gen'));
      fragment.appendChild(chip);
    });
    els.attachments.replaceChildren(fragment);
    els.attachments.hidden = state.attachments.length === 0;
  }

  function watermarkImage(src) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = image.naturalWidth || image.width;
          canvas.height = image.naturalHeight || image.height;
          const ctx = canvas.getContext('2d');
          if (!ctx) { reject(new Error('Could not prepare that image.')); return; }
          ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
          const base = Math.max(14, Math.round(Math.min(canvas.width, canvas.height) * 0.045));
          const pad = Math.max(10, Math.round(base * 0.7));
          const small = Math.max(11, Math.round(base * 0.72));
          const big = Math.max(14, Math.round(base * 1.15));
          const line1 = 'NEPTUNE AI';
          const line2 = 'AI GEN';
          ctx.font = '600 ' + small + 'px "Segoe UI", Arial, sans-serif';
          const w1 = ctx.measureText(line1).width;
          ctx.font = '700 ' + big + 'px "Segoe UI", Arial, sans-serif';
          const w2 = ctx.measureText(line2).width;
          const boxW = Math.ceil(Math.max(w1, w2) + pad * 2);
          const boxH = Math.ceil(small + big + pad * 2.1);
          const x = Math.max(0, canvas.width - boxW - pad);
          const y = Math.max(0, canvas.height - boxH - pad);
          ctx.fillStyle = 'rgba(250, 250, 249, 0.92)';
          ctx.fillRect(x, y, boxW, boxH);
          ctx.strokeStyle = '#5B6B66';
          ctx.lineWidth = Math.max(1, Math.round(base * 0.08));
          ctx.strokeRect(x + ctx.lineWidth / 2, y + ctx.lineWidth / 2, boxW - ctx.lineWidth, boxH - ctx.lineWidth);
          ctx.fillStyle = '#202020';
          ctx.textBaseline = 'top';
          ctx.font = '600 ' + small + 'px "Segoe UI", Arial, sans-serif';
          ctx.fillText(line1, x + pad, y + pad * 0.55);
          ctx.font = '700 ' + big + 'px "Segoe UI", Arial, sans-serif';
          ctx.fillText(line2, x + pad, y + pad * 0.65 + small);
          const out = canvas.toDataURL('image/png');
          if (!safeImage(out)) { reject(new Error('Could not prepare that image.')); return; }
          resolve(out);
        } catch (_) {
          reject(new Error('Could not prepare that image.'));
        }
      };
      image.onerror = () => reject(new Error('Could not prepare that image.'));
      image.src = src;
    });
  }

  function readImage(file) {
    return new Promise((resolve, reject) => {
      if (!IMAGE_TYPE.test(file.type) || !file.type) { reject(new Error(file.name + ' is not a supported image.')); return; }
      if (file.size > MAX_IMAGE_BYTES) { reject(new Error(file.name + ' is over 4 MB.')); return; }
      const reader = new FileReader();
      reader.onload = async () => {
        const src = String(reader.result || '');
        if (!safeImage(src)) { reject(new Error('Could not read ' + file.name + '.')); return; }
        try {
          if (IS_OPERATOR) {
            const marked = await watermarkImage(src);
            resolve({ name: file.name, src: marked, aiGen: true });
            return;
          }
          resolve({ name: file.name, src: src, aiGen: false });
        } catch (error) {
          reject(error);
        }
      };
      reader.onerror = () => reject(new Error('Could not read ' + file.name + '.'));
      reader.readAsDataURL(file);
    });
  }

  async function handleFiles(fileList) {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    const errors = [];
    const results = await Promise.all(files.map((file) => readImage(file).catch((error) => {
      errors.push(error.message || 'Could not read that image.');
      return null;
    })));
    results.forEach((result) => { if (result) state.attachments.push(result); });
    renderPreviews();
    updateSendState();
    setError(els.composerError, errors.join(' '));
  }

  async function ensureConversation(text) {
    if (state.activeId) return;
    const title = (text || 'Image message').trim().slice(0, 60) || 'Image message';
    if (IS_OPERATOR) {
      const data = await api('/api/admin/conversations', { method: 'POST', body: JSON.stringify({ title: title, model: state.model }) });
      updateConversation(data.conversation);
      await loadConversations();
      await selectConversation(String(data.conversation.id));
    } else {
      await createConversation(title, false);
    }
  }

  async function sendMessage() {
    if (state.sending || !state.userId && !IS_OPERATOR) return;
    if (IS_OPERATOR && state.activeClaimOther) return;
    if (visitorHasPendingReply()) {
      setError(els.composerError, 'Wait for the current reply before sending another message.');
      updateSendState();
      return;
    }
    const text = els.draft.value.trim();
    const images = state.attachments.map((attachment) => attachment.src);
    if (!text && !images.length) return;
    if (state.reveal) finishReveal();
    state.sending = true;
    setError(els.composerError, '');
    updateSendState();
    const hadPendingReply = visitorHasPendingReply();
    let sentOk = false;
    try {
      await ensureConversation(text);
      if (IS_OPERATOR) {
        await sendOperator(text, images);
      } else {
        const data = await api('/api/conversations/' + encodeURIComponent(state.activeId) + '/messages', {
          method: 'POST', body: JSON.stringify({ userId: state.userId, text: text, images: images })
        });
        if (data.assistantMessage) {
          state.thinkingSince.set(String(data.assistantMessage.id), Date.now());
          state.pendingIds.add(String(data.assistantMessage.id));
          markNewMessage(data.assistantMessage);
        }
        adoptMessages(state.messages.concat([data.userMessage, data.assistantMessage]).filter(Boolean));
        if (data.userMessage) {
          state.knownIds.add(String(data.userMessage.id));
          markNewMessage(data.userMessage);
        }
        renderMessages({ forceBottom: true });
        setResponseStage('received');
        announce('Message sent. Neptune AI is thinking.');
      }
      clearComposer();
      state.stickToBottom = true;
      sentOk = true;
      renderMessages({ forceBottom: true });
      updateComposerMode();
      loadConversations();
      refreshMessages();
    } catch (error) {
      if (!IS_OPERATOR && !sentOk) {
        setResponseStage(hadPendingReply ? 'thinking' : null);
      }
      if (IS_OPERATOR && error.status === 409 && error.claim) {
        state.activeClaim = error.claim;
        updateClaimUI();
        renderSidebar();
        setError(els.composerError, '');
      } else {
        setError(els.composerError, error.message || 'Could not send that message.');
      }
    } finally {
      state.sending = false;
      updateSendState();
    }
  }

  async function sendOperator(text, images) {
    let path;
    let payload;
    if (state.replaceTarget) {
      path = '/api/admin/reply';
      payload = { id: state.replaceTarget, answer: text, replace: true, images: images };
      state.replaceTarget = null;
    } else {
      const pending = state.messages.find((m) => m.role === 'assistant' && m.pending === true);
      if (pending) {
        path = '/api/admin/reply';
        payload = { id: pending.id, answer: text, images: images };
      } else {
        path = '/api/admin/send';
        payload = { conversationId: state.activeId, text: text, images: images };
      }
    }
    const data = await api(path, { method: 'POST', body: JSON.stringify(payload) });
    await releaseActiveClaim();
    if (data.message) {
      const index = state.messages.findIndex((m) => String(m.id) === String(data.message.id));
      if (index >= 0) state.messages[index] = data.message;
      else state.messages.push(data.message);
      adoptMessages(state.messages);
      state.knownIds.add(String(data.message.id));
      markNewMessage(data.message);
    }
    renderMessages({ forceBottom: true });
    announce('Message posted.');
  }

  function moreMenu(anchor) {
    if (IS_OPERATOR) {
      const last = state.messages.slice().reverse().find((m) => m.role === 'assistant' && !m.pending && textOf(m).trim());
      const current = state.conversations.find((item) => String(item.id) === String(state.activeId)) || { id: state.activeId, title: 'Chat' };
      const items = [
        { label: 'New operator chat', action: () => createConversation('Operator chat', true) },
        { label: 'Copy link', action: shareConversation },
        { label: 'Copy conversation ID', action: () => {
          if (!state.activeId) { showToast('Open a chat first.'); return; }
          copyToClipboard(state.activeId).then((ok) => showToast(ok ? 'ID copied.' : 'Copy failed.'));
        } },
        { label: 'Rename chat…', action: () => beginRename(current, anchor) }
      ];
      if (last) items.splice(1, 0, { label: 'Replace last answer', action: () => {
        releaseActiveClaim();
        state.replaceTarget = String(last.id);
        els.draft.focus();
        updateComposerMode();
        showToast('Type the replacement answer.');
      } });
      items.push.apply(items, operatorMenuItems(anchor));
      const effectiveClaim = activeClaimFor(current);
      const mineClaim = !!(state.activeClaim && isMineClaim(state.activeClaim));
      if (mineClaim || (isMain() && effectiveClaim && !isMineClaim(effectiveClaim))) {
        items.push({ labelText: 'Reply' });
        if (mineClaim) {
          items.push({ label: 'Release reply claim…', action: () => releaseClaimModal(anchor) });
        } else {
          items.push({ label: 'Take over reply…', action: () => takeoverClaimModal(anchor, effectiveClaim) });
        }
      }
      items.push({ labelText: 'Notifications' });
      items.push({ label: 'Enable notifications…', action: () => notificationModal(anchor) });
      items.push({ label: 'Notification sounds', selected: state.notifySounds, action: toggleNotificationSounds });
      if (state.adminIdentity && state.adminIdentity.role === 'main') {
        items.push({ labelText: 'Accounts' });
        items.push({ label: 'Operator accounts…', action: () => operatorsModal(anchor) });
      }
      openMenu(anchor, items);
      return;
    }
    if (!state.activeId) {
      openMenu(anchor, [{ label: 'New chat', action: newChat }]);
      return;
    }
    const conv = state.conversations.find((item) => String(item.id) === String(state.activeId)) || { id: state.activeId, title: 'Chat' };
    conversationMenu(conv, anchor);
  }

  function operatorTokenField(name, token) {
    const wrap = el('div', 'operator-token');
    const label = el('label', 'operator-token__label', 'New token for ' + name);
    const row = el('div', 'operator-token__row');
    const input = el('input', 'field-input');
    input.type = 'text';
    input.readOnly = true;
    input.value = token;
    input.spellcheck = false;
    input.setAttribute('autocomplete', 'off');
    input.setAttribute('aria-label', 'Token for ' + name);
    input.addEventListener('focus', () => input.select());
    input.addEventListener('click', () => input.select());
    const copy = el('button', 'tiny-btn', 'Copy');
    copy.type = 'button';
    copy.addEventListener('click', () => {
      copyToClipboard(input.value).then((ok) => showToast(ok ? 'Token copied.' : 'Copy failed.'));
    });
    row.appendChild(input);
    row.appendChild(copy);
    wrap.appendChild(label);
    wrap.appendChild(row);
    return wrap;
  }

  function renderOperatorCards(list, operators, session) {
    list.replaceChildren();
    if (!operators.length) {
      list.appendChild(el('p', 'modal-empty', 'No operator accounts.'));
      return;
    }
    operators.forEach((entry) => {
      const id = String(entry.id || '');
      const name = String(entry.name || id || 'Operator');
      const card = el('div', 'operator-card');
      const head = el('div', 'operator-card__head');
      const status = el('span', 'operator-card__status',
        id === 'neptune' ? 'Token in use' : (entry.hasToken ? 'Token set' : 'No token set'));
      head.appendChild(el('span', 'operator-card__name', name));
      head.appendChild(el('span', 'operator-card__role', roleLabel(entry.role)));
      head.appendChild(status);
      card.appendChild(head);
      if (id === 'kasa' || id === 'leo') {
        const actions = el('div', 'operator-card__actions');
        actions.appendChild(el('p', 'modal-hint', 'Replacing invalidates the old token.'));
        const button = el('button', 'tiny-btn' + (entry.hasToken ? '' : ' tiny-btn--primary'),
          entry.hasToken ? 'Replace token' : 'Generate token');
        button.type = 'button';
        const tokenSlot = el('div');
        tokenSlot.hidden = true;
        button.addEventListener('click', async () => {
          button.disabled = true;
          try {
            const data = await api('/api/admin/operators/token', {
              method: 'POST', body: JSON.stringify({ id: id })
            });
            if (state.modal !== session) return;
            status.textContent = 'Token set';
            button.textContent = 'Replace token';
            button.classList.remove('tiny-btn--primary');
            tokenSlot.hidden = false;
            tokenSlot.replaceChildren(operatorTokenField(name, String(data.token || '')));
            setError(els.modalError, '');
            const input = tokenSlot.querySelector('input');
            if (input) {
              input.focus({ preventScroll: true });
              input.select();
            }
            showToast('Token ready to copy.');
          } catch (error) {
            if (state.modal === session) setError(els.modalError, error.message || 'Could not update that token.');
          } finally {
            button.disabled = false;
          }
        });
        actions.appendChild(button);
        card.appendChild(actions);
        card.appendChild(tokenSlot);
      }
      list.appendChild(card);
    });
  }

  function operatorsModal(trigger) {
    if (!IS_OPERATOR || !state.adminIdentity || state.adminIdentity.role !== 'main') return;
    openModal({
      title: 'Operator accounts',
      helper: 'Three identities can answer chats. Give each person their own token; MAIN already has one.',
      showField: false,
      primaryLabel: 'Done',
      trigger: trigger,
      extra: (container) => {
        const session = state.modal;
        container.appendChild(el('p', 'modal-hint', 'Replacing a token invalidates the old token and signs that person out.'));
        const list = el('div', 'operator-list');
        container.appendChild(list);
        const load = async () => {
          try {
            const data = await api('/api/admin/operators');
            if (state.modal !== session) return;
            renderOperatorCards(list, Array.isArray(data.operators) ? data.operators : [], session);
          } catch (error) {
            if (state.modal === session) {
              list.replaceChildren(el('p', 'field-error', error.message || 'Could not load operator accounts.'));
            }
          }
        };
        load();
      },
      primary: () => true
    });
  }

  function operatorMenuItems(anchor, conv) {
    const open = conv || state.conversations.find((item) => String(item.id) === String(state.activeId));
    return [
      { labelText: 'Chat controls' },
      { label: 'Set thinking message…', action: () => setThinkingMessage(anchor) },
      { label: 'Send notice…', action: () => noticeModal(anchor) },
      { label: 'Ban visitor…', action: () => banVisitor(false, open, anchor) },
      { label: 'Unban visitor…', action: () => banVisitor(true, open, anchor) },
      { label: 'Banned names…', action: () => bannedNamesModal(anchor) },
      { labelText: 'Configuration' },
      { label: 'Settings…', action: () => settingsModal(anchor) }
    ];
  }

  async function loadAdminSettings(force) {
    if (state.adminSettingsLoaded && !force) return state.adminSettings;
    try {
      const data = await api('/api/admin/settings');
      const saved = data && data.settings ? data.settings : {};
      const presets = Array.isArray(saved.noticePresets)
        ? saved.noticePresets.filter((entry) => typeof entry === 'string' && entry.trim())
        : [];
      state.adminSettings = {
        noticeText: typeof saved.noticeText === 'string' && saved.noticeText.trim() ? saved.noticeText : DEFAULT_NOTICE,
        noticePresets: presets.length ? presets : NOTICE_PRESETS.slice()
      };
    } catch (_) {
      state.adminSettings = { noticeText: DEFAULT_NOTICE, noticePresets: NOTICE_PRESETS.slice() };
    }
    state.adminSettingsLoaded = true;
    return state.adminSettings;
  }

  function setThinkingMessage(trigger) {
    if (!state.activeId) { showToast('Open a chat first.'); return; }
    const conversationId = state.activeId;
    const current = state.thinkingText === DEFAULT_THINKING ? '' : state.thinkingText;
    openModal({
      title: 'Thinking message',
      helper: 'Shown while Neptune AI is thinking. Leave it empty to reset (up to 140 characters).',
      value: current,
      placeholder: 'Thinking message',
      maxLength: 140,
      primaryLabel: 'Update',
      trigger: trigger,
      primary: async (value) => {
        const text = value.trim();
        if (text.length > 140) { setError(els.modalError, 'Use 140 characters or fewer.'); return false; }
        try {
          const data = await api('/api/admin/thinking', {
            method: 'POST', body: JSON.stringify({ conversationId: conversationId, text: text })
          });
          if (String(state.activeId) !== String(conversationId)) return true;
          setThinkingText(data.thinkingText, true);
          showToast(text ? 'Thinking message updated.' : 'Thinking message reset.');
          refreshMessages();
          return true;
        } catch (error) {
          setError(els.modalError, error.message || 'Could not update the thinking message.');
          return false;
        }
      }
    });
  }

  async function noticeModal(trigger) {
    if (!state.activeId) { showToast('Open a chat first.'); return; }
    const settings = await loadAdminSettings();
    openModal({
      title: 'Send notice',
      helper: 'Write a notice for the visitor, or choose a preset to fill the text.',
      multiline: true,
      placeholder: 'Notice text (up to 500 characters)',
      maxLength: 500,
      primaryLabel: 'Send notice',
      trigger: trigger,
      extra: (container) => {
        container.appendChild(el('p', 'field-label', 'Notice presets'));
        const list = el('div', 'preset-list');
        settings.noticePresets.forEach((preset) => {
          const row = el('button', 'preset-row', preset);
          row.type = 'button';
          row.setAttribute('aria-label', 'Use preset: ' + preset);
          row.addEventListener('click', () => {
            els.modalTextarea.value = preset;
            setError(els.modalError, '');
            els.modalTextarea.focus();
          });
          list.appendChild(row);
        });
        container.appendChild(list);
      },
      primary: async (value) => {
        const text = value.trim();
        if (!text) { setError(els.modalError, 'Enter a notice to send.'); return false; }
        if (text.length > 500) { setError(els.modalError, 'Use 500 characters or fewer.'); return false; }
        return await sendNotice(text);
      }
    });
  }

  async function settingsModal(trigger) {
    const settings = await loadAdminSettings();
    openModal({
      title: 'Operator settings',
      helper: 'Notice shown to visitors. It appears in their chat header.',
      multiline: true,
      value: settings.noticeText,
      placeholder: 'Visitor notice',
      maxLength: 300,
      primaryLabel: 'Save settings',
      trigger: trigger,
      extra: (container, ctx) => {
        container.appendChild(el('p', 'field-label', 'Notice presets (one per line)'));
        const presets = el('textarea', 'modal-textarea');
        presets.rows = 5;
        presets.value = settings.noticePresets.join('\n');
        presets.setAttribute('aria-label', 'Notice presets, one per line');
        container.appendChild(presets);
        ctx.presets = presets;
        container.appendChild(el('p', 'modal-hint', 'Up to 24 presets of 500 characters each. Blank lines are ignored; an empty list clears the presets.'));
      },
      primary: async (value, ctx) => {
        const noticeText = value.trim();
        if (!noticeText) { setError(els.modalError, 'Enter the visitor notice text.'); return false; }
        if (noticeText.length > 300) { setError(els.modalError, 'Use 300 characters or fewer.'); return false; }
        const noticePresets = String(ctx.presets.value || '').split('\n').map((entry) => entry.trim()).filter(Boolean);
        if (noticePresets.length > 24) { setError(els.modalError, 'Use no more than 24 presets.'); return false; }
        if (noticePresets.some((entry) => entry.length > 500)) { setError(els.modalError, 'Each preset must be 500 characters or fewer.'); return false; }
        try {
          const data = await api('/api/admin/settings', {
            method: 'PUT', body: JSON.stringify({ noticeText: noticeText, noticePresets: noticePresets })
          });
          const saved = data && data.settings ? data.settings : {};
          state.adminSettings = {
            noticeText: typeof saved.noticeText === 'string' ? saved.noticeText : noticeText,
            noticePresets: Array.isArray(saved.noticePresets) && saved.noticePresets.length ? saved.noticePresets : noticePresets
          };
          state.adminSettingsLoaded = true;
          showToast('Settings saved.');
          return true;
        } catch (error) {
          setError(els.modalError, error.message || 'Could not save the settings.');
          return false;
        }
      }
    });
  }

  function bannedNamesModal(trigger) {
    const session = openModal({
      title: 'Banned names',
      helper: 'Names blocked from starting a chat. Unban a name to allow it again.',
      showField: false,
      primaryLabel: 'Done',
      trigger: trigger,
      extra: (container) => {
        const list = el('div', 'ban-list');
        container.appendChild(list);
        api('/api/admin/bans').then((data) => {
          if (state.modal !== session) return;
          const bans = Array.isArray(data.bans) ? data.bans : [];
          list.replaceChildren();
          if (!bans.length) { list.appendChild(el('p', 'modal-empty', 'No banned names.')); return; }
          bans.forEach((entry) => {
            const name = typeof entry === 'string' ? entry : (entry && entry.username) || '';
            if (!name) return;
            const row = el('div', 'ban-row');
            row.appendChild(el('span', 'ban-name', name));
            const unban = el('button', 'tiny-btn', 'Unban');
            unban.type = 'button';
            unban.addEventListener('click', async () => {
              unban.disabled = true;
              try {
                await api('/api/admin/ban', { method: 'POST', body: JSON.stringify({ username: name, banned: false }) });
                showToast('Name unbanned.');
                row.remove();
                if (!list.children.length) list.appendChild(el('p', 'modal-empty', 'No banned names.'));
              } catch (error) {
                showToast(error.message || 'Could not unban that name.');
                unban.disabled = false;
              }
            });
            row.appendChild(unban);
            list.appendChild(row);
          });
          if (!list.children.length) list.appendChild(el('p', 'modal-empty', 'No banned names.'));
        }).catch((error) => {
          if (state.modal === session) list.replaceChildren(el('p', 'field-error', error.message || 'Could not load banned names.'));
        });
      },
      primary: () => true
    });
  }

  async function sendNotice(text) {
    const value = String(text || '').trim();
    if (!value || !state.activeId) return false;
    if (value.length > 500) { showToast('Use 500 characters or fewer.'); return false; }
    const conversationId = state.activeId;
    try {
      const data = await api('/api/admin/notice', {
        method: 'POST', body: JSON.stringify({ conversationId: conversationId, text: value })
      });
      if (String(state.activeId) !== String(conversationId)) return true;
      if (data.message) {
        const key = String(data.message.id);
        const index = state.messages.findIndex((m) => String(m.id) === key);
        if (index >= 0) state.messages[index] = data.message;
        else state.messages.push(data.message);
        adoptMessages(state.messages);
        state.knownIds.add(key);
        markNewMessage(data.message);
        renderMessages({ forceBottom: true });
      } else {
        refreshMessages();
      }
      showToast('Notice sent.');
      return true;
    } catch (error) {
      setError(els.modalError, error.message || 'Could not send the notice.');
      return false;
    }
  }

  function banVisitor(unban, conv, trigger) {
    const suggested = conv ? String(conv.username || '') : '';
    openModal({
      title: unban ? 'Unban visitor' : 'Ban visitor',
      helper: unban ? 'Enter the name to allow again.' : 'Enter the name to block from starting a chat.',
      value: suggested,
      placeholder: 'Visitor name',
      maxLength: 40,
      primaryLabel: unban ? 'Unban' : 'Ban',
      destructive: !unban,
      trigger: trigger,
      primary: async (value) => {
        const username = value.trim();
        if (!username) { setError(els.modalError, 'Enter a name.'); return false; }
        if (username.length > 40) { setError(els.modalError, 'Use 40 characters or fewer.'); return false; }
        try {
          const data = await api('/api/admin/ban', {
            method: 'POST', body: JSON.stringify({ username: username, banned: !unban })
          });
          showToast(data.banned ? 'Name banned.' : 'Name unbanned.');
          return true;
        } catch (error) {
          setError(els.modalError, error.message || 'Could not update the ban.');
          return false;
        }
      }
    });
  }

  function shareConversation(conv) {
    const id = conv && conv.id ? conv.id : state.activeId;
    if (!id) { showToast('Open a chat to copy its link.'); return; }
    const url = window.location.origin + (IS_OPERATOR ? '/admin' : '/') + '?c=' + encodeURIComponent(id);
    copyToClipboard(url).then((ok) => showToast(ok ? 'Link copied.' : 'Copy failed.'));
  }

  /* ---------- SSE ---------- */

  function eventStreamUrl() {
    if (IS_OPERATOR) {
      if (!state.adminKey) return '';
      return '/api/admin/events?key=' + encodeURIComponent(state.adminKey);
    }
    if (!state.userId) return '';
    return '/api/events?userId=' + encodeURIComponent(state.userId);
  }

  function closeEventStream(resetBackoff) {
    if (state.eventReconnectTimer) {
      clearTimeout(state.eventReconnectTimer);
      state.eventReconnectTimer = null;
    }
    if (state.eventSource) {
      try { state.eventSource.close(); } catch (_) { /* ignore */ }
      state.eventSource = null;
    }
    state.eventSourceKey = '';
    if (resetBackoff) state.eventBackoff = 1000;
  }

  function scheduleEventReconnect() {
    if (state.eventReconnectTimer || !state.ready) return;
    const delay = Math.min(state.eventBackoff, 10000);
    state.eventBackoff = Math.min(delay * 2, 10000);
    state.eventReconnectTimer = setTimeout(() => {
      state.eventReconnectTimer = null;
      connectEventStream();
    }, delay);
  }

  function handleEventStreamMessage(raw) {
    let data;
    try { data = JSON.parse(raw.data || '{}'); } catch (_) { return; }
    if (!data || typeof data.type !== 'string') return;
    if (data.type === 'message' || data.type === 'answer') {
      if (!IS_OPERATOR && data.conversationId && state.activeId
        && String(data.conversationId) !== String(state.activeId)) {
        loadConversations();
        return;
      }
      if (!IS_OPERATOR && data.type === 'answer' && state.activeId
        && String(data.conversationId) === String(state.activeId)) {
        setResponseStage('arriving');
      }
      if (state.activeId) refreshMessages();
      loadConversations();
      return;
    }
    if (data.type === 'conversation') {
      loadConversations();
      return;
    }
    if (data.type === 'claim' && IS_OPERATOR) {
      if (data.conversationId) {
        const conv = state.conversations.find((item) => String(item.id) === String(data.conversationId));
        if (conv) conv.claim = data.claim || null;
        if (state.activeId && String(data.conversationId) === String(state.activeId)) {
          state.activeClaim = data.claim || null;
          refreshClaimViews();
        }
      }
      loadConversations();
    }
  }

  function connectEventStream() {
    if (!state.ready) return;
    const url = eventStreamUrl();
    if (!url) return;
    if (state.eventSource && state.eventSourceKey === url
      && (state.eventSource.readyState === 0 || state.eventSource.readyState === 1)) return;
    closeEventStream(false);
    if (typeof window.EventSource !== 'function') return;
    let source;
    try { source = new EventSource(url); } catch (_) { scheduleEventReconnect(); return; }
    state.eventSource = source;
    state.eventSourceKey = url;
    source.onopen = () => { state.eventBackoff = 1000; };
    source.onmessage = handleEventStreamMessage;
    source.onerror = () => {
      if (state.eventSource !== source) return;
      closeEventStream(false);
      scheduleEventReconnect();
    };
  }

  /* ---------- reply claims and new-message notifications ---------- */

  function identityId() {
    return state.adminIdentity && state.adminIdentity.id ? String(state.adminIdentity.id) : '';
  }

  function isMain() {
    return !!(state.adminIdentity && String(state.adminIdentity.role).toLowerCase() === 'main');
  }

  function isMineClaim(claim) {
    return !!claim && !!identityId() && String(claim.identityId || '') === identityId();
  }

  function claimLabel(claim) {
    if (!claim) return '';
    if (isMineClaim(claim)) return 'You’re replying';
    return String(claim.identityName || 'Another operator') + ' is replying';
  }

  function activeClaimFor(conv) {
    if (!IS_OPERATOR || !conv) return null;
    if (String(state.activeId) === String(conv.id) && state.activeClaim) return state.activeClaim;
    return conv.claim && typeof conv.claim === 'object' ? conv.claim : null;
  }

  function syncClaimFromList() {
    if (!IS_OPERATOR || !state.activeId) return;
    const conv = state.conversations.find((item) => String(item.id) === String(state.activeId));
    const claim = conv && conv.claim && typeof conv.claim === 'object' ? conv.claim : null;
    if (!claim) {
      if (state.activeClaim && !isMineClaim(state.activeClaim)) state.activeClaim = null;
      return;
    }
    if (!state.activeClaim || String(state.activeClaim.messageId) !== String(claim.messageId)
      || String(state.activeClaim.identityId || '') !== String(claim.identityId || '')) {
      state.activeClaim = claim;
    }
  }

  function updateClaimUI() {
    if (!IS_OPERATOR) {
      state.activeClaimOther = false;
      els.claimChip.hidden = true;
      els.claimNote.hidden = true;
      if (els.claimNext) els.claimNext.hidden = true;
      if (els.topbarClaimNext) els.topbarClaimNext.hidden = true;
      if (els.quickClaimNext) els.quickClaimNext.hidden = true;
      updateSendState();
      return;
    }
    const pending = state.messages.find((m) => m.role === 'assistant' && m.pending === true);
    const claim = state.activeClaim;
    const relevant = !!(claim && pending && String(claim.messageId) === String(pending.id));
    const mine = relevant && isMineClaim(claim);
    state.activeClaimOther = relevant && !mine;
    els.claimChip.hidden = !relevant;
    els.claimChip.textContent = relevant ? claimLabel(claim) : '';
    els.claimChip.title = relevant ? claimLabel(claim) : '';
    els.claimChip.classList.toggle('is-mine', mine);
    els.claimNote.hidden = !state.activeClaimOther;
    els.claimNote.textContent = state.activeClaimOther
      ? claimLabel(claim) + '. Wait for them to finish.'
      : '';
    const showClaimNext = !!(state.ready && state.adminKey);
    [els.claimNext, els.topbarClaimNext, els.quickClaimNext].forEach((btn) => {
      if (!btn) return;
      btn.hidden = !showClaimNext;
      btn.disabled = state.claimBusy;
    });
    updateSendState();
  }

  function refreshClaimViews() {
    updateClaimUI();
    renderSidebar();
  }

  async function claimPending(expectedId) {
    if (!IS_OPERATOR || !state.adminKey || !state.activeId || state.replaceTarget || state.claimBusy) return;
    if (expectedId && String(expectedId) !== String(state.activeId)) return;
    const pending = state.messages.find((m) => m.role === 'assistant' && m.pending === true);
    if (!pending) return;
    const messageId = String(pending.id);
    const conversationId = String(state.activeId);
    state.claimBusy = true;
    try {
      const data = await api('/api/admin/claims', {
        method: 'POST', body: JSON.stringify({ messageId: messageId })
      });
      if (String(state.activeId) !== conversationId) {
        releaseClaimFor(messageId);
        return;
      }
      state.activeClaim = data && data.claim && typeof data.claim === 'object' ? data.claim : null;
      refreshClaimViews();
    } catch (error) {
      if (String(state.activeId) !== conversationId) return;
      if (error.status === 409) {
        state.activeClaim = error.claim || null;
        refreshClaimViews();
      } else if (error.status === 404 || error.status === 400) {
        state.activeClaim = null;
        refreshClaimViews();
      }
    } finally {
      state.claimBusy = false;
    }
  }

  async function claimNextPending() {
    if (!IS_OPERATOR || !state.adminKey || state.claimBusy) return;
    if (state.replaceTarget) {
      showToast('Finish the replacement answer first.');
      return;
    }
    state.claimBusy = true;
    updateClaimUI();
    const previousConversationId = state.activeId ? String(state.activeId) : '';
    try {
      const data = await api('/api/admin/claims/next', { method: 'POST', body: '{}' });
      const conversationId = data && data.conversationId ? String(data.conversationId) : '';
      if (!conversationId) {
        showToast('No pending replies right now.');
        return;
      }
      await loadConversations();
      if (String(state.activeId) !== conversationId) {
        await selectConversation(conversationId);
      } else {
        await refreshMessages();
      }
      if (String(state.activeId) !== conversationId) return;
      state.activeClaim = data && data.claim && typeof data.claim === 'object' ? data.claim : null;
      const conv = state.conversations.find((item) => String(item.id) === String(conversationId));
      if (conv) conv.claim = state.activeClaim;
      refreshClaimViews();
      renderSidebar();
      updateComposerMode();
      announce('Reply claim ready.');
      if (previousConversationId && previousConversationId !== conversationId) closeDrawer();
    } catch (error) {
      if (error.status === 404) {
        showToast('No pending replies right now.');
        return;
      }
      if (error.status === 401) { forgetAdminKey(); return; }
      showToast(error.message || 'Could not claim the next reply.');
    } finally {
      state.claimBusy = false;
      updateClaimUI();
    }
  }

  async function heartbeatClaim() {
    const claim = state.activeClaim;
    if (!claim || !isMineClaim(claim) || state.heartbeatBusy || !state.activeId) return;
    const conversationId = String(state.activeId);
    const messageId = String(claim.messageId);
    state.heartbeatBusy = true;
    try {
      const data = await api('/api/admin/claims/heartbeat', {
        method: 'POST', body: JSON.stringify({ messageId: messageId })
      });
      if (String(state.activeId) !== conversationId || !state.activeClaim
        || String(state.activeClaim.messageId) !== messageId) return;
      state.activeClaim = data && data.claim && typeof data.claim === 'object' ? data.claim : claim;
      updateClaimUI();
    } catch (error) {
      if (String(state.activeId) !== conversationId) return;
      if (error.status === 409) {
        state.activeClaim = error.claim || null;
        refreshClaimViews();
      } else if (error.status === 404) {
        state.activeClaim = null;
        refreshClaimViews();
      }
    } finally {
      state.heartbeatBusy = false;
    }
  }

  async function releaseClaimFor(messageId, options) {
    if (!IS_OPERATOR || !state.adminKey || !messageId) return;
    try {
      await api('/api/admin/claims/release', {
        method: 'POST',
        body: JSON.stringify({ messageId: String(messageId) }),
        keepalive: !!(options && options.keepalive)
      });
    } catch (_) { /* releasing is best effort */ }
  }

  function releaseActiveClaim(options) {
    const claim = state.activeClaim;
    state.activeClaim = null;
    state.activeClaimOther = false;
    updateClaimUI();
    if (!claim) return Promise.resolve();
    if (isMineClaim(claim) || isMain()) return releaseClaimFor(claim.messageId, options);
    return Promise.resolve();
  }

  function releaseClaimModal(trigger) {
    if (!state.activeClaim) return;
    openModal({
      title: 'Release reply claim',
      helper: 'Stop replying to this message. Another operator can pick it up.',
      showField: false,
      primaryLabel: 'Release',
      trigger: trigger,
      primary: async () => {
        await releaseActiveClaim();
        showToast('Reply claim released.');
        return true;
      }
    });
  }

  function takeoverClaimModal(trigger, claim) {
    if (!isMain() || !claim || isMineClaim(claim)) return;
    const messageId = String(claim.messageId || '');
    const conversationId = String(state.activeId || '');
    const owner = String(claim.identityName || 'Another operator');
    openModal({
      title: 'Take over reply',
      helper: 'MAIN takes over this reply from ' + owner + '. ' + owner
        + ' is blocked until MAIN finishes or releases the claim.',
      showField: false,
      primaryLabel: 'Take over',
      trigger: trigger,
      primary: async () => {
        if (!isMain() || !state.adminKey || !messageId) {
          showToast('You cannot take over this reply.');
          return true;
        }
        if (state.claimBusy) {
          showToast('A claim change is still in progress. Try again.');
          return false;
        }
        if (state.replaceTarget) {
          showToast('Finish the replacement answer first.');
          return true;
        }
        if (String(state.activeId) !== conversationId) {
          showToast('That chat is no longer open.');
          return true;
        }
        const conv = state.conversations.find((item) => String(item.id) === String(conversationId));
        const pending = state.messages.find((m) => m.role === 'assistant' && m.pending === true
          && String(m.id) === messageId);
        if (!pending) {
          state.activeClaim = null;
          if (conv) conv.claim = null;
          refreshClaimViews();
          showToast('That reply is already answered.');
          return true;
        }
        await releaseClaimFor(messageId);
        if (String(state.activeId) !== conversationId) return true;
        state.activeClaim = null;
        if (conv) conv.claim = null;
        refreshClaimViews();
        await claimPending(conversationId);
        if (String(state.activeId) !== conversationId) return true;
        const mine = !!(state.activeClaim && isMineClaim(state.activeClaim)
          && String(state.activeClaim.messageId) === messageId);
        if (conv) {
          conv.claim = state.activeClaim && String(state.activeClaim.messageId) === messageId
            ? state.activeClaim : null;
        }
        refreshClaimViews();
        showToast(mine ? 'You took over the reply.' : 'That reply is already answered or claimed by someone else.');
        return true;
      }
    });
  }

  function resetNotificationState() {
    state.pendingBaselineReady = false;
    state.notifiedPendingIds.clear();
  }

  function notificationSupported() {
    return typeof window.Notification === 'function'
      && typeof window.Notification.requestPermission === 'function';
  }

  function notificationModal(trigger) {
    if (!IS_OPERATOR) return;
    const supported = notificationSupported();
    const permission = supported ? Notification.permission : 'unsupported';
    const helper = !supported
      ? 'This browser does not support desktop notifications. New messages still appear as in-app alerts.'
      : permission === 'granted'
        ? 'Desktop notifications are already on. You will get an alert when a new question arrives.'
        : permission === 'denied'
          ? 'Notifications are blocked in this browser. Allow them in site settings, then return here.'
          : 'Allow alerts for new visitor questions. Questions already waiting when you sign in will not trigger alerts.';
    const canEnable = supported && permission === 'default';
    openModal({
      title: 'New-message notifications',
      helper: helper,
      showField: false,
      primaryLabel: canEnable ? 'Enable' : 'Got it',
      trigger: trigger,
      primary: async () => {
        if (!canEnable) return true;
        let result;
        try { result = await Notification.requestPermission(); }
        catch (_) { result = 'denied'; }
        if (result !== 'granted' && Notification.permission === 'granted') result = 'granted';
        showToast(result === 'granted' ? 'Notifications enabled.' : 'Browser notifications were not enabled.');
        return true;
      }
    });
  }

  function toggleNotificationSounds() {
    state.notifySounds = !state.notifySounds;
    storageSet(NOTIFY_SOUNDS_KEY, state.notifySounds ? '1' : '0');
    if (state.notifySounds) playNotificationBlip();
    else if (state.audioCtx && state.audioCtx.suspend) {
      try { state.audioCtx.suspend(); } catch (_) { /* audio is optional */ }
    }
    showToast(state.notifySounds ? 'Notification sounds on.' : 'Notification sounds off.');
  }

  function playNotificationBlip() {
    if (!state.notifySounds) return;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!state.audioCtx) state.audioCtx = new Ctx();
      const ctx = state.audioCtx;
      if (ctx.state === 'suspended' && ctx.resume) ctx.resume();
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(640, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.08);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.05, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.18);
    } catch (_) { /* audio is optional */ }
  }

  function isOperatorAuthored(message) {
    const author = message && (message.identityId || message.operatorId || (message.author && message.author.id));
    return !!author && !!identityId() && String(author) === identityId();
  }

  async function pollPending() {
    if (!IS_OPERATOR || !state.ready || !state.adminKey || state.pendingPolling) return;
    state.pendingPolling = true;
    try {
      const data = await api('/api/admin/pending');
      const items = Array.isArray(data.pending) ? data.pending : [];
      if (!state.pendingBaselineReady) {
        state.pendingBaselineReady = true;
        items.forEach((item) => state.notifiedPendingIds.add(String(item.id)));
        return;
      }
      items.forEach((item) => {
        if (!item || item.role !== 'assistant' || item.pending !== true) return;
        const id = String(item.id);
        if (!id || state.notifiedPendingIds.has(id) || isOperatorAuthored(item)) return;
        state.notifiedPendingIds.add(id);
        notifyPending(item);
      });
    } catch (error) {
      if (error.status === 401) forgetAdminKey();
    } finally {
      state.pendingPolling = false;
    }
  }

  function notifyPending(item) {
    const conv = item.conversation || {};
    const name = visitorName(conv);
    const questionText = item.question && typeof item.question.text === 'string'
      ? item.question.text
      : textOf(item);
    const clean = questionText.trim().replace(/\s+/g, ' ');
    const preview = clean.slice(0, 84) + (clean.length > 84 ? '…' : '');
    const conversationId = conv.id || item.conversationId;
    const select = () => { if (conversationId) selectConversation(conversationId); };
    const message = 'New from ' + name + ': ' + (preview || 'New question');
    showToast(message, { actionLabel: 'Open', action: select });
    playNotificationBlip();
    announce(message);
    if (!notificationSupported() || Notification.permission !== 'granted') return;
    try {
      const notification = new Notification('Neptune AI · new message', {
        body: name + ': ' + (preview || 'New question'),
        tag: String(item.id),
        icon: 'assets/neptune-mark.png'
      });
      notification.onclick = (event) => {
        if (event && typeof event.preventDefault === 'function') event.preventDefault();
        if (window.focus) window.focus();
        select();
        notification.close();
      };
    } catch (_) { /* the in-app toast still works */ }
  }

  /* ---------- lightbox ---------- */

  function openLightbox(src, trigger) {
    if (!safeImage(src)) return;
    state.lastFocus = trigger || document.activeElement;
    els.lightboxImage.src = src;
    els.lightbox.hidden = false;
    els.lightboxClose.focus();
  }

  function closeLightbox() {
    els.lightbox.hidden = true;
    els.lightboxImage.removeAttribute('src');
    if (state.lastFocus && document.contains(state.lastFocus)) state.lastFocus.focus();
    state.lastFocus = null;
  }

  /* ---------- gates ---------- */

  function bannedSession(message) {
    if (!state.userId) return;
    resetVisitor();
    setError(els.registerError, message);
  }

  function resetVisitor() {
    closeEventStream(true);
    storageRemove(USER_ID_KEY);
    storageRemove(USERNAME_KEY);
    state.userId = null;
    state.username = '';
    state.ready = false;
    newChat();
    state.conversations = [];
    renderSidebar();
    els.appShell.hidden = true;
    els.visitorGate.hidden = false;
    els.username.value = '';
    setError(els.registerError, '');
    requestAnimationFrame(() => els.username.focus());
  }

  async function register() {
    if (els.registerButton.disabled) return;
    const username = els.username.value.trim();
    if (!username || username.length > 40) { setError(els.registerError, 'Enter a name of 40 characters or fewer.'); return; }
    els.registerButton.disabled = true;
    setError(els.registerError, '');
    try {
      const data = await api('/api/register', { method: 'POST', body: JSON.stringify({ username: username }) });
      state.userId = String(data.userId);
      state.username = String(data.username || username);
      storageSet(USER_ID_KEY, state.userId);
      storageSet(USERNAME_KEY, state.username);
      startChat();
      openSharedConversation();
    } catch (error) {
      setError(els.registerError, error.message || 'Could not start the chat.');
    } finally {
      els.registerButton.disabled = false;
    }
  }

  function forgetAdminKey() {
    if (IS_OPERATOR) releaseActiveClaim();
    closeEventStream(true);
    resetNotificationState();
    storageRemove(ADMIN_KEY);
    state.adminKey = '';
    state.adminIdentity = null;
    state.visitorFilter = 'all';
    state.collapsedUserGroups.clear();
    state.conversations = [];
    state.ready = false;
    state.messages = [];
    els.operatorBadge.textContent = 'OPERATOR';
    newChat();
    els.appShell.hidden = true;
    els.adminGate.hidden = false;
    setError(els.adminError, '');
    requestAnimationFrame(() => els.adminKey.focus());
  }

  function setAdminSession(token, identity) {
    resetNotificationState();
    state.adminKey = String(token || '');
    state.adminIdentity = identity && typeof identity === 'object' ? identity : null;
    storageSet(ADMIN_KEY, state.adminKey);
  }

  async function resolveAdminSession() {
    if (!state.adminKey) return;
    try {
      const data = await api('/api/admin/identity');
      state.adminIdentity = data && data.identity && typeof data.identity === 'object' ? data.identity : null;
      resetNotificationState();
      startChat();
      openSharedConversation();
    } catch (error) {
      if (error.status === 401) {
        forgetAdminKey();
        return;
      }
      setError(els.adminError, error.message || 'Could not verify that token.');
    }
  }

  async function unlockAdmin(token) {
    const value = String(token || '').trim();
    if (!value) { setError(els.adminError, 'Enter an operator token.'); return; }
    els.adminButton.disabled = true;
    setError(els.adminError, '');
    try {
      const data = await api('/api/admin/login', {
        method: 'POST', body: JSON.stringify({ token: value })
      });
      setAdminSession(data.token || value, data.identity || null);
      startChat();
      openSharedConversation();
    } catch (error) {
      setError(els.adminError, error.status === 401 ? 'That token is not valid.' : error.message);
    } finally {
      els.adminButton.disabled = false;
    }
  }

  function startChat() {
    els.visitorGate.hidden = true;
    els.adminGate.hidden = true;
    els.appShell.hidden = false;
    els.profileAvatar.title = IS_OPERATOR ? 'Signed in as ' + identityName() : (state.username || 'Visitor');
    els.profileName.textContent = IS_OPERATOR ? identityName() : (state.username || 'Visitor');
    els.profileSub.textContent = IS_OPERATOR ? roleLabel(state.adminIdentity && state.adminIdentity.role) : 'Local session';
    els.operatorBadge.textContent = identityName();
    els.operatorBadge.hidden = !IS_OPERATOR;
    els.newOperatorChat.hidden = !IS_OPERATOR;
    els.claimNext.hidden = !IS_OPERATOR;
    if (els.topbarClaimNext) els.topbarClaimNext.hidden = !IS_OPERATOR;
    if (els.quickClaimNext) els.quickClaimNext.hidden = !IS_OPERATOR;
    if (els.topbarNotifications) els.topbarNotifications.hidden = !IS_OPERATOR;
    if (els.quickNotifications) els.quickNotifications.hidden = !IS_OPERATOR;
    els.noticeText.textContent = IS_OPERATOR
      ? "Questions arrive here. Type an answer and it appears in the user's chat. Neptune AI runs on limited infrastructure, so replies take a while."
      : DEFAULT_NOTICE;
    state.ready = true;
    applyDisplayPrefs();
    syncViewControls();
    renderProfile();
    renderSettings();
    resizeDraft();
    updateSendState();
    connectEventStream();
    loadConversations();
    loadPublicNotice();
  }

  async function loadPublicNotice() {
    if (IS_OPERATOR) {
      if (els.settingsNote) els.settingsNote.textContent = els.noticeText.textContent || DEFAULT_NOTICE;
      return;
    }
    try {
      const data = await api('/api/settings');
      if (data && typeof data.noticeText === 'string' && data.noticeText.trim()) {
        els.noticeText.textContent = data.noticeText;
      }
    } catch (_) { /* keep the static notice */ }
    if (els.settingsNote) els.settingsNote.textContent = els.noticeText.textContent || DEFAULT_NOTICE;
  }

  async function openSharedConversation() {
    const id = new URLSearchParams(window.location.search).get('c');
    if (!id) return;
    if (IS_OPERATOR) {
      state.conversations.push({ id: id, title: 'Shared chat', username: 'Visitor' });
      await selectConversation(id);
    } else {
      try {
        const data = await api('/api/conversations/' + encodeURIComponent(id) + '/messages?userId=' + encodeURIComponent(state.userId));
        state.conversations.unshift({ id: id, title: 'Shared chat', updatedAt: new Date().toISOString() });
        adoptMessages(data.messages || []);
        readThinkingFrom(data, false);
        state.activeId = String(id);
        renderMessages({ forceBottom: true });
        updateHeader();
      } catch (error) {
        showToast('That chat is not available to this session.');
      }
    }
    loadConversations();
  }

  function updateScrollButton() {
    const distance = els.transcript.scrollHeight - els.transcript.scrollTop - els.transcript.clientHeight;
    els.scrollBottom.hidden = distance < 240;
  }

  /* ---------- events ---------- */

  function bindEvents() {
    els.sidebarToggle.addEventListener('click', () => setCollapsed(!document.body.classList.contains('is-collapsed')));
    els.mobileMenu.addEventListener('click', openDrawer);
    els.scrim.addEventListener('click', closeDrawer);
    els.searchButton.addEventListener('click', openSearch);
    els.search.addEventListener('input', () => { state.search = els.search.value; renderSidebar(); });
    els.visitorFilter.addEventListener('change', () => {
      state.visitorFilter = els.visitorFilter.value || 'all';
      renderSidebar();
    });
    els.newChat.addEventListener('click', newChat);
    els.newOperatorChat.addEventListener('click', () => createConversation('Operator chat', true));
    els.claimNext.addEventListener('click', claimNextPending);
    els.archiveToggle.addEventListener('click', () => setView(state.view === 'active' ? 'archived' : 'active'));
    els.themeButton.addEventListener('click', () => themeMenu(els.themeButton));
    els.settingsButton.addEventListener('click', () => setPanel('settings'));
    els.profileButton.addEventListener('click', () => setPanel('profile'));
    els.topbarSearch.addEventListener('click', openSearch);
    els.topbarArchive.addEventListener('click', () => setView(state.view === 'active' ? 'archived' : 'active'));
    els.topbarClaimNext.addEventListener('click', claimNextPending);
    els.topbarNotifications.addEventListener('click', () => notificationModal(els.topbarNotifications));
    els.topbarTheme.addEventListener('click', () => themeMenu(els.topbarTheme));
    els.topbarSettings.addEventListener('click', () => setPanel('settings'));
    els.topbarProfile.addEventListener('click', () => setPanel('profile'));
    els.quickSearch.addEventListener('click', openSearch);
    els.quickArchive.addEventListener('click', () => setView(state.view === 'active' ? 'archived' : 'active'));
    els.quickClaimNext.addEventListener('click', claimNextPending);
    els.quickNotifications.addEventListener('click', () => notificationModal(els.quickNotifications));
    els.quickTheme.addEventListener('click', () => themeMenu(els.quickTheme));
    els.quickSettings.addEventListener('click', () => setPanel('settings'));
    els.quickProfile.addEventListener('click', () => setPanel('profile'));
    els.profileClose.addEventListener('click', () => setPanel(null));
    els.settingsClose.addEventListener('click', () => setPanel(null));
    els.profileOpenSettings.addEventListener('click', () => setPanel('settings'));
    els.profileUseOtherName.addEventListener('click', resetVisitor);
    els.profileSignOut.addEventListener('click', forgetAdminKey);
    els.settingsTheme.addEventListener('change', () => { state.theme = els.settingsTheme.value; storageSet(THEME_KEY, state.theme); applyTheme(); renderProfile(); });
    els.settingsTextSize.addEventListener('change', () => setTextSize(els.settingsTextSize.value));
    els.settingsDensity.addEventListener('change', () => setDensity(els.settingsDensity.value));
    els.settingsViewMode.addEventListener('change', () => setView(els.settingsViewMode.value));
    els.settingsModel.addEventListener('change', () => selectModel(els.settingsModel.value));
    els.settingsNotifySounds.addEventListener('change', () => { state.notifySounds = !!els.settingsNotifySounds.checked; storageSet(NOTIFY_SOUNDS_KEY, state.notifySounds ? '1' : '0'); if (state.notifySounds) playNotificationBlip(); });
    els.settingsNotifyEnable.addEventListener('click', () => notificationModal(els.settingsNotifyEnable));
    els.settingsCopyId.addEventListener('click', () => {
      if (!state.activeId) { showToast('Open a chat first.'); return; }
      copyToClipboard(state.activeId).then((ok) => showToast(ok ? 'ID copied.' : 'Copy failed.'));
    });
    els.settingsOperatorAccounts.addEventListener('click', () => operatorsModal(els.settingsOperatorAccounts));
    els.settingsSessionAction.addEventListener('click', () => { if (IS_OPERATOR) forgetAdminKey(); else resetVisitor(); });
    els.modelButton.addEventListener('click', () => modelMenu(els.modelButton));
    els.shareButton.addEventListener('click', () => shareConversation());
    els.moreButton.addEventListener('click', () => moreMenu(els.moreButton));
    els.toast.addEventListener('click', () => { if (state.toastAction) state.toastAction(); });

    els.composerForm.addEventListener('submit', (event) => { event.preventDefault(); sendMessage(); });
    els.sendButton.addEventListener('click', () => {
      if (state.reveal && !state.reveal.paused) stopReveal();
    });
    els.pausedResume.addEventListener('click', resumeReveal);
    els.draft.addEventListener('input', () => { resizeDraft(); updateSendState(); });
    els.draft.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
        event.preventDefault();
        if (state.reveal && !state.reveal.paused) finishReveal();
        sendMessage();
      }
    });
    els.attachButton.addEventListener('click', () => els.fileInput.click());
    els.fileInput.addEventListener('change', () => handleFiles(els.fileInput.files));
    ['dragenter', 'dragover'].forEach((name) => els.composerDrop.addEventListener(name, (event) => {
      event.preventDefault();
      els.composerBox.classList.add('is-dragging');
    }));
    ['dragleave', 'drop'].forEach((name) => els.composerDrop.addEventListener(name, (event) => {
      event.preventDefault();
      els.composerBox.classList.remove('is-dragging');
    }));
    els.composerDrop.addEventListener('drop', (event) => handleFiles(event.dataTransfer && event.dataTransfer.files));

    els.transcript.addEventListener('scroll', () => {
      const distance = els.transcript.scrollHeight - els.transcript.scrollTop - els.transcript.clientHeight;
      state.stickToBottom = distance < 120;
      if (state.activeId) state.scrollPositions.set(String(state.activeId), els.transcript.scrollTop);
      updateScrollButton();
    });
    els.scrollBottom.addEventListener('click', () => { state.stickToBottom = true; scrollToBottom(); });

    els.modalCancel.addEventListener('click', closeModal);
    els.modalPrimary.addEventListener('click', submitModal);
    els.modal.addEventListener('click', (event) => { if (event.target === els.modal) closeModal(); });
    els.modal.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && !els.modalInput.hidden && event.target === els.modalInput) {
        event.preventDefault();
        submitModal();
        return;
      }
      if (event.key !== 'Tab') return;
      const focusable = Array.from(els.modal.querySelectorAll('button:not([disabled]), input:not([hidden]), textarea:not([hidden])'))
        .filter((node) => !node.hidden && node.getClientRects().length);
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    });

    els.lightboxClose.addEventListener('click', closeLightbox);
    els.lightbox.addEventListener('click', (event) => { if (event.target === els.lightbox) closeLightbox(); });

    els.registerForm.addEventListener('submit', (event) => { event.preventDefault(); register(); });
    els.adminForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const token = els.adminKey.value.trim();
      if (!token) { setError(els.adminError, 'Enter an operator token.'); return; }
      unlockAdmin(token);
    });

    document.addEventListener('pointerdown', (event) => {
      if (state.menu && !state.menu.contains(event.target)) closeMenu();
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        if (!els.modal.hidden) closeModal();
        closeMenu();
        closeDrawer();
        if (!els.lightbox.hidden) closeLightbox();
      }
    });
    window.addEventListener('resize', () => { closeMenu(); updateScrollButton(); });
    window.addEventListener('focus', () => {
      if (!state.ready) return;
      connectEventStream();
      if (!state.activeId) return;
      refreshMessages();
      loadConversations();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden || !state.ready) return;
      connectEventStream();
      if (!state.activeId) return;
      refreshMessages();
      loadConversations();
    });
    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').addEventListener) {
      window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);
    }

    setInterval(() => {
      if (!IS_OPERATOR || !state.ready || !state.activeId || !state.activeClaim) return;
      heartbeatClaim();
    }, CLAIM_HEARTBEAT_MS);

    window.addEventListener('pagehide', () => {
      closeEventStream(true);
      if (!IS_OPERATOR || !state.activeClaim) return;
      const claim = state.activeClaim;
      if (isMineClaim(claim) || isMain()) releaseClaimFor(claim.messageId, { keepalive: true });
    });

    let tick = 0;
    setInterval(() => {
      if (!state.ready) return;
      tick += 1;
      if (state.activeId) refreshMessages();
      if (tick % 3 === 0) loadConversations();
      if (IS_OPERATOR) pollPending();
    }, POLL_MS);
  }

  /* ---------- init ---------- */

  bindEvents();
  document.body.classList.toggle('is-operator', IS_OPERATOR);
  applyTheme();
  setCollapsed(storageGet(COLLAPSED_KEY) === '1' && window.innerWidth > 720);
  els.modelLabel.textContent = 'Neptune AI / ' + state.model;
  els.composerModel.textContent = 'Neptune AI / ' + state.model;
  renderSuggestions();
  updateHeader();
  updateSendState();
  setEmptyLayout(true, true);

  function useHeroMark() {
    if (!els.heroMark.hidden) return;
    els.heroLockup.hidden = true;
    els.heroMark.hidden = false;
  }
  els.heroLockup.addEventListener('error', useHeroMark);
  if (els.heroLockup.complete && !els.heroLockup.naturalWidth) useHeroMark();

  if (IS_OPERATOR) {
    els.visitorGate.hidden = true;
    els.appShell.hidden = true;
    els.adminGate.hidden = false;
    if (state.adminKey) resolveAdminSession();
    else requestAnimationFrame(() => els.adminKey.focus());
  } else if (state.userId) {
    startChat();
  } else {
    els.appShell.hidden = true;
    requestAnimationFrame(() => els.username.focus());
  }

  function renderSuggestions() {
    const prompts = [
      'How does this work?',
      'Why is the reply taking a while?',
      'Can you review an image I attach?'
    ];
    prompts.forEach((label) => {
      const button = el('button', 'suggestion');
      button.type = 'button';
      button.appendChild(el('span', '', label));
      button.addEventListener('click', () => {
        els.draft.value = label;
        resizeDraft();
        updateSendState();
        els.draft.focus();
      });
      els.suggestions.appendChild(button);
    });
  }
})();
