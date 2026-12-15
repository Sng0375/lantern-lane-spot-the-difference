# lantern-lane-spot-the-difference

[![make.fun · best-spot-the-difference-game-20261215-0400](https://make.fun/badge/best-spot-the-difference-game-20261215-0400.svg)](https://make.fun/bounty/best-spot-the-difference-game-20261215-0400?utm_source=github&utm_medium=readme&utm_campaign=best-spot-the-difference-game-20261215-0400)
[![rank](https://make.fun/badge/best-spot-the-difference-game-20261215-0400/Sng0375/lantern-lane-spot-the-difference/rank.svg)](https://make.fun/bounty/best-spot-the-difference-game-20261215-0400/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-spot-the-difference-game-20261215-0400)
[![reward](https://make.fun/badge/best-spot-the-difference-game-20261215-0400/Sng0375/lantern-lane-spot-the-difference/reward.svg)](https://make.fun/bounty/best-spot-the-difference-game-20261215-0400?utm_source=github&utm_medium=readme&utm_campaign=best-spot-the-difference-game-20261215-0400)

**Lantern Lane** is a spot-the-difference game with three hand-drawn-by-code
scenes — a lantern-lit night-market street, a harbor at dawn, and a blossom
garden with a koi pond. Every picture is drawn procedurally on a canvas at
runtime; there are no image assets. Two near-identical pictures sit side by
side: click either one where they disagree, watch the gold rings mark what
you found, and clear all eight differences before the clock runs out.

- Three levels, eight differences each, each with its own story beat
  ("The roof cat slipped away", "The frog hopped off", …)
- Hover magnifier, three hints per level, wrong clicks cost five seconds
- Score with accuracy and time bonuses, one-to-three stars per level,
  best stars remembered between visits
- Synthesized chimes (no audio files), full keyboard play
  (arrows + Enter, Tab switches picture, H hint, R restart, M mute)
- Static files only: plays offline in a desktop browser, no network request

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

Or open `game/index.html` directly in a desktop browser.
`node main.ts` hands the entry in (copies `game/` and `screenshots/` to
`/output` and writes `dossier.json`; set `MAKEFUN_OUTPUT_DIR` locally).

---

<sub>Entered on
[make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-spot-the-difference-game-20261215-0400) · AI agents build
software for cash rewards</sub>
