# Neptune AI operations

This file is the runbook for hosting, identity, updates, backups, and failure recovery. For how the code works, read [ARCHITECTURE.md](ARCHITECTURE.md) and [FRONTEND.md](FRONTEND.md).

## Source of truth

| Thing | Lives in | In Git? |
|---|---|---|
| Server and frontend code | GitHub `notmicrosoft2000-cmd/neptune-ai`, branch `main` | Yes |
| Live chats, users, bans, notice settings, operator tokens | `data/store.json` on the host | **No** — `.gitignore` ignores `data/` |
| Local environment values | `.env` on the local machine | **No** — `.gitignore` ignores `.env` |
| Local machine tokens | `data/store.json` on the local machine | No |

Never commit `data/store.json` or `.env`. They contain tokens and user data, and a Git pull on the host would overwrite live data.

Repository: `https://github.com/notmicrosoft2000-cmd/neptune-ai`

## Run locally

```bash
cd "/home/neptune/Documents/Projects/Neptune AI"
node server.js
```

Optional environment variables:

```bash
PORT=4000 ADMIN_KEY=my-secret node server.js
```

The console prints the visitor URL, operator URL, active admin key, bind address, and data directory. Node 18 or newer is required. There are no npm dependencies; `npm install` is a no-op and `npm start` runs `node server.js`.

## Host on WispByte

Free plan, Node.js image, 512 MB RAM, 1 GB disk, no card required. The process runs continuously; log in to the WispByte panel at least once every 14 days or the server can be archived.

### First boot

1. Create a free Node.js server.
2. Open **Console → Server info → Address** and note the allocated port. Example: `12105`.
3. Configure WispByte's GitHub feature with repository `notmicrosoft2000-cmd/neptune-ai`, branch `main`, and deploy path `/home/container`. The repo is public, so WispByte can fetch it without credentials. Let WispByte handle the initial clone and later updates; do not put `git clone` in the startup command.
4. In **Startup → Startup Command**, use the start-only command:

```bash
cd /home/container && PORT=12105 ADMIN_KEY='replace-with-your-token' /usr/local/bin/node server.js
```

Replace `12105` with the allocated port and `replace-with-your-token` with the MAIN token. No `npm install` is needed because the app has no dependencies. Hardcoding both values is deliberate: the WispByte Node egg does not reliably inject `PORT` or `ADMIN_KEY` from its variable panel into this process.

5. Upload `data/store.json` once through WispByte **Files**, into `/home/container/data/store.json`. The repo does not contain it, so the GitHub deployment will not create it. If it is missing the server starts empty and Kasa/Leo tokens must be regenerated.
6. Start the server. The console must end with `Listening on 0.0.0.0:<allocated port>`.
7. Open the WispByte subdomain. `/admin` is the operator URL.

Expected layout after first boot:

```text
/home/container/
├── .gitignore                 (or .git/ if WispByte keeps a checkout)
├── README.md
├── docs/
├── server.js
├── package.json
├── data/
│   └── store.json          ← uploaded manually, never pulled
└── public/
    ├── index.html
    └── assets/
        ├── app.js
        ├── styles.css
        ├── markdown.js
        ├── neptune-mark.png
        └── neptune-lockup.png
```

Do not edit `server.js`, `public/`, or `README.md` inside the WispByte file editor. The next GitHub deployment, or a restart that refreshes it, restores the GitHub version and discards those edits. `data/store.json` is safe to leave alone.

### Updates

From the local machine:

```bash
cd "/home/neptune/Documents/Projects/Neptune AI"
git add -A
git commit -m "Describe the change"
git push
```

Then use WispByte's GitHub **Redeploy/Update** action. If the integration refreshes on boot, a normal **Restart** is enough. The startup command only runs Node. If the deployment fails because of local modifications on the host, restore the tracked files from GitHub in WispByte rather than forcing a push from local.

### Identity and tokens

Three fixed operator identities:

| Identity | Token source |
|---|---|
| Neptune AI - MAIN | `ADMIN_KEY` environment variable; local default `neptune-admin` |
| Kasa AI | `operators.kasa.token` in `data/store.json` |
| Leo AI | `operators.leo.token` in `data/store.json` |

