// The match's rules and state, with no drawing and no browser in it: the two teams,
// the ball's physics, passing, shooting, tackling, goalkeeping, the clock and the
// kickoff resets. step() advances one fixed step and returns what happened as bit
// flags, so the caller can react (banner, sound) without the world knowing about
// screens. Nothing here allocates after createWorld returns, and nothing reads the
// clock or an unseeded random: the same seed replays the same match.
import {
  AI, AI_SHOOT_RANGE, BALL, FORMATION, GOAL, GOAL_CELEBRATION, MATCH_SECONDS, PITCH, PLAYER, STEP, TEAMS,
} from './config.js';

export const EVENT_GOAL = 1;
export const EVENT_FULLTIME = 2;
export const EVENT_SHOT = 4;
export const EVENT_SAVE = 8;
export const EVENT_KICK = 16;
export const EVENT_PASS = 32;

export const PHASE_PLAY = 'play';
export const PHASE_GOAL = 'goal';
export const PHASE_FULLTIME = 'fulltime';

const CONFETTI_COUNT = 130;

function clamp(value, low, high) {
  return value < low ? low : value > high ? high : value;
}
function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}
/** The centre of the goal a team attacks (team 0 attacks right, team 1 attacks left). */
function attackGoalX(team) {
  return TEAMS[team].attack > 0 ? PITCH.x + PITCH.width : PITCH.x;
}
function goalMouthTop() {
  return PITCH.y + PITCH.height / 2 - GOAL.mouth / 2;
}
function goalMouthBottom() {
  return PITCH.y + PITCH.height / 2 + GOAL.mouth / 2;
}

