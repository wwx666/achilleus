# vless-ws-clean

Clean, from-scratch VLESS over WebSocket on Vercel Functions (Next.js App Router).

- `app/api/ws/route.js` — WebSocket upgrade via `@vercel/functions`, VLESS header parsing in `lib/vless.js`, TCP relay with `node:net`.
- `app/api/health/route.js` — health check.
- `vercel.json` — region `hnd1`, Fluid compute, `maxDuration` 60 for the WS route.

## Env

Set in Vercel, never commit it:

- `VLESS_UUID` — the VLESS UUID, e.g. a v4 UUID.

## Client

`vless://<UUID>@<host>:443?encryption=none&security=tls&sni=<host>&type=ws&host=<host>&path=%2Fapi%2Fws#vless-ws-clean`

TCP only. UDP / MUX are rejected.
