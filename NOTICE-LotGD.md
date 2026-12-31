# Credits and license notice

**LORD Revival is an unofficial fan project, made with love. It is not affiliated with or endorsed by the makers of
the games below.** Crediting the originals is not a license: the names, characters and the idea of the original games
belong to their owners. Keep this project to friends and non-commercial use.

## The original: Legend of the Red Dragon (LORD)

*Legend of the Red Dragon* was created by **Seth Able Robinson** and first released in 1989. It gave us the daily
forest fights, the masters, the folk of the town (Violet, Seth the bard, ...), the dark tavern and the Red Dragon at the end
of the road. This project is a fan remake of that experience. Code, pixel art, the masters' names, the stables, the garden
strolls, the crystal-ball fortune and the balance are written for this project.

## Adapted content: Legend of the Green Dragon (LotGD)

(c) 2002-2005 Eric Stevens & JT Traub, (c) 2006-2009 DragonPrime Development Team, licensed under
**Creative Commons Attribution-NonCommercial-ShareAlike 2.0** (http://creativecommons.org/licenses/by-nc-sa/2.0/legalcode).
Source: https://github.com/stephenKise/Legend-of-the-Green-Dragon, https://github.com/NB-Core/lotgd,
https://github.com/jimlunsford/lotgd and https://github.com/BlackScorp/logd.

### What was adapted

- `bestiary.js`, `data/lotgd-creatures-all.json`: creature names, weapon names and "you won" messages from the LotGD
  installer data. Regenerate with `python3 tools/build_bestiary.py <path to installer_sqlstatements.php>`.
- Events and scenes in `game.js`, adapted from LotGD modules by Eric Stevens: Forest Fairy (`fairy.php`), the Dark Horse
  Tavern (`darkhorse.php`), Crazy Audrey (`crazyaudrey.php`), Foilwench (`foilwench.php`), the Glowing Stream
  (`glowingstream.php`) and the old man's dice and stones games (`game_dice.php`, `game_stones.php`).
- The inn: the drinks (`drinks.php`, John J. Collins / JT Traub) and the effects of Seth's songs (`sethsong.php`; the verses
  themselves are new).
- The Gardens (`gardens.php`: scene text, whispers room), the gossip scenes (`lovers_chat_violet.php`,
  `lovers_chat_seth.php`, with armor verdicts in place of charm verdicts) and the Gypsy Seer's tent and price (`gypsy.php`).
- `mods.js`: the sky (two moons and the weather), Cedrik's lottery, Dag Durnick's bounty board, the blood bank, the
  Riddling Gnome and the waterfall pool. The *mechanics* are ported from modules listed on lotgd.net - Moons
  (JT Traub), Weather (Talisman), Cedrik's Lottery, Dag Durnick's Bounties, the Blood Bank, the Riddling Gnome and the
  Waterfall - but all code, prose, riddles and numbers here are written for this project; no module source, text or art
  was copied.
- The stables and the mercenary camp are original designs that only follow the idea of LotGD's `stables.php` and
  `mercenarycamp.php`; no LotGD text or data is used there. The same goes for the apothecary (`apothecary.php`), the
  daily job board (`dailyjobs.php`) and the arm-wrestling wager in the tavern: the mechanics are the familiar ones,
  the potions, job lists, odds and wording are this project's own.
- Not adapted: the flirting and marriage scenes and the remaining community modules (gold mine, five-sixes game,
  outhouse, petition, ...).
- LotGD's stat values are not used; monsters follow this game's own scaling. 15 creatures that joke about other
  franchises or real people are left out by default (`EXCLUDE` in `tools/build_bestiary.py`), and 90 silly ones
  are skipped unless you start the server with `LORD_TONE=all` (`COMIC`).

### What this means (plain summary, not legal advice - read the license)

- **Attribution:** keep this notice with the project.
- **NonCommercial:** no commercial use of the LotGD-derived parts.
- **ShareAlike:** things derived from them must be shared under the same license.
- LotGD's own license text adds: if people outside your family and social circle play a modified version on a
  public server, you must make its source available on request.
