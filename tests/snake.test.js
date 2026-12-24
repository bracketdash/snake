// Snake: the rules, the loops, and filling the board. Run from the app's folder: npm test
const S = require("../snake.js");
const { check, eq, section, done } = require("./check.js").suite();

const seeded = (s) => () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };

section("Rules", () => {
  const s = { size: 8, body: [10, 9, 8], food: 11, eaten: 0 };
  eq("one step each way", ["up", "right", "down", "left"].map((d) => S.step(8, 10, d)), [2, 11, 18, 9]);
  eq("and off the edges", [S.step(8, 7, "right"), S.step(8, 0, "up"), S.step(8, 8, "left"), S.step(8, 60, "down")], [-1, -1, -1, -1]);
  eq("not back through itself, but anywhere else", ["up", "right", "down", "left"].map((d) => S.canGo(s, S.step(8, 10, d))), [true, true, true, false]);
  eq("an apple makes it longer", S.go(s, 11, () => 0).body, [11, 10, 9, 8]);
  eq("and anything else doesn't", S.go(s, 2, () => 0).body, [2, 10, 9]);
  const ring = { size: 8, body: [0, 1, 9, 8], food: 20, eaten: 1 };
  check("the end of the tail gets out of the way", S.canGo(ring, 8) && S.go(ring, 8).body.join() === "8,0,1,9");
  check("a new apple is never on the snake", Array.from({ length: 300 }, (_, k) => S.go(s, 11, seeded(k))).every((t) => !t.body.includes(t.food)));
  check("broken saves are turned down", [null, {}, { ...s, size: 9 }, { ...s, body: [10, 12] }, { ...s, food: 9 }, { ...s, body: [10, 10] }].every((x) => !S.isState(x)) && S.isState(s));
});

section("Loops", () => {
  for (const size of [8, 12, 16]) {
    const all = Array.from({ length: 100 }, (_, k) => S.makeLoop(size, seeded(k + size)));
    check(`${size} by ${size}: each goes through every square once and back`, all.every((l) => S.isLoop(l.next, size)));
    check("and there are many", new Set(all.map((l) => l.next.join())).size > 95);
    check("the same again from a save", all.every((l) => { const m = S.loopFrom(l.next); return m.back.join() === l.back.join() && m.index.join() === l.index.join(); }));
  }
});

section("Filling the board", () => {
  const play = (state, loop, random) => {
    let n = 0;
    for (; state.food >= 0 && n < 40000; n++) {
      loop = S.fitLoop(state, loop, 60, random);
      const c = S.choose(state, loop);
      if (!c) return { n, state, why: "stuck" };
      if (!S.canGo(state, c.to)) return { n, state, why: "not a legal step" };
      state = S.go(state, c.to, random);
    }
    return { n, state, why: state.food < 0 && state.body.length === state.size ** 2 ? "full" : "never" };
  };
  for (const [size, games] of [[8, 150], [12, 25], [16, 5]]) {
    const random = seeded(size), got = [];
    for (let g = 0; g < games; g++) { const loop = S.makeLoop(size, random); got.push(play(S.start(size, random, loop), loop, random)); }
    eq(`${size} by ${size}, ${games} times: always`, got.filter((x) => x.why !== "full").map((x) => x.why), []);
    console.log(`  about ${Math.round(got.reduce((a, x) => a + x.n, 0) / games)} steps, ${Math.round(100 * got.reduce((a, x) => a + x.n, 0) / games / (size ** 4 / 2))}% of what the loop alone would take`);
  }
  // Handed over partway, in whatever shape the player left it.
  const random = seeded(77);
  let full = 0, games = 0;
  while (games < 80) {
    let loop = S.makeLoop(12, random), s = S.start(12, random, loop), dead = false;
    for (let k = 0; k < 80; k++) {
      const ways = S.near(12, s.body[0]).filter((j) => S.canGo(s, j));
      if (!ways.length) { dead = true; break; }
      const far = (j) => Math.abs((j % 12) - (s.food % 12)) + Math.abs(Math.floor(j / 12) - Math.floor(s.food / 12));
      ways.sort((a, b) => far(a) - far(b));
      s = S.go(s, ways[random() < 0.8 ? 0 : Math.floor(random() * ways.length)], random);
    }
    if (dead) continue;
    games++;
    if (play(s, loop, random).why === "full") full++;
  }
  check("and nearly always after someone else has steered", full >= games * 0.95, `${full} of ${games}`);
});

done();
