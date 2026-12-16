# TransitBraid · 双凌星观测台

Two measured transit centers, many possible integer orbit counts. **Which observation would you request next if you could change your plan after each result?** Compare a fixed schedule with an adaptive decision tree, keep timing errors correlated across visits, and simulate a night lost to clouds.

[Offline HTML](https://github.com/wangjiajie265-svg/TransitBraid/releases/latest/download/TransitBraid.html) · [Mobile preview](docs/mobile.png) · [Independent timing check](tools/check.py)

![Possible transit-center detections, comparing three prebooked windows with a contingent policy](docs/preview.png)

## 试算

1. 下载 HTML 并打开。示例时刻来自 [Hawthorn 等人的论文附表 A2](https://arxiv.org/pdf/2310.17268#page=15)，目标 TIC 1504460。请把示例理解为历史数据上的假设练习。所有后续窗口都是模拟的。
2. 在矩阵点选 N = 10、W09 的格子。这个候选的 625 对初始时刻中，576 对命中，49 对落空。两种结果都不能单独排除它。
3. 在推荐的 W01 选择「检测到凌星」。剩余 6 种候选周数。点「云遮挡」会消耗一次机会，所有尚存候选仍被保留。用撤回查看其他分支。
4. 「编辑观测窗口」支持自定义时刻、误差、周数范围和窗口。请统一使用同一连续时间尺度下的天数。窗口输入每行两个数，依次为中心时刻和有效半宽（分钟）。需按时间顺序、互不接触。半宽是能够识别凌星中心的区间半宽，需自行考虑凌星时长、基线覆盖、可见性和仪器限制。
5. 导出当前矩阵 CSV 或包含剩余决策树、时刻组合计数和已选分支的 JSON。界面窗口从 W01 开始，JSON 中索引从 0 开始。

## Inputs and provenance

The two nominal centers **1528.39739** and **2261.11990** are the TBJD entries for TIC 1504460 in [Hawthorn et al., *TESS Duotransit Candidates from the Southern Ecliptic Hemisphere*, Table A2, row 1](https://arxiv.org/pdf/2310.17268#page=15). The candidate range 9–20 cycles, ±12 minute grid, synthetic follow-up windows and simulated outcomes are choices made for this exercise. No current orbital determination is claimed. The star illustration is procedural.

For astronomical inference and observational context, see [MonoTools](https://github.com/hposborn/MonoTools) and [this duotransit follow-up project](https://github.com/mohummudh/duotransits). This desk isolates the decision problem under explicit finite timing and observing constraints.

## How the policy works

* The integer cycle count N gives a period (B−A)/N for a pair of centers A,B. Independently shift both centers by every integer minute in the specified range. Reuse the same pair for **all** later windows. For the example this gives 12 × 25 × 25 = 7,500 grid points.
* Times use 900,000 ticks per day, so one minute and one hundred-thousandth of a day are both integers. A window [L,R] detects a center if some integer k satisfies N(L−A) ≤ k(B−A) ≤ N(R−A). No period rounding is needed. Group equal detection masks within each N, retaining multiplicity.
* Fixed scheduling considers all informative subsets up to the budget. Each possible sequence of answers partitions the points. Minimize the largest number of distinct surviving N, then the grid-weighted survivor count, then visit count.
* The adaptive search tries a worst-case limit in increasing order. For each available first visit, split the points and search only later windows. Under a given feasible limit the remaining costs add across the two branches. Minimize the grid-weighted survivor count and then grid-weighted visits. A branch containing more than limit × 2^remaining distinct counts cannot be resolved in time.
* A conclusive result follows the stored policy. A lost visit consumes one observation and recomputes the policy without filtering hypotheses. The displayed bound assumes all future visits are conclusive. The JSON records the current subtree.

In this exercise, with three visits, prebooking leaves **four** cycle counts in the worst case. The contingent policy leaves **three**. With wider ±60 minute uncertainty and counts 1–24, even four visits can leave all 24. Equally weighted grid points are a computational tie-break, not posterior probabilities.

**Limits.** Constant period, no timing variations, ideal binary detection inside an effective interval. A missed detection can invalidate a branch. Use only for exploring hypotheses. The app does not determine local observability or process light curves. Up to 24 consecutive cycle counts within 1–96, 14 windows and four visits. Initial errors are limited to ±60 minutes. Continuous timing uncertainty between grid points is not covered.

## Reproduce and verify

```sh
python build.py
node --test tests/core.test.js
node tools/example.cjs dist/demo.json
python -m pip install numpy playwright
python tools/check.py dist/demo.json
python -m playwright install chromium
python tests/browser.py
```

For an optional CUDA check, install CUDA-enabled PyTorch and append `--cuda` to the checker command. The checker independently evaluates the wait from each window's left edge using integer remainders. It verifies grouped multiplicities, remaining branches and both reported scores. The 351,384-point wider example agreed in JavaScript, NumPy and PyTorch on an RTX 5090 Laptop GPU. Unit tests separately compare both search methods against exhaustive enumeration on 130 small synthetic grids.

MIT license.
