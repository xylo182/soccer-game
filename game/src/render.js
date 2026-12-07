// Drawing only: the world's state and the current screen in, pixels out. The 1280x800
// playfield is scaled to fit the window and centred, the margin filled with the
// backdrop colour. The crowd is drawn from a fixed seeded layout so it never moves
// between replays; only its jump follows the world's excitement.
import { BALL, CROWD, GOAL, PALETTE, PITCH, STEP, TEAMS, VIEW } from './config.js';
import { createRandom, randomInRange } from './random.js';
import { PHASE_FULLTIME, PHASE_GOAL } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const CONFETTI_COLORS = ['#f2c94c', '#e8492f', '#2f7fe8', '#ffffff', '#ffb03a'];

function formatClock(seconds) {
  const total = Math.max(0, Math.ceil(seconds));
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${minutes}:${rest < 10 ? '0' : ''}${rest}`;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const fonts = new Map();
  const crowd = buildCrowd();

  function buildCrowd() {
    const random = createRandom(20261207);
    const dots = [];
    for (let index = 0; index < CROWD.count; index += 1) {
      let x;
      let y;
      const zone = random();
      if (zone < 0.42) {
        x = random() * VIEW.width;
        y = random() * 108;
      } else if (zone < 0.62) {
        x = random() * 88;
        y = 120 + random() * 560;
      } else if (zone < 0.82) {
        x = VIEW.width - random() * 88;
        y = 120 + random() * 560;
      } else {
        x = random() * VIEW.width;
        y = 692 + random() * 96;
      }
      dots.push({
        x, y,
        color: `hsl(${Math.floor(randomInRange(random, 0, 360))}, ${Math.floor(randomInRange(random, CROWD.saturation[0], CROWD.saturation[1]))}%, ${Math.floor(randomInRange(random, CROWD.lightness[0], CROWD.lightness[1]))}%)`,
        size: randomInRange(random, CROWD.size[0], CROWD.size[1]),
        phase: randomInRange(random, 0, Math.PI * 2),
      });
    }
    return dots;
  }

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / VIEW.width, height / VIEW.height);
    view.x = (width - VIEW.width * view.scale) / 2;
    view.y = (height - VIEW.height * view.scale) / 2;
  }

  function text(value, x, y, size, color, align, weight) {
    const key = `${size}|${weight || ''}`;
    if (!fonts.has(key)) fonts.set(key, `${weight || ''} ${size}px system-ui, -apple-system, "Segoe UI", sans-serif`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  function drawStands(state) {
    context.fillStyle = PALETTE.stand;
    context.fillRect(0, 0, VIEW.width, VIEW.height);
    // Stand tiers: darker rows behind the crowd dots.
    context.fillStyle = PALETTE.standEdge;
    for (let row = 0; row < 4; row += 1) {
      context.fillRect(0, 18 + row * 26, VIEW.width, 3);
      context.fillRect(0, 700 + row * 24, VIEW.width, 3);
    }
    const jump = state.excitement;
    for (let index = 0; index < crowd.length; index += 1) {
      const dot = crowd[index];
      const lift = jump > 0 ? Math.abs(Math.sin(state.elapsed * 14 + dot.phase)) * 10 * jump : 0;
      context.fillStyle = dot.color;
      context.beginPath();
      context.arc(dot.x, dot.y - lift, dot.size, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawPitch() {
    const { x, y, width, height } = PITCH;
    // Mowing stripes.
    for (let stripe = 0; stripe < 9; stripe += 1) {
      context.fillStyle = stripe % 2 === 0 ? PALETTE.grassA : PALETTE.grassB;
      context.fillRect(x + (stripe * width) / 9, y, width / 9, height);
    }
    context.strokeStyle = PALETTE.line;
    context.lineWidth = 3;
    context.strokeRect(x, y, width, height);
    // Halfway line and centre circle.
    context.beginPath();
    context.moveTo(x + width / 2, y);
    context.lineTo(x + width / 2, y + height);
    context.stroke();
    context.beginPath();
    context.arc(x + width / 2, y + height / 2, 78, 0, Math.PI * 2);
    context.stroke();
    context.fillStyle = PALETTE.line;
    context.beginPath();
    context.arc(x + width / 2, y + height / 2, 4, 0, Math.PI * 2);
    context.fill();
    // Penalty boxes, goal areas and corner arcs, both ends.
    for (const side of [0, 1]) {
      const edge = side === 0 ? x : x + width;
      const dir = side === 0 ? 1 : -1;
      context.strokeRect(side === 0 ? x : x + width - 150, y + height / 2 - 150, 150, 300);
      context.strokeRect(side === 0 ? x : x + width - 62, y + height / 2 - 82, 62, 164);
      context.beginPath();
      context.arc(edge + dir * 104, y + height / 2, 4, 0, Math.PI * 2);
      context.fill();
      context.beginPath();
      context.arc(edge + dir * 104, y + height / 2, 58, side === 0 ? -Math.PI / 3 : Math.PI * 2 / 3, side === 0 ? Math.PI / 3 : Math.PI * 4 / 3);
      context.stroke();
      const cx = side === 0 ? x : x + width;
      context.beginPath();
      context.arc(cx, y, 16, side === 0 ? 0 : Math.PI / 2, side === 0 ? Math.PI / 2 : Math.PI);
      context.stroke();
      context.beginPath();
      context.arc(cx, y + height, 16, side === 0 ? -Math.PI / 2 : Math.PI, side === 0 ? 0 : Math.PI * 3 / 2);
      context.stroke();
    }
  }

  function drawGoals() {
    const { x, y, width, height } = PITCH;
    const top = y + height / 2 - GOAL.mouth / 2;
    for (const side of [0, 1]) {
      const outer = side === 0 ? x - GOAL.depth : x + width;
      const inner = side === 0 ? x : x + width;
      // Net.
      context.fillStyle = 'rgba(223, 232, 223, 0.16)';
      context.fillRect(Math.min(outer, inner), top, GOAL.depth, GOAL.mouth);
      context.strokeStyle = PALETTE.net;
      context.lineWidth = 1;
      for (let gx = 0; gx <= GOAL.depth; gx += 8) {
        context.beginPath();
        context.moveTo(Math.min(outer, inner) + gx, top);
        context.lineTo(Math.min(outer, inner) + gx, top + GOAL.mouth);
        context.stroke();
      }
      for (let gy = 0; gy <= GOAL.mouth; gy += 10) {
        context.beginPath();
        context.moveTo(Math.min(outer, inner), top + gy);
        context.lineTo(Math.max(outer, inner), top + gy);
        context.stroke();
      }
      // Posts and crossbar.
      context.strokeStyle = '#ffffff';
      context.lineWidth = 5;
      context.beginPath();
      context.moveTo(outer, top);
      context.lineTo(outer, top + GOAL.mouth);
      context.moveTo(inner, top);
      context.lineTo(inner, top + GOAL.mouth);
      context.moveTo(outer, top);
      context.lineTo(inner, top);
      context.moveTo(outer, top + GOAL.mouth);
      context.lineTo(inner, top + GOAL.mouth);
      context.stroke();
    }
  }

  function drawPlayers(state) {
    const active = state.players[state.active];
    // The human's player is painted last, so it is never hidden under another.
    for (let index = 0; index < state.players.length; index += 1) {
      if (state.players[index] !== active) drawPlayer(state.players[index], false);
    }
    drawPlayer(active, true);
  }

  function drawPlayer(player, isActive) {
    const team = TEAMS[player.team];
    const shirt = player.role === 'GK' ? team.keeper : team.shirt;
    // The human's player wears a gold ring and a stamina bar.
    if (isActive) {
      context.strokeStyle = PALETTE.gold;
      context.lineWidth = 3;
      context.beginPath();
      context.arc(player.x, player.y, 20, 0, Math.PI * 2);
      context.stroke();
    }
    context.fillStyle = shirt;
    context.beginPath();
    context.arc(player.x, player.y, 13, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = 'rgba(0, 0, 0, 0.45)';
    context.lineWidth = 2;
    context.stroke();
    // Facing tick: which way the player is looking.
    context.strokeStyle = team.trim;
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(player.x, player.y);
    context.lineTo(player.x + player.facing * 12, player.y);
    context.stroke();
    text(String(player.number), player.x, player.y + 4, 12, team.text, 'center', 'bold');
    if (isActive) {
      const barWidth = 36;
      const barX = player.x - barWidth / 2;
      const barY = player.y + 20;
      context.fillStyle = 'rgba(0, 0, 0, 0.55)';
      context.fillRect(barX - 1, barY - 1, barWidth + 2, 7);
      context.fillStyle = player.stamina > 30 ? '#7ddb8a' : '#f2c94c';
      context.fillRect(barX, barY, (barWidth * player.stamina) / 100, 5);
    }
  }

  function drawBall(state) {
    const ball = state.ball;
    // Shadow stays on the grass; the ball rises above it as z grows.
    const lift = ball.z;
    const scale = 1 + ball.z / 260;
    context.fillStyle = 'rgba(0, 0, 0, 0.35)';
    context.beginPath();
    context.ellipse(ball.x, ball.y + 4, 9 * scale, 4 * scale, 0, 0, Math.PI * 2);
    context.fill();
    const by = ball.y - lift;
    // A fast ball leaves a short trail, so it still reads at speed.
    const speed = Math.hypot(ball.vx, ball.vy);
    if (ball.owner === -1 && speed > 480) {
      for (let ghost = 1; ghost <= 3; ghost += 1) {
        context.fillStyle = `rgba(248, 248, 242, ${0.22 - ghost * 0.05})`;
        context.beginPath();
        context.arc(
          ball.x - (ball.vx / speed) * ghost * 14,
          by - (ball.vy / speed) * ghost * 14,
          BALL.radius * 0.75, 0, Math.PI * 2,
        );
        context.fill();
      }
    }
    context.fillStyle = PALETTE.ball;
    context.beginPath();
    context.arc(ball.x, by, BALL.radius * scale, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = 'rgba(0, 0, 0, 0.5)';
    context.lineWidth = 1.5;
    context.stroke();
    context.fillStyle = '#222222';
    context.beginPath();
    context.arc(ball.x, by, 2.6 * scale, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.arc(ball.x - 4.5 * scale, by - 3 * scale, 1.4 * scale, 0, Math.PI * 2);
    context.arc(ball.x + 4.5 * scale, by + 2 * scale, 1.4 * scale, 0, Math.PI * 2);
    context.fill();
  }

  function drawConfetti(state) {
    for (const piece of state.confetti) {
      if (!piece.active) continue;
      context.fillStyle = CONFETTI_COLORS[piece.color];
      context.fillRect(piece.x - 3, piece.y - 2, 6, 4);
    }
  }

  function drawScoreboard(state) {
    const barX = 330;
    const barY = 10;
    const barW = 620;
    const barH = 62;
    context.fillStyle = 'rgba(16, 28, 19, 0.92)';
    context.fillRect(barX, barY, barW, barH);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(barX, barY, barW, barH);
    context.textBaseline = 'middle';
    // Team colour chips and names.
    context.fillStyle = TEAMS[0].shirt;
    context.fillRect(barX + 18, barY + 21, 18, 18);
    text(TEAMS[0].name.toUpperCase(), barX + 44, barY + 31, 21, PALETTE.text, 'left', 'bold');
    context.fillStyle = TEAMS[1].shirt;
    context.fillRect(barX + 18, barY + 43, 18, 18);
    text(TEAMS[1].name.toUpperCase(), barX + 44, barY + 53, 21, PALETTE.text, 'left', 'bold');
    // Score, big in the middle.
    text(`${state.score[0]}  –  ${state.score[1]}`, barX + barW / 2 + 28, barY + 32, 34, PALETTE.text, 'center', 'bold');
    // The clock, boxed on the right.
    context.fillStyle = '#0a120c';
    context.fillRect(barX + barW - 118, barY + 8, 106, barH - 16);
    text(formatClock(state.clock), barX + barW - 65, barY + 33, 30, state.clock <= 15 ? '#ff8a7a' : PALETTE.gold, 'center', 'bold');
    context.textBaseline = 'alphabetic';
  }

  function drawHint() {
    text('WASD / arrows move   •   SPACE shoot   •   X or click pass   •   SHIFT sprint   •   P pause',
      VIEW.width / 2, 786, 15, PALETTE.muted, 'center');
    text('FOXGLOVE PARK', 24, 786, 15, PALETTE.muted, 'left', 'bold');
    text('FOXGLOVE CUP', VIEW.width - 24, 786, 15, PALETTE.muted, 'right', 'bold');
  }

  function drawGoalBanner(state) {
    const team = TEAMS[state.goalTeam];
    context.fillStyle = 'rgba(10, 18, 12, 0.45)';
    context.fillRect(0, 300, VIEW.width, 170);
    context.textBaseline = 'middle';
    text('GOAL!', VIEW.width / 2, 368, 84, PALETTE.banner, 'center', 'bold');
    text(`${team.name} score — ${state.score[0]} : ${state.score[1]}`, VIEW.width / 2, 436, 30, PALETTE.text, 'center', 'bold');
    context.textBaseline = 'alphabetic';
  }

  function drawPanel(title, lines, prompt, accent) {
    const width = 640;
    const height = 150 + lines.length * 36;
    const x = (VIEW.width - width) / 2;
    const y = (VIEW.height - height) / 2;
    context.fillStyle = 'rgba(10, 18, 12, 0.72)';
    context.fillRect(0, 0, VIEW.width, VIEW.height);
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(x, y, width, height);
    context.textBaseline = 'alphabetic';
    text(title, VIEW.width / 2, y + 74, 46, accent || PALETTE.text, 'center', 'bold');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], VIEW.width / 2, y + 128 + index * 36, 22, PALETTE.muted, 'center');
    }
    text(prompt, VIEW.width / 2, y + height - 34, 24, PALETTE.gold, 'center', 'bold');
  }

  /** Paint one frame: stands, pitch, goals, players, ball, scoreboard, then the screen's overlay. */
  function draw(state, screen) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawStands(state);
    drawPitch();
    drawGoals();
    drawPlayers(state);
    drawBall(state);
    drawConfetti(state);
    drawScoreboard(state);
    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) drawHint();
    if (state.phase === PHASE_GOAL && (screen === SCREEN_PLAY || screen === SCREEN_PAUSED)) drawGoalBanner(state);
    if (screen === SCREEN_TITLE) {
      drawPanel('FOXGLOVE CUP', [
        'Ember Foxes  vs  Azure Herons  —  5-a-side, 2 minutes',
        'Move with WASD or arrows. SPACE shoots, X or click passes,',
        'SHIFT sprints. Score more than the Herons before full time.',
      ], 'Press SPACE or click to kick off');
    } else if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', ['The clock is stopped. The crowd waits.'], 'Press P to resume');
    } else if (screen === SCREEN_OVER) {
      const foxes = state.score[0];
      const herons = state.score[1];
      const winner = foxes > herons ? 'Ember Foxes win the Foxglove Cup!'
        : herons > foxes ? 'Azure Herons take the Foxglove Cup.'
        : 'A draw at Foxglove Park — honours even.';
      drawPanel('FULL TIME', [
        `Ember Foxes  ${foxes}  –  ${herons}  Azure Herons`,
        winner,
        `Shots: Foxes ${state.shots[0]}  •  Herons ${state.shots[1]}`,
      ], 'Press R to play again', foxes >= herons ? PALETTE.gold : PALETTE.text);
    }
  }

  /** Convert a point in canvas CSS pixels to logical playfield coordinates. */
  function toLogical(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (clientX - rect.left - view.x) / view.scale,
      y: (clientY - rect.top - view.y) / view.scale,
    };
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, toLogical };
}