export function createWorld(random) {
  const players = [];
  for (let team = 0; team < 2; team += 1) {
    for (let index = 0; index < 5; index += 1) {
      const spot = FORMATION[index];
      players.push({
        team, role: spot.role, number: index + 1,
        homeFx: spot.x, homeFy: spot.y,
        x: 0, y: 0, vx: 0, vy: 0, facing: TEAMS[team].attack,
        stamina: PLAYER.staminaMax, tackleClock: 0, pressTime: 0, shootClock: 0,
      });
    }
  }
  const ball = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, owner: -1, lastTouch: -1, free: 0 };
  const confetti = [];
  for (let index = 0; index < CONFETTI_COUNT; index += 1) {
    confetti.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, color: 0, life: 0 });
  }
  const state = {
    players, ball, confetti,
    score: [0, 0],
    clock: MATCH_SECONDS,
    elapsed: 0,
    phase: PHASE_PLAY,
    celebration: 0,
    goalTeam: -1,
    active: 3, // index into players: the Foxes forward a human steers
    excitement: 0,
    shots: [0, 0],
  };

  /** Where a player stands at kickoff, from its team's own goal line. */
  function homePosition(player) {
    const fromLeft = TEAMS[player.team].attack > 0;
    const fx = fromLeft ? player.homeFx : 1 - player.homeFx;
    return {
      x: PITCH.x + fx * PITCH.width,
      y: PITCH.y + player.homeFy * PITCH.height,
    };
  }

  function placeKickoff() {
    for (const player of players) {
      const home = homePosition(player);
      player.x = home.x;
      player.y = home.y;
      player.vx = 0;
      player.vy = 0;
      player.facing = TEAMS[player.team].attack;
      player.stamina = PLAYER.staminaMax;
      player.tackleClock = 0;
      player.pressTime = 0;
      player.shootClock = 0;
    }
    ball.x = PITCH.x + PITCH.width / 2;
    ball.y = PITCH.y + PITCH.height / 2;
    ball.z = 0;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    ball.owner = -1;
    ball.lastTouch = -1;
    ball.free = 0;
    for (const piece of confetti) piece.active = false;
    state.celebration = 0;
    state.goalTeam = -1;
    state.active = 3;
  }

  function reset() {
    state.score[0] = 0;
    state.score[1] = 0;
    state.clock = MATCH_SECONDS;
    state.elapsed = 0;
    state.phase = PHASE_PLAY;
    state.excitement = 0;
    state.shots[0] = 0;
    state.shots[1] = 0;
    placeKickoff();
  }

  /** Nearest Foxes outfield player to the ball, with hysteresis so control rarely flickers. */
  function pickActive() {
    let best = state.active;
    let bestDistance = Infinity;
    for (let index = 0; index < players.length; index += 1) {
      const player = players[index];
      if (player.team !== 0 || player.role === 'GK') continue;
      const d = distance(player.x, player.y, ball.x, ball.y);
      if (d < bestDistance) {
        bestDistance = d;
        best = index;
      }
    }
    const current = players[state.active];
    const currentDistance = distance(current.x, current.y, ball.x, ball.y);
    // The keeper takes over only when the ball is right on the Foxes' goal.
    if (ball.owner === -1 || players[ball.owner]?.team === 1) {
      const keeper = players[0];
      if (distance(keeper.x, keeper.y, ball.x, ball.y) < 130 && ball.x < PITCH.x + 190) {
        state.active = 0;
        return;
      }
    }
    if (best !== state.active && bestDistance < currentDistance - 40) state.active = best;
  }

  function movePlayer(player, tx, ty, speed, dt) {
    const dx = tx - player.x;
    const dy = ty - player.y;
    const d = Math.hypot(dx, dy);
    if (d < 2) {
      player.vx = 0;
      player.vy = 0;
      return;
    }
    const step = Math.min(d, speed * dt);
    player.vx = (dx / d) * speed;
    player.vy = (dy / d) * speed;
    player.x += (dx / d) * step;
    player.y += (dy / d) * step;
    if (Math.abs(dx) > 4) player.facing = dx > 0 ? 1 : -1;
    player.x = clamp(player.x, PITCH.x - GOAL.depth, PITCH.x + PITCH.width + GOAL.depth);
    player.y = clamp(player.y, PITCH.y, PITCH.y + PITCH.height);
  }

  function supportTarget(player) {
    const home = homePosition(player);
    const shiftX = (ball.x - (PITCH.x + PITCH.width / 2)) * AI.supportShift;
    const shiftY = (ball.y - (PITCH.y + PITCH.height / 2)) * AI.supportShift;
    let x = home.x + shiftX;
    let y = home.y + shiftY;
    if (ball.owner !== -1 && players[ball.owner].team === player.team && player.role === 'FW') {
      // Forwards push up when their own team has the ball.
      x += TEAMS[player.team].attack * 90;
    }
    return {
      x: clamp(x, PITCH.x, PITCH.x + PITCH.width),
      y: clamp(y, PITCH.y + 30, PITCH.y + PITCH.height - 30),
    };
  }

  function keeperTarget(player) {
    const ownGoalX = TEAMS[player.team].attack > 0 ? PITCH.x : PITCH.x + PITCH.width;
    const lineX = ownGoalX + (TEAMS[player.team].attack > 0 ? 14 : -14);
    const ballComing = ball.vx !== 0
      && Math.sign(ball.vx) === -TEAMS[player.team].attack
      && Math.hypot(ball.vx, ball.vy) > 480
      && Math.abs(ball.y - (PITCH.y + PITCH.height / 2)) < GOAL.mouth;
    if (ballComing) {
      // Dive at the shot: race the ball to where it will cross the line.
      const timeToLine = Math.abs((ownGoalX - ball.x) / ball.vx);
      const interceptY = ball.y + ball.vy * timeToLine;
      return { x: lineX, y: clamp(interceptY, goalMouthTop() - 20, goalMouthBottom() + 20), dive: true };
    }
    return {
      x: lineX,
      y: clamp(ball.y, goalMouthTop() - AI.keeperRange, goalMouthBottom() + AI.keeperRange),
      dive: false,
    };
  }

  function steerTeammates(dt) {
    // One Heron chases a loose ball: the nearest one. The rest hold their shape,
    // so the defence never collapses into a pile around the ball.
    let looseChaser = -1;
    if (ball.owner === -1) {
      let bestDistance = AI.pressRadius;
      for (let index = 5; index < players.length; index += 1) {
        const player = players[index];
        if (player.role === 'GK') continue;
        const d = distance(player.x, player.y, ball.x, ball.y);
        if (d < bestDistance) {
          bestDistance = d;
          looseChaser = index;
        }
      }
    }
    for (let index = 0; index < players.length; index += 1) {
      const player = players[index];
      if (index === state.active) continue;
      if (player.role === 'GK') {
        const target = keeperTarget(player);
        movePlayer(player, target.x, target.y, target.dive ? AI.diveSpeed : PLAYER.speed * 0.85, dt);
        continue;
      }
      const owner = ball.owner === -1 ? null : players[ball.owner];
      if (player.team === 1 && ball.owner === index) {
        // The Herons' carrier drives at the Foxes' goal, weaving a little.
        const goalX = attackGoalX(1);
        const goalY = PITCH.y + PITCH.height / 2;
        movePlayer(player, goalX, goalY + Math.sin(state.elapsed * 2.0 + index) * 70, PLAYER.speed * 1.02, dt);
        continue;
      }
      if (player.team === 1 && owner !== null && owner.team === 0) {
        // Herons press the Foxes' ball carrier; the nearest one hunts, the rest mark.
        let nearest = true;
        for (const other of players) {
          if (other.team === 1 && other.role !== 'GK' && other !== player
            && distance(other.x, other.y, ball.x, ball.y) < distance(player.x, player.y, ball.x, ball.y)) {
            nearest = false;
            break;
          }
        }
        if (nearest) {
          movePlayer(player, ball.x, ball.y, PLAYER.speed * 0.98, dt);
          continue;
        }
        const mark = players[3 + ((index - 5 + 2) % 2)];
        movePlayer(player, mark.x + TEAMS[1].attack * 26, mark.y, PLAYER.speed * 0.9, dt);
        continue;
      }
      if (index === looseChaser) {
        movePlayer(player, ball.x, ball.y, PLAYER.speed * 0.95, dt);
        continue;
      }
      const target = supportTarget(player);
      movePlayer(player, target.x, target.y, PLAYER.speed * 0.82, dt);
    }
  }

  function shoot(player) {
    const goalX = attackGoalX(player.team);
    const goalY = PITCH.y + PITCH.height / 2 + (random() - 0.5) * (GOAL.mouth + 20);
    player.facing = goalX > ball.x ? 1 : -1;
    const dx = goalX - ball.x;
    const dy = goalY - ball.y;
    const d = Math.hypot(dx, dy) || 1;
    ball.vx = (dx / d) * BALL.shotSpeed;
    ball.vy = (dy / d) * BALL.shotSpeed;
    ball.vz = BALL.shotRise;
    ball.owner = -1;
    ball.free = 0.4; // a kicked ball cannot be re-taken until it has left the boot
    ball.lastTouch = players.indexOf(player);
    state.shots[player.team] += 1;
    return EVENT_SHOT;
  }

  function pass(player, targetX, targetY) {
    // The teammate nearest the aimed point (or, with no aim, the most open one ahead).
    let best = null;
    let bestDistance = Infinity;
    for (const mate of players) {
      if (mate.team !== player.team || mate === player) continue;
      const d = targetX === null
        ? Math.abs(mate.x - (player.x + TEAMS[player.team].attack * 320))
        : distance(mate.x, mate.y, targetX, targetY);
      if (d < bestDistance) {
        bestDistance = d;
        best = mate;
      }
    }
    if (best === null) return 0;
    const lead = 0.35;
    const tx = best.x + best.vx * lead;
    const ty = best.y + best.vy * lead;
    const dx = tx - ball.x;
    const dy = ty - ball.y;
    const d = Math.hypot(dx, dy) || 1;
    ball.vx = (dx / d) * BALL.passSpeed;
    ball.vy = (dy / d) * BALL.passSpeed;
    ball.vz = BALL.passRise;
    ball.owner = -1;
    ball.free = 0.4; // a kicked ball cannot be re-taken until it has left the boot
    ball.lastTouch = players.indexOf(player);
    return EVENT_PASS;
  }

  function takeBall(player) {
    ball.owner = players.indexOf(player);
    ball.lastTouch = ball.owner;
  }

  function updateBall(dt) {
    if (ball.owner !== -1) {
      const owner = players[ball.owner];
      ball.x = owner.x + owner.facing * BALL.dribble;
      ball.y = owner.y + 6;
      ball.z = 0;
      ball.vx = owner.vx;
      ball.vy = owner.vy;
      ball.vz = 0;
      return 0;
    }
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    const drag = Math.max(0, 1 - BALL.friction * dt);
    ball.vx *= drag;
    ball.vy *= drag;
    if (ball.z > 0 || ball.vz !== 0) {
      ball.vz -= 900 * dt;
      ball.z += ball.vz * dt;
      if (ball.z <= 0) {
        ball.z = 0;
        ball.vz = Math.abs(ball.vz) > 70 ? -ball.vz * 0.45 : 0;
      }
    }
    // Off the top and bottom touchlines the ball bounces back into play.
    if (ball.y < PITCH.y + BALL.radius) {
      ball.y = PITCH.y + BALL.radius;
      ball.vy = Math.abs(ball.vy) * BALL.bounce;
    } else if (ball.y > PITCH.y + PITCH.height - BALL.radius) {
      ball.y = PITCH.y + PITCH.height - BALL.radius;
      ball.vy = -Math.abs(ball.vy) * BALL.bounce;
    }
    // Across a goal line: a goal when it is inside the mouth and under the bar,
    // otherwise the wall behind the goal sends it back.
    const mouthTop = goalMouthTop();
    const mouthBottom = goalMouthBottom();
    if (ball.x < PITCH.x - BALL.radius) {
      if (ball.y > mouthTop && ball.y < mouthBottom && ball.z < GOAL.bar) return scoreGoal(1);
      ball.x = PITCH.x - BALL.radius;
      ball.vx = Math.abs(ball.vx) * BALL.bounce;
    } else if (ball.x > PITCH.x + PITCH.width + BALL.radius) {
      if (ball.y > mouthTop && ball.y < mouthBottom && ball.z < GOAL.bar) return scoreGoal(0);
      ball.x = PITCH.x + PITCH.width + BALL.radius;
      ball.vx = -Math.abs(ball.vx) * BALL.bounce;
    }
    return 0;
  }

  function scoreGoal(team) {
    state.score[team] += 1;
    state.goalTeam = team;
    state.phase = PHASE_GOAL;
    state.celebration = GOAL_CELEBRATION;
    state.excitement = 1;
    ball.owner = -1;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    const goalX = attackGoalX(team);
    const goalY = PITCH.y + PITCH.height / 2;
    for (const piece of confetti) {
      piece.active = true;
      piece.x = goalX + (random() - 0.5) * 120;
      piece.y = goalY + (random() - 0.5) * 120;
      piece.vx = (random() - 0.5) * 320;
      piece.vy = -120 - random() * 260;
      piece.color = Math.floor(random() * 5);
      piece.life = 1.6 + random() * 0.9;
    }
    return EVENT_GOAL;
  }

  function updateConfetti(dt) {
    for (const piece of confetti) {
      if (!piece.active) continue;
      piece.life -= dt;
      if (piece.life <= 0) {
        piece.active = false;
        continue;
      }
      piece.vy += 520 * dt;
      piece.x += piece.vx * dt;
      piece.y += piece.vy * dt;
    }
  }

  function updatePossession(dt) {
    if (ball.owner !== -1) {
      const owner = players[ball.owner];
      // An opponent glued to the carrier wins the ball back after a short press.
      for (const other of players) {
        if (other.team === owner.team || other.role === 'GK') continue;
        if (distance(other.x, other.y, ball.x, ball.y) < PLAYER.tackle) {
          other.pressTime += dt;
          if (other.pressTime > 0.22) {
            other.pressTime = 0;
            takeBall(other);
            return EVENT_KICK;
          }
        } else {
          other.pressTime = 0;
        }
      }
      return 0;
    }
    if (ball.z > 16) return 0;
    if (ball.free > 0) {
      ball.free -= dt;
      return 0;
    }
    for (let index = 0; index < players.length; index += 1) {
      const player = players[index];
      if (player.tackleClock > 0) continue;
      if (distance(player.x, player.y, ball.x, ball.y) < PLAYER.control) {
        takeBall(player);
        return EVENT_KICK;
      }
    }
    return 0;
  }

  function updateSaves() {
    // A keeper who gets a glove on a fast shot parries it away.
    for (const player of players) {
      if (player.role !== 'GK') continue;
      if (ball.owner !== -1 || ball.z > 60) continue;
      if (Math.hypot(ball.vx, ball.vy) < 420) continue;
      if (distance(player.x, player.y, ball.x, ball.y) < 38) {
        ball.vx = -ball.vx * 0.55 + TEAMS[player.team].attack * 140;
        ball.vy = (random() - 0.5) * 520;
        ball.vz = 160 + random() * 120;
        ball.lastTouch = players.indexOf(player);
        return EVENT_SAVE;
      }
    }
    return 0;
  }

  /** A Heron with the ball shoots when it is in range; one shot a second at most. */
  function aiShoot() {
    for (let index = 0; index < players.length; index += 1) {
      const player = players[index];
      if (player.team !== 1 || ball.owner !== index || player.shootClock > 0) continue;
      const goalX = attackGoalX(1);
      const goalY = PITCH.y + PITCH.height / 2;
      const d = distance(ball.x, ball.y, goalX, goalY);
      if (d < AI_SHOOT_RANGE && Math.abs(ball.y - goalY) < 220) {
        player.shootClock = 1.2;
        return shoot(player);
      }
    }
    return 0;
  }

  /** Teammates never stand inside each other: push any overlapping pair apart.
   * Opponents are left alone, so a tackle can still close to contact — and so
   * the keeper is never shoved off its line by the carrier challenging it.
   * The active player is painted last, so it is never hidden in a challenge. */
  function separatePlayers() {
    const min = PLAYER.radius * 2 - 2;
    for (let a = 0; a < players.length; a += 1) {
      for (let b = a + 1; b < players.length; b += 1) {
        const pa = players[a];
        const pb = players[b];
        if (pa.team !== pb.team) continue;
        const dx = pb.x - pa.x;
        const dy = pb.y - pa.y;
        const d = Math.hypot(dx, dy);
        if (d < 0.01 || d >= min) continue;
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        pa.x = clamp(pa.x - nx * push, PITCH.x - GOAL.depth, PITCH.x + PITCH.width + GOAL.depth);
        pa.y = clamp(pa.y - ny * push, PITCH.y, PITCH.y + PITCH.height);
        pb.x = clamp(pb.x + nx * push, PITCH.x - GOAL.depth, PITCH.x + PITCH.width + GOAL.depth);
        pb.y = clamp(pb.y + ny * push, PITCH.y, PITCH.y + PITCH.height);
      }
    }
  }

  /**
   * One fixed step. `input` steers the human's active Foxes player:
   * { mx, my, sprint, shoot, pass, passX, passY } — passX/passY are pitch
   * coordinates, or null to pass to the most open teammate ahead.
   */
  function step(dt, input) {
    let events = 0;
    state.elapsed += dt;
    if (state.excitement > 0) state.excitement = Math.max(0, state.excitement - dt * 0.25);

    if (state.phase === PHASE_GOAL) {
      updateConfetti(dt);
      state.celebration -= dt;
      state.clock -= dt;
      if (state.clock <= 0) {
        state.clock = 0;
        state.phase = PHASE_FULLTIME;
        state.excitement = 0.7;
        return EVENT_FULLTIME;
      }
      if (state.celebration <= 0) {
        placeKickoff();
        state.phase = PHASE_PLAY;
      }
      return events;
    }
    if (state.phase === PHASE_FULLTIME) {
      updateConfetti(dt);
      return events;
    }

    state.clock -= dt;
    if (state.clock <= 0) {
      state.clock = 0;
      state.phase = PHASE_FULLTIME;
      state.excitement = 0.7;
      return EVENT_FULLTIME;
    }

    for (const player of players) {
      if (player.tackleClock > 0) player.tackleClock -= dt;
      if (player.shootClock > 0) player.shootClock -= dt;
      if (player.stamina < PLAYER.staminaMax) {
        player.stamina = Math.min(PLAYER.staminaMax, player.stamina + PLAYER.staminaRegen * dt);
      }
    }

    // The human's player.
    const active = players[state.active];
    const sprinting = input.sprint && active.stamina > 1 && (input.mx !== 0 || input.my !== 0);
    if (sprinting) active.stamina = Math.max(0, active.stamina - PLAYER.sprintDrain * dt);
    const speed = sprinting ? PLAYER.sprintSpeed : PLAYER.speed;
    const mx = input.mx;
    const my = input.my;
    if (mx !== 0 || my !== 0) {
      const d = Math.hypot(mx, my) || 1;
      active.vx = (mx / d) * speed;
      active.vy = (my / d) * speed;
      active.x = clamp(active.x + active.vx * dt, PITCH.x - GOAL.depth, PITCH.x + PITCH.width + GOAL.depth);
      active.y = clamp(active.y + active.vy * dt, PITCH.y, PITCH.y + PITCH.height);
      if (Math.abs(mx) > 0) active.facing = mx > 0 ? 1 : -1;
    } else {
      active.vx = 0;
      active.vy = 0;
    }

    steerTeammates(dt);
    pickActive();
    events |= aiShoot();
    separatePlayers();

    if (ball.owner === state.active) {
      if (input.shoot) events |= shoot(active);
      else if (input.pass) events |= pass(active, input.passX ?? null, input.passY ?? null);
    }

    events |= updatePossession(dt);
    events |= updateBall(dt);
    events |= updateSaves();
    return events;
  }

  /** Stage a scoring chance for the screenshot scenes: ball at the Foxes' forward's feet. */
  function setupShot() {
    placeKickoff();
    const forward = players[3];
    forward.x = PITCH.x + PITCH.width * 0.82;
    forward.y = PITCH.y + PITCH.height / 2 - 30;
    state.active = 3;
    takeBall(forward);
    state.clock = MATCH_SECONDS;
    state.phase = PHASE_PLAY;
  }

  reset();
  return { state, reset, step, setupShot, placeKickoff };
}
