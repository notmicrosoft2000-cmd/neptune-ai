const $ = (id) => document.getElementById(id);

const loginView = $("login-view");
const chatView = $("chat-view");
const messagesEl = $("messages");

let thread = [];
let es = null;

function escapeHtml(s) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function fmtSize(n) {
  if (n < 1024) return n + " B";
  if (n < 1024 * 1024) return (n / 1024).toFixed(1) + " KB";
  return (n / 1024 / 1024).toFixed(1) + " MB";
}

async function login() {
  const res = await fetch("/api/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: $("name").value.trim(), password: $("pw").value }),
  });
  if (!res.ok) {
    $("login-err").textContent = "Wrong name or password.";
    return;
  }
  enterChat();
}

function enterChat() {
  loginView.hidden = true;
  chatView.hidden = false;
  $("input").focus();
  connect();
}

function connect() {
  es = new EventSource("/events");
  es.addEventListener("init", (e) => {
    thread = JSON.parse(e.data);
    render();
  });
  es.addEventListener("message", (e) => {
    thread.push(JSON.parse(e.data));
    render();
  });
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
  const cls = msg.role === "friend" ? "mine" : "neptune";
  const div = document.createElement("div");
  div.className = "bubble " + cls;
  let inner = mediaHtml(msg.media);
  if (msg.text) inner += `<div class="b-text">${escapeHtml(msg.text)}</div>`;
  inner += `<div class="b-time">${escapeHtml(msg.time)}</div>`;
  div.innerHTML = inner;
  return div;
}

function thinking() {
  const div = document.createElement("div");
  div.className = "bubble neptune thinking";
  div.innerHTML = `<div class="dots"><span></span><span></span><span></span></div>`;
  return div;
}

function render() {
  messagesEl.innerHTML = "";
  thread.forEach((m) => messagesEl.appendChild(bubble(m)));
  if (thread.length && thread[thread.length - 1].role === "friend") {
    messagesEl.appendChild(thinking());
  }
  messagesEl.scrollTop = messagesEl.scrollHeight;
}

async function sendText() {
  const text = $("input").value.trim();
  if (!text) return;
  $("input").value = "";
  await fetch("/api/send", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text }),
  });
}

async function uploadAndSend(file) {
  const form = new FormData();
  form.append("file", file);
  let media;
  try {
    const res = await fetch("/api/upload", { method: "POST", body: form });
    if (!res.ok) {
      const j = await res.json().catch(() => ({}));
      alert("Upload failed: " + (j.error || "error"));
      return;
    }
    media = (await res.json()).media;
  } catch (e) {
    alert("Upload failed.");
    return;
  }
  const text = $("input").value.trim();
  $("input").value = "";
  await fetch("/api/send", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, media }),
  });
}

$("login-btn").addEventListener("click", login);
$("pw").addEventListener("keydown", (e) => {
  if (e.key === "Enter") login();
});
$("send-btn").addEventListener("click", sendText);
$("input").addEventListener("keydown", (e) => {
  if (e.key === "Enter") sendText();
});
$("attach-btn").addEventListener("click", () => $("file-input").click());
$("file-input").addEventListener("change", (e) => {
  if (e.target.files.length) uploadAndSend(e.target.files[0]);
  e.target.value = "";
});

fetch("/api/me")
  .then((r) => (r.ok ? enterChat() : null))
  .catch(() => {});
