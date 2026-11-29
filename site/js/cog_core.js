/* 玄枢 · 认知游戏内核（纯函数，不碰 DOM）
 * 三个小游戏：2048（规划/空间）、数字广度（工作记忆）、矩阵与数列（抽象推理）。
 * 0.9.1 起带年龄基线：7–80 岁按同龄期望做 z 校正，输出四维 T 分与内部区间；
 * 不是临床或标准化智商测试。
 */
(function (root) {
  "use strict";
  var XS = root.XS || (root.XS = {});
  var COG = {};

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function r1(v) { return Math.round(v * 10) / 10; }

  /* ---------------- 2048 纯规则 ---------------- */
  function newBoard() {
    var b = new Array(16).fill(0);
    b = addTile(addTile(b));
    return b;
  }
  function emptyCells(b) {
    var out = [];
    for (var i = 0; i < 16; i++) if (!b[i]) out.push(i);
    return out;
  }
  function addTile(b, rnd) {
    var cells = emptyCells(b);
    if (!cells.length) return b;
    var r = (rnd || Math.random)();
    var idx = cells[Math.floor(r * cells.length) % cells.length];
    b[idx] = r < 0.9 ? 2 : 4;
    return b;
  }
  function slideLine(line) {
    var vals = line.filter(function (v) { return v; });
    var out = [], gained = 0, merged = false;
    for (var i = 0; i < vals.length; i++) {
      if (i + 1 < vals.length && vals[i] === vals[i + 1]) {
        out.push(vals[i] * 2); gained += vals[i] * 2; i++;
      } else out.push(vals[i]);
    }
    while (out.length < 4) out.push(0);
    return { line: out, gained: gained, moved: out.join() !== line.join() };
  }
  var DIRS = { left: 0, right: 1, up: 2, down: 3 };
  function lineFor(b, dir, i) {
    var line = [];
    for (var j = 0; j < 4; j++) {
      var idx;
      if (dir === "left") idx = i * 4 + j;
      else if (dir === "right") idx = i * 4 + (3 - j);
      else if (dir === "up") idx = j * 4 + i;
      else idx = (3 - j) * 4 + i;
      line.push(b[idx]);
    }
    return line;
  }
  function writeLine(b, dir, i, line) {
    for (var j = 0; j < 4; j++) {
      var idx;
      if (dir === "left") idx = i * 4 + j;
      else if (dir === "right") idx = i * 4 + (3 - j);
      else if (dir === "up") idx = j * 4 + i;
      else idx = (3 - j) * 4 + i;
      b[idx] = line[j];
    }
  }
  function move(b, dir) {
    var nb = b.slice(), gained = 0, moved = false;
    for (var i = 0; i < 4; i++) {
      var res = slideLine(lineFor(b, dir, i));
      writeLine(nb, dir, i, res.line);
      gained += res.gained;
      if (res.moved) moved = true;
    }
    return { board: nb, gained: gained, moved: moved };
  }
  function canMove(b) {
    if (emptyCells(b).length) return true;
    for (var r = 0; r < 4; r++) for (var c = 0; c < 4; c++) {
      var v = b[r * 4 + c];
      if (c < 3 && v === b[r * 4 + c + 1]) return true;
      if (r < 3 && v === b[(r + 1) * 4 + c]) return true;
    }
    return false;
  }
  function maxTile(b) {
    return b.reduce(function (m, v) { return v > m ? v : m; }, 0);
  }

  /* ---------------- 分数归一化 ---------------- */
  function anchor(v, pairs) {
    if (v <= pairs[0][0]) return pairs[0][1];
    for (var i = 1; i < pairs.length; i++) {
      if (v <= pairs[i][0]) {
        var a = pairs[i - 1], b = pairs[i];
        return a[1] + (v - a[0]) / (b[0] - a[0]) * (b[1] - a[1]);
      }
    }
    return pairs[pairs.length - 1][1];
  }

  var TILE_PCT = [[0, 0], [4, 6], [8, 12], [16, 22], [32, 32], [64, 44], [128, 56], [256, 67], [512, 78], [1024, 88], [2048, 94], [4096, 98]];

  /* ---------------- 年龄基线（7–80 岁，暂定发展曲线，不是实测常模） ----------------
   * 这些锚点来自发展心理学公开曲线的近似值，不是本工具的人群常模；
   * 用途是把「同龄典型表现」放在 50 分，避免用成人尺子量 8 岁小孩。
   */
  var AGE_MIN = 7, AGE_MAX = 80;

  var AGE_RAW = {
    fwd: [[7, 4.3], [8, 4.8], [9, 5.2], [10, 5.6], [11, 6.0], [12, 6.3], [13, 6.6], [14, 6.8], [15, 7.0], [16, 7.1], [18, 7.2], [25, 7.2], [35, 7.0], [45, 6.8], [55, 6.5], [65, 6.2], [75, 5.8], [80, 5.5]],
    back: [[7, 2.2], [8, 2.6], [9, 3.0], [10, 3.4], [11, 3.8], [12, 4.1], [13, 4.4], [14, 4.6], [15, 4.8], [16, 5.0], [18, 5.3], [25, 5.5], [35, 5.3], [45, 5.0], [55, 4.7], [65, 4.3], [75, 3.9], [80, 3.5]],
    matrixAcc: [[7, .30], [8, .37], [9, .44], [10, .50], [11, .56], [12, .61], [13, .66], [14, .70], [15, .73], [16, .76], [18, .79], [25, .80], [35, .78], [45, .75], [55, .71], [65, .65], [75, .58], [80, .52]],
    maxTile: [[7, 16], [8, 24], [9, 32], [10, 48], [11, 64], [12, 96], [13, 128], [14, 192], [15, 256], [16, 320], [18, 384], [25, 448], [35, 448], [45, 384], [55, 320], [65, 256], [75, 192], [80, 128]],
    medSec: [[7, 4.5], [8, 4.2], [9, 3.9], [10, 3.6], [11, 3.3], [12, 3.0], [13, 2.8], [14, 2.6], [15, 2.4], [16, 2.2], [18, 1.9], [25, 1.8], [35, 2.0], [45, 2.3], [55, 2.7], [65, 3.2], [75, 3.8], [80, 4.5]],
    rtCv: [[7, .55], [10, .50], [13, .42], [16, .36], [18, .32], [25, .30], [35, .32], [45, .35], [55, .39], [65, .44], [75, .50], [80, .55]]
  };

  var AGE_WEIGHTS = [
    [7, [.22, .28, .38, .12]],
    [10, [.27, .30, .31, .12]],
    [13, [.34, .30, .28, .08]],
    [18, [.38, .32, .22, .08]],
    [45, [.36, .32, .24, .08]],
    [60, [.34, .32, .26, .08]],
    [80, [.30, .30, .30, .10]]
  ];
  var AGE_SD = [[7, 16], [10, 15], [13, 13], [18, 12], [45, 13], [60, 14], [75, 16], [80, 18]];

  function interp(age, anchors) {
    if (age <= anchors[0][0]) return anchors[0][1];
    for (var i = 1; i < anchors.length; i++) {
      if (age <= anchors[i][0]) {
        var a = anchors[i - 1], b = anchors[i];
        return a[1] + (age - a[0]) / (b[0] - a[0]) * (b[1] - a[1]);
      }
    }
    return anchors[anchors.length - 1][1];
  }

  function ageYears(birth, now) {
    var ds = typeof birth === "string" ? birth : (birth && birth.date);
    if (!ds) return null;
    var p = ds.split("-"), y = +p[0], m = +p[1], d = +p[2];
    if (!(y >= 1900 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31)) return null;
    var t = now || new Date();
    var age = t.getFullYear() - y + (t.getMonth() + 1 - m) / 12 + (t.getDate() - d) / 365.25;
    return age >= 0 ? r1(age) : null;
  }

  function ageBand(age) {
    if (age == null) return null;
    if (age < 7) return "7 岁以下";
    if (age <= 8) return "7–8 岁";
    if (age <= 10) return "9–10 岁";
    if (age <= 12) return "11–12 岁";
    if (age <= 17) return "13–17 岁";
    if (age <= 29) return "18–29 岁";
    if (age <= 44) return "30–44 岁";
    if (age <= 59) return "45–59 岁";
    if (age <= 74) return "60–74 岁";
    return "75–80 岁";
  }

  function ageWeights(age) {
    var out = null;
    for (var i = 1; i < AGE_WEIGHTS.length; i++) {
      if (age <= AGE_WEIGHTS[i][0]) {
        var a = AGE_WEIGHTS[i - 1], b = AGE_WEIGHTS[i], f = (age - a[0]) / (b[0] - a[0]);
        out = a[1].map(function (v, k) { return v + f * (b[1][k] - v); });
        break;
      }
    }
    if (!out) out = AGE_WEIGHTS[AGE_WEIGHTS.length - 1][1].slice();
    var sum = out.reduce(function (s, v) { return s + v; }, 0);
    return { gf: out[0] / sum, gv: out[1] / sum, wm: out[2] / sum, speed: out[3] / sum };
  }

  function backWeight(age) {
    return clamp(.15 + (age - 7) / 6 * .30, .15, .45);
  }

  function ageOps(age) {
    if (age <= 8) return "倒背只作加分项（权重约 0.15）；矩阵速度不计入 Gf，单独进速度维；2048 的思考时间按同龄基线，不按成人秒数罚分。";
    if (age <= 12) return "倒背权重逐步升到 0.35；矩阵只按正确率计 Gf，答题速度单独进速度维；2048 仍按同龄决策基线。";
    if (age <= 17) return "接近成人权重，倒背 0.45；开始把矩阵速度与 2048 决策速度合进 Gs。";
    if (age <= 59) return "四维全算；Gf 只看正确率，速度不混进推理分。";
    return "速度按同龄基线校正，不把慢反应当能力低；空间与工作记忆权重略升，速度权重不再额外惩罚。";
  }

  function expectedRaw(age) {
    return {
      fwd: interp(age, AGE_RAW.fwd), back: interp(age, AGE_RAW.back),
      matrixAcc: interp(age, AGE_RAW.matrixAcc), maxTile: interp(age, AGE_RAW.maxTile),
      medSec: interp(age, AGE_RAW.medSec), rtCv: interp(age, AGE_RAW.rtCv)
    };
  }

  function expectedDims(age) {
    var r = expectedRaw(age);
    var span = scoreSpanAge({ fwd: r.fwd, back: r.back }, age);
    var mat = scoreMatrixPure({ correct: r.matrixAcc * 8, total: 8 });
    var g = score2048({ maxTile: r.maxTile, score: r.maxTile * 18, moves: Math.max(4, Math.round(r.maxTile * 0.5)) });
    var dec = scoreDecision({ medianSec: r.medSec, rtCv: r.rtCv });
    return { gf: mat.gf, gv: g.gv, wm: span.wm, speed: dec.gs };
  }

  function ageNorms(age) {
    age = clamp(age, AGE_MIN, AGE_MAX);
    var expected = expectedDims(age), sd = interp(age, AGE_SD);
    return { age: r1(age), band: ageBand(age), expected: expected, sd: sd, weights: ageWeights(age), ops: ageOps(age) };
  }

  function normCdf(z) {
    // Abramowitz-Stegun 7.1.26 erf 近似
    var t = 1 / (1 + .3275911 * Math.abs(z) / Math.sqrt(2));
    var y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - .284496736) * t + .254829592) * t * Math.exp(-z * z / 2);
    return z >= 0 ? .5 * (1 + y) : .5 * (1 - y);
  }

  function score2048(m) {
    m = m || {};
    var tile = anchor(m.maxTile || 0, TILE_PCT);
    var scorePart = clamp((m.score || 0) / 12000 * 100, 0, 100);
    var movesPart = clamp((m.moves || 0) / 350 * 100, 0, 100);
    var gv = clamp(tile * 0.60 + scorePart * 0.22 + movesPart * 0.18, 0, 100);
    return { gv: r1(gv), tilePct: r1(tile), scorePart: r1(scorePart), movesPart: r1(movesPart) };
  }

  var SPAN_FWD = [[0, 0], [3, 8], [4, 18], [5, 32], [6, 50], [7, 66], [8, 80], [9, 90], [10, 95]];
  var SPAN_BACK = [[0, 0], [2, 10], [3, 24], [4, 42], [5, 60], [6, 75], [7, 86], [8, 93]];
  function scoreSpan(m) {
    m = m || {};
    var f = anchor(m.fwd || 0, SPAN_FWD);
    var b = anchor(m.back || 0, SPAN_BACK);
    var wm = m.back ? (f * 0.55 + b * 0.45) : f * 0.7;   // 没做倒背时只取正背，并降权
    return { wm: r1(clamp(wm, 0, 100)), fwdPct: r1(f), backPct: r1(b) };
  }

  function scoreMatrixPure(m) {
    m = m || {};
    var total = m.total || 8, correct = m.correct || 0;
    var acc = total ? correct / total : 0;
    var accPct = anchor(acc * 100, [[0, 0], [30, 8], [50, 25], [60, 42], [70, 56], [80, 70], [90, 83], [100, 93]]);
    return { gf: r1(accPct), acc: r1(acc * 100) };
  }

  function scoreMatrix(m) {
    m = m || {};
    var p = scoreMatrixPure(m);
    var avg = m.avgSec == null ? 20 : m.avgSec;
    var speedAdj = avg <= 10 ? 7 : (avg <= 16 ? 4 : (avg <= 25 ? 0 : (avg <= 40 ? -4 : -8)));
    return { gf: r1(clamp(p.gf + speedAdj, 0, 100)), acc: p.acc, speedAdj: speedAdj };
  }

  function scoreSpanAge(m, age) {
    m = m || {};
    var f = anchor(m.fwd || 0, SPAN_FWD);
    var b = anchor(m.back || 0, SPAN_BACK);
    var bw = backWeight(age == null ? 25 : age);
    var wm = m.back ? (f * (1 - bw) + b * bw) : (f * 0.7);
    return { wm: r1(clamp(wm, 0, 100)), fwdPct: r1(f), backPct: r1(b), backWeight: r1(bw) };
  }

  function median(a) {
    if (!a || !a.length) return null;
    var x = a.slice().sort(function (p, q) { return p - q; });
    var mid = Math.floor(x.length / 2);
    return x.length % 2 ? x[mid] : (x[mid - 1] + x[mid]) / 2;
  }

  function cv(a) {
    if (!a || a.length < 2) return null;
    var mean = a.reduce(function (s, v) { return s + v; }, 0) / a.length;
    if (!mean) return null;
    var varr = a.reduce(function (s, v) { return s + (v - mean) * (v - mean); }, 0) / (a.length - 1);
    return Math.sqrt(varr) / mean;
  }

  /** 2048 决策速度：中位每步思考时间 + 节奏稳定性；数值越高越好。 */
  function scoreDecision(m) {
    m = m || {};
    var med = m.medianSec != null ? m.medianSec : m.decisionSec;
    if (med == null) return { gs: null, medianSec: null, rtCv: m.rtCv == null ? null : r1(m.rtCv), speed: null, consistency: null };
    var speed = anchor(med, [[1.5, 95], [2.2, 88], [3.0, 78], [4.0, 65], [6.0, 45], [10, 25], [20, 10]]);
    var c = m.rtCv == null ? 50 : clamp(100 - (m.rtCv - 0.30) * 100, 0, 100);
    var gs = clamp(speed * 0.72 + c * 0.28, 0, 100);
    return { gs: r1(gs), medianSec: r1(med), rtCv: m.rtCv == null ? null : r1(m.rtCv), speed: r1(speed), consistency: r1(c) };
  }

  /** 年龄基线：把同龄典型表现放到 50 分，再按 z 拉开。 */
  function ageDims(raw, age) {
    var n = ageNorms(age), dims = {}, detail = {};
    ["gf", "gv", "wm", "speed"].forEach(function (k) {
      var r = raw[k] == null ? null : raw[k];
      if (r == null) { dims[k] = null; detail[k] = { raw: null, expected: r1(n.expected[k]), z: null, t: null, sd: n.sd }; return; }
      var z = (r - n.expected[k]) / n.sd;
      dims[k] = r1(clamp(50 + 10 * z, 0, 100));
      detail[k] = { raw: r1(r), expected: r1(n.expected[k]), z: r1(z), t: r1(50 + 10 * z), sd: n.sd };
    });
    return { dims: dims, detail: detail, norms: n };
  }

  function estimateAge(dims, weights) {
    dims = dims || {};
    weights = weights || { gf: .38, gv: .32, wm: .22, speed: .08 };
    var index = 0, sum = 0, n = 0;
    ["gf", "gv", "wm", "speed"].forEach(function (k) {
      if (dims[k] == null) return;
      index += dims[k] * weights[k]; sum += weights[k]; n++;
    });
    if (n < 2) return { index: null, percentile: null, z: null, iq: null, low: null, high: null, band: "样本不足" };
    index /= sum;
    var z = (index - 50) / 10;
    var pct = clamp(normCdf(z) * 100, .5, 99.5);
    var iq = clamp(100 + 15 * z, 70, 140);
    var raw = Math.round(iq / 5) * 5;
    return {
      index: r1(index), percentile: Math.round(pct), z: r1(z), iq: raw,
      low: Math.max(70, raw - 10), high: Math.min(145, raw + 10), band: bandOf(raw)
    };
  }

  function probit(p) {
    // Acklam 反正态近似，p 取 0–1
    p = clamp(p, 0.001, 0.999);
    var a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239];
    var b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
    var c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
    var d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
    var plow = 0.02425, phigh = 1 - plow;
    var q, r, x;
    if (p < plow) {
      q = Math.sqrt(-2 * Math.log(p));
      x = (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
    } else if (p > phigh) {
      q = Math.sqrt(-2 * Math.log(1 - p));
      x = -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
    } else {
      q = p - 0.5; r = q * q;
      x = (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
    }
    return x;
  }

  function scoreSpeed(avgSec) {
    if (avgSec == null) return 50;
    return r1(anchor(avgSec, [[6, 95], [10, 85], [15, 65], [22, 45], [35, 25], [50, 10]]));
  }

  function estimate(dims) {
    dims = dims || {};
    var gf = clamp(dims.gf == null ? 50 : dims.gf, 0, 100);
    var gv = clamp(dims.gv == null ? 50 : dims.gv, 0, 100);
    var wm = clamp(dims.wm == null ? 50 : dims.wm, 0, 100);
    var speed = clamp(dims.speed == null ? 50 : dims.speed, 0, 100);
    var index = gf * 0.38 + gv * 0.32 + wm * 0.22 + speed * 0.08;
    var pct = clamp(index, 1, 99);
    var z = probit(pct / 100);
    var iq = clamp(100 + 15 * z, 70, 140);
    var raw = Math.round(iq / 5) * 5;
    return {
      index: r1(index), percentile: Math.round(pct),
      z: r1(z), iq: raw, low: Math.max(70, raw - 10), high: Math.min(145, raw + 10),
      band: bandOf(raw)
    };
  }

  function bandOf(iq) {
    if (iq < 85) return "偏务实型";
    if (iq < 100) return "平均区间";
    if (iq < 115) return "中上区间";
    if (iq < 130) return "优秀区间";
    return "很高区间";
  }

  /* ---------------- 矩阵与数列题 ---------------- */
  var SHAPES = ["●", "▲", "■", "◆"];
  function shuffle(arr, seed) {
    var a = arr.slice(), s = seed || 1;
    for (var i = a.length - 1; i > 0; i--) {
      s = (s * 9301 + 49297) % 233280;
      var j = s % (i + 1);
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function matrixItem(seed, shapes, twist) {
    var rows = [[], [], []];
    for (var r = 0; r < 3; r++) {
      for (var c = 0; c < 3; c++) {
        var count = (twist ? r + c + 1 : c + 1);
        rows[r].push({ shape: shapes[r], count: count });
      }
    }
    var answer = rows[2][2];
    var opts = [
      { shape: answer.shape, count: answer.count, ok: true },
      { shape: answer.shape, count: answer.count - 1 },
      { shape: answer.shape, count: answer.count + 1 },
      { shape: shapes[0], count: answer.count }
    ];
    var shuffled = shuffle(opts, seed + 17);
    var clean = shuffled.map(function (o) { return { shape: o.shape, count: o.count }; });
    return { kind: "matrix", grid: rows, options: clean,
      answerIndex: shuffled.map(function (o) { return !!o.ok; }).indexOf(true) };
  }
  var SEQ_ITEMS = [
    { seq: [2, 6, 12, 20, 30], answer: 42, options: [36, 40, 42, 44] },
    { seq: [1, 4, 9, 16], answer: 25, options: [20, 24, 25, 30] },
    { seq: [3, 6, 12, 24], answer: 48, options: [36, 42, 48, 54] },
    { seq: [2, 3, 5, 8, 13], answer: 21, options: [18, 20, 21, 24] }
  ];
  function makeItems(seed) {
    var m1 = matrixItem(seed, ["●", "▲", "■"], false);
    var m2 = matrixItem(seed + 3, ["■", "◆", "▲"], false);
    var m3 = matrixItem(seed + 9, ["▲", "●", "◆"], true);
    var m4 = matrixItem(seed + 21, ["◆", "■", "●"], true);
    [m1, m2, m3, m4].forEach(function (it, i) { it.id = "mx" + (i + 1); it.difficulty = i + 1; });
    var seqs = SEQ_ITEMS.map(function (it, i) {
      var opts = shuffle(it.options, seed + i * 7);
      return { kind: "seq", id: "sq" + (i + 1), difficulty: 3 + i,
        seq: it.seq, options: opts, answerIndex: opts.indexOf(it.answer) };
    });
    return [m1, m2, m3, m4].concat(seqs);
  }

  /* ---------------- 人格与命理合参 ---------------- */
  function personalityFit(jung, dims) {
    if (!jung || !jung.type64) return { score: null, lines: ["没做人格测评，只能看认知单项；做完 32 题再来对照。"] };
    var dom = jung.dominant, aux = jung.auxiliary;
    var gf = dims.gf == null ? 50 : dims.gf, gv = dims.gv == null ? 50 : dims.gv, wm = dims.wm == null ? 50 : dims.wm;
    var lines = [], hits = 0, checks = 0;
    function check(cond, hitTxt, missTxt) {
      checks++;
      if (cond) { hits++; lines.push(hitTxt); } else if (missTxt) lines.push(missTxt);
    }
    check((dom === "Ni" || dom === "Ti") && gf >= 60,
      "抽象推理与 " + dom + " 的建模倾向对得上：你确实能从样例里抽规则，不是只靠背。",
      dom === "Ni" || dom === "Ti" ? "盘面主轴 " + dom + " 偏抽象，但矩阵得分一般：可能题面不熟，或你在用直觉跳步，缺一步显式验证。" : "");
    check((dom === "Se" || dom === "Te" || aux === "Se" || aux === "Te") && gv >= 60,
      "2048 的空间/落子规划与 " + (dom === "Se" || dom === "Te" ? dom : aux) + " 的现场感对得上。",
      (dom === "Se" || dom === "Te") && gv < 50 ? "主轴偏行动，但 2048 没打出规划深度：可能是耐心问题，不是能力上限。" : "");
    check((dom === "Si" || dom === "Ni" || aux === "Si") && wm >= 60,
      "数字广度与 " + (dom === "Si" ? "Si" : "Ni") + " 的「先记住再整合」一致。",
      wm < 50 ? "工作记忆这关偏弱，和主轴 " + dom + " 的预期不完全一致；睡眠、紧张都会压分，别当定论。" : "");
    var score = checks ? Math.round(hits / checks * 100) : null;
    if (!lines.length) lines.push("三项实测与人格主轴没有明显冲突，也没有特别突出的吻合点。");
    return { score: score, lines: lines };
  }

  function baziNote(core, dims) {
    if (!core || !XS.cross || !XS.cross.priorOf) return null;
    var prior = XS.cross.priorOf(core);
    var ni = prior.pct.Ni + prior.pct.Ti + prior.pct.Ne;
    var se = prior.pct.Se + prior.pct.Te;
    var si = prior.pct.Si + prior.pct.Ni;
    var map = [
      { key: "gf", val: dims.gf, prior: ni, fn: "Ni/Ti/Ne" },
      { key: "gv", val: dims.gv, prior: se, fn: "Se/Te" },
      { key: "wm", val: dims.wm, prior: si, fn: "Si/Ni" }
    ];
    var best = null;
    map.forEach(function (m) {
      var scaled = clamp(m.prior * 1.4, 0, 100);
      var d = (m.val == null ? 50 : m.val) - scaled;
      if (!best || Math.abs(d) > Math.abs(best.d)) best = { key: m.key, d: d, scaled: scaled, fn: m.fn };
    });
    var label = { gf: "抽象推理 Gf", gv: "空间规划 Gv", wm: "工作记忆 WM" }[best.key];
    return {
      text: "盘面先验把 " + best.fn + " 推到 " + best.scaled.toFixed(0) + " 分（按十神结构折算，不是预测）。"
        + "你实测 " + label + " 是 " + (best.d >= 0 ? "高出 " : "低于 ") + Math.abs(best.d).toFixed(0)
        + " 分：" + (best.d >= 0 ? "后天练出来的部分大于盘面给的底子。" : "盘面有这类资源，但当前没接上；先排除疲劳和题面不熟。"),
      gap: r1(best.d), dim: label
    };
  }

  function analyze(metrics, jung, core, opts) {
    metrics = metrics || {};
    opts = opts || {};
    var age = opts.age != null ? +opts.age : ageYears(opts.birth);
    var useAge = age != null && age >= AGE_MIN && age <= AGE_MAX;
    var has2048 = !!metrics.game2048, hasSpan = !!metrics.span, hasMat = !!metrics.matrix;
    var m2048 = has2048 ? score2048(metrics.game2048) : null;
    var mSpan = hasSpan ? (useAge ? scoreSpanAge(metrics.span, age) : scoreSpan(metrics.span)) : null;
    var mMat = hasMat ? (useAge ? scoreMatrixPure(metrics.matrix) : scoreMatrix(metrics.matrix)) : null;
    var dec = has2048 ? scoreDecision(metrics.game2048) : { gs: null, medianSec: null, rtCv: null, speed: null, consistency: null };
    var speed = dec.gs != null ? dec.gs : (hasMat ? scoreSpeed(metrics.matrix && metrics.matrix.avgSec) : null);
    var rawDims = {
      gv: m2048 ? m2048.gv : null,
      wm: mSpan ? mSpan.wm : null,
      gf: mMat ? mMat.gf : null,
      speed: speed
    };
    var dims = rawDims, est = estimate(rawDims), ageInfo = null;
    if (useAge) {
      var ad = ageDims(rawDims, age);
      dims = ad.dims;
      est = estimateAge(dims, ad.norms.weights);
      ageInfo = {
        years: r1(age), band: ad.norms.band, expected: ad.norms.expected,
        weights: ad.norms.weights, ops: ad.norms.ops, detail: ad.detail, norms: ad.norms
      };
    }
    return {
      dims: dims, rawDims: rawDims, ageInfo: ageInfo,
      detail: { game2048: m2048, span: mSpan, matrix: mMat, decision: dec },
      estimate: est, fit: personalityFit(jung, dims), bazi: baziNote(core, dims)
    };
  }

  COG.newBoard = newBoard; COG.addTile = addTile; COG.slideLine = slideLine; COG.move = move;
  COG.canMove = canMove; COG.maxTile = maxTile; COG.DIRS = DIRS; COG.emptyCells = emptyCells;
  COG.score2048 = score2048; COG.scoreSpan = scoreSpan; COG.scoreMatrix = scoreMatrix;
  COG.scoreMatrixPure = scoreMatrixPure; COG.scoreSpanAge = scoreSpanAge; COG.scoreDecision = scoreDecision;
  COG.scoreSpeed = scoreSpeed; COG.estimate = estimate; COG.estimateAge = estimateAge; COG.probit = probit;
  COG.normCdf = normCdf; COG.ageYears = ageYears; COG.ageBand = ageBand; COG.ageWeights = ageWeights;
  COG.ageNorms = ageNorms; COG.ageDims = ageDims; COG.AGE_MIN = AGE_MIN; COG.AGE_MAX = AGE_MAX;
  COG.median = median; COG.cv = cv; COG.makeItems = makeItems; COG.analyze = analyze;
  COG.personalityFit = personalityFit; COG.baziNote = baziNote;
  XS.cog = COG;
})(typeof window !== "undefined" ? window : globalThis);
