import argparse
import hmac
import json
import mimetypes
import os
import queue
import re
import secrets
import socket
import threading
import time
import uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

HERE = os.path.dirname(os.path.abspath(__file__))
DATA_FILE = os.path.join(HERE, "neptune_data.json")
UPLOAD_DIR = os.path.join(HERE, "uploads")
MAX_UPLOAD = 25 * 1024 * 1024
STATIC = {
    "/": "static/index.html",
    "/style.css": "static/style.css",
    "/chat.js": "static/chat.js",
    "/admin": "static/admin.html",
    "/admin/style.css": "static/style.css",
    "/admin/admin.js": "static/admin.js",
}

FRIEND_PASS = ""
ADMIN_PASS = ""
PORT = 8080

conversations = {}
conv_lock = threading.Lock()
client_lock = threading.Lock()
friend_clients = {}
admin_clients = []
sessions = {}
FILES = {}


def lan_ip():
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(("8.8.8.8", 80))
        return s.getsockname()[0]
    except OSError:
        return "127.0.0.1"
    finally:
        s.close()


def save_data():
    with conv_lock:
        data = json.dumps(conversations, ensure_ascii=False, indent=2)
    with open(DATA_FILE, "w", encoding="utf-8") as fh:
        fh.write(data)


def load_data():
    global conversations
    try:
        with open(DATA_FILE, "r", encoding="utf-8") as fh:
            conversations = json.load(fh)
    except (OSError, json.JSONDecodeError):
        conversations = {}


def scan_files():
    global FILES
    FILES = {}
    if not os.path.isdir(UPLOAD_DIR):
        return
    for f in os.listdir(UPLOAD_DIR):
        path = os.path.join(UPLOAD_DIR, f)
        if os.path.isfile(path):
            FILES[f] = {"id": f, "size": os.path.getsize(path)}


def save_upload(orig_name, data):
    safe = os.path.basename(orig_name or "file").replace("/", "_").replace("\\", "_").strip()
    if not safe or safe in (".", ".."):
        safe = "file"
    file_id = "{}_{}".format(uuid.uuid4().hex[:8], safe)
    path = os.path.join(UPLOAD_DIR, file_id)
    with open(path, "wb") as fh:
        fh.write(data)
    mime = mimetypes.guess_type(safe)[0] or "application/octet-stream"
    FILES[file_id] = {"id": file_id, "size": len(data)}
    return {"id": file_id, "name": safe, "size": len(data), "mime": mime}


def parse_multipart(content_type, body):
    m = re.search(r'boundary="?([^";]+)"?', content_type)
    if not m:
        return {}
    boundary = ("--" + m.group(1)).encode()
    result = {}
    for chunk in body.split(boundary):
        chunk = chunk.strip(b"\r\n")
        if not chunk or chunk == b"--":
            continue
        if b"\r\n\r\n" not in chunk:
            continue
        head, _, payload = chunk.partition(b"\r\n\r\n")
        name = None
        filename = None
        for line in head.split(b"\r\n"):
            if not line.lower().startswith(b"content-disposition:"):
                continue
            text = line.decode("utf-8", "replace")
            nm = re.search(r'name="([^"]*)"', text)
            if nm:
                name = nm.group(1)
            fm = re.search(r'filename="([^"]*)"', text)
            if fm:
                filename = fm.group(1)
        if name:
            result[name] = {"filename": filename, "data": payload}
    return result


def make_session(kind, name):
    token = uuid.uuid4().hex
    sessions[token] = {"kind": kind, "name": name, "seen": time.time()}
    return token


def check_session(cookie_val):
    s = sessions.get(cookie_val)
    if not s:
        return None
    s["seen"] = time.time()
    return s


def payload(event, data):
    return "event: {}\ndata: {}\n\n".format(event, json.dumps(data, ensure_ascii=False))


def broadcast_friend(name, event, data):
    with client_lock:
        clients = list(friend_clients.get(name, []))
    msg = payload(event, data)
    for c in clients:
        try:
            c["queue"].put_nowait(msg)
        except queue.Full:
            pass


def broadcast_admin(event, data):
    with client_lock:
        clients = list(admin_clients)
    msg = payload(event, data)
    for c in clients:
        try:
            c["queue"].put_nowait(msg)
        except queue.Full:
            pass


def add_friend_message(name, text, media=None):
    msg = {"role": "friend", "text": text, "time": time.strftime("%H:%M")}
    if media:
        msg["media"] = media
    with conv_lock:
        conversations.setdefault(name, []).append(msg)
    save_data()
    broadcast_friend(name, "message", msg)
    broadcast_admin("new", {"name": name, "msg": msg})
    return msg


