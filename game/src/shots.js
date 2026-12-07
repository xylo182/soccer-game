// The screenshot scenes behind ?shot=start|play|goal|end. Each one plays the real
// rules forward from a fresh world for a fixed number of steps, steered by a simple
// autopilot (chase the ball when defending, dribble up the pitch and shoot when
// close when attacking), so the frame is what a short game really looks like and
// the same seed always gives the same frame.
import { PITCH, SHOOT_RANGE, STEP } from './config.js';
import { EVENT_FULLTIME, EVENT_GOAL, PHASE_PLAY } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 4;
const PLAY_SECONDS = 24;
const GOAL_LIMIT_SECONDS = 150;
const END_LIMIT_SECONDS = 170;

/** Where the autopilot wants the active Foxes player to run, and whether it shoots or passes. */
function autopilot(world) {
  const state = world.state;
  const active = state.players[state.active];
  const ball = state.ball;
  const goalX = PITCH.x + PITCH.width;
  const goalY = PITCH.y + PITCH.height / 2;
  const input = { mx: 0, my: 0, sprint: false, shoot: false, pass: false, passX: null, passY: null };
  const owner = ball.owner === -1 ? null : state.players[ball.owner];
  if (owner === active) {
    const distGoal = Math.hypot(goalX - ball.x, goalY - ball.y);
    if (distGoal < SHOOT_RANGE && Math.abs(ball.y - goalY) < 190) {
      input.shoot = true;
      return input;
    }
    // A teammate is free ahead: lay it off instead of running into the defence.
    for (const mate of state.players) {
      if (mate.team !== 0 || mate === active || mate.role === 'GK') continue;
      if (mate.x > active.x + 120 && Math.hypot(mate.x - ball.x, mate.y - ball.y) > 200) {
        input.pass = true;
        input.passX = mate.x;
        input.passY = mate.y;
        return input;
      }
    }
    const dx = goalX - active.x;
    const dy = goalY - active.y + Math.sin(state.elapsed * 2.2) * 60;
    const d = Math.hypot(dx, dy) || 1;
    input.mx = dx / d;
    input.my = dy / d;
    input.sprint = distGoal > 340;
    return input;
  }
  if (owner !== null && owner.team === 1) {
    // Press the Herons' carrier.
    const dx = ball.x - active.x;
    const dy = ball.y - active.y;
    const d = Math.hypot(dx, dy) || 1;
    input.mx = dx / d;
    input.my = dy / d;
    input.sprint = d > 200;
    return input;
  }
  // Loose ball: go and get it.
  const dx = ball.x - active.x;
  const dy = ball.y - active.y;
  const d = Math.hypot(dx, dy) || 1;
  input.mx = dx / d;
  input.my = dy / d;
  input.sprint = d > 260;
  return input;
}

/**
 * Set `world` to the named scene (start, play, goal or end; any other name is start)
 * and return the screen to draw over it.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'goal' && name !== 'end') {
    for (let index = 0; index < START_SECONDS / STEP; index += 1) {
      world.step(STEP, { mx: 0, my: 0, sprint: false, shoot: false, pass: false, passX: null, passY: null });
    }
    return { screen: SCREEN_TITLE };
  }
  if (name === 'play') {
    for (let index = 0; index < PLAY_SECONDS / STEP; index += 1) {
      world.step(STEP, autopilot(world));
    }
    // If the loop landed in a goal celebration, play on until open play resumes,
    // so this shot shows a match in flow rather than a banner.
    let guard = 0;
    while (world.state.phase !== PHASE_PLAY && guard < 600) {
      world.step(STEP, autopilot(world));
      guard += 1;
    }
    return { screen: SCREEN_PLAY };
  }
  if (name === 'goal') {
    // Play until the Foxes score; a Herons goal just waits out its celebration
    // and the attack resumes. The staged chance below guarantees a Foxes goal
    // if open play never produces one in time.
    let steps = 0;
    const budget = GOAL_LIMIT_SECONDS / STEP;
    while (steps < budget) {
      const events = world.step(STEP, autopilot(world));
      steps += 1;
      if ((events & EVENT_GOAL) && world.state.goalTeam === 0) break;
    }
    if (world.state.phase !== 'goal' || world.state.goalTeam !== 0) {
      for (let attempt = 0; attempt < 4 && world.state.phase !== 'goal'; attempt += 1) {
        world.setupShot();
        for (let index = 0; index < 3 / STEP; index += 1) {
          if (world.step(STEP, { mx: 0.9, my: 0, sprint: false, shoot: index > 30, pass: false, passX: null, passY: null }) & EVENT_GOAL) break;
        }
      }
    }
    // A few frames into the celebration, so the banner and confetti are up.
    for (let index = 0; index < 0.6 / STEP; index += 1) {
      world.step(STEP, { mx: 0, my: 0, sprint: false, shoot: false, pass: false, passX: null, passY: null });
    }
    return { screen: SCREEN_PLAY };
  }
  // end: play the whole match out to full time.
  for (let index = 0; index < END_LIMIT_SECONDS / STEP; index += 1) {
    if (world.step(STEP, autopilot(world)) & EVENT_FULLTIME) break;
  }
  return { screen: SCREEN_OVER };
}
