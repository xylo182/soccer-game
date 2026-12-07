// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The match moves between four screens: title, play, paused and full time.
//
// ?seed=N fixes the match. ?shot=start|play|goal|end (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { MATCH_SECONDS, PITCH, STEP } from './config.js';
import { createRandom } from './random.js';
import {
  EVENT_FULLTIME, EVENT_GOAL, EVENT_KICK, EVENT_PASS, EVENT_SAVE, EVENT_SHOT, PHASE_PLAY, createWorld,
} from './world.js';
import { ACTION_CONFIRM, ACTION_PASS, ACTION_PAUSE, ACTION_RESTART, ACTION_SHOOT, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

/** No steering: the title screen's backdrop match plays itself. */
const IDLE_INPUT = { mx: 0, my: 0, sprint: false, shoot: false, pass: false, passX: null, passY: null };

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : 1;

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each goal.
  function announce(message) {
    status.textContent = message;
  }

  function startMatch() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce(`Kickoff at Foxglove Park. Ember Foxes versus Azure Herons, ${MATCH_SECONDS / 60} minutes.`);
  }

  function endMatch() {
    screen = SCREEN_OVER;
    audio.fulltime();
    const state = world.state;
    const result = state.score[0] > state.score[1] ? 'Ember Foxes win.'
      : state.score[1] > state.score[0] ? 'Azure Herons win.'
      : 'It is a draw.';
    announce(`Full time. Ember Foxes ${state.score[0]}, Azure Herons ${state.score[1]}. ${result}`);
  }

  // One-shot presses are taken once per frame here and handed to both the screen
  // changes and the world step, so a shoot or pass is never eaten by the menu.
  function handleActions(actions) {
    if ((actions & (ACTION_CONFIRM | ACTION_SHOOT | ACTION_PASS))
      && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startMatch();
    else if (actions & ACTION_RESTART && screen !== SCREEN_TITLE) startMatch();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function step(actions) {
    if (screen !== SCREEN_PLAY) return;
    const move = input.move();
    const click = input.takeClick();
    let passX = null;
    let passY = null;
    if (click !== null) {
      const logical = renderer.toLogical(click.x, click.y);
      passX = logical.x;
      passY = logical.y;
    }
    const worldInput = {
      mx: move.x,
      my: move.y,
      sprint: input.sprint(),
      shoot: Boolean(actions & ACTION_SHOOT),
      pass: Boolean(actions & ACTION_PASS),
      passX,
      passY,
    };
    const events = world.step(STEP, worldInput);
    if (events & EVENT_GOAL) {
      const team = world.state.goalTeam === 0 ? 'Ember Foxes' : 'Azure Herons';
      audio.goal();
      announce(`Goal! ${team} score. ${world.state.score[0]} to the Foxes, ${world.state.score[1]} to the Herons.`);
    }
    if (events & EVENT_FULLTIME) endMatch();
    else if (events & EVENT_SHOT) audio.kick();
    else if (events & EVENT_PASS) audio.pass();
    else if (events & EVENT_KICK) audio.kick();
    else if (events & EVENT_SAVE) audio.kick();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const actions = input.takeActions();
    handleActions(actions);
    if (screen === SCREEN_PLAY) {
      let first = true;
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        // The one-shot presses belong to the first step of this frame only.
        step(first ? actions : 0);
        first = false;
        accumulator -= STEP;
      }
    } else if (screen === SCREEN_TITLE) {
      // The title's backdrop is a match playing itself; a goal or a run-down
      // clock restarts it, so the panel always sits over a fresh 0–0.
      while (accumulator >= STEP) {
        world.step(STEP, IDLE_INPUT);
        accumulator -= STEP;
        if (world.state.phase !== PHASE_PLAY || world.state.clock < 100) world.reset();
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen);
  }

  // Leaving the tab pauses a running match rather than letting the clock run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Foxglove Cup. Ember Foxes versus Azure Herons. Press Space or click to kick off.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
