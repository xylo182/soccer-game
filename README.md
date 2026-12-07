# Foxglove Cup — a soccer game

[![make.fun](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/xylo182/soccer-game/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/xylo182/soccer-game/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)

A soccer game for the make.fun bounty
[Make the best soccer game](https://make.fun/bounty/best-soccer-game-20261207-1600).

## The game

**Foxglove Cup** — an original 5-a-side soccer match at Foxglove Park:
Ember Foxes (red/orange) vs Azure Herons (blue). Two minutes on the clock,
most goals wins, then full time.

- **A real match**: marked pitch with penalty boxes and centre circle, two
  goals with nets, 5 players a side including goalkeepers, a ball that rises
  on shots, a scoreboard with the score and the countdown clock, and a crowd
  that jumps when the ball crosses the line.
- **Play it**: move with WASD or arrows (you control the teammate nearest
  the ball), SPACE shoots, X or a mouse click passes, SHIFT sprints on
  stamina, P pauses, R restarts after full time.
- **Depth**: passing, pressing, shooting and stamina reward shaping a move
  rather than chasing the ball — teammates hold formation and support,
  opponents press and mark, keepers position and dive at shots.
- **Feel**: passes travel, shots rise, goals bring a GOAL! banner, confetti
  and a jumping crowd, plus a small synth whistle, kick and cheer.
- **Deterministic**: a seeded match — the same seed always plays the same
  game. Open `game/index.html?seed=1` to replay it.

## Play it

```sh
node serve.ts
```

then open http://localhost:8080. Static files only, no network requests,
no build step.
