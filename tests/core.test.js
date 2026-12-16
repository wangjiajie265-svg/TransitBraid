"use strict";
const { test } = require("node:test"),
  a = require("node:assert/strict"),
  T = require("../web/core");
function example() {
  const a = 1528.39739,
    b = 2261.1199;
  return { a, b, n0: 9, n1: 20, uncertain: 12, slots: T.make(a, b) };
}
test("both closed boundaries and a miss just outside", () => {
  const d = { a: 0, b: 10, uncertain: 0, n0: 1, n1: 1 };
  for (const center of [20.0625, 19.9375, 20.06251, 19.93749]) {
    const r = T.grid({ ...d, slots: [{ center, half: 90 }] });
    a.equal(r[0].mask, Number(Math.abs(center - 20) <= 0.0625));
  }
});
test("bad windows and excessive ranges", () => {
  const d = example();
  for (const patch of [
    { a: d.b },
    { n0: 0 },
    { n1: 41 },
    { uncertain: 61 },
    { slots: [] },
    { slots: d.slots.slice().reverse() },
    { slots: [{ center: 4000, half: 0 }] },
    { a: 0.000001 },
  ])
    a.throws(() => T.check({ ...d, ...patch }));
});
test("example uses correlated signatures and supports lost slots", () => {
  const data = example(),
    rows = T.grid(data),
    plan = T.adaptive(rows, 0, 12, 3);
  a.equal(plan.mass, 7500);
  a.equal(plan.worst, 3);
  a.equal(plan.slot, 0);
  a.equal(plan.score, 13750);
  a.equal(T.fixed(rows, 0, 12, 3).worst, 4);
  a.equal(T.next(rows, plan.slot, "lost"), rows);
  a.equal(T.info(T.next(rows, 0, "yes")).size, 6);
  const subset = rows.filter((r) => r.n === 10);
  a.deepEqual(
    subset.map((r) => r.mass),
    [576, 49],
  );
  const p = T.summary(data, subset)[0];
  a.equal(p.mask, 265);
  a.equal(p.always, 9);
});
test("integer orbits match explicit event enumeration", () => {
  const d = {
    a: -8.74,
    b: 3.275,
    uncertain: 6,
    n0: 1,
    n1: 12,
    slots: [
      { center: 4.61, half: 18 },
      { center: 7.273, half: 20 },
      { center: 11.25, half: 37 },
      { center: 12.3, half: 92 },
    ],
  };
  const result = T.grid(d),
    counter = new Map();
  for (let n = 1; n <= 12; n++)
    for (let i = -6; i <= 6; i++)
      for (let j = -6; j <= 6; j++) {
        const A = T.time(d.a) + 625 * i,
          B = T.time(d.b) + 625 * j;
        let mask = 0;
        d.slots.forEach(({ center, half }, s) => {
          for (let k = 1; k <= 15; k++)
            if (
              Math.abs(B * n + k * (B - A) - n * T.time(center)) <=
              625 * n * half
            )
              mask |= 1 << s;
        });
        let key = n + "-" + mask;
        counter.set(key, 1 + (counter.get(key) || 0));
      }
  a.equal(counter.size, result.length);
  for (const r of result) a.equal(counter.get(r.n + "-" + r.mask), r.mass);
});
test("all chronological policy trees on 130 tiny grids", () => {
  let seed = 988;
  function rand(n) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor((seed * n) / 4294967296);
  }
  const cmp = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
  function brute(rows, j, k) {
    const size = new Set(rows.map((r) => r.n)).size,
      mass = rows.reduce((v, r) => v + r.mass, 0);
    const scores = [[size, size * mass, 0]];
    if (k > 0)
      for (let i = j; i < 4; i++) {
        const yes = rows.filter((r) => r.mask & (1 << i)),
          no = rows.filter((r) => !(r.mask & (1 << i)));
        if (!yes.length || !no.length) continue;
        for (const l of brute(yes, i + 1, k - 1))
          for (const r of brute(no, i + 1, k - 1))
            scores.push([
              Math.max(l[0], r[0]),
              l[1] + r[1],
              l[2] + r[2] + mass,
            ]);
      }
    return scores;
  }
  for (let t = 0; t < 130; t++) {
    const rows = Array.from({ length: 6 + rand(9) }, (_, i) => ({
      n: i >> 1,
      mask: rand(16),
      mass: 1 + rand(7),
    }));
    const k = rand(4),
      p = T.adaptive(rows, 0, 4, k),
      f = T.fixed(rows, 0, 4, k);
    a.deepEqual([p.worst, p.score, p.used], brute(rows, 0, k).sort(cmp)[0]);
    const possible = [];
    for (let m = 0; m < 16; m++) {
      const count = m.toString(2).replaceAll("0", "").length;
      if (count > k) continue;
      const sizes = rows.map(
        (r) =>
          new Set(
            rows.filter((q) => (q.mask & m) === (r.mask & m)).map((q) => q.n),
          ).size,
      );
      possible.push([
        Math.max(...sizes),
        sizes.reduce((s, a, i) => s + a * rows[i].mass, 0),
        count,
      ]);
    }
    a.deepEqual([f.worst, f.score, f.slots.length], possible.sort(cmp)[0]);
  }
});
