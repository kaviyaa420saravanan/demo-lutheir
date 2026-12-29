const canvas = document.getElementById("game-canvas");
const ctx = canvas.getContext("2d");

// --- Web Audio API Synthesizer ---
let audioCtx = null;
let moveSoundCooldown = 0;

function ensureAudio() {
  if (state.muted) return null;
  if (!audioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (Ctx) audioCtx = new Ctx();
  }
  if (audioCtx && audioCtx.state === "suspended") {
    audioCtx.resume();
  }
  return audioCtx;
}

function playTone(freq, duration, type = "sine", volume = 0.12, slideTo = null) {
  const ctxA = ensureAudio();
  if (!ctxA) return;
  const now = ctxA.currentTime;
  const osc = ctxA.createOscillator();
  const gain = ctxA.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (slideTo) {
    osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
  }
  gain.gain.setValueAtTime(volume, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
  osc.connect(gain);
  gain.connect(ctxA.destination);
  osc.start(now);
  osc.stop(now + duration);
}

const sfx = {
  move: () => {
    if (moveSoundCooldown > 0) return;
    moveSoundCooldown = 0.18;
    playTone(130, 0.06, "sine", 0.03, 150);
  },
  dash: () => playTone(420, 0.18, "sawtooth", 0.1, 110),
  field: (id) => {
    const map = { N: 330, E: 392, S: 440, W: 523.25 };
    playTone(map[id] || 330, 0.22, "triangle", 0.1);
  },
  collision: () => playTone(140, 0.25, "sawtooth", 0.14, 55),
  checkpoint: () => {
    playTone(523.25, 0.14, "sine", 0.12);
    setTimeout(() => playTone(659.25, 0.2, "sine", 0.12), 70);
  },
  levelComplete: () => {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      setTimeout(() => playTone(f, 0.28, "triangle", 0.12), i * 90);
    });
  },
  pluck: (idx) => {
    const notes = [164.81, 220, 293.66, 392];
    playTone(notes[idx] || 220, 0.25, "triangle", 0.08);
  },
};

// UI Elements
const hud = document.getElementById("hud");
const hudLevel = document.getElementById("hud-level");
const hudField = document.getElementById("hud-field");
const hudScore = document.getElementById("hud-score");
const mainMenu = document.getElementById("main-menu");
const modalHow = document.getElementById("modal-how-to-play");
const modalControls = document.getElementById("modal-controls");
const modalLevels = document.getElementById("modal-levels");
const modalPause = document.getElementById("modal-pause");

const btnPlay = document.getElementById("btn-play");
const btnPause = document.getElementById("btn-pause");
const btnResume = document.getElementById("btn-resume");
const btnPauseRestart = document.getElementById("btn-pause-restart");
const btnPauseMenu = document.getElementById("btn-pause-menu");
const btnLevels = document.getElementById("btn-levels");
const btnHow = document.getElementById("btn-how-to-play");
const btnControls = document.getElementById("btn-controls");
const btnMuteMenu = document.getElementById("btn-mute-menu");
const btnMuteHud = document.getElementById("btn-mute-hud");
const batteryAFill = document.getElementById("battery-a-fill");
const batteryBFill = document.getElementById("battery-b-fill");
const modalEnd = document.getElementById("modal-end");
const endTitle = document.getElementById("end-title");
const endMessage = document.getElementById("end-message");
const btnNextLevel = document.getElementById("btn-next-level");
const btnRetry = document.getElementById("btn-retry");
const btnEndMenu = document.getElementById("btn-end-menu");
const levelButtons = document.querySelectorAll(".level-btn");

// Game State
const state = {
  inGame: false,
  paused: false,
  muted: false,
  level: 1,
  levelName: "Harmonic Bench",
  score: 0,
  time: 0,
  pulseEnergy: 0,
  activePole: null, // "N" | "E" | "S" | "W"
  poleTimer: 0,
  mouse: { x: 0, y: 0, down: false },
  keys: new Set(),
};

const POLES = {
  q: { id: "N", label: "NORTH (Q)", dx: 0, dy: -1, color: "#38bdf8" },
  e: { id: "E", label: "EAST (E)", dx: 1, dy: 0, color: "#a855f7" },
  s: { id: "S", label: "SOUTH (S)", dx: 0, dy: 1, color: "#38bdf8" },
  w: { id: "W", label: "WEST (W)", dx: -1, dy: 0, color: "#a855f7" },
};

