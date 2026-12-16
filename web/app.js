"use strict";
const $ = (id) => document.getElementById(id),
  T = Transit,
  tag = (i) => "W" + String(i + 1).padStart(2, "0");
let policy = [];
let data,
  catalog,
  active,
  plan,
  contract,
  summary,
  log = [],
  budget = 3,
  demo = true,
  selected = null;
function sun() {
  const g = $("star").getContext("2d"),
    c = g.createImageData(430, 240);
  let s = 994;
  function noise() {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  }
  for (let y = 0; y < 240; y++)
    for (let x = 0; x < 430; x++) {
      const i = (y * 430 + x) * 4,
        r = Math.hypot(x - 342, y - 113) / 77,
        planet = Math.hypot(x - 321, y - 82);
      let v = 0;
      if (r < 1) {
        const grain =
          noise() * 0.18 + 0.037 * Math.sin(y * 0.4 + 6 * Math.cos(x * 0.1));
        v = 0.58 + 0.53 * Math.sqrt(1 - r * r) + grain;
      } else
        v = 0.69 * Math.exp(-(r - 1) * 6) + 0.32 * Math.exp(-(r - 1) * 1.6);
      if (planet < 24) v = planet > 22.5 ? 0.24 : 0.006;
      const star = r > 1.3 && noise() > 0.9988 ? noise() * 181 : 0;
      c.data[i] = 15 + v * 302 + star;
      c.data[i + 1] = 16 + v * v * 149 + star;
      c.data[i + 2] = 36 + v * v * v * 67 + star;
      c.data[i + 3] = Math.min(255, x * 1.9);
    }
  g.putImageData(c, 0, 0);
}
function setup(d, isDemo) {
  const rows = T.grid(d);
  data = d;
  catalog = rows;
  demo = isDemo;
  policy = [];
  log = [];
  selected = null;
  render();
}
function loadDemo() {
  const a = 1528.39739,
    b = 2261.1199;
  budget = 3;
  setup({ a, b, n0: 9, n1: 20, uncertain: 12, slots: T.make(a, b) }, true);
}
function add(tag, text, cls = "") {
  const e = document.createElement(tag);
  e.textContent = text;
  e.className = cls;
  return e;
}
function cell(r, i) {
  return (r.always >> i) & 1 ? "yes" : (r.mask >> i) & 1 ? "maybe" : "no";
}
function inspect(r, i) {
  if (selected) {
    selected.setAttribute("aria-pressed", "false");
    selected.closest("tr").classList.remove("selected");
  }
  selected = $(`cell-${r.n}-${i}`);
  selected.setAttribute("aria-pressed", "true");
  selected.closest("tr").classList.add("selected");
  const yes = active
    .filter((a) => a.n === r.n && (a.mask >> i) & 1)
    .reduce((n, a) => n + a.mass, 0);
  const w = data.slots[i];
  $("read").textContent =
    `${tag(i)}  ·  ${w.center.toFixed(5)} ± ${w.half} 分钟　／　N = ${r.n}　／　${yes} 组命中，${r.mass - yes} 组落空`;
}
function table(start) {
  const t = $("table");
  t.replaceChildren();
  selected = null;
  const head = t.createTHead().insertRow(),
    body = t.createTBody();
  head.append(add("th", "N"), add("th", "周期 / 天"));
  data.slots.forEach((w, i) => {
    const th = add("th", tag(i), plan.slot === i ? "current" : "");
    th.title = `${w.center} ± ${w.half} 分钟`;
    head.append(th);
  });
  for (const r of summary) {
    const tr = body.insertRow(),
      p = (data.b - data.a) / r.n;
    tr.insertCell().textContent = r.n;
    tr.insertCell().textContent = p.toFixed(3);
    data.slots.forEach((w, i) => {
      const td = tr.insertCell();
      td.className = plan.slot === i ? "current" : i < start ? "past" : "";
      const btn = add("button", "", "cell"),
        type = cell(r, i);
      btn.title = `N=${r.n}　${tag(i)}　${{ yes: "全部命中", maybe: "部分命中", no: "全部落空" }[type]}`;
      btn.setAttribute("aria-label", btn.title);
      btn.id = `cell-${r.n}-${i}`;
      btn.onclick = () => inspect(r, i);
      btn.append(add("i", "", type));
      td.append(btn);
    });
  }
  const i = plan.slot < 0 ? Math.min(start, data.slots.length - 1) : plan.slot;
  inspect(summary.find((r) => cell(r, i) === "yes") || summary[0], i);
  const box = $("scroll");
  box.scrollLeft = 0;
  box.scrollTop = 0;
  const d =
    selected.getBoundingClientRect().right - box.getBoundingClientRect().right;
  if (d > 0) box.scrollLeft += d + 20;
}
const names = { yes: "命中", no: "落空", lost: "遮挡" };
function take(result) {
  if (plan.slot < 0) return;
  policy[log.length + 1] = result === "lost" ? null : plan[result];
  log.push({ slot: plan.slot, result });
  render();
}
function render() {
  active = catalog;
  for (const event of log) active = T.next(active, event.slot, event.result);
  const remain = budget - log.length,
    start = (log.at(-1)?.slot ?? -1) + 1,
    m = data.slots.length;
  plan = policy[log.length] ?? T.adaptive(active, start, m, remain);
  policy[log.length] = plan;
  summary = T.summary(data, active);
  contract = T.fixed(active, start, m, remain);
  $("code").textContent = demo
    ? "TIC 1504460　 /　 模拟后续观测"
    : "CUSTOM　 /　 自定义观测";
  $("credit").textContent = demo
    ? "初始时刻取自 Hawthorn 等，表 A2 · 其余为模拟条件"
    : "使用自定义时刻与观测窗口";
  $("gap").textContent = +(data.b - data.a).toFixed(5) + " d";
  $("unc").textContent = `初始时刻各 ±${data.uncertain} 分钟`;
  $("now").textContent = plan.size;
  $("grid").textContent = `${plan.mass.toLocaleString("en-US")} 组时刻与周数`;
  $("pre").textContent = contract.worst;
  $("fixed").textContent = contract.slots.map(tag).join(" · ") || "无需追加";
  $("best").textContent = plan.worst;
  $("note").textContent =
    `网格平均剩余 ${(plan.score / plan.mass).toFixed(2)} 种`;
  $("left").textContent = `余 ${remain} / ${budget} 次`;
  const i = plan.slot;
  if (i >= 0) {
    const w = data.slots[i];
    $("slot").textContent = `${tag(i)}   /  推荐`;
    $("center").textContent = w.center.toFixed(5);
    $("half").textContent = `± ${w.half} 分钟`;
    $("suggestion").textContent =
      `${demo ? "TBJD" : "天"} · 仅判断凌星中心是否落入窗口。当前有 ${plan.size} 种候选周数。`;
  } else {
    $("slot").textContent = plan.size === 1 ? "仅剩一个候选周数" : "本轮结束";
    $("half").textContent = "";
    $("center").textContent = `剩余 ${plan.size} 种`;
    $("suggestion").textContent =
      remain === 0
        ? "本轮观测次数已用完。可以撤回或重排。"
        : "没有后续窗口能进一步区分周数。可查看仍相同的预测。";
  }
  for (const k of Object.keys(names)) {
    $(k).disabled = i < 0;
    $(k).querySelector("span").textContent =
      i < 0 ? "" : k === "lost" ? "消耗一次" : `剩 ${plan[k].size} 种 →`;
  }
  $("undo").disabled = !log.length;
  $("history").replaceChildren(
    ...log.map((e) =>
      add(
        "div",
        `${tag(e.slot)}　${data.slots[e.slot].center} · ${names[e.result]}`,
      ),
    ),
  );
  if (!log.length)
    $("history").textContent = "还没有观测结果。可点击上方按钮尝试。";
  document
    .querySelectorAll("#limits button")
    .forEach((btn) =>
      btn.setAttribute("aria-pressed", +btn.textContent === budget),
    );
  table(start);
}
function download(name, text, mime) {
  const a = add("a", "");
  a.href = URL.createObjectURL(new Blob([text], { type: mime }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 12000);
}
function report() {
  return {
    schema: 1,
    data,
    demo,
    budget,
    history: log,
    adaptive: plan,
    fixed: contract,
    groups: active,
  };
}
$("export").onclick = () =>
  download(
    "TransitBraid.json",
    JSON.stringify(report(), null, 2),
    "application/json",
  );
$("csv").onclick = () => {
  const lines = [
    [
      "cycles",
      "nominal_days",
      "grid_points",
      ...data.slots.map(
        (w, i) => tag(i) + "_hit_count_" + w.center + "_pm" + w.half + "min",
      ),
    ],
  ];
  for (const q of summary)
    lines.push([
      q.n,
      ((data.b - data.a) / q.n).toFixed(8),
      q.mass,
      ...data.slots.map((w, i) =>
        active
          .filter((r) => r.n === q.n && r.mask & (1 << i))
          .reduce((v, r) => v + r.mass, 0),
      ),
    ]);
  download(
    "TransitBraid.csv",
    lines.map((line) => line.join(",")).join("\r\n") + "\r\n",
    "text/csv",
  );
};
function put(slots) {
  $("slots").value = slots
    .map((w) => w.center.toFixed(5) + ", " + w.half)
    .join("\n");
}
const fields = ["a", "b", "n0", "n1", "uncertain"];
function inputs() {
  const d = {};
  for (const key of fields) {
    d[key] = $(key).valueAsNumber;
    if (!Number.isFinite(d[key])) throw Error("请填完所有数值。");
  }
  return d;
}
$("edit").onclick = () => {
  $("problem").textContent = "";
  for (const k of fields) $(k).value = data[k];
  put(data.slots);
  $("settings").showModal();
};
$("auto").onclick = () => {
  try {
    const d = inputs();
    d.slots = T.make(d.a, d.b);
    T.check(d);
    put(d.slots);
    $("problem").textContent = "已生成假设时段，请核实或修改。";
  } catch (e) {
    $("problem").textContent = e.message;
  }
};
$("apply").onclick = () => {
  try {
    const d = inputs();
    d.slots = $("slots")
      .value.trim()
      .split(/\n/)
      .map((s) => {
        const args = s.trim().split(/[\s,，]+/);
        if (args.length !== 2 || args.some((v) => !v))
          throw Error("窗口格式应为两列。");
        return { center: Number(args[0]), half: Number(args[1]) };
      });
    setup(d, false);
    $("settings").close();
  } catch (e) {
    $("problem").textContent = e.message;
  }
};
$("help").onclick = () => $("info").showModal();
$("example").onclick = loadDemo;
for (const k of Object.keys(names)) $(k).onclick = () => take(k);
$("undo").onclick = () => {
  log.pop();
  render();
};
document.querySelectorAll("#limits button").forEach(
  (btn) =>
    (btn.onclick = () => {
      const value = +btn.textContent;
      if (log.length > value) return ($("left").textContent = "请先撤回观测");
      if (budget !== value) policy = [];
      budget = value;
      render();
    }),
);
sun();
loadDemo();
