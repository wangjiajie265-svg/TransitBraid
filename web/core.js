"use strict";
const Transit = (() => {
  const DAY = 900000,
    MIN = 625;
  function time(x) {
    if (
      !Number.isFinite(x) ||
      Math.abs(x) > 50000 ||
      Math.abs(Math.round(x * 100000) - x * 100000) > 0.00001
    )
      throw Error("时刻请以天为单位，最多五位小数，绝对值不超过 50000。");
    return Math.round(x * 100000) * 9;
  }
  function make(a, b) {
    return [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13].map((n, i) => ({
      center: +(b + (b - a) * (1 - 1 / n)).toFixed(5),
      half: [4, 8].includes(i) ? 26 : 90,
    }));
  }
  function check(data) {
    const { a, b, uncertain: u, n0, n1, slots } = data;
    if (!Number.isInteger(u) || u < 0 || u > 60)
      throw Error("时刻误差需为 0–60 分钟的整数。");
    if (time(b) - time(a) <= 2 * u * MIN)
      throw Error("两次观测的时间范围需要先后分开。");
    if (
      !Number.isInteger(n0) ||
      !Number.isInteger(n1) ||
      n0 < 1 ||
      n1 > 96 ||
      n1 < n0 ||
      n1 - n0 > 23
    )
      throw Error("周数需在 1–96 之间，最多同时比较 24 种。");
    if (!Array.isArray(slots) || !slots.length || slots.length > 14)
      throw Error("需要 1–14 个观测窗口。");
    let prior = time(b) + u * MIN;
    for (const { center, half } of slots) {
      if (!Number.isInteger(half) || half < 1 || half > 720)
        throw Error("半宽应为 1–720 分钟的整数。");
      const left = time(center) - half * MIN;
      if (left <= prior)
        throw Error("窗口须在第二次凌星之后，按时间排列且不能重叠。");
      prior = left + 2 * half * MIN;
    }
  }
  function grid(data) {
    check(data);
    const { uncertain: u, n0, n1 } = data,
      A = time(data.a),
      B = time(data.b);
    const spans = data.slots.map(({ center, half }) => [
      time(center) - half * MIN,
      time(center) + half * MIN,
    ]);
    const out = [];
    for (let n = n0; n <= n1; n++) {
      const groups = new Map();
      for (let i = -u; i <= u; i++)
        for (let j = -u; j <= u; j++) {
          const start = A + MIN * i,
            periodNum = B + MIN * j - start;
          let mask = 0;
          for (let s = 0; s < spans.length; s++) {
            const [l, r] = spans[s];
            // First integer orbit inside or after the left edge. Do not round a period.
            const k = Math.ceil(((l - start) * n) / periodNum);
            if (k * periodNum <= (r - start) * n) mask |= 1 << s;
          }
          const old = groups.get(mask);
          if (old) old.mass++;
          else groups.set(mask, { n, mask, mass: 1, i, j });
        }
      out.push(...groups.values());
    }
    return out;
  }
  function info(rows) {
    let size = 0,
      last = -1,
      mass = 0;
    for (const row of rows) {
      mass += row.mass;
      if (last !== row.n) {
        size++;
        last = row.n;
      }
    }
    return { size, mass };
  }
  function divide(rows, i) {
    const yes = [],
      no = [];
    for (const r of rows) ((r.mask >> i) & 1 ? yes : no).push(r);
    return { yes, no };
  }
  function next(rows, i, outcome) {
    return outcome === "lost" ? rows : divide(rows, i)[outcome];
  }
  function adaptive(rows, start, m, budget) {
    // First test a worst-case cap. At a fixed cap the two remaining objectives
    // add over branches, so the best children can be chosen independently.
    if (!rows.length || !Number.isInteger(budget) || budget < 0 || budget > 4)
      throw Error("Invalid search state");
    const max = info(rows).size;
    function visit(group, from, depth, cap) {
      const { size, mass } = info(group);
      if (size > cap * 2 ** Math.min(m - from, depth)) return null;
      let opt =
        size <= cap
          ? { size, mass, slot: -1, worst: size, score: mass * size, used: 0 }
          : null;
      if (depth === 0 || size === 1) return opt;
      for (let i = from; i < m; i++) {
        const parts = divide(group, i);
        if (!parts.yes.length || !parts.no.length) continue;
        const no = visit(parts.no, i + 1, depth - 1, cap);
        if (!no) continue;
        const yes = visit(parts.yes, i + 1, depth - 1, cap);
        if (!yes) continue;
        const score = yes.score + no.score,
          used = yes.used + no.used + mass;
        if (
          !opt ||
          score < opt.score ||
          (score === opt.score && used < opt.used)
        ) {
          opt = {
            size,
            mass,
            slot: i,
            worst: Math.max(yes.worst, no.worst),
            score,
            used,
            yes,
            no,
          };
        }
      }
      return opt;
    }
    for (let cap = Math.ceil(max / 2 ** budget); cap <= max; cap++) {
      const p = visit(rows, start, budget, cap);
      if (p) return p;
    }
  }
  function fixed(rows, start, m, budget) {
    let best;
    function search(i, groups, slots) {
      const worst = Math.max(...groups.map((g) => g.size)),
        score = groups.reduce((n, g) => n + g.size * g.mass, 0);
      if (
        !best ||
        worst < best.worst ||
        (worst === best.worst &&
          (score < best.score ||
            (score === best.score && slots.length < best.slots.length)))
      ) {
        best = { worst, score, slots };
      }
      if (slots.length === budget || worst === 1) return;
      for (let j = i; j < m; j++) {
        let split = [];
        for (const g of groups) {
          const { yes, no } = divide(g.rows, j);
          for (const r of [no, yes])
            if (r.length) split.push({ rows: r, ...info(r) });
        }
        if (split.length > groups.length) search(j + 1, split, slots.concat(j));
      }
    }
    search(start, [{ rows, ...info(rows) }], []);
    return best;
  }
  function summary(data, rows) {
    const list = [];
    for (const r of rows) {
      let q = list.at(-1);
      if (!q || q.n !== r.n) {
        q = { n: r.n, mask: 0, always: (1 << data.slots.length) - 1, mass: 0 };
        list.push(q);
      }
      q.mask |= r.mask;
      q.always &= r.mask;
      q.mass += r.mass;
    }
    return list;
  }
  return {
    DAY,
    MIN,
    time,
    make,
    check,
    grid,
    info,
    divide,
    next,
    adaptive,
    fixed,
    summary,
  };
})();
if (typeof module !== "undefined" && module.exports) module.exports = Transit;
