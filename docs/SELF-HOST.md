# Self-host Yahtzee

No hosting account, authentication provider or existing installation is required. The server serves the web assets, API and WebSocket endpoint on the same origin. The database is created on first start.

## Run locally

Requires Node.js 26 and JDK 17 for the Kotlin/JS build.

```sh
npm ci
npm run build
npm start
# http://127.0.0.1:4581/
```

Local data goes to the ignored `data/` directory, not into source control. To open another test server, set `PORT` and a separate `YAHTZEE_DATA_DIR`.

## Offline and static-only mode

`dist/site/` can also be served by any static server for computer opponents and pass-and-play. Online features require the Yahtzee server and are not available on a static-only copy. Use HTTPS or localhost: browsers restrict service workers to secure contexts. Let the first load finish and keep this site's browser data; after assets are cached, the offline modes and saved games remain available even if the server is unreachable. They do not download remote assets. Clearing site data removes those local saves.

## Deploy your own internet-facing instance

1. Build on a trusted machine with the JDK and Node. Copy `dist/`, `server/`, `lib/`, `package.json` and `package-lock.json` to your server, then run `npm ci --omit=dev`. Run the app as its own unprivileged user.
2. Run `npm start` from that directory with a persistent writable data directory. Use a TLS reverse proxy, such as a proxy you already run, to reach the app on its private port. Allow WebSocket upgrades for `/ws` and preserve the browser's Origin header. Prefer a dedicated hostname and serve at its root.
3. Set `YAHTZEE_PUBLIC_URL=https://dice.example.net/` to the exact public URL. Use `YAHTZEE_DATA_DIR=/var/lib/yahtzee` for the database and `PORT=4581` for the private listener. The default `HOST` is `127.0.0.1`. If mounting below a prefix, include the prefix in `YAHTZEE_PUBLIC_URL` and have the proxy strip it before forwarding. Configure `YAHTZEE_TRUST_LOCAL_PROXY=1` only if a local proxy is the sole entry point and overwrites `X-Real-IP` with the actual client address.
4. Verify `GET /api/health`, then open the HTTPS page, create two test accounts, open/join a room, roll a die and confirm the second browser sees the change. Restart the process and reconnect to the same table. Production credentials and saved matches are not included in this repository.
5. Keep backups. To take a consistent snapshot, stop the app before copying the entire database directory, or use SQLite's supported live-backup tooling. Keep backups out of the web root and restrict their access.

## Link previews

The bundled preview is a real desktop-game screenshot. With `YAHTZEE_PUBLIC_URL` set, the server writes the full canonical and image URLs into the first HTML response. A static-only deployment can set `YAHTZEE_SHARE_URL=https://dice.example.net/` when running `npm run build` for the same result. Neither setting contacts any external service, and both are optional.

This app uses local password accounts and private per-table chat. It does not provide email verification, password recovery, a public moderation console, or automatic account deletion. Plan operations and moderation before allowing untrusted public signups. This does not affect local guest play.

## Upgrading an existing installation

Back up the server data directory before updating. Keep the public origin and path stable so existing cookies and installed web apps keep their saved state; do not clear browser data. The lobby update adds a SQLite table on startup, without replacing existing accounts, rooms or records. It adds a shared lobby chat (including guest posts), public-room spectators and reactions. Treat messages in public rooms and lobby chat as public to that installation. Locked tables keep their invite code out of the public roster.

For guests and pass-and-play, game saves, local records and the audio preference stay in the browser. After an update, load once while online to let the new offline bundle finish caching before testing an offline restart.