// Player: Glowing Energy Particle
const player = {
  x: 130,
  y: 470,
  vx: 0,
  vy: 0,
  facingX: 1,
  facingY: 0,
  radius: 12,
  accel: 1800,
  maxSpeed: 380,
  friction: 7.5,
  batteryA: 100,
  batteryB: 100,
  maxBattery: 100,
  dashCost: 35,
  dashSpeed: 980,
  dashDuration: 0.16,
  dashTimer: 0,
  dashCooldown: 0.75,
  dashCooldownTimer: 0,
  trail: [],
};

// Winding Tube & Level Configurations
const tubeHalfWidth = 38;

const LEVELS = {
  1: {
    name: "Harmonic Bench",
    tubePath: [
      { x: 130, y: 470 },
      { x: 130, y: 150 },
      { x: 420, y: 150 },
      { x: 420, y: 440 },
      { x: 720, y: 440 },
      { x: 720, y: 160 },
      { x: 840, y: 160 },
    ],
    destination: { x: 840, y: 160, radius: 22 },
    checkpoints: [
      { x: 130, y: 470, radius: 18 },
      { x: 420, y: 150, radius: 18 },
      { x: 720, y: 440, radius: 18 },
    ],
    obstacles: [
      { x: 275, y: 150, radius: 15, range: 45, speed: 1.8, phase: 0, xRange: 35, xSpeed: 1.3, xPhase: 0.6 },
      { x: 420, y: 295, radius: 16, range: 55, speed: 2.0, phase: 1.5, xRange: 30, xSpeed: 1.5, xPhase: 2.2 },
      { x: 570, y: 440, radius: 15, range: 45, speed: 1.6, phase: 3.0, xRange: 40, xSpeed: 1.2, xPhase: 1.1 },
    ],
    stringObstacles: [],
  },
  2: {
    name: "Copper Coil",
    tubePath: [
      { x: 110, y: 490 },
      { x: 110, y: 130 },
      { x: 300, y: 130 },
      { x: 300, y: 470 },
      { x: 510, y: 470 },
      { x: 510, y: 140 },
      { x: 700, y: 140 },
      { x: 700, y: 460 },
      { x: 850, y: 460 },
    ],
    destination: { x: 850, y: 460, radius: 22 },
    checkpoints: [
      { x: 110, y: 490, radius: 18 },
      { x: 300, y: 130, radius: 18 },
      { x: 510, y: 470, radius: 18 },
      { x: 700, y: 140, radius: 18 },
    ],
    obstacles: [
      { x: 110, y: 310, radius: 15, range: 60, speed: 2.1, phase: 0.4, xRange: 35, xSpeed: 1.4, xPhase: 0.8 },
      { x: 300, y: 300, radius: 16, range: 55, speed: 1.9, phase: 1.2, xRange: 40, xSpeed: 1.6, xPhase: 2.4 },
      { x: 510, y: 310, radius: 16, range: 65, speed: 2.3, phase: 2.1, xRange: 35, xSpeed: 1.3, xPhase: 1.7 },
      { x: 700, y: 300, radius: 15, range: 55, speed: 1.7, phase: 3.3, xRange: 40, xSpeed: 1.5, xPhase: 0.3 },
    ],
    stringObstacles: [
      { axis: "y", x1: 72, x2: 148, basePos: 220, range: 55, speed: 2.2, phase: 0 },
      { axis: "x", y1: 432, y2: 508, basePos: 405, range: 55, speed: 2.5, phase: 1.4 },
      { axis: "y", x1: 472, x2: 548, basePos: 225, range: 60, speed: 2.8, phase: 2.6 },
      { axis: "y", x1: 662, x2: 738, basePos: 375, range: 50, speed: 2.4, phase: 0.8 },
    ],
  },
};

let tubePath = LEVELS[1].tubePath;
let destination = LEVELS[1].destination;
let checkpoints = [];
let obstacles = [];
let stringObstacles = [];

let latestCheckpoint = { x: 130, y: 470 };
let hitFlash = 0;

// Musical Strings
const strings = [
  { y: 185, baseAmp: 0, amp: 0, freq: 0.045, color: "#38bdf8", label: "E2" },
  { y: 260, baseAmp: 0, amp: 0, freq: 0.055, color: "#818cf8", label: "A2" },
  { y: 335, baseAmp: 0, amp: 0, freq: 0.065, color: "#a855f7", label: "D3" },
  { y: 410, baseAmp: 0, amp: 0, freq: 0.075, color: "#c084fc", label: "G3" },
];

// Electronic Components (Quadrupole Pickups & Capacitors)
const components = [
  { x: 240, y: 298, type: "pickup", glow: "#38bdf8" },
  { x: 480, y: 298, type: "quadrupole", glow: "#a855f7" },
  { x: 720, y: 298, type: "pickup", glow: "#38bdf8" },
];

