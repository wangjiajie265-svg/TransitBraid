"use strict";
const T = require("../web/core.js");
const fs = require("node:fs");
const a = 1528.39739,
  b = 2261.1199;
const data = { a, b, n0: 9, n1: 20, uncertain: 12, slots: T.make(a, b) };
const budget = 3;
const groups = T.grid(data);
const adaptive = T.adaptive(groups, 0, data.slots.length, budget);
const fixed = T.fixed(groups, 0, data.slots.length, budget);
const report = {
  schema: 1,
  data,
  demo: true,
  budget,
  history: [],
  adaptive,
  fixed,
  groups,
};
fs.writeFileSync(
  process.argv[2] || "demo.json",
  JSON.stringify(report, null, 2),
  { flag: "wx" },
);
