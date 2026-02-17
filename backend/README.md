# Local Backend (Mexico Bingo)

This backend is a local scaffold for the downloaded frontend.
It now runs in local-only mode with:

- No database dependency
- No auth/session verification checks
- In-memory game/user state only (resets when server restarts)

## Run

```bash
cd backend
npm install
npm start
```

It starts on `http://localhost:8080` (or `PORT=<port>`) and serves:

- Static files from `../www.playwinmobi.com`
- Ark HTTP endpoints: `/`, `/login`, `/auth`, `/command`, `/drtcmd`
- WebSocket endpoint: `ws://localhost:8080/ws`

## Open Frontend

Use backend mode query flag:

`http://localhost:8080/Game/S134-MexicoBingo/7499.0/web-mobile/index.html?backend=1`

Without `?backend=1`, the page keeps the old static UI stub mode.