// Ambient glowing particles
const particles = Array.from({ length: 28 }, () => ({
  x: Math.random() * canvas.width,
  y: Math.random() * canvas.height,
  r: 1 + Math.random() * 2.2,
  vx: (Math.random() - 0.5) * 14,
  vy: -6 - Math.random() * 12,
  color: Math.random() > 0.5 ? "#38bdf8" : "#a855f7",
  alpha: 0.25 + Math.random() * 0.5,
}));

// --- UI Navigation ---
function showModal(modal) {
  [modalHow, modalControls, modalLevels].forEach((m) => m.classList.add("hidden"));
  if (modal) modal.classList.remove("hidden");
}

function resetLevelState() {
  const cfg = LEVELS[state.level] || LEVELS[1];
  tubePath = cfg.tubePath;
  destination = cfg.destination;
  checkpoints = cfg.checkpoints.map((cp, idx) => ({ ...cp, reached: idx === 0 }));
  obstacles = cfg.obstacles.map((obs) => ({
    ...obs,
    baseX: obs.x,
    baseY: obs.y,
    currentX: obs.x,
    currentY: obs.y,
  }));
  stringObstacles = cfg.stringObstacles.map((s) => ({ ...s, currentPos: s.basePos }));

  latestCheckpoint = { x: checkpoints[0].x, y: checkpoints[0].y };
  hitFlash = 0;

  player.x = latestCheckpoint.x;
  player.y = latestCheckpoint.y;
  player.vx = 0;
  player.vy = 0;
  player.batteryA = player.maxBattery;
  player.batteryB = player.maxBattery;
  player.dashTimer = 0;
  player.dashCooldownTimer = 0;
  player.trail = [];
  state.activePole = null;
  state.poleTimer = 0;
  state.paused = false;
  updateBatteryHUD();
  updateHUDInfo();
}

function updateHUDInfo() {
  if (hudScore) hudScore.textContent = `★ Score: ${state.score}`;
  if (hudField) {
    const label = state.activePole && state.poleTimer > 0 ? state.activePole.label : "Neutral";
    hudField.textContent = `⚡ Field: ${label}`;
  }
}

function updateBatteryHUD() {
  if (batteryAFill) batteryAFill.style.width = `${(player.batteryA / player.maxBattery) * 100}%`;
  if (batteryBFill) batteryBFill.style.width = `${(player.batteryB / player.maxBattery) * 100}%`;
}

function showEndModal(title, message, isWin = false) {
  state.inGame = false;
  state.paused = false;
  endTitle.textContent = title;
  endMessage.textContent = `${message} (Score: ${state.score})`;
  if (isWin && LEVELS[state.level + 1]) {
    btnNextLevel.classList.remove("hidden");
  } else {
    btnNextLevel.classList.add("hidden");
  }
  modalEnd.classList.remove("hidden");
}

function startGame() {
  mainMenu.classList.add("hidden");
  modalPause.classList.add("hidden");
  modalEnd.classList.add("hidden");
  showModal(null);
  hud.classList.remove("hidden");
  const cfg = LEVELS[state.level] || LEVELS[1];
  state.levelName = cfg.name;
  hudLevel.textContent = `Level ${state.level}: ${state.levelName}`;
  resetLevelState();
  state.inGame = true;
}

function togglePause() {
  if (!state.inGame) return;
  state.paused = !state.paused;
  if (state.paused) {
    modalPause.classList.remove("hidden");
  } else {
    modalPause.classList.add("hidden");
  }
}

function returnToMenu() {
  state.inGame = false;
  state.paused = false;
  hud.classList.add("hidden");
  modalPause.classList.add("hidden");
  modalEnd.classList.add("hidden");
  showModal(null);
  mainMenu.classList.remove("hidden");
}

function toggleMute() {
  state.muted = !state.muted;
  btnMuteMenu.textContent = state.muted ? "🔇 Sound: Off" : "🔊 Sound: On";
  btnMuteHud.textContent = state.muted ? "🔇 Muted" : "🔊 Sound On";
}

btnPlay.addEventListener("click", () => {
  state.score = 0;
  startGame();
});
btnPause.addEventListener("click", togglePause);
btnResume.addEventListener("click", togglePause);
btnPauseRestart.addEventListener("click", startGame);
btnPauseMenu.addEventListener("click", returnToMenu);
btnNextLevel.addEventListener("click", () => {
  if (LEVELS[state.level + 1]) {
    state.level += 1;
    startGame();
  }
});
btnRetry.addEventListener("click", startGame);
btnEndMenu.addEventListener("click", returnToMenu);
btnHow.addEventListener("click", () => showModal(modalHow));
btnControls.addEventListener("click", () => showModal(modalControls));
btnLevels.addEventListener("click", () => showModal(modalLevels));
btnMuteMenu.addEventListener("click", toggleMute);
btnMuteHud.addEventListener("click", toggleMute);

