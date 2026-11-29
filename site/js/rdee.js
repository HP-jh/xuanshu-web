/* 玄枢 · RDEE 递归动态合参（Recursive Dynamic Evaluation Engine）
 *
 * 这不是预训练语言模型，也不加载 0.5B 权重。它把手写的“卷积核 + 门控残差 +
 * 假设竞争 + 递归收敛”放在一个 17 节点的证据图上：8 个八维功能、4 个认知维度、
 * 5 个十神类别。原始过程指标（2048 决策时间/稳健 CV、数字广度阈限/SE、矩阵
 * Wilson 区间/可靠度、年龄期望/SD、旺衰/调候/格局）作为旁路证据注入。
 *
 * 输出不是“结论”，而是：哪条解释假设当前最强、哪些证据互相拉扯、收敛了几轮、
 * 置信度多少。所有规则可复算，没有黑箱权重。
 */
(function (root) {
  "use strict";
  var XS = root.XS || (root.XS = {});
  var J = XS.jung8, C = XS.cross, BZP = XS.baziPlus;
  var FN = (J && J.FUNCS) || ["Ni", "Ne", "Si", "Se", "Ti", "Te", "Fi", "Fe"];
  var CATS = ["比劫", "印", "食伤", "财", "官杀"];
  var COGK = ["gf", "gv", "wm", "speed"];
  var COG_LABEL = { gf: "抽象推理 Gf", gv: "空间规划 Gv", wm: "工作记忆 WM", speed: "处理速度 Gs" };
  var FUNC_NAME = (J && J.FUNC_NAME) || {};
  var GOD_TO_FUNC = (C && C.FUNC_FROM_GOD) || {
    "比劫": ["Fi", "Fe"], "印": ["Ni", "Si"], "食伤": ["Ne", "Se"],
    "财": ["Te", "Se"], "官杀": ["Te", "Ti"]
  };
  var COG_FROM_FN = {
    gf: ["Ti", "Ni", "Ne"], gv: ["Se", "Te"], wm: ["Si", "Ni"], speed: ["Se", "Te"]
  };

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function sigmoid(x) { return 1 / (1 + Math.exp(-x)); }
  function mean(a) { return a.length ? a.reduce(function (s, v) { return s + v; }, 0) / a.length : 0; }
  function sumMap(o, keys) { var s = 0; (keys || Object.keys(o)).forEach(function (k) { s += (+o[k] || 0); }); return s; }
  function normMap(o, keys) {
    var s = sumMap(o, keys), out = {};
    (keys || Object.keys(o)).forEach(function (k) { out[k] = s > 0 ? (+o[k] || 0) / s : 0; });
    return out;
  }
  function clampMap(o, keys) { var out = {}; keys.forEach(function (k) { out[k] = clamp(+o[k] || 0, 0, 1); }); return out; }
  function cosMap(a, b, keys) {
    var ma = 0, mb = 0, i, k, x, y, dot = 0, na = 0, nb = 0;
    for (i = 0; i < keys.length; i++) { ma += +a[keys[i]] || 0; mb += +b[keys[i]] || 0; }
    ma /= keys.length; mb /= keys.length;
    for (i = 0; i < keys.length; i++) {
      k = keys[i]; x = (+a[k] || 0) - ma; y = (+b[k] || 0) - mb;
      dot += x * y; na += x * x; nb += y * y;
    }
    return dot / (Math.sqrt(na * nb) || 1e-9);
  }
  function softmax(a, temp) {
    var t = temp || 1, m = Math.max.apply(null, a), e = 0, out = [];
    a.forEach(function (v) { e += Math.exp((v - m) / t); });
    a.forEach(function (v) { out.push(Math.exp((v - m) / t) / (e || 1)); });
    return out;
  }
  function avg(a) { return a.length ? a.reduce(function (s, v) { return s + v; }, 0) / a.length : 0; }
  function pctText(v) { return v == null ? "—" : Math.round(v) + "%"; }

  /* 手写一维卷积：反射边界，核和归一化；不依赖任何训练框架。 */
  function conv1d(v, k) {
    var n = v.length, out = [], half = Math.floor(k.length / 2);
    var ks = k.reduce(function (s, x) { return s + Math.abs(x); }, 0) || 1;
    for (var i = 0; i < n; i++) {
      var s = 0;
      for (var j = 0; j < k.length; j++) {
        var idx = i + j - half;
        if (idx < 0) idx = -idx;
        if (idx >= n) idx = 2 * n - idx - 2;
        s += k[j] * v[clamp(idx, 0, n - 1)];
      }
      out.push(s / ks);
    }
    return out;
  }

  var KERNELS = [
    [0.25, 0.50, 0.25],                 // 平滑
    [-0.35, 1.70, -0.35],               // 对比/边缘
    [0.55, 0.10, 0.35],                 // 前向偏移
    [0.12, 0.22, 0.40, 0.16, 0.10]      // 宽窗
  ];

  function convGroup(v, known, rel, cfg) {
    var ks = (cfg && cfg.kernels) || KERNELS;
    var c0 = conv1d(v, ks[0]), c1 = conv1d(v, ks[1]),
        c2 = conv1d(v, ks[2]), c3 = conv1d(v, ks[3]);
    var gateBase = cfg && cfg.gateBase != null ? cfg.gateBase : 0.20;
    var gateSpan = cfg && cfg.gateSpan != null ? cfg.gateSpan : 0.80;
    return v.map(function (x, i) {
      if (!known[i]) return x;
      // 残差式卷积：保留本节点，平滑项只做小幅修正，对比项负责放大局部峰。
      var y = clamp(x + 0.42 * (c1[i] - x) + 0.22 * (c0[i] - x) + 0.08 * (c2[i] - x), 0, 1);
      var gate = gateBase + gateSpan * clamp(rel[i], 0, 1);
      return clamp(gate * y + (1 - gate) * x, 0, 1);
    });
  }

  function groupKnown(coverage) { return coverage ? FN.map(function () { return 1; }) : FN.map(function () { return 0; }); }

  function extract(input) {
    input = input || {};
    var jr = input.jung || null, cg = input.cog || null, core = input.core || null;
    var coverage = { jung: false, bazi: false, cog: false };
    var fn = {}, cog = {}, bz = {}, rel = {}, known = {};
    FN.forEach(function (f) { fn[f] = 0; known["fn." + f] = false; rel["fn." + f] = 0; });
    COGK.forEach(function (k) { cog[k] = .5; known["cog." + k] = false; rel["cog." + k] = 0; });
    CATS.forEach(function (c) { bz[c] = 0; known["bz." + c] = false; rel["bz." + c] = 0; });

    if (jr && jr.adjScores) {
      var s = 0, any = false;
      FN.forEach(function (f) { var v = Math.max(0, +jr.adjScores[f] || 0); s += v; if (v > 0) any = true; });
      if (any && s > 0) {
        FN.forEach(function (f) {
          fn[f] = Math.max(0, +jr.adjScores[f] || 0) / s;
          known["fn." + f] = true;
          var c = jr.confidence && jr.confidence[f];
          rel["fn." + f] = c && c.low ? .55 : .85;
        });
        coverage.jung = true;
      }
    }

    if (cg && cg.dims) {
      var cAny = false;
      COGK.forEach(function (k) {
        var v = cg.dims[k];
        if (v != null && isFinite(v)) {
          cog[k] = clamp((+v - 25) / 55, 0, 1);
          known["cog." + k] = true;
          rel["cog." + k] = cg.reliability && cg.reliability[k] != null ? clamp(+cg.reliability[k], .2, .95) : .5;
          cAny = true;
        } else {
          cog[k] = .5;
          known["cog." + k] = false;
          rel["cog." + k] = 0;
        }
      });
      coverage.cog = cAny;
    }

    var baziCtx = null;
    if (core && C && C.priorOf) {
      try {
        var pr = C.priorOf(core);
        var t = sumMap(pr.cats, CATS);
        if (t > 0) {
          CATS.forEach(function (c) {
            bz[c] = (+pr.cats[c] || 0) / t;
            known["bz." + c] = true;
            rel["bz." + c] = .55;
          });
          coverage.bazi = true;
        }
        var w = BZP && BZP.wangshuai ? BZP.wangshuai(core) : null;
        var th = BZP && BZP.tiaohou ? BZP.tiaohou(core) : null;
        var gj = BZP && BZP.geju ? BZP.geju(core) : null;
        baziCtx = {
          strength: w ? (w.verdict + " " + w.pct + "%") : "—",
          tiaohou: th ? (th.season || "—") : "—",
          geju: gj ? (gj.name + (gj.kind ? "（" + gj.kind + "）" : "")) : "—",
          bazi: core.bazi || "—"
        };
      } catch (e) {}
    }

    var process = {};
    if (cg && cg.detail) process = cg.detail;
    return {
      fn: normMap(fn, FN), cog: clampMap(cog, COGK), bz: normMap(bz, CATS),
      rel: rel, known: known, coverage: coverage, baziCtx: baziCtx,
      cogRaw: cg,
      age: input.age != null ? input.age : null,
      quality: cg && cg.quality ? cg.quality : null,
      ageInfo: cg && cg.ageInfo ? cg.ageInfo : null,
      detail: process, metrics: input.metrics || {}
    };
  }

  function crossUpdate(fn, cog, bz, rel, known, coverage, cfg) {
    var convFn = convGroup(FN.map(function (f) { return fn[f]; }),
      FN.map(function (f) { return known["fn." + f]; }),
      FN.map(function (f) { return rel["fn." + f]; }), cfg);
    var convCog = convGroup(COGK.map(function (k) { return cog[k]; }),
      COGK.map(function (k) { return known["cog." + k]; }),
      COGK.map(function (k) { return rel["cog." + k]; }), cfg);
    var convBz = convGroup(CATS.map(function (c) { return bz[c]; }),
      CATS.map(function (c) { return known["bz." + c]; }),
      CATS.map(function (c) { return rel["bz." + c]; }), cfg);
    var mix = (cfg && cfg.mix) || [.70, .18, .12];
    var mixSum = mix[0] + mix[1] + mix[2] || 1;
    var wOld = mix[0] / mixSum, wConv = mix[1] / mixSum, wCross = mix[2] / mixSum;

    var bzToFn = {}, cogFromFn = {}, bzFromFn = {};
    FN.forEach(function (f) {
      var cats = CATS.filter(function (c) { return GOD_TO_FUNC[c] && GOD_TO_FUNC[c].indexOf(f) >= 0; });
      bzToFn[f] = cats.length ? avg(cats.map(function (c) { return bz[c]; })) : 0;
    });
    COGK.forEach(function (k) {
      var fs = COG_FROM_FN[k] || [];
      cogFromFn[k] = fs.length ? avg(fs.map(function (f) { return fn[f]; })) : 0;
    });
    CATS.forEach(function (c) {
      var fs = GOD_TO_FUNC[c] || [];
      bzFromFn[c] = fs.length ? avg(fs.map(function (f) { return fn[f]; })) : 0;
    });

    var nfn = {}, ncog = {}, nbz = {};
    FN.forEach(function (f, i) {
      var old = fn[f];
      nfn[f] = wOld * old + wConv * convFn[i] + wCross * bzToFn[f];
      if (!known["fn." + f]) nfn[f] = old;
    });
    COGK.forEach(function (k, i) {
      var old = cog[k];
      ncog[k] = wOld * old + wConv * convCog[i] + wCross * cogFromFn[k];
      if (!known["cog." + k]) ncog[k] = old;
    });
    CATS.forEach(function (c, i) {
      var old = bz[c];
      nbz[c] = wOld * old + wConv * convBz[i] + wCross * bzFromFn[c];
      if (!known["bz." + c]) nbz[c] = old;
    });
    return {
      fn: normMap(nfn, FN), cog: clampMap(ncog, COGK), bz: normMap(nbz, CATS),
      convFn: convFn, convCog: convCog, convBz: convBz
    };
  }

  /* 解释假设：不是人格标签，是“哪条证据链最能解释当前这组数”。 */
  var HYP = [
    { id: "inner_model", name: "内化建模", desc: "先收成模型，再决定要不要说；强 Ni/Ti，盘面印与官杀给材料，认知侧 Gf/WM 做支撑。",
      fn: { Ni: .90, Ti: .85, Ne: .35, Si: .30, Te: .25, Fi: .30, Fe: .20, Se: .18 },
      cog: { gf: .85, wm: .62, gv: .28, speed: .35 }, bz: { 印: .78, 官杀: .52, 比劫: .28, 食伤: .18, 财: .10 } },
    { id: "field_exec", name: "现场执行", desc: "在真实场景里边做边收；强 Se/Te，盘面财与官杀给抓手，认知侧 Gv/速度做支撑。",
      fn: { Se: .88, Te: .84, Ne: .32, Ti: .26, Fe: .28, Fi: .22, Ni: .20, Si: .22 },
      cog: { gv: .84, speed: .78, gf: .35, wm: .38 }, bz: { 财: .72, 官杀: .55, 食伤: .42, 比劫: .18, 印: .15 } },
    { id: "relational_field", name: "关系调场", desc: "先读气氛再处理事情；强 Fe/Fi，盘面比劫与食伤给关系能量，认知侧速度与 WM 参与。",
      fn: { Fe: .86, Fi: .72, Ne: .38, Se: .35, Ti: .24, Te: .20, Ni: .26, Si: .30 },
      cog: { speed: .62, wm: .55, gv: .42, gf: .38 }, bz: { 比劫: .68, 食伤: .52, 财: .25, 印: .30, 官杀: .15 } },
    { id: "stable_craft", name: "经验稳构", desc: "用验证过的流程把事做稳；强 Si/Te，盘面印与比劫给底子，认知侧 WM/Gv 做支撑。",
      fn: { Si: .88, Te: .72, Ti: .45, Fi: .32, Ni: .28, Se: .25, Ne: .18, Fe: .22 },
      cog: { wm: .80, gv: .55, gf: .45, speed: .40 }, bz: { 印: .70, 比劫: .55, 官杀: .30, 财: .22, 食伤: .15 } },
    { id: "divergent_gen", name: "发散生成", desc: "先开可能性，再从中挑一个收口；强 Ne/Fe，盘面食伤给出口，认知侧 Gf/速度参与。",
      fn: { Ne: .90, Fe: .62, Se: .38, Fi: .40, Ti: .30, Te: .26, Ni: .25, Si: .18 },
      cog: { gf: .62, speed: .55, wm: .42, gv: .35 }, bz: { 食伤: .78, 财: .42, 比劫: .35, 印: .22, 官杀: .12 } },
    { id: "structure_control", name: "结构控制", desc: "先定边界、成本和验收，再让人跟上；强 Ti/Te，盘面官杀与财给结构，认知侧 Gf/Gv 做支撑。",
      fn: { Ti: .82, Te: .80, Ni: .40, Si: .38, Se: .28, Ne: .26, Fi: .18, Fe: .20 },
      cog: { gf: .72, gv: .60, wm: .50, speed: .48 }, bz: { 官杀: .74, 财: .58, 印: .40, 比劫: .18, 食伤: .15 } },
    { id: "value_guard", name: "价值守线", desc: "先问对不对，再问划不划算；强 Fi/Ni，盘面比劫与印给内核，认知侧 WM/Gf 做支撑。",
      fn: { Fi: .88, Ni: .70, Ti: .40, Fe: .35, Ne: .28, Si: .26, Te: .18, Se: .18 },
      cog: { wm: .62, gf: .58, speed: .35, gv: .30 }, bz: { 比劫: .75, 印: .60, 官杀: .32, 食伤: .25, 财: .12 } },
    { id: "adaptive_scout", name: "现场应变", desc: "环境一变就先跟上，再回头补结构；强 Se/Ne，盘面食伤与财给出口，认知侧速度/Gv 做支撑。",
      fn: { Se: .84, Ne: .78, Te: .35, Fe: .38, Ti: .22, Fi: .22, Si: .20, Ni: .20 },
      cog: { speed: .82, gv: .60, wm: .38, gf: .42 }, bz: { 食伤: .66, 财: .55, 比劫: .30, 官杀: .20, 印: .15 } },
    { id: "deep_absorb", name: "深度吸收", desc: "先沉进去，把材料压成图；强 Ni/Si，盘面印给资源，认知侧 WM/Gf 做支撑。",
      fn: { Ni: .85, Si: .78, Ti: .48, Fi: .40, Ne: .30, Fe: .25, Se: .15, Te: .18 },
      cog: { wm: .78, gf: .70, speed: .30, gv: .25 }, bz: { 印: .82, 比劫: .35, 官杀: .30, 食伤: .18, 财: .10 } },
    { id: "boundary_translate", name: "边界翻译", desc: "把原则翻成别人能执行的话；强 Te/Fe，盘面官杀与比劫给边界，认知侧速度/Gf 做支撑。",
      fn: { Te: .80, Fe: .74, Ti: .42, Fi: .38, Ni: .30, Ne: .26, Se: .28, Si: .22 },
      cog: { gf: .55, speed: .58, gv: .45, wm: .40 }, bz: { 官杀: .62, 比劫: .52, 财: .35, 印: .30, 食伤: .22 } }
  ];

  function scoreHyp(h, x, coverage) {
    var parts = [], weights = [], total = 0;
    if (coverage.jung) { parts.push(.5 + .5 * cosMap(x.fn, h.fn, FN)); weights.push(.45); }
    if (coverage.cog) { parts.push(.5 + .5 * cosMap(x.cog, h.cog, COGK)); weights.push(.30); }
    if (coverage.bazi) { parts.push(.5 + .5 * cosMap(x.bz, h.bz, CATS)); weights.push(.25); }
    if (!parts.length) return 0;
    var wsum = weights.reduce(function (s, v) { return s + v; }, 0);
    for (var i = 0; i < parts.length; i++) total += parts[i] * weights[i] / wsum;
    return total;
  }

  function compete(x, coverage) {
    var base = HYP.map(function (h) { return scoreHyp(h, x, coverage); });
    var acts = base.slice();
    var w = softmax(acts, .38);
    var trace = [];
    for (var it = 0; it < 6; it++) {
      var next = HYP.map(function (h, i) {
        var peer = 0;
        for (var j = 0; j < HYP.length; j++) {
          if (j !== i) peer += w[j] * (0.5 + 0.5 * cosMap(h.fn, HYP[j].fn, FN));
        }
        return .68 * base[i] + .32 * peer;
      });
      var nw = softmax(next, .38), delta = 0;
      for (var k = 0; k < nw.length; k++) delta = Math.max(delta, Math.abs(nw[k] - w[k]));
      acts = next; w = nw;
      trace.push({ iter: it + 1, delta: delta, top: w.indexOf(Math.max.apply(null, w)) });
      if (delta < 1e-4) break;
    }
    var ranked = HYP.map(function (h, i) {
      return { id: h.id, name: h.name, desc: h.desc, score: acts[i], weight: w[i] };
    }).sort(function (a, b) { return b.weight - a.weight; });
    return { ranked: ranked, trace: trace, iterations: trace.length };
  }

  function rankProfile(fn, cog, bz, coverage) {
    return compete({ fn: fn, cog: cog, bz: bz }, coverage);
  }

  function confidenceFor(count, relMean, delta, quality) {
    var convScore = 1 - clamp(delta * 250, 0, 1);
    var c = clamp(.10 + .46 * (count / 3) + .28 * relMean + .16 * convScore, 0, .96);
    if (count < 2) c = Math.min(c, .42);
    if (count === 3 && quality && quality.level === "low") c *= .85;
    return c;
  }

  function tensionOf(x) {
    var out = [], jr = x.jung, dims = x.cog && x.cog.dims;
    if (!jr || !dims) return out;
    var dom = jr.dominant, aux = jr.auxiliary;
    function add(t) { out.push(t); }
    if ((dom === "Ni" || dom === "Ti") && dims.gf != null && dims.gf < 55)
      add("主轴 " + dom + " 偏内化建模，但 Gf " + Math.round(dims.gf) + " 没跟上：可能题面不熟，也可能你在用直觉跳步，缺一步显式验证。");
    if ((dom === "Se" || dom === "Te" || aux === "Se" || aux === "Te") && dims.gv != null && dims.gv < 50)
      add("主轴/辅助有 Se/Te，但 Gv " + Math.round(dims.gv) + " 偏低：现场感不一定等于规划深度，先看是不是耐心或题面问题。");
    if ((dom === "Si" || dom === "Ni" || aux === "Si") && dims.wm != null && dims.wm < 55)
      add("主轴/辅助靠 Si/Ni 的记忆与整合，但 WM " + Math.round(dims.wm) + " 偏低：睡眠、紧张、试次太少都会压分，别当定论。");
    if (dims.speed != null && dims.speed < 45 && (jr.adjScores.Se || 0) >= 4)
      add("自评 Se 不低，但处理速度 " + Math.round(dims.speed) + " 偏慢：你可能是“会做但要多想一步”，不是反应慢。");
    if (x.coverage.bazi && x.bz["食伤"] > .30 && dims.gf != null && dims.gf < 55)
      add("盘面食伤 " + (x.bz["食伤"] * 100).toFixed(0) + "% 是输出与生成资源，但 Gf " + Math.round(dims.gf) + " 一般：输出通道可能比抽象加工更顺。");
    if (x.coverage.bazi && x.bz["官杀"] > .30 && dims.speed != null && dims.speed < 50)
      add("盘面官杀 " + (x.bz["官杀"] * 100).toFixed(0) + "% 给压力与结构，但速度 " + Math.round(dims.speed) + " 偏慢：不是扛不住，可能是你在压力下先求稳。");
    var q = x.quality && x.quality.flags;
    if (q && q.length) add("质量提示：" + q.map(function (f) { return f.label; }).join("；") + "。这些会直接降低合参置信度。");
    return out.slice(0, 4);
  }

  function inputLines(x) {
    var lines = [], d = x.detail || {};
    if (d.game2048) {
      var g2048 = x.metrics.game2048 || {};
      lines.push("2048：最大块 " + (g2048.maxTile != null ? g2048.maxTile : "—") + " · 步数 " + (g2048.moves != null ? g2048.moves : "—")
        + " · 决策中位 " + (d.decision && d.decision.medianSec != null ? d.decision.medianSec + "s" : "—")
        + " · 稳健 CV " + (d.decision && d.decision.rtCv != null ? d.decision.rtCv : "—")
        + " · 空位率 " + (g2048.emptyRatio != null ? g2048.emptyRatio : "—"));
    }
    if (d.span) {
      lines.push("数字广度：正背 " + (d.span.fwdSpan != null ? d.span.fwdSpan : d.span.fwd)
        + " / 倒背 " + (d.span.backSpan != null ? d.span.backSpan : d.span.back)
        + " · 阈限 SE " + (d.span.fwdSe != null ? d.span.fwdSe : "—") + "/" + (d.span.backSe != null ? d.span.backSe : "—")
        + " · 方法 " + (d.span.fwdMethod || d.span.method || "—"));
    }
    if (d.matrix) {
      var m = x.metrics.matrix || {};
      lines.push("矩阵：正确 " + pctText(d.matrix.acc) + " · 可靠度 " + pctText(d.matrix.reliability != null ? d.matrix.reliability * 100 : null)
        + " · 90% Wilson " + pctText(d.matrix.wilsonLow) + "–" + pctText(d.matrix.wilsonHigh)
        + " · 中位 " + (m.medianSec != null ? m.medianSec + "s" : (m.avgSec != null ? m.avgSec + "s" : "—")));
    }
    if (x.ageInfo) {
      lines.push("年龄：" + x.ageInfo.years + " 岁 · 同龄预期 Gf " + Math.round(x.ageInfo.expected.gf)
        + " / Gv " + Math.round(x.ageInfo.expected.gv) + " / WM " + Math.round(x.ageInfo.expected.wm)
        + " / Gs " + Math.round(x.ageInfo.expected.speed) + (x.ageInfo.capped ? " · 按 80 岁上限" : ""));
    }
    if (x.baziCtx) {
      lines.push("盘面：" + x.baziCtx.bazi + " · " + x.baziCtx.geju + " · 身强弱 " + x.baziCtx.strength + " · 调候 " + x.baziCtx.tiaohou);
    }
    return lines;
  }

  function evaluate(input, cfg) {
    var x = extract(input);
    x.jung = input && input.jung;
    return runCore(x, cfg);
  }

  /* 供 Worker / 多线程扫描复用：x 已由 extract() 归一化，不再重复解析原始数据。 */
  function evaluatePrepared(x, cfg) {
    return runCore(x, cfg);
  }

  function runCore(x, cfg) {
    var fn = x.fn, cog = x.cog, bz = x.bz, layers = [], iter = 0, delta = 1, converged = false;
    var initial = { fn: Object.assign({}, fn), cog: Object.assign({}, cog), bz: Object.assign({}, bz) };
    var maxIter = cfg && cfg.maxIter != null ? cfg.maxIter : 24;
    var threshold = cfg && cfg.converge != null ? cfg.converge : 0.004;
    for (iter = 0; iter < maxIter; iter++) {
      var next = crossUpdate(fn, cog, bz, x.rel, x.known, x.coverage, cfg);
      var d = 0;
      FN.forEach(function (f) { d = Math.max(d, Math.abs(next.fn[f] - fn[f])); });
      COGK.forEach(function (k) { d = Math.max(d, Math.abs(next.cog[k] - cog[k])); });
      CATS.forEach(function (c) { d = Math.max(d, Math.abs(next.bz[c] - bz[c])); });
      fn = next.fn; cog = next.cog; bz = next.bz;
      layers.push({ iter: iter + 1, delta: d, fnTop: FN.slice().sort(function (a, b) { return fn[b] - fn[a]; })[0] });
      delta = d;
      if (iter >= 2 && d < threshold) { converged = true; break; }
    }
    var x2 = {
      fn: fn, cog: cog, bz: bz, coverage: x.coverage, rel: x.rel, known: x.known,
      jung: x.jung, cogResult: x.cogRaw, quality: x.quality, ageInfo: x.ageInfo,
      metrics: x.metrics, detail: x.detail, baziCtx: x.baziCtx, age: x.age
    };
    // tension 需要原始 analyze 输出，不能把归一化后的 cog 当 dims
    x2.cog = Object.assign({}, x.cog, { dims: x.cogRaw && x.cogRaw.dims, reliability: x.cogRaw && x.cogRaw.reliability });
    var tens = tensionOf(x2);
    var comp = compete({ fn: fn, cog: cog, bz: bz }, x.coverage);
    var count = x.coverage.jung + x.coverage.bazi + x.coverage.cog;
    var relVals = [];
    FN.forEach(function (f) { if (x.known["fn." + f]) relVals.push(x.rel["fn." + f]); });
    COGK.forEach(function (k) { if (x.known["cog." + k]) relVals.push(x.rel["cog." + k]); });
    CATS.forEach(function (c) { if (x.known["bz." + c]) relVals.push(x.rel["bz." + c]); });
    var relMean = relVals.length ? avg(relVals) : 0;
    var confidence = confidenceFor(count, relMean, delta, x.quality);
    var top = comp.ranked[0];
    var summary;
    if (count === 3) {
      summary = "三域齐：人格、盘面、认知在同一张图上竞争。当前最强解释是「" + top.name + "」，形状匹配 "
        + Math.round(top.score * 100) + "%；但它只是几条竞争假设里的一条，下面几条互相拉扯的证据更值得看。";
    } else if (count === 2) {
      summary = "两域合参：还缺" + (x.coverage.jung ? "" : "人格") + (x.coverage.bazi ? "" : "盘面") + (x.coverage.cog ? "" : "认知")
        + "。当前最强解释是「" + top.name + "」，形状匹配 " + Math.round(top.score * 100) + "%，置信度先按两域打折看。";
    } else if (count === 1) {
      summary = "单域输入：只能做形状阅读，不能叫合参。先补齐另外两域，再来跑递归评价。";
    } else {
      summary = "还没有足够数据：先完成人格测评、排一张盘、做完认知三局中的至少两项。";
    }
    function topGroup(group, n) {
      return peaks.filter(function (p) { return p.group === group; })
        .sort(function (a, b) { return b.value - a.value; }).slice(0, n);
    }
    var peaks = [];
    FN.forEach(function (f) { peaks.push({ id: "fn." + f, group: "fn", label: f, value: fn[f], note: FUNC_NAME[f] || "" }); });
    COGK.forEach(function (k) { peaks.push({ id: "cog." + k, group: "cog", label: k.toUpperCase(), value: cog[k], note: COG_LABEL[k] || "" }); });
    CATS.forEach(function (c) { peaks.push({ id: "bz." + c, group: "bz", label: c, value: bz[c], note: "十神类别" }); });
    var peakList = topGroup("fn", 3).concat(topGroup("cog", 2), topGroup("bz", 2));
    return {
      version: "rdee-0.9.3-he",
      fn: fn, cog: cog, bz: bz,
      coverage: x.coverage, count: count,
      iterations: layers.length, converged: converged, delta: delta,
      layers: layers,
      confidence: Math.round(confidence * 100) / 100,
      summary: summary,
      top: comp.ranked.slice(0, 3),
      hypotheses: comp.ranked,
      hypothesisTrace: comp.trace,
      tensions: tens,
      peaks: peakList,
      inputs: inputLines(x2),
      profile: {
        dominant: x.jung ? x.jung.dominant : null,
        auxiliary: x.jung ? x.jung.auxiliary : null,
        blind: x.jung ? x.jung.blind : null,
        bazi: x.baziCtx,
        cog: x.cogRaw ? x.cogRaw.dims : null,
        age: x.ageInfo ? x.ageInfo.years : null
      },
      note: "RDEE 是手写的可解释递归评价器，不是预训练语言模型，也没有 0.5B 权重；所有节点更新都由本文件里的卷积核、门控和竞争规则决定。"
    };
  }

  XS.rdee = {
    evaluate: evaluate, evaluatePrepared: evaluatePrepared, runCore: runCore,
    extract: extract, conv1d: conv1d, KERNELS: KERNELS,
    hypotheses: HYP, scoreHyp: scoreHyp, rankProfile: rankProfile,
    confidenceFor: confidenceFor, tensionOf: tensionOf, inputLines: inputLines
  };
})(typeof window !== "undefined" ? window : globalThis);

