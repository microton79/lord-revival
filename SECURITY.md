# Security

LORD Revival is a hobby BBS-style game: no accounts beyond an in-game hero, no
payment data, no third-party services. This page says what is in scope, what is
already hardened, and which risks are accepted on purpose.

## Reporting

Please **do not open a public issue for a vulnerability.** Use GitHub's private
form: [Report a vulnerability](https://github.com/microton79/lord-revival/security/advisories/new)
(Security → Advisories → *Report a vulnerability*). Expect an answer within a
week; this is a one-person project, not a product with an SLA.

Include the version/commit, the page involved, and a short
reproduction. Anything that lets a player read another hero's password hash,
take over another session, or make the server serve files outside `public/` is
treated as a real bug.

## Scope

In scope

- the Node server (`server.js`), the game engine (`game.js`), persistence (`db.js`)
- both web clients (`public/index.html`, `public/play.html` + `public/assets/`)
- the HTTP door
- the `Dockerfile` and anything that ships in a release

Out of scope

- the hosting setup (reverse proxy / TLS termination, NAS, port forwarding)
- the unofficial fan content itself (see `NOTICE-LotGD.md`)
- denial of service by volume against the host, brute-force of an *unlimited*
  nature, and anything that needs local shell access

## Dependency surface

There is none. `package.json` declares **no** runtime dependencies and the repo
ships no lockfile, so there is no npm supply-chain or transitive-CVE surface —
`npm audit` has nothing to inspect. The only third-party code that runs is the
Node.js runtime inside the container.

## Hardening that is already in place

| Area | Measure |
| --- | --- |
| Passwords | per-user 64-bit salt, `crypto.scryptSync(pw, salt, 32)`, compared with `crypto.timingSafeEqual` |
| Login attempts | 3 tries per session, then the session ends |
| Session ids | 96 bits from `crypto.randomBytes`, `[a-z0-9]{8,64}` only, never cookies |
| Session transport | the id travels in the `X-Lord-Sid` request header from `sessionStorage` — never in a URL, so it cannot end up in history, proxy logs or a pasted link; `/out` without the header is a `400` |
| Login throttling | a hero that fails 8 times inside 15 minutes is locked for 10; an address that fails 30 times inside 15 minutes is locked for 15 (in memory, cleared on restart) |
| Path traversal | static files are whitelisted by name regex and served only from `public/` |
| Terminal output | player input is filtered to printable characters, so ANSI/control-sequence injection into another player's terminal is not possible |
| HTML injection | every interpolation into the DOM goes through an escaper (`&`, `<`, `>`, `"`) |
| Headers | `Content-Security-Policy` (`script-src 'self'`, `object-src 'none'`, `base-uri 'none'`, `frame-ancestors 'self'`), `X-Content-Type-Options`, `Referrer-Policy: no-referrer`, `X-Frame-Options`, `Permissions-Policy` |
| World file | written atomically (tmp + rename) and created `0600`; it holds password hashes |
| Container | runs as the unprivileged `node` user, `data/`, `tests/`, `tools/` excluded from the image |
| No dynamic code | no `eval`, no `new Function`, no `child_process` in the server or clients |

## Accepted risks

These are known and deliberate; a report about them is not a vulnerability.

1. **Cleartext HTTP.** Self-hosted, the transport is plain HTTP: a player's
   handle and password cross the LAN unencrypted. Put it behind a
   TLS-terminating reverse proxy before it leaves the network, or use a
   throwaway password on the LAN.
2. **A live session id is a bearer token.** It is random, kept in
   `sessionStorage` and sent in the `X-Lord-Sid` header, so it no longer appears
   in URLs, history or proxy logs — but anything that can read the page's storage
   holds the session. There is no server-side expiry while the world is running.
3. **8 concurrent sessions per IP.** Behind the public door every player looks
   like `127.0.0.1`, so the cap is global there. This limits flooding but also
   means a small crowd shares the budget.
4. **Passwords only have to be 8 characters.** There is no complexity rule — it
   is a fantasy game, not a bank — and there is still no recovery route.
5. **`scrypt` runs synchronously.** One login attempt occupies the event loop
   for ~25 ms. With the 3-try cap, the login throttle and the session limit this
   is not exploitable at hobby scale, but a large sustained login flood would
   slow the whole door.
6. **Throttling state is in memory.** A restart or a deploy clears the failure
   counters, so an attacker patient enough to outlive a restart pays nothing
   extra. Persistent throttling would need a store the door does not have.

## Maintainer routine

- `gh issue list` / PR list are checked weekly by a scheduled task, together
  with Dependabot and secret-scanning alerts.
- Secret scanning and push protection are enabled on the repository.
- Rebuild the image after Node.js security releases (`node:22-alpine` is not
  pinned, so `docker build --no-cache` picks up the current patch release).
