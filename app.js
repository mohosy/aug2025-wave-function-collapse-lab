const gridWInput = document.getElementById("gridW");
const gridHInput = document.getElementById("gridH");
const speedInput = document.getElementById("speed");
const regenBtn = document.getElementById("regen");
const stepBtn = document.getElementById("step");
const runBtn = document.getElementById("run");
const resetBtn = document.getElementById("reset");
const statusEl = document.getElementById("status");
const metricsEl = document.getElementById("metrics");

const canvas = document.getElementById("grid");
const ctx = canvas.getContext("2d");

const dirs = [
  { name: "N", dx: 0, dy: -1, opp: "S" },
  { name: "S", dx: 0, dy: 1, opp: "N" },
  { name: "W", dx: -1, dy: 0, opp: "E" },
  { name: "E", dx: 1, dy: 0, opp: "W" },
];

const tiles = {
  water: { color: "#2e6dd6" },
  sand: { color: "#dbbf77" },
  grass: { color: "#5fa65a" },
  forest: { color: "#2b7040" },
  mountain: { color: "#8a8e96" },
};

const compat = {
  water: { N: ["water", "sand"], S: ["water", "sand"], W: ["water", "sand"], E: ["water", "sand"] },
  sand: { N: ["water", "sand", "grass"], S: ["water", "sand", "grass"], W: ["water", "sand", "grass"], E: ["water", "sand", "grass"] },
  grass: { N: ["sand", "grass", "forest", "mountain"], S: ["sand", "grass", "forest", "mountain"], W: ["sand", "grass", "forest", "mountain"], E: ["sand", "grass", "forest", "mountain"] },
  forest: { N: ["grass", "forest", "mountain"], S: ["grass", "forest", "mountain"], W: ["grass", "forest", "mountain"], E: ["grass", "forest", "mountain"] },
  mountain: { N: ["grass", "forest", "mountain"], S: ["grass", "forest", "mountain"], W: ["grass", "forest", "mountain"], E: ["grass", "forest", "mountain"] },
};

let w = 28;
let h = 18;
let grid = [];
let running = false;
let timer = null;
let steps = 0;
let contradictions = 0;

const tileNames = Object.keys(tiles);

function idx(x, y) {
  return y * w + x;
}

function makeFullCell() {
  return new Set(tileNames);
}

function resetGrid() {
  w = Number(gridWInput.value);
  h = Number(gridHInput.value);
  grid = Array.from({ length: w * h }, () => makeFullCell());
  steps = 0;
  contradictions = 0;
  statusEl.textContent = "Grid reset";
  render();
}

function getEntropyCell() {
  let best = null;
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const possibilities = grid[idx(x, y)];
      if (possibilities.size <= 1) continue;
      if (!best || possibilities.size < best.count) {
        best = { x, y, count: possibilities.size };
      }
    }
  }
  return best;
}

function collapsedCount() {
  return grid.filter((s) => s.size === 1).length;
}

function chooseRandom(set) {
  const arr = [...set];
  return arr[Math.floor(Math.random() * arr.length)];
}

function propagate(startX, startY) {
  const q = [[startX, startY]];

  while (q.length > 0) {
    const [x, y] = q.shift();
    const cell = grid[idx(x, y)];

    for (const d of dirs) {
      const nx = x + d.dx;
      const ny = y + d.dy;
      if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue;

      const nIndex = idx(nx, ny);
      const neighbor = grid[nIndex];
      const allowed = new Set();

      for (const t of cell) {
        compat[t][d.name].forEach((n) => allowed.add(n));
      }

      const nextSet = new Set([...neighbor].filter((n) => allowed.has(n)));

      if (nextSet.size === 0) {
        contradictions += 1;
        return false;
      }

      if (nextSet.size < neighbor.size) {
        grid[nIndex] = nextSet;
        q.push([nx, ny]);
      }
    }
  }

  return true;
}

function step() {
  const target = getEntropyCell();
  if (!target) {
    statusEl.textContent = "Complete";
    stop();
    render();
    return;
  }

  const i = idx(target.x, target.y);
  const choice = chooseRandom(grid[i]);
  grid[i] = new Set([choice]);

  const ok = propagate(target.x, target.y);
  steps += 1;

  if (!ok) {
    statusEl.textContent = "Contradiction - reset or continue";
  } else {
    statusEl.textContent = `Step ${steps}`;
  }

  render();
}

function stop() {
  if (!timer) return;
  clearInterval(timer);
  timer = null;
  running = false;
  runBtn.textContent = "Run";
}

function toggleRun() {
  if (running) {
    stop();
    return;
  }

  running = true;
  runBtn.textContent = "Stop";
  const ms = Math.max(0, 140 - Number(speedInput.value));
  timer = setInterval(step, ms);
}

function cellColor(set) {
  if (set.size === 1) return tiles[[...set][0]].color;

  let r = 0;
  let g = 0;
  let b = 0;
  let c = 0;
  for (const t of set) {
    const hex = tiles[t].color;
    const rr = Number.parseInt(hex.slice(1, 3), 16);
    const gg = Number.parseInt(hex.slice(3, 5), 16);
    const bb = Number.parseInt(hex.slice(5, 7), 16);
    r += rr;
    g += gg;
    b += bb;
    c += 1;
  }

  r = Math.floor(r / c);
  g = Math.floor(g / c);
  b = Math.floor(b / c);
  const shade = 0.55 + (1 / Math.max(1, set.size)) * 0.45;

  return `rgb(${Math.floor(r * shade)}, ${Math.floor(g * shade)}, ${Math.floor(b * shade)})`;
}

function render() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const cellW = canvas.width / w;
  const cellH = canvas.height / h;

  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const set = grid[idx(x, y)];
      ctx.fillStyle = cellColor(set);
      ctx.fillRect(x * cellW, y * cellH, cellW, cellH);

      if (set.size > 1) {
        ctx.fillStyle = "rgba(8,16,28,0.22)";
        ctx.fillRect(x * cellW, y * cellH, cellW, cellH);
      }
    }
  }

  ctx.strokeStyle = "rgba(170,200,240,0.15)";
  ctx.lineWidth = 1;
  for (let x = 0; x <= w; x += 1) {
    ctx.beginPath();
    ctx.moveTo(x * cellW, 0);
    ctx.lineTo(x * cellW, canvas.height);
    ctx.stroke();
  }
  for (let y = 0; y <= h; y += 1) {
    ctx.beginPath();
    ctx.moveTo(0, y * cellH);
    ctx.lineTo(canvas.width, y * cellH);
    ctx.stroke();
  }

  const collapsed = collapsedCount();
  const total = w * h;
  const completion = (collapsed / total) * 100;

  metricsEl.innerHTML = [
    `Grid: ${w}x${h}`,
    `Collapsed: ${collapsed}/${total}`,
    `Completion: ${completion.toFixed(1)}%`,
    `Steps: ${steps}`,
    `Contradictions: ${contradictions}`,
    `Running: ${running ? "yes" : "no"}`,
  ]
    .map((m) => `<span class="pill">${m}</span>`)
    .join("");
}

regenBtn.addEventListener("click", () => {
  stop();
  resetGrid();
  for (let i = 0; i < 4; i += 1) step();
});

stepBtn.addEventListener("click", step);
runBtn.addEventListener("click", toggleRun);
resetBtn.addEventListener("click", () => {
  stop();
  resetGrid();
});

gridWInput.addEventListener("change", () => {
  stop();
  resetGrid();
});
gridHInput.addEventListener("change", () => {
  stop();
  resetGrid();
});

resetGrid();