def add_neptune_reply(name, text, media=None):
    msg = {"role": "neptune", "text": text, "time": time.strftime("%H:%M")}
    if media:
        msg["media"] = media
    with conv_lock:
        conversations.setdefault(name, []).append(msg)
    save_data()
    broadcast_friend(name, "message", msg)
    return msg


def valid_media(media):
    if not media or not isinstance(media, dict):
        return None
    fid = str(media.get("id") or "")
    info = FILES.get(fid)
    if not info:
        return None
    return {
        "id": fid,
        "name": fid.split("_", 1)[1] if "_" in fid else fid,
        "size": info["size"],
        "mime": mimetypes.guess_type(fid)[0] or "application/octet-stream",
    }


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, fmt, *args):
        return

    def cookie_val(self, name):
        for part in self.headers.get("Cookie", "").split(";"):
            part = part.strip()
            if part.startswith(name + "="):
                return part[len(name) + 1:]
        return None

    def read_json(self):
        length = int(self.headers.get("Content-Length", 0))
        try:
            return json.loads(self.rfile.read(length).decode("utf-8"))
        except (json.JSONDecodeError, UnicodeDecodeError):
            return {}

    def send_obj(self, code, obj, ctype="application/json", headers=None):
        if isinstance(obj, bytes):
            body = obj
        else:
            body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        for k, v in (headers or {}).items():
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write(body)

    def serve_static(self, rel):
        try:
            with open(os.path.join(HERE, rel), "rb") as fh:
                body = fh.read()
        except OSError:
            self.send_obj(404, {"error": "not found"})
            return
        if rel.endswith(".css"):
            ctype = "text/css"
        elif rel.endswith(".js"):
            ctype = "application/javascript"
        else:
            ctype = "text/html"
        self.send_obj(200, body, ctype=ctype)

    def sse_headers(self):
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream")
        self.send_header("Cache-Control", "no-cache")
        self.send_header("Connection", "keep-alive")
        self.end_headers()

    def sse_loop(self, c):
        try:
            while True:
                try:
                    msg = c["queue"].get(timeout=15)
                    self.wfile.write(msg.encode("utf-8"))
                    self.wfile.flush()
                except queue.Empty:
                    self.wfile.write(b": keepalive\n\n")
                    self.wfile.flush()
        except (BrokenPipeError, ConnectionResetError, OSError):
            pass

    def any_session(self):
        s = check_session(self.cookie_val("npt_sess"))
        if s:
            return s
        return check_session(self.cookie_val("npt_admin"))

    def do_GET(self):
        path = urlparse(self.path).path
        if path in STATIC:
            self.serve_static(STATIC[path])
            return
        if path == "/api/me":
            sess = check_session(self.cookie_val("npt_sess"))
            if not sess:
                self.send_obj(401, {"error": "not logged in"})
                return
            self.send_obj(200, {"name": sess["name"]})
            return
        if path == "/admin/api/me":
            sess = check_session(self.cookie_val("npt_admin"))
            if not sess:
                self.send_obj(401, {"error": "not logged in"})
                return
            self.send_obj(200, {"ok": True})
            return
        if path.startswith("/media/"):
            self.serve_media(path[len("/media/"):])
            return
        if path == "/events":
            self.friend_events()
            return
        if path == "/admin/events":
            self.admin_events()
            return
        self.send_obj(404, {"error": "not found"})

    def serve_media(self, fid):
        if not self.any_session():
            self.send_obj(401, {"error": "not logged in"})
            return
        if not re.fullmatch(r"[A-Za-z0-9_.-]+", fid):
            self.send_obj(404, {"error": "bad id"})
            return
        path = os.path.join(UPLOAD_DIR, fid)
        try:
            with open(path, "rb") as fh:
                body = fh.read()
        except OSError:
            self.send_obj(404, {"error": "no such file"})
            return
        ctype = mimetypes.guess_type(fid)[0] or "application/octet-stream"
        self.send_obj(
            200,
            body,
            ctype=ctype,
            headers={
                "Content-Disposition": 'inline; filename="{}"'.format(
                    fid.split("_", 1)[1] if "_" in fid else fid
                )
            },
        )

    def do_POST(self):
        path = urlparse(self.path).path
        if path == "/api/login":
            body = self.read_json()
            name = (body.get("name") or "").strip()[:30]
            password = body.get("password") or ""
            if not name or not hmac.compare_digest(password, FRIEND_PASS):
                self.send_obj(401, {"error": "wrong name or password"})
                return
            token = make_session("friend", name)
            self.send_obj(
                200,
                {"ok": True, "name": name},
                headers={"Set-Cookie": "npt_sess={}; Path=/; Max-Age=86400".format(token)},
            )
            return
        if path == "/api/send":
            sess = check_session(self.cookie_val("npt_sess"))
            if not sess:
                self.send_obj(401, {"error": "not logged in"})
                return
            body = self.read_json()
            text = (body.get("text") or "").strip()[:2000]
            media = valid_media(body.get("media"))
            if not text and not media:
                self.send_obj(400, {"error": "empty message"})
                return
            add_friend_message(sess["name"], text, media)
            self.send_obj(200, {"ok": True})
            return
        if path == "/api/upload":
            if not self.any_session():
                self.send_obj(401, {"error": "not logged in"})
                return
            length = int(self.headers.get("Content-Length", 0))
            if length > MAX_UPLOAD:
                self.send_obj(413, {"error": "file too big (max 25 MB)"})
                return
            body = self.rfile.read(length)
            parts = parse_multipart(self.headers.get("Content-Type", ""), body)
            if "file" not in parts:
                self.send_obj(400, {"error": "no file"})
                return
            media = save_upload(parts["file"]["filename"], parts["file"]["data"])
            self.send_obj(200, {"ok": True, "media": media})
            return
        if path == "/admin/api/login":
            password = self.read_json().get("password") or ""
            if not hmac.compare_digest(password, ADMIN_PASS):
                self.send_obj(401, {"error": "wrong password"})
                return
            token = make_session("admin", "admin")
            self.send_obj(
                200,
                {"ok": True},
                headers={"Set-Cookie": "npt_admin={}; Path=/; Max-Age=86400".format(token)},
            )
            return
        if path == "/admin/api/reply":
            sess = check_session(self.cookie_val("npt_admin"))
            if not sess:
                self.send_obj(401, {"error": "not logged in"})
                return
            body = self.read_json()
            name = (body.get("name") or "").strip()[:30]
            text = (body.get("text") or "").strip()[:1000]
            media = valid_media(body.get("media"))
            with conv_lock:
                exists = name in conversations
            if not exists:
                self.send_obj(404, {"error": "no such person"})
                return
            if not text and not media:
                self.send_obj(400, {"error": "empty reply"})
                return
            add_neptune_reply(name, text, media)
            self.send_obj(200, {"ok": True})
            return
        self.send_obj(404, {"error": "not found"})

    def friend_events(self):
        sess = check_session(self.cookie_val("npt_sess"))
        if not sess:
            self.send_obj(401, {"error": "not logged in"})
            return
        name = sess["name"]
        c = {"queue": queue.Queue(maxsize=500)}
        with client_lock:
            friend_clients.setdefault(name, []).append(c)
        self.sse_headers()
        try:
            with conv_lock:
                thread = list(conversations.get(name, []))
            self.wfile.write(payload("init", thread).encode("utf-8"))
            self.wfile.flush()
            self.sse_loop(c)
        finally:
            with client_lock:
                lst = friend_clients.get(name, [])
                if c in lst:
                    lst.remove(c)

    def admin_events(self):
        sess = check_session(self.cookie_val("npt_admin"))
        if not sess:
            self.send_obj(401, {"error": "not logged in"})
            return
        c = {"queue": queue.Queue(maxsize=2000)}
        with client_lock:
            admin_clients.append(c)
        self.sse_headers()
        try:
            with conv_lock:
                data = {k: list(v) for k, v in conversations.items()}
            self.wfile.write(payload("init", data).encode("utf-8"))
            self.wfile.flush()
            self.sse_loop(c)
        finally:
            with client_lock:
                if c in admin_clients:
                    admin_clients.remove(c)


