# EMBERWICK — Carry the Last Flame

[![competition](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/Muspinku/makefun-emberwick-maze/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/Muspinku/makefun-emberwick-maze/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)

An original desktop-browser maze game, built for the make.fun bounty [Make the best maze game](https://make.fun/bounty/best-maze-game-20261212-1200).

You are the last wick-keeper of a drowned archive. Your lantern flame drains as you walk, braziers refill it, and the map fills in wherever your light has touched. On each of three floors, find the three Ember Seals to open the Floodgate, then reach the Dawn Door — while tide-wraiths patrol the corridors and every wrong turn burns flame you cannot spare. Ring the Bell Toll to sonar-ping the dark and point toward the nearest seal.

## How to run locally

```sh
node serve.ts
```

Then open http://localhost:8080 in a desktop browser. The game is static files under `game/` and plays fully offline with no network requests.

## Controls

- **WASD / Arrow keys** — move
- **Mouse hover** — preview the path; **click** — walk there
- **Space** — Bell Toll (sonar: reveals nearby corridors, points to nearest seal)
- **Shift** — dash (burns extra flame)
- **P** pause · **H** help · **M** mute · **R** restart · **Enter** start

## The run

- 3 floors — The Sunken Stacks, The Tide Galleries, The Drowned Nave — each maze larger, each with more wraiths
- 3 Ember Seals per floor open the Floodgate to the Dawn Door
- Flame is your clock: it drains, braziers refill it, wraiths steal it (+8s penalty)
- Timed and counted: run timer, step counter, explored %, 12 medals to earn
- Daily seed shown in the HUD; add `?seed=YOURSEED` for a custom maze

## License

MIT — see [LICENSE](LICENSE).
