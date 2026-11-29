/* 玄枢 · 八字 × 八维 交叉分析
 * 只做结构对照：把「十神/五行/格局/大运」翻译成功能侧的压力与资源，
 * 与自评八维比较「同向、互补、张力」。不做因果断言，也不替代任何一边。
 */
(function (root) {
  "use strict";
  var XS = root.XS || (root.XS = {});
  var G = XS.gz, P = XS.baziPlus, B = XS.bazi, J = XS.jung8;

  var CATS = ["比劫", "印", "食伤", "财", "官杀"];
  var FUNC_FROM_GOD = {
    "比劫": ["Fi", "Fe"], "印": ["Ni", "Si"], "食伤": ["Ne", "Se"],
    "财": ["Te", "Se"], "官杀": ["Te", "Ti"]
  };

  function pct(v, t) { return t > 0 ? v / t * 100 : 0; }

  /** 八字侧的八维先验：十神 → 功能，只作形状比较，不作命定。 */
  function priorOf(core) {
    var w = P.wangshuai(core), c = w.cats, total = 0;
    CATS.forEach(function (k) { total += c[k] || 0; });
    var raw = {
      Ni: 0.8 * c["印"] + 0.2 * c["官杀"],
      Si: 0.6 * c["印"] + 0.4 * c["比劫"],
      Ne: 0.8 * c["食伤"] + 0.2 * c["印"],
      Se: 0.6 * c["财"] + 0.4 * c["食伤"],
      Ti: 0.5 * c["官杀"] + 0.3 * c["印"] + 0.2 * c["比劫"],
      Te: 0.5 * c["官杀"] + 0.5 * c["财"],
      Fi: 0.8 * c["比劫"] + 0.2 * c["印"],
      Fe: 0.5 * c["比劫"] + 0.3 * c["食伤"] + 0.2 * c["财"]
    };
    var sum = 0;
    J.FUNCS.forEach(function (f) { sum += raw[f]; });
    var out = {};
    J.FUNCS.forEach(function (f) { out[f] = pct(raw[f], sum); });
    return { pct: out, cats: c, total: total, w: w };
  }

  function cosine(a, b) {
    var ma = 0, mb = 0, i;
    for (i = 0; i < 8; i++) { ma += a[i]; mb += b[i]; }
    ma /= 8; mb /= 8;
    var dot = 0, na = 0, nb = 0;
    for (i = 0; i < 8; i++) {
      var x = a[i] - ma, y = b[i] - mb;
      dot += x * y; na += x * x; nb += y * y;
    }
    return dot / (Math.sqrt(na * nb) || 1e-9);
  }

  function sideOf(code, i) { return code.charAt(i); }

  var FN_ACT = {
    Ni: "把远期图景写成三条可验证的假设", Ne: "强迫自己开三个备选再收口",
    Si: "把重复流程写成清单", Se: "安排一次必须动手、必须当场的活动",
    Ti: "先写定义与假设，再下结论", Te: "把交付物、截止、验收标准写出来",
    Fi: "每周写一次「我真正要什么」", Fe: "重要对话前先读对方情绪"
  };

  /** 八个功能逐条来源：同构 / 自练 / 待接。 */
  function supportOf(prior, selfPct) {
    var out = [];
    J.FUNCS.forEach(function (f) {
      var d = selfPct[f] - prior[f];
      var status = d >= 5 ? "自练" : (d <= -5 ? "待接" : "同构");
      var note;
      if (status === "自练") {
        note = "盘面只给 " + prior[f].toFixed(0) + "%，自评 " + selfPct[f].toFixed(0) + "%：高出 " + d.toFixed(0)
          + " 个点，是后天练的，不是命里带来的；用过头会挤占别的功能。练法：" + FN_ACT[f] + "。";
      } else if (status === "待接") {
        note = "盘面有 " + prior[f].toFixed(0) + "%，自评只有 " + selfPct[f].toFixed(0) + "%：资源在，但你还没接上；"
          + "通常靠环境或人带。最小动作：" + FN_ACT[f] + "。";
      } else {
        note = "盘面 " + prior[f].toFixed(0) + "% / 自评 " + selfPct[f].toFixed(0) + "%：两边同构，是默认通道，不用刻意。";
      }
      out.push({ f: f, prior: prior[f], self: selfPct[f], d: d, status: status, note: note });
    });
    return out;
  }

  /** 互补处方：只取最值得做的三条，按数据挑，不给通用鸡汤。 */
  function prescriptionOf(support, cats, res) {
    var out = [];
    var trained = support.filter(function (s) { return s.status === "自练"; })
      .sort(function (a, b) { return b.d - a.d; })[0];
    if (trained) {
      out.push("把 " + trained.f + " 固化成流程，而不是靠状态：" + FN_ACT[trained.f] + "。它比盘面高 "
        + trained.d.toFixed(0) + " 点，说明你已经练出来了，缺的是稳定复用。");
    }
    var untapped = support.filter(function (s) { return s.status === "待接"; })
      .sort(function (a, b) { return a.d - b.d; })[0];
    if (untapped) {
      out.push("把 " + untapped.f + " 接回来：盘面给了 " + untapped.prior.toFixed(0) + "%，你只用出 "
        + untapped.self.toFixed(0) + "%。" + FN_ACT[untapped.f] + "，每周一次就够。");
    }
    if (cats["财"] <= 0.5) {
      out.push("财接近 0：别等「资源到位」再动作，先用一个小额、可交付的付费验证把财路打通。");
    } else {
      out.push("盲点 " + res.blind + " 不硬补：找一个这方面强的人做固定搭子，比自修便宜。");
    }
    return out.slice(0, 3);
  }

  function rowEnergy(prior, res, t64) {
    var c = prior.cats, total = prior.total;
    var inside = pct(c["印"] + c["比劫"], total);
    var ei = sideOf(t64.code, 0);
    var same = (inside >= 55 && ei === "I") || (inside <= 45 && ei === "E");
    var watch = inside > 45 && inside < 55;
    return {
      key: "energy", title: "能量方向",
      bz: "身强弱 " + prior.w.verdict + " " + prior.w.pct + "%｜印+比劫 " + inside.toFixed(0) + "%",
      pr: ei + "（" + (ei === "I" ? "向内蓄能" : "向外投射") + "）",
      head: watch ? "居中" : (same ? "同向" : "张力"),
      cls: watch ? "" : (same ? "ok" : "warn"),
      note: watch
        ? "盘面内外几乎对半，" + ei + " 更像是情境选择：独处能充电，但连续外放也不至于立刻耗空。"
        : same
          ? "盘面 " + inside.toFixed(0) + "% 的资源在内（印/比劫），自评 " + ei + "，两边都指向「先内后外」，顺序一致。"
          : "盘面 " + inside.toFixed(0) + "% 的资源在内，自评却偏 " + ei + "：你可能靠外部刺激启动，但恢复仍要回到独处，注意别把「能外放」误当成「不需要休息」。"
    };
  }

  function rowSense(prior, res, t64) {
    var c = prior.cats, total = prior.total;
    var bzN = pct(c["印"], c["印"] + c["食伤"] + c["财"]);
    var adj = res.adjScores, n = (adj.Ni + adj.Ne) / 2, s = (adj.Si + adj.Se) / 2;
    var selfN = pct(n, n + s), diff = Math.abs(bzN - selfN);
    var head = diff < 8 ? "同向" : (diff < 18 ? "互补" : "张力");
    return {
      key: "sense", title: "信息通道",
      bz: "印 " + c["印"].toFixed(1) + " vs 食伤 " + c["食伤"].toFixed(1) + " + 财 " + c["财"].toFixed(1)
        + "｜偏内化 " + bzN.toFixed(0) + "%",
      pr: (t64.code.charAt(1) === "N" ? "N" : "S") + "（直觉 " + selfN.toFixed(0) + "%）",
      head: head, cls: head === "同向" ? "ok" : (head === "张力" ? "warn" : ""),
      note: diff < 8
        ? "两条线都落在同一边：盘面信息先经过「印」内化，自评也偏直觉，先收再放是你默认的处理顺序。"
        : diff < 18
          ? "盘面偏内化 " + bzN.toFixed(0) + "%，自评偏直觉 " + selfN.toFixed(0) + "%，差得不算远：你既需要先想清楚，也需要一点外部素材来触发。"
          : "盘面内化 " + bzN.toFixed(0) + "%，自评直觉 " + selfN.toFixed(0) + "%，差了 " + diff.toFixed(0) + " 个点：八字侧更靠经验与吸收，人格侧更靠跳跃与整合，遇到分歧先问「我是在套旧经验，还是在硬连线」。"
    };
  }

  function rowJudge(prior, res, t64) {
    var c = prior.cats, total = prior.total;
    var bzT = pct(c["官杀"] + c["财"], c["官杀"] + c["财"] + c["印"] + c["比劫"]);
    var adj = res.adjScores;
    var t = (adj.Ti + adj.Te) / 2, f = (adj.Fi + adj.Fe) / 2, selfT = pct(t, t + f);
    var diff = Math.abs(bzT - selfT);
    var head = diff < 8 ? "同向" : (diff < 18 ? "互补" : "张力");
    return {
      key: "judge", title: "判断依据",
      bz: "官杀+财 " + (c["官杀"] + c["财"]).toFixed(1) + " vs 印+比劫 " + (c["印"] + c["比劫"]).toFixed(1)
        + "｜偏结构 " + bzT.toFixed(0) + "%",
      pr: (t64.code.charAt(2) === "T" ? "T" : "F") + "（思考 " + selfT.toFixed(0) + "%）",
      head: head, cls: head === "同向" ? "ok" : (head === "张力" ? "warn" : ""),
      note: diff < 8
        ? "官杀与财在盘面不算轻，自评也偏 T：你判断时先看结构、成本、后果，这套顺序两边对得上。"
        : diff < 18
          ? "盘面 " + bzT.toFixed(0) + "% 偏结构，自评 " + selfT.toFixed(0) + "% 偏思考，方向一致但强度不同：你比盘面更愿意讲逻辑，也比盘面更敢下判断。"
          : "盘面只有 " + bzT.toFixed(0) + "% 落在官杀/财，自评思考却占 " + selfT.toFixed(0) + "%：八字侧更像「印比守成」，人格侧却先讲自洽与结构。这不是谁错，而是你把「讲清楚」当成了安全感来源——注意别用分析替代决断。"
    };
  }

  function rowOB(prior, res, t64, th) {
    var side = t64.code.charAt(4), ob = res.obha;
    var season = (th && th.season) || "";
    return {
      key: "ob", title: "主体 / 背景",
      bz: "调候 " + (season || "—") + "｜" + (th ? (th.list || []).map(function (x) { return x.gan + (x.status === "缺" ? "缺" : x.status === "透干" ? "透" : "藏"); }).join("·") : "—"),
      pr: side + "（" + (side === "O" ? "先抓焦点" : "先读场域") + "，强度 " + Math.abs(ob.obDiff).toFixed(1) + "）",
      head: "可对照", cls: "",
      note: side === "O"
        ? "偏 O 的读法：焦点清楚、能把事从背景里拎出来，但庚金缺意味着「收口与边界」不是天生顺手，要靠流程补；夏热之盘尤其容易一头扎进目标、忽略旁人状态。"
        : "偏 B 的读法：你对气氛与关系的读取比盘面显示得更细；壬水透干给了你容纳力，但庚金缺＝结构边界薄，容易被场域拖着走，重要决定要留一段「离场再想」的时间。"
    };
  }

  function rowHA(prior, res, t64, gj) {
    var side = t64.code.charAt(5), ha = res.obha;
    var kind = gj ? (gj.kind || "") : "";
    return {
      key: "ha", title: "分析 / 整体",
      bz: (gj ? gj.name + "（" + kind + "）" : "—"),
      pr: side + "（" + (side === "A" ? "原则一致" : "看处境调和") + "，强度 " + Math.abs(ha.haDiff).toFixed(1) + "）",
      head: "可对照", cls: "",
      note: side === "A"
        ? "偏 A 的读法：你要同一套标准跨场合成立。盘面月劫阳刃本属「逆用」，最忌硬碰硬；把原则留着，但执行方式允许换挡，否则容易把「坚持」做成「顶牛」。"
        : "偏 H 的读法：你天然按场合调口径，与阳刃「逆用、需制化」同构；风险是调得太多、失去可预期性——留三条不改的底线，其余再谈灵活。"
    };
  }

  function rowPhase(core, res, t64, year) {
    var like = B.favorite(core, B.strength(core).samePct).like;
    var ph = P.dayunPhase(core, year, like);
    var dm = core.pillars[2].gan;
    var ganGod = G.tenGod(dm, ph.gan || ph.dayun.charAt(0));
    var zhiGod = G.tenGod(dm, zhiMainOf(ph.zhi || ph.dayun.charAt(1)));
    var gcat = godCat(ganGod), zcat = godCat(zhiGod);
    var hot = (FUNC_FROM_GOD[gcat] || []).concat(FUNC_FROM_GOD[zcat] || []);
    var overlap = hot.filter(function (f) { return f === res.dominant || f === res.auxiliary; });
    return {
      key: "phase", title: "当前阶段",
      bz: year + " " + ph.dayun + "·" + ph.phase + "｜" + ganGod + "/" + zhiGod + "（" + ph.wGan + "/" + ph.wZhi + "）",
      pr: "主轴 " + res.dominant + " · 辅助 " + res.auxiliary,
      head: overlap.length ? "顺势" : "摩擦", cls: overlap.length ? "ok" : "warn",
      note: overlap.length
        ? "这步运把 " + hot.join("/") + " 推上台面，与你已有的 " + overlap.join("/") + " 重叠：环境要求的事，你手上正好有工具，是练熟而不是硬撑。"
        : "这步运把 " + hot.join("/") + " 推上台面，与你的 " + res.dominant + "/" + res.auxiliary + " 不重叠：不是做不好，是要多花一层翻译——先用自己的主轴想清楚，再用 " + hot[0] + " 的方式交付。"
    };
  }

  function zhiMainOf(z) {
    var map = { 子: "癸", 丑: "己", 寅: "甲", 卯: "乙", 辰: "戊", 巳: "丙", 午: "丁", 未: "己",
                申: "庚", 酉: "辛", 戌: "戊", 亥: "壬" };
    return map[z] || z;
  }
  function godCat(g) { return G.GOD_CAT ? G.GOD_CAT[g] : ({ 正印: "印", 偏印: "印", 正官: "官杀", 七杀: "官杀",
    正财: "财", 偏财: "财", 食神: "食伤", 伤官: "食伤", 比肩: "比劫", 劫财: "比劫" })[g]; }

  function buildNarrative(prior, res, t64, rows, th, gj, year) {
    var c = prior.cats, dm = res.dominant, aux = res.auxiliary;
    var out = [];
    out.push("先划边界：这一页把两套语言放在同一张桌上——八字看「资源与压力从哪来」，八维看「你用哪把刀处理」。只对照结构，不给因果。");
    out.push("最硬的一处呼应：印 " + c["印"].toFixed(1) + "、官杀 " + c["官杀"].toFixed(1)
      + "，翻成功能侧就是 Ni/Ti 这一路「先内化、再结构化」。你的主轴 " + dm + "、辅助 " + aux
      + " 正好落在这条线上：别人给结论，你会先拆成模型，再决定认不认。");
    if (c["食伤"] > 0) {
      out.push("最值得盯的张力：食伤 " + c["食伤"].toFixed(1) + " 是输出与现场生成，而你的主导是 " + dm
        + "（内化）。常见手感是「脑子里已经成型，开口像在翻译」——不是不会说，是输出通道比加工慢半拍。"
        + (c["财"] <= 0.5 ? "再加上财接近 0：报价、变现、把东西卖出去，天生不是第一反应。" : ""));
    }
    out.push("落到动作：用 " + aux + " 给 " + dm + " 的图景做结构化，每次只交「一页纸 + 三个步骤」；"
      + "每周固定一次必须动手、必须见人的落地动作，借外部 Se/Te 补财与官杀的缺口；"
      + "盲点 " + res.blind + " 不硬补，找一个这方面强的人做固定搭子。");
    if (gj && gj.kind === "凶神") {
      out.push("格局补一句：月令取「" + gj.name + "」，凶神逆用——它的能量不是靠压，是靠制化。别把 " + dm
        + " 的确定感当成唯一正确，留一个「可以被反驳」的口子，反而更容易成事。");
    }
    return out;
  }

  function analyze(core, res, opts) {
    if (!core || !res) return null;
    var year = (opts && opts.year) || new Date().getFullYear();
    var prior = priorOf(core);
    var th = P.tiaohou(core), gj = P.geju(core);
    var t64 = res.type64 || J.type64(res.adjScores, res.obha || { obSide: "O", haSide: "A", obDiff: 0, haDiff: 0 });
    var rows = [
      rowEnergy(prior, res, t64),
      rowSense(prior, res, t64),
      rowJudge(prior, res, t64),
      rowOB(prior, res, t64, th),
      rowHA(prior, res, t64, gj),
      rowPhase(core, res, t64, year)
    ];
    var selfPct = {}, ssum = 0;
    J.FUNCS.forEach(function (f) { ssum += res.adjScores[f]; });
    J.FUNCS.forEach(function (f) { selfPct[f] = pct(res.adjScores[f], ssum); });
    var sim = 0, gaps = [];
    J.FUNCS.forEach(function (f) {
      sim += Math.min(prior.pct[f], selfPct[f]);
      gaps.push({ f: f, prior: prior.pct[f], self: selfPct[f], d: selfPct[f] - prior.pct[f] });
    });
    gaps.sort(function (a, b) { return Math.abs(b.d) - Math.abs(a.d); });
    gaps = gaps.slice(0, 3);
    var support = supportOf(prior.pct, selfPct);
    var rx = prescriptionOf(support, prior.cats, res);
    var same = rows.filter(function (r) { return r.cls === "ok"; }).length;
    var tension = rows.filter(function (r) { return r.cls === "warn"; }).length;
    return {
      sim: sim, simLabel: sim >= 75 ? "主体重叠" : (sim >= 60 ? "部分重叠" : "错位明显"),
      gaps: gaps, selfPct: selfPct, support: support, prescription: rx,
      rows: rows, prior: prior.pct, cats: prior.cats,
      same: same, tension: tension,
      narrative: buildNarrative(prior, res, t64, rows, th, gj, year),
      year: year
    };
  }

  XS.cross = { analyze: analyze, priorOf: priorOf, cosine: cosine, FUNC_FROM_GOD: FUNC_FROM_GOD };
})(typeof window !== "undefined" ? window : globalThis);
