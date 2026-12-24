/* Snake: the page. The rules and the player that fills the board are in snake.js. */
(() => {
  "use strict";
  const S = window.Snake;
  const STORAGE_KEY = "snake";
  const STEP = 90; // milliseconds a square, at normal speed
  const $ = (id) => document.getElementById(id);
  const canvas = $("board"), ctx = canvas.getContext("2d");
  const rate = () => window.AnimationSpeed?.rate() ?? 1;
  const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const ARROWS = { up: "↑", right: "→", down: "↓", left: "←" };

  const saved = Playset.store.read(STORAGE_KEY) || {};
  const normalize = (s) => (S.isState(s) ? { size: s.size, body: s.body, food: s.food, eaten: s.eaten } : null);
  let state = normalize(saved.state), loop = null;
  let again = saved.again === true, track = saved.track === true, hints = saved.hints === true;
  let own = saved.own === true;      // it's all been played moving, with no help, so it can be the player's best
  const bests = {};                  // the most apples in a game of the player's own, by board size
  for (const n of [8, 12, 16]) if (Number.isInteger(saved.bests?.[n]) && saved.bests[n] > 0) bests[n] = saved.bests[n];
  let history = Playset.store.history(300, saved.history, normalize);
  if (state) loop = S.isLoop(saved.loop, state.size) ? S.loopFrom(saved.loop) : S.makeLoop(state.size);
  else begin(12);

  let move = null;    // the best move now
  let was = null;     // the last step, for drawing: { tail, at, ms }
  let live = false;   // it's moving by itself, and the player steers
  let crash = "";     // what it ran into, once it has
  let party = 0;      // when the board was filled

  function begin(size) {
    loop = S.makeLoop(size);
    state = S.start(size, Math.random, loop);
    own = true;
  }
  function save() {
    Playset.store.write(STORAGE_KEY, { state, loop: loop.next, history: history.list, again, track, hints, own, bests }, { shrink: () => history.halve() });
  }
  function think() {
    loop = S.fitLoop(state, loop);
    move = S.choose(state, loop);
  }

  /* ---------- moving ---------- */

  function step(to, ms) {
    const tail = state.body[state.body.length - 1], ate = to === state.food;
    state = S.go(state, to);
    was = still() ? null : { tail, at: performance.now(), ms };
    think();
    if (state.food < 0) {
      party = performance.now();
    }
    crash = "";
    if (ate && own && state.eaten > (bests[state.size] || 0)) bests[state.size] = state.eaten;
    if (state.food < 0) stopLive();
    if (!live && (ate || !auto.on)) save();
    render();
  }

  /** A step of the player's, or a turn while it's moving. */
  function go(dir) {
    if (live) { turn(dir); return; }
    auto.stop();
    const to = S.step(state.size, state.body[0], dir);
    if (state.food < 0) return;
    if (!S.canGo(state, to)) { bump(dir); return; }
    own = false; // with all the time in the world, it isn't a record
    history.push(state);
    step(to, 80);
  }

  function bump(dir) {
    if (still()) return;
    const [r, c] = S.DIRS[dir];
    canvas.animate([{ transform: "none" }, { transform: `translate(${c * 4}px, ${r * 4}px)` }, { transform: "none" }], 130);
  }

  /* ---------- playing: it keeps moving, and the player steers ---------- */

  let ticking = 0, turns = [], stalled = false;
  const heading = () => S.dirTo(state.size, state.body[1], state.body[0]);
  const BACK = { up: "down", down: "up", left: "right", right: "left" };
  /** How long a square takes: a little less with each apple. */
  const pace = () => Math.max(105, 185 - state.eaten * 2) / rate();

  /** Turn at the next square. Two turns can wait their turn, for a quick U. */
  function turn(dir) {
    const now = turns[turns.length - 1] || heading();
    if (dir !== now && dir !== BACK[now] && turns.length < 2) turns.push(dir);
  }

  function tick() {
    if (!live) return;
    if (document.querySelector("dialog[open]")) { ticking = setTimeout(tick, 300); return; }
    const dir = turns.shift() || heading(), to = S.step(state.size, state.body[0], dir);
    if (S.canGo(state, to)) {
      stalled = false;
      if (hints) own = false;
      history.push(state);
      step(to, pace());
    } else if (!stalled) stalled = true; // one square's worth of time to turn away
    else {
      crash = to < 0 ? "a wall" : "yourself";
      stopLive();
      if (!still()) canvas.animate([0, -7, 7, -4, 4, 0].map((x) => ({ transform: `translateX(${x}px)` })), 320);
      return;
    }
    if (live) ticking = setTimeout(tick, pace());
  }

  function startLive() {
    auto.stop();
    clearTimeout(next);
    if (crash || state.food < 0 || !move) fresh(state.size);
    live = true;
    turns = [];
    stalled = false;
    const box = canvas.getBoundingClientRect();
    if (box.top < 0 || box.bottom > innerHeight) canvas.scrollIntoView({ block: "center" });
    render();
    ticking = setTimeout(tick, 500);
  }
  function stopLive() {
    if (!live) return;
    live = false;
    clearTimeout(ticking);
    save();
    render();
  }

  let next = 0;
  const auto = Autoplay($("auto"), {
    rate,
    step() {
      if (!move) return undefined;
      own = false;
      step(move.to, STEP / rate());
      if (state.food < 0 && again) {
        clearTimeout(next);
        next = setTimeout(() => { fresh(state.size); auto.start(); }, 3200);
      }
      return state.food < 0 ? undefined : STEP;
    },
    onChange(on) {
      if (on) clearTimeout(next); // (it also stops by itself at the end, with the next one on its way)
      if (on) stopLive();
      if (on && (state.food < 0 || crash)) fresh(state.size);
      if (on) history.push(state); // Undo goes back to here
      else save();
      render();
    },
  });

  function fresh(size) {
    clearTimeout(next);
    stopLive();
    crash = "";
    begin(size);
    history = Playset.store.history(300);
    was = null;
    party = 0;
    think();
    save();
    render();
  }

  /* ---------- drawing ---------- */

  let frame = 0;
  function draw() {
    frame = 0;
    const now = performance.now(), { size, body, food } = state;
    const width = canvas.clientWidth, scale = Math.min(3, devicePixelRatio || 1), px = Math.round(width * scale);
    if (!width) return;
    if (canvas.width !== px) canvas.width = canvas.height = px;
    const s = px / size;
    const at = (i) => [((i % size) + 0.5) * s, (Math.floor(i / size) + 0.5) * s];
    ctx.lineCap = ctx.lineJoin = "round";
    for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) {
      ctx.fillStyle = (r + c) % 2 ? "#20382c" : "#243f31";
      ctx.fillRect(c * s, r * s, s + 1, s + 1);
    }
    if (track) {
      ctx.beginPath();
      for (let k = 0, i = 0; k <= size * size; k++, i = loop.next[i]) ctx[k ? "lineTo" : "moveTo"](...at(i));
      ctx.strokeStyle = "rgb(255 255 255 / 0.22)";
      ctx.lineWidth = s * 0.07;
      ctx.stroke();
    }
    if (food >= 0) {
      const [x, y] = at(food), beat = still() ? 1 : 1 + Math.sin(now / 260) * 0.05;
      ctx.fillStyle = "#e5484d";
      ctx.beginPath();
      ctx.arc(x, y + s * 0.04, s * 0.32 * beat, 0, 7);
      ctx.fill();
      ctx.strokeStyle = "#8fd06c";
      ctx.lineWidth = s * 0.09;
      ctx.beginPath();
      ctx.moveTo(x, y - s * 0.24);
      ctx.quadraticCurveTo(x + s * 0.03, y - s * 0.38, x + s * 0.16, y - s * 0.4);
      ctx.stroke();
    }
    // The head and the tail are part of the way between two squares.
    const part = was ? Math.min(1, (now - was.at) / was.ms) : 1;
    const points = body.map(at), mix = (a, b) => [a[0] + (b[0] - a[0]) * part, a[1] + (b[1] - a[1]) * part];
    if (was && part < 1 && points.length > 1) {
      points[0] = mix(points[1], points[0]);
      const last = body[body.length - 1];
      if (was.tail !== last) points.push(mix(at(was.tail), points[points.length - 1]));
    }
    const n = points.length, cheer = party && !still() ? Math.min(1, (now - party) / 300) : 0;
    for (let k = n - 1; k > 0; k--) {
      const along = k / Math.max(12, n), hue = cheer ? (k * 6 - (now - party) / 4) % 360 : 92 + along * 95;
      ctx.strokeStyle = `hsl(${hue} ${cheer ? 70 : 58}% ${62 - along * 14}%)`;
      ctx.lineWidth = s * (0.76 - 0.24 * along);
      ctx.beginPath();
      ctx.moveTo(...points[k]);
      ctx.lineTo(...points[k - 1]);
      ctx.stroke();
    }
    const [hx, hy] = points[0], [bx, by] = points[1] || [hx - 1, hy], len = Math.hypot(hx - bx, hy - by) || 1, dx = (hx - bx) / len, dy = (hy - by) / len;
    ctx.fillStyle = "#a9e07c";
    ctx.beginPath();
    ctx.arc(hx, hy, s * 0.42, 0, 7);
    ctx.fill();
    for (const side of [-1, 1]) {
      const x = hx + dx * s * 0.12 - dy * side * s * 0.19, y = hy + dy * s * 0.12 + dx * side * s * 0.19;
      ctx.fillStyle = "#fff";
      ctx.beginPath(); ctx.arc(x, y, s * 0.12, 0, 7); ctx.fill();
      ctx.fillStyle = "#14231b";
      ctx.beginPath(); ctx.arc(x + dx * s * 0.04, y + dy * s * 0.04, s * 0.065, 0, 7); ctx.fill();
    }
    if (move && !auto.on && !crash && (live ? hints : part === 1)) {
      const [x, y] = at(move.to);
      ctx.setLineDash([s * 0.16, s * 0.12]);
      ctx.strokeStyle = "#9fd0f5";
      ctx.lineWidth = Math.max(2, s * 0.07);
      ctx.strokeRect(x - s * 0.42, y - s * 0.42, s * 0.84, s * 0.84);
      ctx.setLineDash([]);
    }
    if (part < 1 || (cheer && now - party < 3000)) redraw();
    else if (party && now - party >= 3000 && cheer) party = 0;
  }
  function redraw() {
    if (!frame) frame = requestAnimationFrame(draw);
  }
  new ResizeObserver(redraw).observe(canvas);

  const WHY = {
    food: "The apple's right there.",
    cut: "A shortcut: it skips part of the loop without passing its own tail.",
    loop: "Along the loop, which goes through every square, so it can't get trapped.",
    line: "Working its way back in line with the loop.",
    room: "Keeping a way out while it untangles itself.",
    last: "It's the only way left.",
  };

  function render() {
    const { size, body, food, eaten } = state, full = food < 0, dir = move && S.dirTo(size, body[0], move.to);
    const percent = Math.floor((body.length / (size * size)) * 100);
    const apples = `${eaten} ${eaten === 1 ? "apple" : "apples"}`, most = bests[size];
    $("status").textContent = full ? "The whole board!" : crash ? `Ouch! ${apples}` : apples;
    $("status").setAttribute("aria-live", auto.on || live ? "off" : "polite");
    $("hint").textContent = full ? `All ${size * size} squares. There's no room for another apple.`
      : crash ? `You ran into ${crash}.${own && most ? (eaten >= most ? " That's your best yet." : ` Your best is ${most}.`) : ""} Undo goes back a few squares.`
      : live ? `Swipe or use the arrow keys to turn.${most ? ` Your best is ${most}.` : ""}`
      : !move ? "Boxed in! Undo to try another way."
        : auto.on ? `${percent}% of the board`
          : WHY[move.why];
    $("best").textContent = full ? "Full" : dir ? `${ARROWS[dir]} Go ${dir}` : "Stuck";
    $("best").disabled = !move || auto.on || live || !!crash;
    $("play").textContent = live ? "Pause" : crash || full ? "Play again" : "Play";
    $("play").setAttribute("aria-pressed", String(live));
    $("hints").checked = hints;
    $("undo").disabled = !history.canUndo();
    canvas.setAttribute("aria-label", full ? "The snake fills the board" : `Snake of ${body.length} squares, head at row ${Math.floor(body[0] / size) + 1}, column ${(body[0] % size) + 1}. Apple at row ${Math.floor(food / size) + 1}, column ${(food % size) + 1}`);
    document.querySelectorAll("#sizes [data-size]").forEach((b) => b.setAttribute("aria-checked", String(+b.dataset.size === size)));
    $("again").checked = again;
    $("track").checked = track;
    redraw();
  }

  /* ---------- events ---------- */

  $("best").addEventListener("click", () => {
    if (!move) return;
    own = false;
    history.push(state);
    step(move.to, 80);
  });
  $("undo").addEventListener("click", () => {
    if (!history.canUndo()) return;
    auto.stop();
    clearTimeout(next);
    stopLive();
    // After a crash, back far enough to do something about it.
    for (let k = crash ? 6 : 1; k > 0 && history.canUndo(); k--) state = history.undo();
    crash = "";
    own = false; // a game with squares taken back isn't a record
    was = null;
    party = 0;
    think();
    save();
    render();
  });
  $("start-over").addEventListener("click", () => { auto.stop(); fresh(state.size); });
  $("sizes").addEventListener("click", (e) => {
    const b = e.target.closest("[data-size]");
    if (!b || +b.dataset.size === state.size) return;
    const on = auto.on;
    auto.stop();
    fresh(+b.dataset.size);
    if (on) auto.start();
  });
  $("again").addEventListener("change", (e) => { again = e.target.checked; if (!again) clearTimeout(next); save(); });
  $("track").addEventListener("change", (e) => { track = e.target.checked; save(); redraw(); });
  $("hints").addEventListener("change", (e) => { hints = e.target.checked; save(); redraw(); });
  $("play").addEventListener("click", () => { if (live) stopLive(); else startLive(); });
  document.addEventListener("visibilitychange", () => { if (document.hidden) stopLive(); });
  addEventListener("blur", stopLive);

  const KEYS = { ArrowUp: "up", ArrowRight: "right", ArrowDown: "down", ArrowLeft: "left", w: "up", d: "right", s: "down", a: "left", W: "up", D: "right", S: "down", A: "left" };
  document.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector("dialog[open]")) return;
    if (e.key === " " && !e.target.closest("button, input, a")) { e.preventDefault(); if (!e.repeat) $("play").click(); return; }
    if (!KEYS[e.key]) return;
    if (live && e.repeat) { e.preventDefault(); return; }
    e.preventDefault();
    go(KEYS[e.key]);
  });

  // Swipe, and it goes a square each time the finger has moved that far. A tap goes a step toward it.
  let from = null;
  canvas.addEventListener("pointerdown", (e) => {
    from = { x: e.clientX, y: e.clientY, moved: false };
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* it's gone already */ }
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!from) return;
    const x = e.clientX - from.x, y = e.clientY - from.y;
    if (Math.max(Math.abs(x), Math.abs(y)) < 26) return;
    go(Math.abs(x) > Math.abs(y) ? (x > 0 ? "right" : "left") : y > 0 ? "down" : "up");
    from = { x: e.clientX, y: e.clientY, moved: true };
  });
  canvas.addEventListener("pointerup", (e) => {
    if (from && !from.moved) {
      const box = canvas.getBoundingClientRect(), cell = box.width / state.size, head = state.body[0];
      const x = (e.clientX - box.left) / cell - 0.5 - (head % state.size), y = (e.clientY - box.top) / cell - 0.5 - Math.floor(head / state.size);
      const ways = [[Math.abs(x), x > 0 ? "right" : "left"], [Math.abs(y), y > 0 ? "down" : "up"]].sort((a, b) => b[0] - a[0]).filter(([d]) => d > 0.5).map(([, d]) => d);
      const way = live ? ways.find((d) => d !== heading() && d !== BACK[heading()]) : ways.find((d) => S.canGo(state, S.step(state.size, head, d))) || (live ? null : ways[0]);
      if (way) go(way);
    }
    from = null;
  });
  canvas.addEventListener("pointercancel", () => { from = null; });
  addEventListener("pagehide", save);

  window.SnakeApp = { get live() { return live; }, get crash() { return crash; }, get bests() { return bests; }, get state() { return state; }, get move() { return move; }, set(s) { state = s; was = null; think(); render(); }, step, auto, fresh };
  think();
  render();
})();