def main():
    global FRIEND_PASS, ADMIN_PASS, PORT
    ap = argparse.ArgumentParser(description="Neptune AI - the AI that is you")
    ap.add_argument("--port", type=int, default=8080)
    ap.add_argument("--pass", dest="fpass", default=None, help="password your friends use")
    ap.add_argument("--admin", default=None, help="password for your secret console")
    args = ap.parse_args()

    PORT = args.port
    FRIEND_PASS = args.fpass or secrets.token_urlsafe(4)
    ADMIN_PASS = args.admin or secrets.token_urlsafe(4)
    os.makedirs(UPLOAD_DIR, exist_ok=True)
    load_data()
    scan_files()

    ip = lan_ip()
    httpd = ThreadingHTTPServer(("0.0.0.0", PORT), Handler)
    print("Neptune AI is online.")
    print("  Friends log in at:  http://{}:{}/".format(ip, PORT))
    print("  YOUR SECRET CONSOLE: http://{}:{}/admin".format(ip, PORT))
    print("  Friend password:    {}".format(FRIEND_PASS))
    print("  Console password:   {}".format(ADMIN_PASS))
    print("  Keep the console open and you'll get pinged when someone writes.")
    print("  Press Ctrl+C to stop.")
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\nBye.")
    finally:
        httpd.server_close()


if __name__ == "__main__":
    main()
