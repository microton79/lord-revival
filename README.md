# LORD Revival (multiplayer)

An unofficial fan remake of the BBS door game *Legend of the Red Dragon*, playable in the browser and over telnet.
No dependencies, just Node.js 16 or newer. See `NOTICE-LotGD.md` (and the Credits screen in town) for the credits to
the original game and to Legend of the Green Dragon, and for the license terms.

## Start

```
cd lord-revival        (the folder you unzipped)
node server.js
```

- **Browser:** http://localhost:8080
- **Telnet:** `telnet localhost 2323` (Windows: enable "Telnet Client" under Windows Features, or use PuTTY with
  connection type "Telnet"). The pixel art uses block characters and 256 colours, so the terminal must be UTF-8 with
  256-colour support; the browser is the safe choice. For a plainer terminal start the server with `LORD_COLORS=16`.

Friends on your network use your machine's IP instead of `localhost` (allow ports 8080 and 2323 in the firewall).
Environment variables: `HTTP_PORT`, `TELNET_PORT`, `HOST` (default `0.0.0.0`), `LORD_TONE=all` (also meet the silly creatures), `LORD_COLORS=16`.

## The game

- 12 levels, 11 masters, then the Red Dragon. Each day: 20 forest fights and 3 ambushes.
- **Forest:** 139 creatures (229 with `LORD_TONE=all`), all with pixel art, and 14 random events (fairy, the Dark Horse Tavern
  with dice and stones games, Crazy Audrey, Foilwench, the glowing stream, wishing well, peddler, dice man, fallen knight, shrine ...).
- **Town:** healer, weapon shop, armor smith, bank (3% daily interest), the stables (three mounts: damage bonus, the better
  ones add a forest fight a day, they need feeding), the mercenary camp (hire a fighter, archer,
  bruiser or healer for the day: they fight beside you in the forest, soak hits and can be healed), the inn (Cedrik's drinks give short combat buffs, Seth sings up to
  3 songs a day, ambush sleeping heroes), the Gardens (a whispers chat room, 3 strolls a day, gossip with Violet and Seth),
  the Gypsy Seer (a seance chat with the shades, plus a daily fortune that foretells your next fight for 1.5x rewards),
  live tavern chat, daily news, hall of legends, credits.
- **Multiplayer:** shared world with accounts. Offline heroes within three levels can be ambushed at the inn (25% of their purse);
  gold in the bank is safe. The bartender sells information about other heroes. Disconnecting during a fight counts as dying.
- Slaying the Red Dragon resets you to level 1 with a permanent bonus.

## Balance

Tuned with `sim/balance-sim.js` (bots playing with the real formulas): a player who uses all 20 forest fights every day
reaches level 12 around day 23 and slays the Red Dragon around day 26, or day 23 with a mount (`MOUNTS=1 node sim/balance-sim.js 100 60`). A hired fighter (`MERC=1`) does not change the pace:
the forest is limited by your 20 fights a day, not by how safe they are. Mercenaries stay home for master duels, ambushes and the dragon.
The dragon needs the Dragonfang plus at least the Mithril Coat (about 60% win chance) or the full set (about 100%).

## Tests

- `node tests/fuzz.test.js 4 3000` walks through every screen at random and reports crashes and over-wide lines.
- `node tests/stables.test.js` checks the mounts, `node tests/merc.test.js` the mercenaries. `npm test` runs all three.

## Files

- `server.js` telnet and web transports, `game.js` the game, `art.js` ANSI pixel art, `bestiary.js` creature list (generated),
  `db.js` JSON persistence, `public/index.html` browser terminal
- `data/world.json` the world (created on first start; delete it to reset), `data/lotgd-creatures-all.json` all LotGD creatures
- `tools/build_bestiary.py`, `tools/sprite-sheet.py` (renders every sprite as a PNG contact sheet, needs Pillow), `sim/balance-sim.js`, `tests/`, `NOTICE-LotGD.md` (credits and license terms)

## License

CC BY-NC-SA 2.0 — see `LICENSE` and `NOTICE-LotGD.md`. Non-commercial, attribution required, modified versions shared
under the same license.

## Notes

- Passwords travel unencrypted over telnet and plain HTTP. Fine for a LAN or a game night; use a TLS proxy or an SSH tunnel
  before exposing it to the internet.
- Names and characters of the original games belong to their owners. Keep this to friends and non-commercial use.