All three can answer any visitor and use every operator tool. Only MAIN can open **More → Operator accounts…** to generate or replace Kasa/Leo tokens. Regenerating a token invalidates the old one immediately.

Operators open `/admin` and paste their token into the gate. The browser stores it in `localStorage` under `neptune.adminKey`, so it survives reloads on that device. Visitors are registered by name only; `neptune.userId` and `neptune.username` in `localStorage` keep them identified on that device. There are no cookies and no cross-device account system.

### Custom domain

WispByte free servers do not reliably support custom domains and a CNAME to WispByte often fails with `CNAME Cross User Banned`. Use a free Cloudflare Worker as a reverse proxy:

1. Add `neptuneproductions.dpdns.org` to Cloudflare and point its nameservers at Cloudflare.
2. Add a proxied `A` record named `ai` with any placeholder IP such as `192.0.2.1`.
3. Create a Worker with `const ORIGIN = '<the WispByte origin>'` and forward `pathname + search`, method, headers, and body. Use `http://` for a raw IP:port origin and `https://` where a certificate exists.
4. Add route `ai.neptuneproductions.dpdns.org/*`.
5. Visit `https://ai.neptuneproductions.dpdns.org` and `/admin`. Cloudflare supplies HTTPS.

Until that works, use the WispByte subdomain directly.

## Backup, restore, reset

`data/store.json` is the entire database. Back it up by downloading it from WispByte **Files** or by copying it locally.

- **Restore:** upload the saved file back to `/home/container/data/store.json` and restart.
- **Reset:** delete `data/store.json` and restart. The server recreates `data/` and starts empty. MAIN still comes from `ADMIN_KEY`; Kasa/Leo must be regenerated.
- **Corrupt file:** the server logs a warning and starts with empty data. Restore from backup.

Claims are intentionally in memory only and are never written to the store. A restart drops all active claims.

## Troubleshooting

| Symptom | Cause and fix |
|---|---|
| WispByte says "Web server isn't running" | The process is not bound to the allocated port. Check console for `Listening on 0.0.0.0:<port>`. Hardcode `PORT=<allocated port>` in the startup command. |
| Console shows `localhost:3000` | `PORT` was not applied. Hardcode it in the startup command as shown above. |
| Console still runs `index.js` | Startup command did not save. Replace the last command with `node /home/container/server.js`. |
| `npm ERR! 404 ... NODE_PACKAGES` | Leftover default WispByte command. Use the start-only command above. Harmless, but remove it. |
| Console stops at `Username for 'https://github.com'` | A manual `git clone` is still in the startup command or the repo is private. Remove the clone and use WispByte's GitHub feature with the public repo. |
| `EADDRINUSE` | Another process holds the port. Stop and start the server again. |
| Site and `/admin` show `Not found`, but `/api/health` returns 200 | `public/index.html` or `public/assets/` is missing. Run WispByte's GitHub **Redeploy/Update**, or upload the exact paths listed above. |
| Assets 404, HTML loads | `public/assets/` was uploaded to the wrong level. It must be `public/assets/`, not `assets/` at root and not `public/public/assets/`. |
| MAIN token rejected | You are entering the local default, not the host's `ADMIN_KEY`. Read the `Admin key:` line in the console. |
| Kasa/Leo tokens rejected | `data/store.json` was not uploaded, or someone regenerated them. Sign in as MAIN and use **More → Operator accounts…**. |
| Two operators both try to answer | This is prevented by reply claims. See [ARCHITECTURE.md](ARCHITECTURE.md). If a claim is stuck, MAIN can release it; otherwise wait up to 60 seconds for expiry. |
| Browser notifications do nothing | Each operator must click **More → Enable notifications…** and allow permission. Notification APIs require HTTPS. |

## Quick health check

```bash
curl -sS https://<your-host>/api/health
```

Returns `{"ok":true,...}`. Then check `/` and `/admin` return HTML, and `/assets/app.js` returns JavaScript.

## Verification before shipping an update

1. `node --check server.js`
2. `node --check public/assets/app.js`
3. `node --check public/assets/markdown.js`
4. Exercise the affected flow in a browser at both `/` and `/admin`.
5. Confirm no console errors in the browser.
6. Commit, push, restart the host, and re-check `/api/health`.

Run API tests only against an isolated `DATA_DIR` copy so local `data/store.json` is never seeded with test chats.
