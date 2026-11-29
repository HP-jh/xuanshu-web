/* 玄枢 · 进阶分析层（JS）
 * 在不动旧 750 条对齐结果的前提下，补三块更接近主流做法的判断：
 *   1) 旺衰：位置加权（月支 3.0 / 日支 2.0 / 年时支 1.5 / 干 1.0，藏干 1.0·0.5·0.3）
 *   2) 调候：《穷通宝鉴》十天干 × 十二月建 120 格，标出透干 / 藏支 / 缺
 *   3) 格局：月令本气或透干取格，分善神顺用、凶神逆用
 * 另加「三七互涉」的大运相位与方向化的岁运并临，作为流年的进阶修正。
 * 所有结论都返回 basis，方便界面逐条展开。
 */
(function (root) {
  "use strict";
  var XS = root.XS || (root.XS = {});
  var G = XS.gz, B = XS.bazi, C = XS.cal;

  var STEM_POS = { 年: 1.0, 月: 1.0, 时: 1.0 };      // 日干是被算对象，不参战
  var BRANCH_POS = { 年: 1.5, 月: 3.0, 日: 2.0, 时: 1.5 };

  var GOD_CAT = {
    比肩: "比劫", 劫财: "比劫", 正印: "印", 偏印: "印",
    食神: "食伤", 伤官: "食伤", 正财: "财", 偏财: "财", 正官: "官杀", 七杀: "官杀"
  };

  /* 盘级缓存：同一张盘反复渲染 / 交叉对照时，旺衰、调候、格局、大运相位只算一次。
   * 用 WeakMap 绑在 core 上，core 被回收时缓存一起释放，不产生全局泄漏。 */
  var WM = typeof WeakMap === "object" ? new WeakMap() : null;
  function bag(core) {
    if (!WM) return null;
    var b = WM.get(core);
    if (!b) { b = {}; WM.set(core, b); }
    return b;
  }
  function cached(core, key, fn) {
    var b = bag(core);
    if (!b) return fn();
    if (!(key in b)) b[key] = fn();
    return b[key];
  }
  var SEASON = { 寅: "春", 卯: "春", 辰: "春", 巳: "夏", 午: "夏", 未: "夏",
                 申: "秋", 酉: "秋", 戌: "秋", 亥: "冬", 子: "冬", 丑: "冬" };
  var SEASON_NOTE = {
    春: "春初余寒未退，调候与扶抑并看；春末木旺，多取金修剪。",
    夏: "夏火燥烈，先看有没有水润局；缺水时调候优先于扶抑。",
    秋: "秋金当令、气候转燥，先看火炼金、水润局。",
    冬: "冬水寒冻，先看有没有火解冻；寒局里调候常压过扶抑。"
  };

  /* 《穷通宝鉴》调候用神，按「日干 × 月支」列出优先级；据公开整理版录入：
   * https://www.ez-fate.com/bazi/learn/zh-cn/tiaohou/ （乙酉、癸辰分半月者取主序） */
  var TIAOHOU = {
    甲: { 寅: ["丙", "癸"], 卯: ["庚", "丙", "丁", "戊", "己"], 辰: ["庚", "壬"],
          巳: ["癸", "丁", "庚"], 午: ["癸", "丁", "庚"], 未: ["丁", "庚", "癸"],
          申: ["丁", "庚"], 酉: ["丁", "丙", "庚"], 戌: ["丁", "壬", "癸", "庚"],
          亥: ["庚", "丁", "丙", "戊"], 子: ["丁", "庚", "丙"], 丑: ["庚", "丁"] },
    乙: { 寅: ["丙", "癸"], 卯: ["丙", "癸"], 辰: ["癸", "丙"], 巳: ["癸", "辛"],
          午: ["癸", "丙"], 未: ["癸", "丙"], 申: ["丙", "癸", "己"], 酉: ["癸", "丙"],
          戌: ["癸", "辛"], 亥: ["丙", "戊"], 子: ["丙"], 丑: ["丙"] },
    丙: { 寅: ["壬", "庚"], 卯: ["壬", "己"], 辰: ["壬", "甲"], 巳: ["壬", "庚", "癸"],
          午: ["壬", "庚"], 未: ["壬", "庚"], 申: ["壬", "戊"], 酉: ["壬", "癸"],
          戌: ["甲", "壬"], 亥: ["甲", "戊", "庚", "壬"], 子: ["壬", "戊", "己"], 丑: ["壬", "甲"] },
    丁: { 寅: ["甲", "庚"], 卯: ["庚", "甲"], 辰: ["甲", "庚"], 巳: ["甲", "庚"],
          午: ["壬", "庚", "癸"], 未: ["甲", "壬", "庚"], 申: ["甲", "庚", "丙"],
          酉: ["甲", "庚", "丙"], 戌: ["甲", "庚"], 亥: ["甲", "庚"], 子: ["甲", "庚"], 丑: ["甲", "庚"] },
    戊: { 寅: ["丙", "甲", "癸"], 卯: ["丙", "甲", "癸"], 辰: ["甲", "丙", "癸"], 巳: ["甲", "丙", "癸"],
          午: ["壬", "甲", "丙"], 未: ["癸", "丙", "甲"], 申: ["丙", "癸", "甲"], 酉: ["丙", "癸"],
          戌: ["甲", "丙", "癸"], 亥: ["甲", "丙"], 子: ["丙", "甲"], 丑: ["丙", "甲"] },
    己: { 寅: ["丙", "庚", "甲"], 卯: ["甲", "癸", "丙"], 辰: ["丙", "癸", "甲"], 巳: ["癸", "丙"],
          午: ["癸", "丙"], 未: ["癸", "丙"], 申: ["癸", "丙"], 酉: ["癸", "丙"],
          戌: ["甲", "丙", "癸"], 亥: ["丙", "甲", "戊"], 子: ["丙", "甲"], 丑: ["丙", "甲"] },
    庚: { 寅: ["丙", "甲", "丁"], 卯: ["丁", "甲", "庚", "丙"], 辰: ["甲", "丁"], 巳: ["壬", "戊", "丙"],
          午: ["壬", "癸"], 未: ["丁", "甲"], 申: ["丁", "甲"], 酉: ["丁", "甲", "丙"],
          戌: ["甲", "壬"], 亥: ["丁", "丙", "甲"], 子: ["丁", "甲", "丙"], 丑: ["丙", "丁", "甲"] },
    辛: { 寅: ["己", "壬", "庚"], 卯: ["壬", "甲"], 辰: ["壬", "甲"], 巳: ["壬", "甲", "癸"],
          午: ["壬", "己", "癸"], 未: ["壬", "庚", "甲"], 申: ["壬", "甲", "戊"], 酉: ["壬", "甲"],
          戌: ["壬", "甲"], 亥: ["壬", "丙"], 子: ["丙", "壬"], 丑: ["丙", "壬", "戊", "己"] },
    壬: { 寅: ["庚", "丙", "戊"], 卯: ["戊", "辛", "庚"], 辰: ["甲", "庚"], 巳: ["壬", "辛", "庚", "癸"],
          午: ["癸", "庚", "辛"], 未: ["辛", "甲", "癸"], 申: ["戊", "丁"], 酉: ["甲", "庚"],
          戌: ["甲", "丙"], 亥: ["戊", "丙", "庚"], 子: ["戊", "丙"], 丑: ["丙", "丁", "甲"] },
    癸: { 寅: ["辛", "丙"], 卯: ["庚", "辛"], 辰: ["丙", "辛", "甲"], 巳: ["辛", "庚", "壬"],
          午: ["庚", "辛", "壬"], 未: ["庚", "辛", "壬"], 申: ["丁", "甲"], 酉: ["辛", "丙"],
          戌: ["辛", "甲", "癸"], 亥: ["庚", "辛"], 子: ["丙", "辛"], 丑: ["丙", "丁"] }
  };

  /** 位置加权旺衰：返回比例、三票、五类力量与贡献明细。 */
  function wangshuai(core) {
    var dm = core.pillars[2].gan;
    var cats = { 比劫: 0, 印: 0, 食伤: 0, 财: 0, 官杀: 0 };
    var parts = [];
    core.pillars.forEach(function (p, i) {
      if (p.label !== "日") {
        var cat = GOD_CAT[G.tenGod(dm, p.gan)];
        var w = STEM_POS[p.label] || 1.0;
        cats[cat] += w;
        parts.push({ where: p.label + "干", char: p.gan, cat: cat, weight: w });
      }
      p.hidden.forEach(function (cg, idx) {
        var c2 = GOD_CAT[G.tenGod(dm, cg[0])];
        var w2 = (cg[1] / 100) * (BRANCH_POS[p.label] || 1.5);
        cats[c2] += w2;
        parts.push({ where: p.label + "支·" + cg[0], char: cg[0], cat: c2, weight: w2 });
      });
    });
    var total = 0, same = 0;
    Object.keys(cats).forEach(function (k) {
      total += cats[k];
      if (k === "比劫" || k === "印") same += cats[k];
    });
    var pct = total ? same / total * 100 : 0;
    var verdict = pct >= 55 ? "偏强" : (pct <= 35 ? "偏弱" : "中和");

    var monthMain = G.CANGGAN[core.pillars[1].zhi][0][0];
    var monthCat = GOD_CAT[G.tenGod(dm, monthMain)];
    var flags = {
      得令: monthCat === "比劫" || monthCat === "印",
      得地: core.pillars.some(function (p) {
        return p.hidden.some(function (cg) {
          var c = GOD_CAT[G.tenGod(dm, cg[0])];
          return c === "比劫" || c === "印";
        });
      }),
      得势: core.pillars.some(function (p) {
        return p.label !== "日" && ["比劫", "印"].indexOf(GOD_CAT[G.tenGod(dm, p.gan)]) >= 0;
      })
    };
    parts.sort(function (a, b) { return b.weight - a.weight; });
    var top = parts.slice(0, 6);
    return {
      pct: G.r2(pct), verdict: verdict,
      cats: Object.keys(cats).reduce(function (o, k) { o[k] = G.r2(cats[k]); return o; }, {}),
      total: G.r2(total), same: G.r2(same),
      flags: flags, top: top, monthCat: monthCat, monthMain: monthMain,
      basis: "同党（比劫+印）= " + G.r2(same).toFixed(2) + " / 总量 " + G.r2(total).toFixed(2) +
             "；月令本气 " + monthMain + " 为" + monthCat + " → " + (flags.得令 ? "得令" : "失令")
    };
  }

  /** 调候用神：查 120 格，并检查命局是否透干 / 藏支。 */
  function tiaohou(core) {
    var dm = core.pillars[2].gan, mz = core.pillars[1].zhi;
    var list = (TIAOHOU[dm] && TIAOHOU[dm][mz]) || [];
    var hidden = core.pillars.map(function (p) {
      return p.hidden.map(function (cg) { return cg[0]; });
    });
    var items = list.map(function (g) {
      var where = [], hasStem = false;
      core.pillars.forEach(function (p) {
        if (p.label !== "日" && p.gan === g) { hasStem = true; where.push(p.label + "干"); }
        if (p.hidden.some(function (cg) { return cg[0] === g; })) where.push(p.label + "支");
      });
      var status = hasStem ? "透干" : (where.length ? "藏支" : "缺");
      if (g === dm) status = "日主本身";
      return { gan: g, status: status, where: where };
    });
    var season = SEASON[mz] || "";
    var first = items.filter(function (x) { return x.status === "透干" || x.status === "藏支"; })[0];
    return {
      season: season, note: SEASON_NOTE[season] || "",
      list: items, primary: first || null,
      basis: "《穷通宝鉴》" + dm + "日生" + mz + "月 → 调候 " + list.join("、") +
             (first ? "；首选 " + first.gan + "（" + first.status + "）" : "；命局全无")
    };
  }

  /** 月令取格：本气 / 透干 → 八格 + 建禄月劫；善神顺用、凶神逆用。 */
  function geju(core) {
    var dm = core.pillars[2].gan, month = core.pillars[1];
    var mainGan = G.CANGGAN[month.zhi][0][0];
    var mainGod = G.tenGod(dm, mainGan);
    var mainCat = GOD_CAT[mainGod];
    var exposed = null, exposedWhere = "";
    core.pillars.forEach(function (p) {
      if (p.label === "日") return;
      var god = G.tenGod(dm, p.gan);
      if (exposed === null && GOD_CAT[god] === mainCat && mainCat !== "比劫") {
        exposed = { god: god, where: p.label + "干", gan: p.gan };
      }
    });

    var name, kind, use;
    if (mainCat === "比劫") {
      name = mainGod === "比肩" ? "建禄格" : "月劫格（阳刃）";
      kind = "凶神";
      use = "逆用：喜官杀制刃；无官杀则取财食化泄";
    } else {
      var map = { 正官: "正官格", 七杀: "七杀格", 正财: "正财格", 偏财: "偏财格",
                  正印: "正印格", 偏印: "偏印格", 食神: "食神格", 伤官: "伤官格" };
      name = map[exposed ? exposed.god : mainGod];
      kind = ["正官", "正财", "偏财", "正印", "食神"].indexOf(exposed ? exposed.god : mainGod) >= 0 ? "吉神" : "凶神";
      use = kind === "吉神" ? "顺用：生扶保护，忌冲克破损" : "逆用：制化驾驭，忌无制";
    }

    var stems = core.pillars.filter(function (p) { return p.label !== "日"; }).map(function (p) { return p.gan; });
    var notes = [];
    if (name === "正官格" && stems.some(function (g) { return G.tenGod(dm, g) === "伤官"; })) notes.push("伤官透出，官格见伤，需印护官或财通关");
    if ((name === "正财格" || name === "偏财格") && stems.filter(function (g) { return GOD_CAT[G.tenGod(dm, g)] === "比劫"; }).length >= 2) notes.push("比劫成群，财格需食伤通关，否则夺财");
    if ((name === "正印格" || name === "偏印格") && stems.some(function (g) { return GOD_CAT[G.tenGod(dm, g)] === "财"; })) notes.push("财星透出，印格见财，需比劫护印");
    if (name === "食神格" && stems.some(function (g) { return G.tenGod(dm, g) === "偏印"; })) notes.push("偏印透出，食神逢枭，需财制枭");
    if (name === "七杀格") {
      if (stems.some(function (g) { return G.tenGod(dm, g) === "食神"; })) notes.push("食神透出，可成食神制杀");
      else if (stems.some(function (g) { return GOD_CAT[G.tenGod(dm, g)] === "印"; })) notes.push("印星透出，可成杀印相生");
    }
    if (name === "伤官格") {
      if (stems.some(function (g) { return GOD_CAT[G.tenGod(dm, g)] === "印"; })) notes.push("印星透出，可成伤官佩印");
      else if (stems.some(function (g) { return GOD_CAT[G.tenGod(dm, g)] === "财"; })) notes.push("财星透出，可成伤官生财");
    }

    if (name === "月劫格（阳刃）" || name === "建禄格") {
      if (!stems.some(function (g) { return GOD_CAT[G.tenGod(dm, g)] === "官杀"; })) {
        notes.push("官杀不透，刃禄无制，只宜财食化泄；行官杀运才算「有制」");
      } else {
        notes.push("官杀透出，刃有制，可成阳刃驾杀；杀重需食制，杀轻贵在帮身");
      }
    }
    return {
      name: name, kind: kind, use: use, mainGod: mainGod, mainGan: mainGan,
      exposed: exposed, notes: notes,
      basis: "月令" + month.zhi + "本气" + mainGan + "为" + mainGod +
             (exposed ? "；" + exposed.god + "透" + exposed.where : "；本气不透，以本气取格") +
             " → " + name
    };
  }

  /** 大运三七互涉：前五年干 70/支 30，后五年 30/70。 */
  function dayunPhase(core, year, like) {
    var cur = null;
    core.dayun.list.forEach(function (d) {
      if (d.ganzhi && d.start_year <= year && year <= d.end_year) cur = d;
    });
    if (!cur) return { phase: "", wGan: 0, wZhi: 0, score: 0, dayun: "", note: "未入大运" };
    var idx = year - cur.start_year;
    var half = idx < 5 ? "F" : "L";
    var key = "ph:" + cur.ganzhi + "|" + half + "|" + like.join("");
    var b = bag(core);
    var hit = b && b[key];
    if (!hit) {
      var wGan = idx < 5 ? 0.7 : 0.3, wZhi = 1 - wGan;
      var gWx = G.GAN_WX[G.GAN.indexOf(cur.ganzhi[0])];
      var zWx = G.GAN_WX[G.GAN.indexOf(G.CANGGAN[cur.ganzhi[1]][0][0])];
      var ganLike = like.indexOf(gWx) >= 0, zhiLike = like.indexOf(zWx) >= 0;
      var score = (ganLike ? wGan : -wGan) + (zhiLike ? wZhi : -wZhi);
      hit = {
        phase: idx < 5 ? "前五年（重干）" : "后五年（重支）",
        wGan: wGan, wZhi: wZhi, ganLike: ganLike, zhiLike: zhiLike,
        score: G.r2(score), dayun: cur.ganzhi,
        note: cur.ganzhi + " " + (idx < 5 ? "前五年" : "后五年") + "：干" + cur.ganzhi[0] + "(" + gWx + ")" +
              (ganLike ? "喜" : "忌") + " 权 " + wGan + "；支" + cur.ganzhi[1] + "(" + zWx + ")" +
              (zhiLike ? "喜" : "忌") + " 权 " + wZhi
      };
      if (b) b[key] = hit;
    }
    return {
      phase: hit.phase, wGan: hit.wGan, wZhi: hit.wZhi, ganLike: hit.ganLike, zhiLike: hit.zhiLike,
      score: hit.score, dayun: hit.dayun, yearIn: idx + 1, note: hit.note
    };
  }

  /** 流年进阶：基础分 + 大运相位修正 + 方向化的岁运并临。旧分不覆盖，只给 delta。 */
  function yearPlus(core, year, like, baseRow) {
    var base = baseRow || B.yearDetail(core, year, like);
    var ph = dayunPhase(core, year, like);
    var delta = ph.score * 0.8, notes = [ph.note];
    if (base.ganzhi === ph.dayun) {
      var bothLike = ph.ganLike && ph.zhiLike;
      var bothBad = !ph.ganLike && !ph.zhiLike;
      var target = bothLike ? 1.2 : (bothBad ? -1.8 : -0.6);
      delta += target - (-1.5);   // 旧表已计 -1.5，这里只补差
      notes.push("岁运并临按喜忌定向：" + (bothLike ? "喜用叠加 +1.2" : (bothBad ? "忌神叠加 -1.8" : "一喜一忌 -0.6")));
    }
    var plus = Math.round(Math.max(-8, Math.min(8, base.score + delta)) * 10) / 10;
    return {
      year: year, ganzhi: base.ganzhi, level: base.level, score: base.score,
      plusScore: plus, delta: G.r2(plus - base.score), phase: ph, notes: notes,
      tags: base.tags, reasons: base.reasons
    };
  }

  function tablePlus(core, start, n, baseRows) {
    start = start || new Date().getFullYear();
    n = n || 12;
    var st = strengthOf(core);
    var like = B.favorite(core, st.pct).like;
    var rows = [];
    for (var y = start; y < start + n; y++) {
      rows.push(yearPlus(core, y, like, baseRows ? baseRows[y - start] : null));
    }
    return { start: start, rows: rows, like: like };
  }

  function strengthOf(core) {
    var w = wangshuai(core);
    return { pct: w.pct, verdict: w.verdict };
  }

  /* 三个纯函数按盘缓存：重复渲染 / 交叉对照 / 多次取调候都不再重算。 */
  var _ws = wangshuai, _th = tiaohou, _gj = geju;
  wangshuai = function (core) { return cached(core, "ws", function () { return _ws(core); }); };
  tiaohou = function (core) { return cached(core, "th", function () { return _th(core); }); };
  geju = function (core) { return cached(core, "gj", function () { return _gj(core); }); };

  XS.baziPlus = {
    wangshuai: wangshuai, tiaohou: tiaohou, geju: geju,
    dayunPhase: dayunPhase, yearPlus: yearPlus, tablePlus: tablePlus,
    TIAOHOU: TIAOHOU, SEASON_NOTE: SEASON_NOTE
  };
})(typeof window !== "undefined" ? window : globalThis);
