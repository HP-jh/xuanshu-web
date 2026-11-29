/* 玄枢 · 八字分析层（JS 版）
 * 对应 xuanshu/engines/bazi.py + liunian.py：三垣、十神、五行、身强弱、
 * 大运/流年（逐年评分与理由）。所有结论都带 basis，评分权重公开可复算。
 */
(function (root) {
  "use strict";
  var XS = root.XS || (root.XS = {});
  var G = XS.gz;
  var C = XS.cal;

  var WUHU = { 甲: "丙", 己: "丙", 乙: "戊", 庚: "戊", 丙: "庚", 辛: "庚",
               丁: "壬", 壬: "壬", 戊: "甲", 癸: "甲" };

  function mod(n, m) { return ((n % m) + m) % m; }

  /** 胎元 / 命宫 / 身宫（与 Python bazi.sanyuan 同法）。 */
  function sanyuan(core) {
    var p = core.pillars;
    var month = p[1], hour = p[3], year = p[0];
    var tyGan = G.GAN[mod(G.GAN.indexOf(month.gan) + 1, 10)];
    var tyZhi = G.ZHI[mod(G.ZHI.indexOf(month.zhi) + 3, 12)];
    var mNum = mod(G.ZHI.indexOf(month.zhi) - 2, 12) + 1;
    var hNum = G.ZHI.indexOf(hour.zhi) + 1;
    var total = mNum + hNum;
    var idx = total <= 14 ? 14 - total : 26 - total;
    var ming = G.ZHI[mod(idx - 1, 12)];
    var shen = G.ZHI[mod(total - 1, 12)];
    var start = WUHU[year.gan];
    var mingGan = G.GAN[mod(G.GAN.indexOf(start) + mod(G.ZHI.indexOf(ming) - 2, 12), 10)];
    var shenGan = G.GAN[mod(G.GAN.indexOf(start) + mod(G.ZHI.indexOf(shen) - 2, 12), 10)];
    return { 胎元: tyGan + tyZhi, 命宫: mingGan + ming, 身宫: shenGan + shen };
  }

  /** 十神分布：天干各计 1，藏干按权重 /100。 */
  function tenGodProfile(core) {
    var dm = core.pillars[2].gan, out = {};
    core.pillars.forEach(function (p) {
      var god = G.tenGod(dm, p.gan);
      out[god] = (out[god] || 0) + 1;
      p.hidden.forEach(function (cg) {
        var g2 = G.tenGod(dm, cg[0]);
        out[g2] = (out[g2] || 0) + cg[1] / 100;
      });
    });
    var keys = Object.keys(out).sort(function (a, b) { return out[b] - out[a]; });
    var res = {};
    keys.forEach(function (k) { res[k] = G.r2(out[k]); });
    return res;
  }

  /** 身强身弱：同党（比劫 + 印）占五行总量之比。 */
  function strength(core) {
    var dmWx = G.GAN_WX[G.GAN.indexOf(core.pillars[2].gan)];
    var shengMe = null;
    Object.keys(G.WX_SHENG).forEach(function (k) { if (G.WX_SHENG[k] === dmWx) shengMe = k; });
    var same = [dmWx, shengMe];
    var total = 0, sameV = 0;
    Object.keys(core.wuxing).forEach(function (k) {
      total += core.wuxing[k];
      if (same.indexOf(k) >= 0) sameV += core.wuxing[k];
    });
    var pct = G.r2(sameV / (total || 1) * 100);
    var verdict = sameV / (total || 1) > 0.5 ? "偏强" : (sameV / (total || 1) < 0.42 ? "偏弱" : "中和");
    return { element: dmWx, samePct: pct, verdict: verdict,
             basis: "同党(" + same.join("/") + ") = " + sameV.toFixed(2) + "% / 总量 " + total.toFixed(2) + "%" };
  }

  /** 喜用方向（简化扶抑法）。 */
  function favorite(core, samePct) {
    var dm = core.pillars[2].gan, dmWx = G.GAN_WX[G.GAN.indexOf(dm)];
    var shengMe = null, keMe = null;
    Object.keys(G.WX_SHENG).forEach(function (k) { if (G.WX_SHENG[k] === dmWx) shengMe = k; });
    Object.keys(G.WX_KE).forEach(function (k) { if (G.WX_KE[k] === dmWx) keMe = k; });
    if (samePct > 50) {
      return { like: [G.WX_KE[dmWx], keMe, G.WX_SHENG[dmWx]].filter(Boolean).sort(),
               basis: "身偏强（同党" + samePct + "%）→ 喜财/官杀/食伤" };
    }
    if (samePct < 42) {
      return { like: [dmWx, shengMe].filter(Boolean).sort(),
               basis: "身偏弱（同党" + samePct + "%）→ 喜比劫/印" };
    }
    var low = Object.keys(core.wuxing).sort(function (a, b) { return core.wuxing[a] - core.wuxing[b]; })[0];
    return { like: [low], basis: "中和（同党" + samePct + "%）→ 按最缺取" + low + "（低置信）" };
  }

  function currentDayun(core, year) {
    var cur = null;
    core.dayun.list.forEach(function (d) {
      if (d.ganzhi && d.start_year <= year && year <= d.end_year) cur = d;
    });
    return cur;
  }

  function yearRow(core, year) {
    var gz = G.yearGz(year);
    var cur = currentDayun(core, year);
    var rel = G.relations(gz[1], core.pillars.map(function (p) { return p.zhi; }),
      core.pillars.map(function (p) { return p.label; }));
    var row = {
      year: year, ganzhi: gz, dayun: cur ? cur.ganzhi : "", dayunAge: cur ? cur.start_age : null,
      relations: rel, nayin: G.nayin(gz), xunkong: G.xunKong(gz),
      natalXunkong: G.xunKong(core.pillars[2].gz)
    };
    if (cur) row.dayunRelations = G.relations(gz[1], [cur.ganzhi[1]], ["大运"]);
    return row;
  }

  var REL_WEIGHT = [
    ["冲", -2.4, "位置/关系被顶开"], ["刑", -1.2, "内耗、摩擦、反复"],
    ["害", -0.7, "暗损、拖累"], ["破", -0.5, "半途生变"],
    ["伏吟", -1.0, "原地打转、旧事重提"], ["自刑", -1.0, "自我消耗"],
    ["六合", 0.9, "被合住/成事"], ["半合", 0.6, "半成之局"],
    ["三合", 1.5, "成局、聚力"], ["三会", 1.4, "同气成势"], ["暗合", 0.3, "暗处有人帮"]
  ];
  var PILLAR_EVENT = { 年: "长辈/根基/出身环境", 月: "工作环境/同侪/平台",
                       日: "居所/亲密关系/自身状态", 时: "子女/下属/外出与晚年规划" };

  function polarity(rel) {
    for (var i = 0; i < REL_WEIGHT.length; i++) {
      if (rel.indexOf(REL_WEIGHT[i][0]) === 0) return { w: REL_WEIGHT[i][1], tag: REL_WEIGHT[i][2] };
    }
    return { w: 0, tag: "" };
  }

  /** 单年画像：扰动强度 × 喜忌方向。只表性质，不表大小。 */
  function yearDetail(core, year, like) {
    var base = yearRow(core, year);
    var gz = base.ganzhi;
    var dm = core.pillars[2].gan;
    var score = 0, reasons = [], tags = [];
    var L = like || favorite(core, strength(core).samePct).like;

    var godGan = G.tenGod(dm, gz[0]);
    var wxGan = G.GAN_WX[G.GAN.indexOf(gz[0])];
    if (L && L.length) {
      if (L.indexOf(wxGan) >= 0) { score += 2.0; reasons.push("流年干" + gz[0] + "(" + godGan + ")五行" + wxGan + "为喜用 +2.0"); }
      else { score -= 1.6; reasons.push("流年干" + gz[0] + "(" + godGan + ")五行" + wxGan + "非喜用 -1.6"); }
    }
    var mainCg = G.CANGGAN[gz[1]][0][0];
    var godZhi = G.tenGod(dm, mainCg);
    var wxZhi = G.GAN_WX[G.GAN.indexOf(mainCg)];
    if (L && L.length) {
      if (L.indexOf(wxZhi) >= 0) { score += 1.2; reasons.push("流年支" + gz[1] + "本气" + mainCg + "五行" + wxZhi + "为喜用 +1.2"); }
      else { score -= 1.0; reasons.push("流年支" + gz[1] + "本气" + mainCg + "五行" + wxZhi + "非喜用 -1.0"); }
    }
    base.relations.forEach(function (r) {
      var pw = polarity(r);
      score += pw.w;
      reasons.push(r + " " + (pw.w > 0 ? "+" : "") + pw.w.toFixed(1) + (pw.tag ? "（" + pw.tag + "）" : ""));
      if (r.indexOf("冲") === 0) {
        var ev = PILLAR_EVENT[r[1]];
        if (ev) tags.push(ev);
      } else if (r.indexOf("伏吟") === 0 || r.indexOf("自刑") === 0) {
        tags.push(PILLAR_EVENT[r[r.length - 1]] || "");
      }
    });
    (base.dayunRelations || []).forEach(function (r) {
      var pw = polarity(r);
      score += pw.w * 1.1;
      reasons.push("运" + gz[1] + "-" + base.dayun[1] + "：" + r + " " + (pw.w * 1.1 > 0 ? "+" : "") + (pw.w * 1.1).toFixed(1));
    });
    if (base.dayun) {
      if (gz === base.dayun) {
        score -= 1.5; reasons.push("岁运并临（流年" + gz + "=大运" + base.dayun + "）-1.5");
        tags.push("十年一遇的结构重排年");
      }
      var ke1 = G.WX_KE[G.GAN_WX[G.GAN.indexOf(gz[0])]] === G.GAN_WX[G.GAN.indexOf(base.dayun[0])];
      var ke2 = G.WX_KE[G.GAN_WX[G.GAN.indexOf(base.dayun[0])]] === G.GAN_WX[G.GAN.indexOf(gz[0])];
      if ((ke1 || ke2) && G.CHONG[G.ZHI.indexOf(gz[1])] === base.dayun[1]) {
        score -= 2.5; reasons.push("天克地冲（" + gz + " 对 大运" + base.dayun + "）-2.5");
        tags.push("大运与本命相冲之年");
      }
    }
    var yrZhi = core.pillars[0].zhi;
    if (gz[1] === yrZhi) { score -= 0.5; reasons.push("值太岁（流年支" + gz[1] + "＝年支）-0.5"); tags.push("本命年"); }
    if (G.CHONG[G.ZHI.indexOf(yrZhi)] === gz[1]) { score -= 0.8; reasons.push("岁破（" + gz[1] + "冲年支" + yrZhi + "）-0.8"); tags.push("岁破"); }
    var xk = base.natalXunkong;
    if (xk.indexOf(gz[1]) >= 0) { score -= 0.5; reasons.push("流年支" + gz[1] + "落日柱旬空" + xk.join("") + " -0.5"); }

    if (["正财", "偏财"].indexOf(godGan) >= 0) tags.push("财事显（进项/合作/分配）");
    if (["正官", "七杀"].indexOf(godGan) >= 0) tags.push("官杀显（职位/考核/压力）");
    if (["正印", "偏印"].indexOf(godGan) >= 0) tags.push("印显（学习/证件/庇护）");
    if (["食神", "伤官"].indexOf(godGan) >= 0) tags.push("食伤显（输出/表达/手艺）");

    score = Math.round(Math.max(-8, Math.min(8, score)) * 10) / 10;
    var level = score >= 2.5 ? "顺" : (score <= -2.5 ? "滞" : "平");
    return {
      year: year, ganzhi: gz, nayin: base.nayin, tenGod: godGan, zhiGod: godZhi,
      dayun: base.dayun, dayunAge: base.dayunAge, relations: base.relations,
      dayunRelations: base.dayunRelations || [], xunkong: xk,
      score: score, level: level, reasons: reasons,
      tags: tags.filter(function (t) { return !!t; })
    };
  }

  function table(core, startYear, n) {
    startYear = startYear || new Date().getFullYear();
    n = n || 12;
    var st = strength(core);
    var fav = favorite(core, st.samePct);
    var rows = [];
    for (var y = startYear; y < startYear + n; y++) rows.push(yearDetail(core, y, fav.like));
    var counts = { 顺: 0, 平: 0, 滞: 0 };
    rows.forEach(function (r) { counts[r.level]++; });
    return { start: startYear, n: n, basis: fav.basis, like: fav.like, rows: rows, counts: counts,
             note: "评分 = 扰动强度 × 喜忌方向，只表性质不表大小；每条理由都可在 reasons 里手算复核" };
  }

  /** 断语：claim / basis / confidence 三元组，不写命定式断言。 */
  function claims(core, st, sy) {
    var out = [];
    var dm = core.pillars[2].gan, dmWx = G.GAN_WX[G.GAN.indexOf(dm)];
    out.push({ claim: "日主" + dm + "（" + dmWx + "），月令" + core.pillars[1].zhi + "，同党占 " + st.samePct + "% → " + st.verdict,
               basis: [st.basis], confidence: "mid" });
    var chong = core.relations.filter(function (r) { return r.indexOf("冲") === 0; });
    var xing = core.relations.filter(function (r) { return r.indexOf("刑") === 0; });
    var he = core.relations.filter(function (r) { return /^(六合|三合|半合|三会|暗合)/.test(r); });
    out.push({ claim: "原局 冲" + chong.length + " 处、刑" + xing.length + " 处、合" + he.length + " 处",
               basis: core.relations, confidence: "high" });
    var ny = {};
    core.pillars.forEach(function (p) { ny[p.label] = p.nayin; });
    Object.keys(sy).forEach(function (k) { ny[k] = G.nayin(sy[k]); });
    var gold = Object.keys(ny).filter(function (k) { return ny[k].slice(-1) === "金"; });
    out.push({ claim: "五行金：含藏干 " + (core.wuxing["金"] || 0) + "%，明面八字 " + (core.wuxingVisible["金"] || 0)
                 + "%；纳音带金位：" + (gold.join("、") || "无"),
               basis: Object.keys(ny).map(function (k) { return k + " " + ny[k]; }), confidence: "high" });
    var hit = core.pillars.filter(function (p) { return core.xunkong.indexOf(p.zhi) >= 0; })
      .map(function (p) { return p.label; });
    out.push({ claim: "旬空 " + core.xunkong.join("") + "，落支：" + (hit.join("、") || "不落四柱"),
               basis: ["日柱" + core.pillars[2].gz + " → 旬空" + core.xunkong.join("")], confidence: "high" });
    if (st.verdict === "偏强") {
      out.push({ claim: "身偏强，取" + G.WX_SHENG[dmWx] + "为泄秀/财官之源（简化扶抑法，非格局法）",
                 basis: ["同党 " + st.samePct + "%"], confidence: "mid" });
    } else if (st.verdict === "偏弱") {
      out.push({ claim: "身偏弱，取" + dmWx + "之印比为助", basis: ["同党 " + st.samePct + "%"], confidence: "mid" });
    }
    return out;
  }

  XS.bazi = { sanyuan: sanyuan, tenGodProfile: tenGodProfile, strength: strength,
              favorite: favorite, yearRow: yearRow, yearDetail: yearDetail,
              table: table, claims: claims };
})(typeof window !== "undefined" ? window : globalThis);