document.querySelectorAll(".modal-close").forEach((btn) => {
  btn.addEventListener("click", () => showModal(null));
});

levelButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    levelButtons.forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    state.level = Number(btn.dataset.level);
    state.levelName = btn.dataset.name;
  });
});

// --- Input Handling ---
function getCanvasPos(e) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((e.clientX - rect.left) / rect.width) * canvas.width,
    y: ((e.clientY - rect.top) / rect.height) * canvas.height,
  };
}

function pluckNearestString(y) {
  strings.forEach((s) => {
    if (Math.abs(s.y - y) < 28) {
      s.amp = 16;
    }
  });
}

canvas.addEventListener("mousedown", (e) => {
  state.mouse.down = true;
  const pos = getCanvasPos(e);
  state.mouse.x = pos.x;
  state.mouse.y = pos.y;
  if (state.inGame) pluckNearestString(pos.y);
});

canvas.addEventListener("mousemove", (e) => {
  const pos = getCanvasPos(e);
  state.mouse.x = pos.x;
  state.mouse.y = pos.y;
  if (state.inGame && state.mouse.down) {
    pluckNearestString(pos.y);
  }
});

window.addEventListener("mouseup", () => {
  state.mouse.down = false;
});

window.addEventListener("keydown", (e) => {
  const key = e.key.toLowerCase();
  if (["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(key)) {
    state.keys.add(key);
    if (state.inGame && key.startsWith("arrow")) e.preventDefault();
  }

  if (key === "m") toggleMute();
  if (e.key === "Escape" && state.inGame) togglePause();
  if (!state.inGame || state.paused) return;

  if (e.key >= "1" && e.key <= "4") {
    strings[Number(e.key) - 1].amp = 18;
  }
  if (POLES[key]) {
    state.activePole = POLES[key];
    state.poleTimer = 1.4;
    state.pulseEnergy = 0.6;
    sfx.field(state.activePole.id);
  }
  if (e.code === "Space") {
    e.preventDefault();
    triggerDash();
  }
});

window.addEventListener("keyup", (e) => {
  state.keys.delete(e.key.toLowerCase());
});

// --- Rendering Helpers ---
function drawWoodBackground() {
  const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
  grad.addColorStop(0, "#170f0b");
  grad.addColorStop(0.5, "#241710");
  grad.addColorStop(1, "#120c09");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle horizontal wood planks & grain
  ctx.strokeStyle = "rgba(0, 0, 0, 0.35)";
  ctx.lineWidth = 2;
  for (let y = 75; y < canvas.height; y += 75) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(canvas.width, y);
    ctx.stroke();
  }

  ctx.strokeStyle = "rgba(255, 195, 140, 0.03)";
  ctx.lineWidth = 1;
  for (let i = 0; i < 24; i++) {
    const y = (i * 27) % canvas.height;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(300, y + 6, 650, y - 6, canvas.width, y);
    ctx.stroke();
  }

  // Dark workshop vignette
  const vignette = ctx.createRadialGradient(
    canvas.width / 2,
    canvas.height / 2,
    180,
    canvas.width / 2,
    canvas.height / 2,
    560
  );
  vignette.addColorStop(0, "rgba(0, 0, 0, 0)");
  vignette.addColorStop(1, "rgba(5, 3, 8, 0.72)");
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
}

