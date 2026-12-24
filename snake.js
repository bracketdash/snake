/*
 * Snake: the rules, and a player that fills the whole board. No page access, so it works in Node too.
 *
 * A state is { size, body, food, eaten }: squares are numbers, row * size + column, and body has the head first.
 * food is -1 once the snake fills the board.
 */
(function (root) {
  "use strict";

  const DIRS = { up: [-1, 0], right: [0, 1], down: [1, 0], left: [0, -1] };

  /** The square one step that way, or -1 off the board. */
  function step(size, i, dir) {
    const [dr, dc] = DIRS[dir], r = Math.floor(i / size) + dr, c = (i % size) + dc;
    return r < 0 || c < 0 || r >= size || c >= size ? -1 : r * size + c;
  }
  const near = (size, i) => Object.keys(DIRS).map((d) => step(size, i, d)).filter((j) => j >= 0);
  const dirTo = (size, from, to) => Object.keys(DIRS).find((d) => step(size, from, d) === to);

  function placeFood(size, body, random) {
    const taken = new Set(body), free = [];
    for (let i = 0; i < size * size; i++) if (!taken.has(i)) free.push(i);
    return free.length ? free[Math.floor(random() * free.length)] : -1;
  }

  function start(size, random = Math.random, loop = null) {
    // Lying along the loop, if there is one, so the player can follow it from the first step.
    const mid = Math.floor(size / 2) * size + Math.floor(size / 2);
    const body = loop ? [mid, loop.back[mid], loop.back[loop.back[mid]]] : [mid, mid - 1, mid - 2];
    return { size, body, food: placeFood(size, body, random), eaten: 0 };
  }

  /** May the head go there? The end of the tail moves out of the way, so its square is fine. */
  function canGo(state, to) {
    if (to < 0 || to >= state.size * state.size || !near(state.size, state.body[0]).includes(to)) return false;
    const at = state.body.indexOf(to);
    return at < 0 || (at === state.body.length - 1 && at > 1);
  }

  function go(state, to, random = Math.random) {
    const ate = to === state.food, body = [to, ...(ate ? state.body : state.body.slice(0, -1))];
    return { ...state, body, food: ate ? placeFood(state.size, body, random) : state.food, eaten: state.eaten + (ate ? 1 : 0) };
  }

  /* ---------- the loop ---------- */

  /**
   * A loop through every square, a new one each time: { next, back, index }. The board is cut into blocks of
   * four, the blocks are joined up at random like a maze with no way round, and the loop runs along its walls.
   */
  function makeLoop(size, random = Math.random) {
    const half = size / 2, joined = new Set(), seen = new Set([0]), edges = [];
    const reach = (b) => {
      const r = Math.floor(b / half), c = b % half;
      if (r) edges.push([b, b - half]);
      if (c) edges.push([b, b - 1]);
      if (r < half - 1) edges.push([b, b + half]);
      if (c < half - 1) edges.push([b, b + 1]);
    };
    reach(0);
    while (seen.size < half * half) {
      const [a, b] = edges.splice(Math.floor(random() * edges.length), 1)[0];
      if (seen.has(b)) continue;
      seen.add(b);
      joined.add(`${a},${b}`).add(`${b},${a}`);
      reach(b);
    }
    const isJoined = (a, b) => joined.has(`${a},${b}`);
    // Keep the wall on the right: from each corner of a block, go around it, or on into the next one if they're joined.
    const next = new Array(size * size), back = new Array(size * size), index = new Array(size * size);
    for (let i = 0; i < size * size; i++) {
      const r = Math.floor(i / size), c = i % size, b = (r >> 1) * half + (c >> 1), top = r % 2 === 0, left = c % 2 === 0;
      let to;
      if (top && left) to = r > 0 && isJoined(b, b - half) ? i - size : i + 1;
      else if (top) to = c < size - 1 && isJoined(b, b + 1) ? i + 1 : i + size;
      else if (!left) to = r < size - 1 && isJoined(b, b + half) ? i + size : i - 1;
      else to = c > 0 && isJoined(b, b - 1) ? i - 1 : i - size;
      next[i] = to;
      back[to] = i;
    }
    for (let i = 0, k = 0; k < size * size; k++, i = next[i]) index[i] = k;
    return { next, back, index };
  }

  /** Does the snake lie along the loop, all in order from tail to head? Then it can never trap itself. */
  function inOrder(state, loop) {
    const N = state.size * state.size, { body } = state;
    let total = 0;
    for (let k = 0; k < body.length - 1; k++) total += (loop.index[body[k]] - loop.index[body[k + 1]] + N) % N;
    return total < N;
  }

  /** The same loop, the other way round. */
  const turned = (loop) => ({ next: loop.back, back: loop.next, index: loop.index.map((k) => (loop.index.length - k) % loop.index.length) });

  /** A loop the snake already lies along: this one if it does, or a new one, looked for `tries` times. */
  function fitLoop(state, loop, tries = 60, random = Math.random) {
    if (inOrder(state, loop)) return loop;
    for (let k = 0; k < tries; k++) {
      const other = makeLoop(state.size, random);
      if (inOrder(state, other)) return other;
      const back = turned(other);
      if (inOrder(state, back)) return back;
    }
    return loop;
  }

  /* ---------- choosing where to go ---------- */

  /** Steps from one square to another around the snake, once it has moved on that far, or -1. */
  function distance(state, from, goal) {
    const { size, body } = state, clear = new Map(body.map((i, k) => [i, body.length - 1 - k])); // when each square comes free
    const seen = new Set([from]);
    let now = [from], n = 0;
    while (now.length) {
      if (now.includes(goal)) return n;
      n++;
      const then = [];
      for (const i of now) for (const j of near(size, i)) {
        if (seen.has(j) || (clear.has(j) && clear.get(j) > n - 1 && j !== goal)) continue;
        seen.add(j);
        then.push(j);
      }
      now = then;
    }
    return -1;
  }

  /**
   * The best square to go to, as { to, why }, or null when it's stuck.
   *
   * Lying along the loop, it can cut across to any square further on, as long as it doesn't pass its own tail: it's
   * still in order, so following the loop is still safe. It skips as much as it can without passing the food.
   */
  function choose(state, loop) {
    const { size, body, food } = state, N = size * size, head = body[0];
    if (food < 0) return null;
    if (inOrder(state, loop)) {
      const ahead = (i) => (loop.index[i] - loop.index[head] + N) % N;
      const tail = body.length > 1 ? ahead(body[body.length - 1]) : N, want = ahead(food);
      let best = loop.next[head], far = 1;
      for (const j of near(size, head)) {
        const d = ahead(j);
        if (d > far && d < tail && d <= want && canGo(state, j)) { best = j; far = d; }
      }
      return { to: best, why: best === food ? "food" : far > 1 ? "cut" : "loop" };
    }
    // Played by hand into some other shape: get back in line with the loop, always leaving a way to the tail.
    const open = near(size, head).filter((j) => canGo(state, j)).map((j) => {
      const then = go(state, j, () => 0);
      return { j, then, out: distance(then, j, then.body[then.body.length - 1]) };
    });
    const safe = open.filter((o) => o.out >= 0);
    if (!safe.length) return open.length ? { to: open[0].j, why: "last" } : null;
    // Growing only makes it harder, so leave the food until it's back in line.
    const lean = safe.filter((o) => o.j !== food), list = lean.length ? lean : safe;
    const along = list.find((o) => o.j === loop.next[head]);
    if (along) return { to: along.j, why: "line" };
    return { to: list.reduce((a, b) => (b.out > a.out ? b : a)).j, why: "room" };
  }

  const isState = (s) => !!s && [8, 12, 16].includes(s.size) && Array.isArray(s.body) && s.body.length > 0 && new Set(s.body).size === s.body.length &&
    s.body.every((i) => Number.isInteger(i) && i >= 0 && i < s.size * s.size) && s.body.every((i, k) => !k || near(s.size, i).includes(s.body[k - 1])) &&
    Number.isInteger(s.food) && s.food >= -1 && s.food < s.size * s.size && !s.body.includes(s.food) && (s.food >= 0 || s.body.length === s.size * s.size) && Number.isInteger(s.eaten);
  const isLoop = (l, size) => {
    if (!Array.isArray(l) || l.length !== size * size || !l.every((j, i) => near(size, i).includes(j))) return false;
    const seen = new Set();
    for (let i = 0; !seen.has(i); i = l[i]) seen.add(i);
    return seen.size === size * size;
  };
  /** The loop again, from only its `next`: that's all a save needs. */
  function loopFrom(next) {
    const back = [], index = [];
    next.forEach((to, i) => { back[to] = i; });
    for (let i = 0, k = 0; k < next.length; k++, i = next[i]) index[i] = k;
    return { next, back, index };
  }

  const Snake = { DIRS, step, near, dirTo, start, canGo, go, makeLoop, fitLoop, loopFrom, isLoop, inOrder, choose, isState };
  if (typeof module !== "undefined" && module.exports) module.exports = Snake;
  else root.Snake = Snake;
})(typeof window !== "undefined" ? window : globalThis);
