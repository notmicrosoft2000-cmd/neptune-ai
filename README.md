# Neptune AI

Neptune AI is a chat app where a human operator writes the answers. There is no automatic model behind it. The server uses Node.js built-ins only, so there is nothing to install and no build step.

## Documentation

- [ARCHITECTURE.md](docs/ARCHITECTURE.md) — data model, HTTP API, auth, reply flow, claims, persistence, invariants.
- [FRONTEND.md](docs/FRONTEND.md) — DOM, client state, rendering, motion, and browser flows.
- [OPERATIONS.md](docs/OPERATIONS.md) — WispByte setup, GitHub updates, tokens, backups, troubleshooting.

## Run

```bash
node server.js
```

The app listens on port 3000 by default. Open these two URLs:

- Visitor chat: http://localhost:3000
- Operator view: http://localhost:3000/admin

Both URLs show the same chat page. The operator view adds a key gate and tools for answering visitors. The default operator key is `neptune-admin`. Enter that key in the operator view when prompted.

To change the port or the key, set environment variables:

```bash
PORT=4000 ADMIN_KEY=my-secret node server.js
```

The current URLs, port, and key are printed in the terminal when the server starts.

## Share it through VS Code Port Forwarding

1. Run `node server.js` in the VS Code terminal.
2. Open the Ports view. Use Command Palette, then "Ports: Focus on Ports View", or select the PORTS tab next to TERMINAL.
3. Select "Forward a Port", enter `3000`, and press Enter. Sign in with GitHub if VS Code asks.
4. Right-click port 3000, choose "Port Visibility", then choose "Public". Without this, visitors are asked to sign in with your GitHub account.
5. Hover over the "Forwarded Address" for port 3000 and copy it. That address is the visitor URL. The operator URL is that address followed by `/admin`.

## Operator identities

There are three fixed identities. All three can answer chats and use the operator tools; only MAIN can issue tokens.

| Identity | Token |
|---|---|
| Neptune AI - MAIN | `ADMIN_KEY` environment variable, default `neptune-admin` |
| Kasa AI | Generated or replaced by MAIN in `/admin` → More → Operator accounts… |
| Leo AI | Generated or replaced by MAIN in `/admin` → More → Operator accounts… |

Each person opens `/admin` and signs in with their own token. The browser remembers that token in local storage for that browser profile. Signing in on a different device means entering the token again.

Visitor identity works the same way: after registration, the visitor ID and name are saved in browser local storage (`neptune.userId` and `neptune.username`). No cookie or server login is involved. Clearing site data or switching browsers means registering again.

## Deploy on WispByte

WispByte's free server is a good fit: no card required, 512 MB RAM, 1 GB disk, and it stays online. Log in at least once every 14 days so the server is not archived.

1. Create a free **Node.js** server at `wispbyte.com/client`.
2. Open **Console → Server info → Address**. Copy the port after the colon. Example: if the address is `node123.wispbyte.com:18432`, the port is `18432`.
3. Upload these files through **Files** or SFTP:
   - `server.js`
   - `package.json`
   - `public/index.html`
   - the whole `public/assets/` folder
   - `data/store.json` if you want to keep the local operator tokens and any existing chats
4. In **Startup**, set these variables:
   - `PORT` = the port from step 2
   - `ADMIN_KEY` = a strong MAIN token, not the default
   - `JS_FILE=server.js` if the Node egg asks for an entry file; if it instead offers a startup command, use `node server.js`
5. Start the server. The console prints the visitor URL and the operator URL. The visitor URL is the WispByte address; the operator URL is that address plus `/admin`.
6. Open `/admin`, sign in with your `ADMIN_KEY`, then use **More → Operator accounts…** to generate Kasa and Leo tokens.

Do not share `data/store.json`: it contains operator tokens.

### Use `ai.neptuneproductions.dpdns.org`

WispByte does not reliably support custom domains on free servers, so use Cloudflare's free Worker as a reverse proxy.

1. Add `neptuneproductions.dpdns.org` to Cloudflare and change its nameservers at DigitalPlat to the ones Cloudflare gives you.
2. In Cloudflare DNS, create an `A` record named `ai` pointing to `192.0.2.1` and leave it proxied (orange cloud). The Worker route will handle the actual request.
3. Create a Worker named `neptune-ai-proxy` and replace its code with:

```js
const ORIGIN = 'https://NODE.wispbyte.com:PORT';

export default {
  async fetch(request) {
    const url = new URL(request.url);
    const origin = new URL(ORIGIN);
    const target = new URL(url.pathname + url.search, origin);
    const init = {
      method: request.method,
      headers: request.headers,
      redirect: 'manual',
    };
    if (!['GET', 'HEAD'].includes(request.method)) init.body = request.body;
    const upstream = await fetch(target, init);
    const response = new Response(upstream.body, upstream);
    response.headers.set('Cache-Control', 'no-store');
    return response;
  }
};
```

Replace `NODE` and `PORT` with the values from WispByte. If `https://NODE.wispbyte.com:PORT` does not work in a browser, change `ORIGIN` to `http://NODE.wispbyte.com:PORT`.

4. In the Worker, open **Triggers → Routes → Add route** and use `ai.neptuneproductions.dpdns.org/*`.
5. Visit `https://ai.neptuneproductions.dpdns.org` and `/admin`. Cloudflare provides the public certificate.

## Data

The server stores users, conversations, and messages in `data/store.json`. It writes the file after each change, so data survives a server restart. Delete `data/store.json` to start with a fresh, empty app. The server creates the `data` directory when it starts if the directory is missing.

If the store file is damaged, the server logs a warning and starts with empty data.

## Hosting and updating on WispByte

Source code lives at `https://github.com/notmicrosoft2000-cmd/neptune-ai`. The repo is public so WispByte can fetch it without GitHub credentials. It contains only code: `data/` and `.env` are ignored, so live chats and operator tokens are never uploaded and never overwritten by a deployment.

Use WispByte's GitHub feature to deploy `notmicrosoft2000-cmd/neptune-ai`, branch `main`, into `/home/container`. Let WispByte handle the clone and updates. The startup command should only start the app:

```bash
cd /home/container && PORT=12105 ADMIN_KEY='replace-with-your-token' /usr/local/bin/node server.js
```

Replace `12105` with the allocated port and `replace-with-your-token` with the MAIN token. No `npm install` is needed because the app has no dependencies. Hardcoding the port and token is deliberate: the WispByte Node egg does not reliably inject them from its variable panel into this process.

To ship an update: commit and push on the local machine, then use WispByte's GitHub **Redeploy/Update** action or restart the server if its integration refreshes on boot.

```bash
git add -A
git commit -m "Describe the change"
git push
```

Keep `data/store.json` uploaded in WispByte once at `/home/container/data/store.json`. It is not part of the repo, so it survives every deployment.
