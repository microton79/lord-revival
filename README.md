<div align="center">

# LORD Revival

**The BBS classic *Legend of the Red Dragon*, rebuilt as a shared, always-on multiplayer world — in a browser or over telnet.**

[![Play online](https://img.shields.io/badge/%E2%96%B6_Play_online-lotrd.mryoung79.de-8b2e1f?style=for-the-badge)](https://lotrd.mryoung79.de/)

![Node](https://img.shields.io/badge/node-%E2%89%A516-339933?logo=node.js&logoColor=white)
![Dependencies](https://img.shields.io/badge/dependencies-none-success)
![Lines](https://img.shields.io/badge/terminal-78%20columns-informational)
![Creatures](https://img.shields.io/badge/creatures-139%20drawn%20in%20pixel%20art-blueviolet)
![License](https://img.shields.io/badge/license-CC%20BY--NC--SA%202.0-lightgrey)

</div>

---

Play the real thing right now — no download, no account, just a hero name and a password:

### ▶ **[https://lotrd.mryoung79.de](https://lotrd.mryoung79.de/)**

The same world is also reachable over telnet if you run it yourself (see [Installation](#installation)), and the
78-column text client is online at <https://lotrd.mryoung79.de/classic>.

## Screenshots

[![Town Square](docs/screenshots/town.jpg)](docs/screenshots/town.jpg)

*The Town Square — seventeen doorways, your hero's stats in the corner, the forest in the background.*

| In the dark forest | The smithy |
|---|---|
| [![Combat](docs/screenshots/combat.jpg)](docs/screenshots/combat.jpg) | [![Weapon shop](docs/screenshots/smithy.jpg)](docs/screenshots/smithy.jpg) |
| **Every creature is hand-drawn in ANSI pixel art** — 139 of them, plus their health bars. | **Trade in your gear for half price** and climb from Bare Fists to the Dragonfang. |

| The classic 78-column terminal | On a phone |
|---|---|
| [![Text client](docs/screenshots/classic.jpg)](docs/screenshots/classic.jpg) | [![Mobile](docs/screenshots/mobile.jpg)](docs/screenshots/mobile.jpg) |
| **The telnet client** — real 256-colour block art, the way a BBS door should look. | **The browser client** adapts down to a phone in portrait. |

## What it is

A dependency-free Node.js remake of Seth Able Robinson's *Legend of the Red Dragon* (1989), the door game that kept
a generation of sysops up past midnight. Not a port: the formulas are retuned, the town is rebuilt, and the world is
persistent and shared instead of one-player-per-call.

- **12 levels** and 11 masters to beat, then the **Red Dragon** — slaying it resets you to level 1 with a permanent bonus
  waiting for your next life.
- **20 forest fights and 3 ambushes a day.** Days roll over on the server's clock; fights don't bank, so logging in
  daily is the game.
- **139 creatures** (229 with `LORD_TONE=all`), each with its own pixel art and stats, plus **14 random forest events**:
  the fairy, the Dark Horse Tavern with its dice and stones games, Crazy Audrey, Foilwench the skill trainer, the glowing
  stream, the wishing well, a peddler, a dice man, a fallen knight, a shrine…
- **A town with real shops and real interest:** healer, weapon shop, armor smith, a bank paying 3% a day, three mounts
  at the stables, and a mercenary camp where you hire a fighter, archer, bruiser or healer for the day.
- **The inn:** Cedrik's drinks give short combat buffs, Seth sings up to three songs a day — and sleeping heroes within
  three levels of you can be **ambushed for 25% of their purse**. Gold in the bank is safe. The bartender sells
  information about other heroes.
- **Social rooms:** the Gardens (a whispers chat, three strolls a day, gossip with Violet and Seth), a Gypsy Seer with a
  nightly séance and a daily fortune that pays 1.5× on your next fight, and live tavern chat.
- **One shared world:** accounts, a hall of legends, daily news, and a credits screen. Disconnecting mid-fight counts
  as dying.

## Installation

Requires **Node.js 16 or newer**. There are no dependencies to install — the game is the repository.

```bash
git clone https://github.com/microton79/lord-revival.git
cd lord-revival
node server.js
```

Then open **http://localhost:8080**. That's it.

- **Browser client:** <http://localhost:8080> — the pixel-art UI, works on phones.
- **Terminal client:** <http://localhost:8080/classic> — the same 78-column text screen in a web terminal.
- **Telnet:** `telnet localhost 2323`. The art uses block characters and 256 colours, so the terminal must be UTF-8 with
  256-colour support. Windows: enable *Telnet Client* under *Windows Features*, or use PuTTY with connection type
  *Telnet*. For a plainer terminal start the server with `LORD_COLORS=16`.

Friends on your network use your machine's IP instead of `localhost` (allow ports 8080 and 2323 through the firewall).

### Configuration

| Variable | Default | Meaning |
|---|---|---|
| `HTTP_PORT` | `8080` | Port for the browser client |
| `TELNET_PORT` | `2323` | Port for the telnet server |
| `HOST` | `0.0.0.0` | Bind address |
| `LORD_DATA` | `data/world.json` | Path to the world save file |
| `LORD_TONE` | — | `all` also includes the sillier creature set (229 total) |
| `LORD_COLORS` | `256` | `16` for plainer terminal output |

```bash
HTTP_PORT=8080 TELNET_PORT=2323 LORD_TONE=all node server.js
```

The world is a plain JSON file (`data/world.json`) created on first start — **delete it to reset the world.** Back it up
to keep one.

### Docker

```bash
docker build -t lord-revival .
docker run -d --name lord-revival \
  -p 8080:8080 -p 2323:2323 \
  -v "$PWD/data:/app/data" \
  --restart unless-stopped \
  lord-revival
```

Mount `/app/data` or your world disappears with the container.

## Hosting it for friends

`node server.js` is enough for a LAN, but the transport is plain HTTP and telnet — there is no TLS and **passwords are
sent unencrypted**. Before exposing it to the internet, put it behind a TLS-terminating reverse proxy (Caddy, nginx,
Traefik, Nginx Proxy Manager) and, ideally, keep telnet on the LAN or tunnel it over SSH.

```nginx
location / {
    proxy_pass http://127.0.0.1:8080;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";   # the client uses server-sent events
    proxy_buffering off;
}
```

## Tests

```bash
npm test
```

- `tests/fuzz.test.js` walks every screen at random and fails on a crash or a line wider than the 78-column screen
  (`node tests/fuzz.test.js 4 3000` for a longer run).
- `tests/stables.test.js` covers the mounts, `tests/merc.test.js` the mercenaries.

## Security

No runtime dependencies, scrypt-hashed passwords (8 characters minimum), a
login throttle, escaped output, hardening headers and a `0600` world file. The
session id lives in `sessionStorage` and travels in a request header, never in a
URL. The details, the accepted risks (telnet is plain text, throttling state is
in memory) and how to report a problem privately are in
[SECURITY.md](SECURITY.md).

## Balance

Tuned with `sim/balance-sim.js` — bots playing with the real formulas. A player who uses all 20 forest fights every day
reaches level 12 around day 23 and slays the Red Dragon around day 26, or day 23 with a mount
(`MOUNTS=1 node sim/balance-sim.js 100 60`). A hired fighter (`MERC=1`) doesn't change the pace: the forest is limited by
your 20 fights a day, not by how safe they are. Mercenaries stay home for master duels, ambushes and the dragon. The
Dragonfang plus at least the Mithril Coat gives roughly a 60% chance; the full set, about 100%.

## Project layout

| Path | What's in it |
|---|---|
| `server.js` | Telnet and web transports, sessions, static files |
| `game.js` | The game: town, forest, combat, masters, daily rollover |
| `art.js`, `bestiary.js` | ANSI pixel art engine; the generated creature list |
| `db.js` | JSON persistence (atomic writes) |
| `public/` | Browser client — `play.html` + `assets/` (canvas UI), `index.html` (78-column terminal) |
| `data/lotgd-creatures-all.json` | Every creature in Legend of the Green Dragon, the source of the bestiary |
| `tools/` | `sprite-sheet.py` (contact sheet of every sprite, needs Pillow), `build_bestiary.py` |
| `sim/`, `tests/` | Balance simulator and test suites |
| `NOTICE-LotGD.md` | Credits to LotGD and LotGD-creatures, and their licence terms |

Screenshots live in `docs/screenshots/`.

## Credits & License

This is an **unofficial, non-commercial fan remake**. *Legend of the Red Dragon* was written by **Seth Able Robinson**
and published by Robinson Technologies; *Legend of the Green Dragon* by **Eric Stevens and the LotGD contributors**.
Creature data is derived from **LotGD-creatures**. Those credits, and the terms that come with them, are in
[`NOTICE-LotGD.md`](NOTICE-LotGD.md) and on the in-game Credits screen.

The code and the derived content in this repository are licensed **CC BY-NC-SA 2.0** — attribution required,
non-commercial only, derivatives under the same licence. See [`LICENSE`](LICENSE).

Names and characters of the original games belong to their owners. Keep it to friends and game nights, not to a
subscription service.
