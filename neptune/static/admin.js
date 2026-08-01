const $ = (id) => document.getElementById(id);

let conversations = {};
let current = null;
let unread = {};

function escapeHtml(s) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function fmtSize(n) {
  if (n < 1024) return n + " B";
  if (n < 1024 * 1024) return (n / 1024).toFixed(1) + " KB";
  return (n / 1024 / 1024).toFixed(1) + " MB";
}

function beep() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.connect(g);
    g.connect(ctx.destination);
    o.frequency.value = 880;
    g.gain.setValueAtTime(0.12, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.5);
    o.start();
    o.stop(ctx.currentTime + 0.5);
  } catch (e) {}
}

function notify(name, text) {
  try {
    if ("Notification" in window && Notification.permission === "granted") {
      new Notification("Neptune AI - " + name, { body: text || "sent a photo or file" });
    }
  } catch (e) {}
}

function setTitle() {
  const total = Object.values(unread).reduce((a, b) => a + b, 0);
  document.title = total ? `(${total}) Neptune Console` : "Neptune Console";
}

function mediaHtml(m) {
  if (!m) return "";
  const src = "/media/" + encodeURIComponent(m.id);
  if ((m.mime || "").startsWith("image/")) {
    return `<img class="b-img" src="${src}" alt="photo">`;
  }
  return (
    `<a class="b-file" href="${src}" download="${escapeHtml(m.name)}">` +
    `<span class="b-file-icon">&#128196;</span>` +
    `<span class="b-file-meta"><span class="b-file-name">${escapeHtml(m.name)}</span>` +
    `<span class="b-file-size">${fmtSize(m.size)}</span></span></a>`
  );
}

function bubble(msg) {
  const cls = msg.role === "neptune" ? "neptune" : "mine";
  const div = document.createElement("div");
  div.className = "bubble " + cls;
  let inner = mediaHtml(msg.media);
  if (msg.text) inner += `<div class="b-text">${escapeHtml(msg.text)}</div>`;
  inner += `<div class="b-time">${escapeHtml(msg.time)}</div>`;
  div.innerHTML = inner;
  return div;
}

function renderThread() {
  $("thread-title").textContent = current ? "Chatting with " + current : "Select a conversation";
  const el = $("thread");
  el.innerHTML = "";
  (conversations[current] || []).forEach((m) => el.appendChild(bubble(m)));
  el.scrollTop = el.scrollHeight;
}

function renderSide() {
  const side = $("side");
  side.innerHTML = "";
  const names = Object.keys(conversations);
  if (!names.length) {
    side.innerHTML = '<div class="empty-side">No one has written yet.</div>';
    return;
  }
  names.forEach((n) => {
    const div = document.createElement("div");
    div.className = "side-item" + (n === current ? " active" : "");
    const count = unread[n] || 0;
    div.innerHTML =
      `<span class="side-name">${escapeHtml(n)}</span>` +
      (count ? `<span class="side-count">${count}</span>` : "");
    div.addEventListener("click", () => select(n));
    side.appendChild(div);
  });
}

function select(n) {
  current = n;
  unread[n] = 0;
  setTitle();
  renderSide();
  renderThread();
  $("reply").focus();
}

function enterConsole() {
  $("admin-login").hidden = true;
  $("admin-main").hidden = false;
  if ("Notification" in window && Notification.permission === "default") {
    Notification.requestPermission();
  }
  const es = new EventSource("/admin/events");
  es.addEventListener("init", (e) => {
    conversations = JSON.parse(e.data);
    Object.keys(conversations).forEach((n) => (unread[n] = 0));
    renderSide();
  });
  es.addEventListener("new", (e) => {
    const m = JSON.parse(e.data);
    if (!conversations[m.name]) conversations[m.name] = [];
    conversations[m.name].push(m.msg);
    if (current === m.name) {
      renderThread();
      renderSide();
    } else {
      unread[m.name] = (unread[m.name] || 0) + 1;
      renderSide();
      setTitle();
    }
    beep();
    notify(m.name, (m.msg.text || ""));
  });
}

function nowTime() {
  const d = new Date();
  return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
}

async function sendReply(text, media) {
  const res = await fetch("/admin/api/reply", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: current, text, media }),
  });
  if (!res.ok) return;
  conversations[current].push({ role: "neptune", text, time: nowTime(), ...(media ? { media } : {}) });
  renderThread();
}

async function replyText() {
  const text = $("reply").value.trim();
  if (!text || !current) return;
  $("reply").value = "";
  await sendReply(text, null);
}

async function replyMedia() {
  if (!current) return;
  const file = $("file-input").files[0];
  if (!file) return;
  $("file-input").value = "";
  const form = new FormData();
  form.append("file", file);
  let media;
  try {
    const res = await fetch("/api/upload", { method: "POST", body: form });
    if (!res.ok) return;
    media = (await res.json()).media;
  } catch (e) {
    return;
  }
  const text = $("reply").value.trim();
  $("reply").value = "";
  await sendReply(text, media);
}

async function login() {
  const res = await fetch("/admin/api/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ password: $("apw").value }),
  });
  if (!res.ok) {
    $("alogin-err").textContent = "Wrong password.";
    return;
  }
  enterConsole();
}

$("alogin-btn").addEventListener("click", login);
$("apw").addEventListener("keydown", (e) => {
  if (e.key === "Enter") login();
});
$("reply-btn").addEventListener("click", replyText);
$("reply").addEventListener("keydown", (e) => {
  if (e.key === "Enter") replyText();
});
$("attach-btn").addEventListener("click", () => $("file-input").click());
$("file-input").addEventListener("change", replyMedia);

fetch("/admin/api/me")
  .then((r) => (r.ok ? enterConsole() : null))
  .catch(() => {});