function drawElectronicBoard() {
  // Copper / dark circuit traces
  ctx.save();
  ctx.strokeStyle = "rgba(56, 189, 248, 0.18)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(120, 298);
  ctx.lineTo(840, 298);
  ctx.moveTo(240, 140);
  ctx.lineTo(240, 460);
  ctx.moveTo(720, 140);
  ctx.lineTo(720, 460);
  ctx.stroke();

  // Components
  components.forEach((comp) => {
    const pulse = 0.6 + 0.4 * Math.sin(state.time * 3) + state.pulseEnergy * 0.6;
    const radius = comp.type === "quadrupole" ? 34 : 22;

    const glow = ctx.createRadialGradient(comp.x, comp.y, 4, comp.x, comp.y, radius * 2.2);
    glow.addColorStop(0, comp.glow + "66");
    glow.addColorStop(1, "transparent");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(comp.x, comp.y, radius * 2.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#11131c";
    ctx.strokeStyle = comp.glow;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(comp.x, comp.y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Inner core
    ctx.fillStyle = comp.glow;
    ctx.globalAlpha = Math.min(1, 0.55 * pulse);
    ctx.beginPath();
    ctx.arc(comp.x, comp.y, radius * 0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  });
  ctx.restore();
}

function drawStrings() {
  const startX = 90;
  const endX = canvas.width - 90;

  // Bridge & Nut posts
  ctx.fillStyle = "#2b2535";
  ctx.strokeStyle = "rgba(168, 85, 247, 0.45)";
  ctx.lineWidth = 2;
  ctx.fillRect(startX - 10, 150, 12, 295);
  ctx.strokeRect(startX - 10, 150, 12, 295);
  ctx.fillRect(endX - 2, 150, 12, 295);
  ctx.strokeRect(endX - 2, 150, 12, 295);

  strings.forEach((s) => {
    ctx.save();
    ctx.shadowColor = s.color;
    ctx.shadowBlur = 10 + s.amp * 0.8;
    ctx.strokeStyle = s.color;
    ctx.lineWidth = 2.2;

    ctx.beginPath();
    for (let x = startX; x <= endX; x += 8) {
      const progress = (x - startX) / (endX - startX);
      const envelope = Math.sin(progress * Math.PI);
      const wave = Math.sin(state.time * 28 + x * s.freq) * s.amp * envelope;
      const y = s.y + wave;
      if (x === startX) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();
  });
}

function drawParticles() {
  particles.forEach((p) => {
    ctx.save();
    ctx.globalAlpha = p.alpha;
    ctx.fillStyle = p.color;
    ctx.shadowColor = p.color;
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });
}

function triggerDash() {
  const totalEnergy = player.batteryA + player.batteryB;
  if (player.dashCooldownTimer > 0 || totalEnergy <= 0) return;

  let dx = 0;
  let dy = 0;
  if (state.keys.has("a") || state.keys.has("arrowleft")) dx -= 1;
  if (state.keys.has("d") || state.keys.has("arrowright")) dx += 1;
  if (state.keys.has("w") || state.keys.has("arrowup")) dy -= 1;
  if (state.keys.has("s") || state.keys.has("arrowdown")) dy += 1;

  if (dx === 0 && dy === 0) {
    if (state.activePole && state.poleTimer > 0) {
      dx = state.activePole.dx;
      dy = state.activePole.dy;
    } else {
      dx = player.facingX;
      dy = player.facingY;
    }
  }

  const len = Math.hypot(dx, dy) || 1;
  player.vx = (dx / len) * player.dashSpeed;
  player.vy = (dy / len) * player.dashSpeed;

  // Consume from Battery A first, then Battery B
  let cost = player.dashCost;
  if (player.batteryA >= cost) {
    player.batteryA -= cost;
  } else {
    cost -= player.batteryA;
    player.batteryA = 0;
    player.batteryB = Math.max(0, player.batteryB - cost);
  }
  updateBatteryHUD();

  player.dashTimer = player.dashDuration;
  player.dashCooldownTimer = player.dashCooldown;
  state.pulseEnergy = 1;
  strings.forEach((s) => (s.amp = Math.max(s.amp, 12)));
  sfx.dash();

  if (player.batteryA <= 0 && player.batteryB <= 0) {
    showEndModal("Game Over", "Both batteries are depleted!");
  }
}

function drawWindingTube() {
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // Solid outer wall border
  ctx.strokeStyle = "#38bdf8";
  ctx.shadowColor = "#38bdf8";
  ctx.shadowBlur = 14;
  ctx.lineWidth = tubeHalfWidth * 2 + 8;
  ctx.beginPath();
  tubePath.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
  ctx.stroke();

  // Inner dark conductive path
  ctx.shadowBlur = 0;
  ctx.strokeStyle = "#12101a";
  ctx.lineWidth = tubeHalfWidth * 2;
  ctx.beginPath();
  tubePath.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
  ctx.stroke();

  // Center guide line
  ctx.strokeStyle = "rgba(168, 85, 247, 0.25)";
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 10]);
  ctx.beginPath();
  tubePath.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
  ctx.stroke();
  ctx.setLineDash([]);

  // Destination node
  const pulse = 1 + 0.15 * Math.sin(state.time * 5);
  const destGlow = ctx.createRadialGradient(
    destination.x,
    destination.y,
    4,
    destination.x,
    destination.y,
    destination.radius * 2 * pulse
  );
  destGlow.addColorStop(0, "rgba(168, 85, 247, 0.9)");
  destGlow.addColorStop(0.6, "rgba(56, 189, 248, 0.45)");
  destGlow.addColorStop(1, "transparent");
  ctx.fillStyle = destGlow;
  ctx.beginPath();
  ctx.arc(destination.x, destination.y, destination.radius * 2 * pulse, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = "#e0f2fe";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(destination.x, destination.y, destination.radius * 0.65, 0, Math.PI * 2);
  ctx.stroke();

  // Checkpoints
  checkpoints.forEach((cp) => {
    ctx.save();
    const color = cp.reached ? "#22d3ee" : "#64748b";
    ctx.strokeStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = cp.reached ? 14 : 4;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cp.x, cp.y, cp.radius, 0, Math.PI * 2);
    ctx.stroke();

    if (cp.reached) {
      ctx.fillStyle = "rgba(34, 211, 238, 0.25)";
      ctx.fill();
    }
    ctx.restore();
  });

  // Obstacles (High-voltage hazards)
  obstacles.forEach((obs) => {
    const pulse = 1 + 0.14 * Math.sin(state.time * 6 + obs.phase);
    const r = obs.radius * pulse;
    ctx.save();
    const glow = ctx.createRadialGradient(obs.currentX, obs.currentY, 2, obs.currentX, obs.currentY, r * 1.9);
    glow.addColorStop(0, "rgba(244, 63, 94, 0.95)");
    glow.addColorStop(0.6, "rgba(225, 29, 72, 0.45)");
    glow.addColorStop(1, "transparent");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(obs.currentX, obs.currentY, r * 1.9, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#ffe4e6";
    ctx.beginPath();
    ctx.arc(obs.currentX, obs.currentY, r * 0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });

  // Animated Dissonant Moving String Obstacles (Level 2+)
  stringObstacles.forEach((s) => {
    ctx.save();
    ctx.strokeStyle = "#f43f5e";
    ctx.shadowColor = "#fb7185";
    ctx.shadowBlur = 14;
    ctx.lineWidth = 3;
    ctx.beginPath();
    const steps = 10;
    if (s.axis === "y") {
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const x = s.x1 + (s.x2 - s.x1) * t;
        const vib = Math.sin(state.time * 36 + t * Math.PI * 3) * 4 * Math.sin(t * Math.PI);
        const y = s.currentPos + vib;
        i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
    } else {
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const y = s.y1 + (s.y2 - s.y1) * t;
        const vib = Math.sin(state.time * 36 + t * Math.PI * 3) * 4 * Math.sin(t * Math.PI);
        const x = s.currentPos + vib;
        i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
    }
    ctx.stroke();
    ctx.restore();
  });

  // Level 1 Tutorial Instructions
  if (state.inGame && state.level === 1) {
    ctx.save();
    ctx.font = "600 13px system-ui, sans-serif";
    ctx.fillStyle = "rgba(224, 242, 254, 0.85)";
    ctx.textAlign = "center";
    ctx.fillText("WASD / Arrows: Move", 130, 535);
    ctx.fillText("Avoid Red Hazards • Reach Checkpoints", 420, 92);
    ctx.fillText("Q/E/S/W: Poles • SPACE: Dash", 720, 505);
    ctx.restore();
  }

  ctx.restore();
}

function clampPlayerToTube(prevX, prevY) {
  const maxOffset = tubeHalfWidth - player.radius;
  let inside = false;

  for (let i = 0; i < tubePath.length - 1; i++) {
    const a = tubePath[i];
    const b = tubePath[i + 1];
    const minX = Math.min(a.x, b.x) - maxOffset;
    const maxX = Math.max(a.x, b.x) + maxOffset;
    const minY = Math.min(a.y, b.y) - maxOffset;
    const maxY = Math.max(a.y, b.y) + maxOffset;

    if (player.x >= minX && player.x <= maxX && player.y >= minY && player.y <= maxY) {
      inside = true;
      break;
    }
  }

  if (!inside) {
    player.x = prevX;
    player.y = prevY;
    player.vx = 0;
    player.vy = 0;
  }
}

function drawPoleIndicators() {
  if (!state.inGame) return;

  const cx = canvas.width / 2;
  const cy = canvas.height / 2;
  const polePositions = [
    { key: "q", x: cx, y: 36, label: "N [Q]" },
    { key: "e", x: canvas.width - 54, y: cy, label: "E [E]" },
    { key: "s", x: cx, y: canvas.height - 32, label: "S [S]" },
    { key: "w", x: 54, y: cy, label: "W [W]" },
  ];

  polePositions.forEach((p) => {
    const pole = POLES[p.key];
    const isActive = state.activePole && state.activePole.id === pole.id && state.poleTimer > 0;

    ctx.save();
    ctx.font = "600 12px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    if (isActive) {
      ctx.shadowColor = pole.color;
      ctx.shadowBlur = 16;
      ctx.fillStyle = pole.color;
    } else {
      ctx.fillStyle = "rgba(226, 232, 240, 0.35)";
    }
    ctx.fillText(p.label, p.x, p.y);
    ctx.restore();
  });

  // Directional field stream from player when a pole is active
  if (state.activePole && state.poleTimer > 0) {
    const p = state.activePole;
    const alpha = Math.min(1, state.poleTimer / 0.5);
    ctx.save();
    ctx.globalAlpha = alpha * 0.75;
    ctx.strokeStyle = p.color;
    ctx.shadowColor = p.color;
    ctx.shadowBlur = 18;
    ctx.lineWidth = 3;

    const len = 72;
    const ex = player.x + p.dx * len;
    const ey = player.y + p.dy * len;

    ctx.beginPath();
    ctx.moveTo(player.x, player.y);
    ctx.lineTo(ex, ey);
    ctx.stroke();

    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(ex, ey, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawPlayer() {
  if (!state.inGame) return;

  // Particle trail
  for (let i = 0; i < player.trail.length; i++) {
    const t = player.trail[i];
    ctx.save();
    ctx.globalAlpha = t.alpha * 0.65;
    ctx.fillStyle = t.color;
    ctx.shadowColor = t.color;
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const pulse = 1 + 0.16 * Math.sin(state.time * 8);
  const outerR = player.radius * 2.8 * pulse;

  // Outer neon aura
  ctx.save();
  const aura = ctx.createRadialGradient(player.x, player.y, 2, player.x, player.y, outerR);
  aura.addColorStop(0, "rgba(224, 242, 254, 0.95)");
  aura.addColorStop(0.35, "rgba(56, 189, 248, 0.7)");
  aura.addColorStop(0.7, "rgba(168, 85, 247, 0.3)");
  aura.addColorStop(1, "rgba(168, 85, 247, 0)");
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(player.x, player.y, outerR, 0, Math.PI * 2);
  ctx.fill();

  // Bright energy core
  ctx.shadowColor = "#38bdf8";
  ctx.shadowBlur = 20;
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(player.x, player.y, player.radius * 0.55 * pulse, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function updatePlayer(dt) {
  if (!state.inGame) return;

  let ix = 0;
  let iy = 0;
  if (state.keys.has("a") || state.keys.has("arrowleft")) ix -= 1;
  if (state.keys.has("d") || state.keys.has("arrowright")) ix += 1;
  if (state.keys.has("w") || state.keys.has("arrowup")) iy -= 1;
  if (state.keys.has("s") || state.keys.has("arrowdown")) iy += 1;

  // Normalize diagonal input
  if (ix !== 0 && iy !== 0) {
    const inv = 1 / Math.SQRT2;
    ix *= inv;
    iy *= inv;
  }

  const speed = Math.hypot(player.vx, player.vy);
  const isDashing = player.dashTimer > 0;

  if (!isDashing) {
    // Smooth acceleration & friction
    player.vx += ix * player.accel * dt;
    player.vy += iy * player.accel * dt;

    const damp = Math.exp(-player.friction * dt);
    if (ix === 0) player.vx *= damp;
    if (iy === 0) player.vy *= damp;

    if (speed > player.maxSpeed) {
      player.vx = (player.vx / speed) * player.maxSpeed;
      player.vy = (player.vy / speed) * player.maxSpeed;
    }
  }

  if (ix !== 0 || iy !== 0) {
    player.facingX = ix;
    player.facingY = iy;
  }

  // Dash & Energy timers
  if (player.dashTimer > 0) player.dashTimer = Math.max(0, player.dashTimer - dt);
  if (player.dashCooldownTimer > 0) {
    player.dashCooldownTimer = Math.max(0, player.dashCooldownTimer - dt);
  }

  const prevX = player.x;
  const prevY = player.y;
  player.x += player.vx * dt;
  player.y += player.vy * dt;

  // Solid winding tube walls
  clampPlayerToTube(prevX, prevY);

  // Update checkpoints
  checkpoints.forEach((cp) => {
    if (!cp.reached && Math.hypot(player.x - cp.x, player.y - cp.y) < cp.radius + player.radius) {
      cp.reached = true;
      latestCheckpoint = { x: cp.x, y: cp.y };
      state.score += 100;
      state.pulseEnergy = 0.8;
      sfx.checkpoint();
      updateHUDInfo();
    }
  });

  // Accurate circle-to-circle obstacle collision -> respawn at latest safe checkpoint
  for (const obs of obstacles) {
    const dist = Math.hypot(player.x - obs.currentX, player.y - obs.currentY);
    if (dist < player.radius + obs.radius) {
      respawnAtCheckpoint();
      return;
    }
  }

  // Moving dissonant string obstacle collision
  for (const s of stringObstacles) {
    if (s.axis === "y") {
      if (
        player.x >= s.x1 - player.radius &&
        player.x <= s.x2 + player.radius &&
        Math.abs(player.y - s.currentPos) < player.radius + 4
      ) {
        respawnAtCheckpoint();
        return;
      }
    } else {
      if (
        player.y >= s.y1 - player.radius &&
        player.y <= s.y2 + player.radius &&
        Math.abs(player.x - s.currentPos) < player.radius + 4
      ) {
        respawnAtCheckpoint();
        return;
      }
    }
  }

  // Check destination reached
  if (Math.hypot(player.x - destination.x, player.y - destination.y) < destination.radius) {
    state.score += 500;
    updateHUDInfo();
    sfx.levelComplete();
    showEndModal("Level Complete!", "You navigated the winding tube and energized the core.", true);
    return;
  }

  // Excite strings when crossing them
  strings.forEach((s, idx) => {
    if ((prevY < s.y && player.y >= s.y) || (prevY > s.y && player.y <= s.y)) {
      s.amp = Math.max(s.amp, 12);
      sfx.pluck(idx);
    }
  });

  if (ix !== 0 || iy !== 0) {
    sfx.move();
  }

  // Emit particle trail
  if (speed > 20) {
    player.trail.push({
      x: player.x + (Math.random() - 0.5) * 6,
      y: player.y + (Math.random() - 0.5) * 6,
      r: 3 + Math.random() * 4,
      alpha: 0.9,
      color: Math.random() > 0.4 ? "#38bdf8" : "#a855f7",
    });
  }

  for (let i = player.trail.length - 1; i >= 0; i--) {
    const t = player.trail[i];
    t.alpha -= dt * 2.4;
    t.r *= Math.pow(0.25, dt);
    if (t.alpha <= 0) player.trail.splice(i, 1);
  }
}

// --- Main Loop ---
let lastTime = 0;

function respawnAtCheckpoint() {
  player.x = latestCheckpoint.x;
  player.y = latestCheckpoint.y;
  player.vx = 0;
  player.vy = 0;
  player.dashTimer = 0;
  player.trail = [];
  hitFlash = 0.35;
  sfx.collision();
}

function update(dt) {
  if (state.paused) return;

  state.time += dt;
  state.pulseEnergy = Math.max(0, state.pulseEnergy - dt * 1.8);
  if (state.poleTimer > 0) state.poleTimer = Math.max(0, state.poleTimer - dt);
  if (hitFlash > 0) hitFlash = Math.max(0, hitFlash - dt);
  if (moveSoundCooldown > 0) moveSoundCooldown = Math.max(0, moveSoundCooldown - dt);

  updateHUDInfo();

  stringObstacles.forEach((s) => {
    s.currentPos = s.basePos + Math.sin(state.time * s.speed + s.phase) * s.range;
  });
  obstacles.forEach((obs) => {
    obs.currentX = obs.baseX + Math.sin(state.time * obs.xSpeed + obs.xPhase) * obs.xRange;
    obs.currentY = obs.baseY + Math.sin(state.time * obs.speed + obs.phase) * obs.range;
  });

  updatePlayer(dt);

  strings.forEach((s) => {
    s.amp *= Math.pow(0.08, dt);
    if (s.amp < 0.05) s.amp = 0;
  });

  particles.forEach((p) => {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.y < -10) {
      p.y = canvas.height + 10;
      p.x = Math.random() * canvas.width;
    }
  });
}

function render() {
  drawWoodBackground();
  drawElectronicBoard();
  drawStrings();
  drawWindingTube();
  drawParticles();
  drawPoleIndicators();
  drawPlayer();

  if (hitFlash > 0) {
    ctx.save();
    ctx.fillStyle = `rgba(244, 63, 94, ${hitFlash * 0.6})`;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.restore();
  }
}

function gameLoop(timestamp) {
  const dt = Math.min(0.05, (timestamp - lastTime) / 1000 || 0);
  lastTime = timestamp;

  update(dt);
  render();

  requestAnimationFrame(gameLoop);
}

requestAnimationFrame(gameLoop);
