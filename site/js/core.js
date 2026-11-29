/* 玄枢 · 命理常量与干支工具（纯函数，浏览器/Node 通用）
 * 与 Python 内核 xuanshu/core/calendar.py 同源同表；改表必须两边一起改。
 */
(function (root) {
  "use strict";
  var XS = root.XS || (root.XS = {});

  var GAN = "甲乙丙丁戊己庚辛壬癸";
  var ZHI = "子丑寅卯辰巳午未申酉戌亥";
  var GAN_WX = "木木火火土土金金水水";
  var ZHI_WX = { 子: "水", 丑: "土", 寅: "木", 卯: "木", 辰: "土", 巳: "火",
                 午: "火", 未: "土", 申: "金", 酉: "金", 戌: "土", 亥: "水" };

  // 藏干（本气/中气/余气，权重 60/30/10 口径）
  var CANGGAN = {
    子: [["癸", 100]], 丑: [["己", 60], ["癸", 30], ["辛", 10]],
    寅: [["甲", 60], ["丙", 30], ["戊", 10]], 卯: [["乙", 100]],
    辰: [["戊", 60], ["乙", 30], ["癸", 10]], 巳: [["丙", 60], ["戊", 30], ["庚", 10]],
    午: [["丁", 70], ["己", 30]], 未: [["己", 60], ["丁", 30], ["乙", 10]],
    申: [["庚", 60], ["壬", 30], ["戊", 10]], 酉: [["辛", 100]],
    戌: [["戊", 60], ["辛", 30], ["丁", 10]], 亥: [["壬", 70], ["甲", 30]]
  };

  // 六十甲子纳音（索引 = 干支序号，60 项，不可折半）
  var NAYIN = [
    "海中金", "海中金", "炉中火", "炉中火", "大林木", "大林木", "路旁土", "路旁土",
    "剑锋金", "剑锋金", "山头火", "山头火", "涧下水", "涧下水", "城头土", "城头土",
    "白蜡金", "白蜡金", "杨柳木", "杨柳木", "泉中水", "泉中水", "屋上土", "屋上土",
    "霹雳火", "霹雳火", "松柏木", "松柏木", "长流水", "长流水", "砂中金", "砂中金",
    "山下火", "山下火", "平地木", "平地木", "壁上土", "壁上土", "金箔金", "金箔金",
    "覆灯火", "覆灯火", "天河水", "天河水", "大驿土", "大驿土", "钗钏金", "钗钏金",
    "桑柘木", "桑柘木", "大溪水", "大溪水", "沙中土", "沙中土", "天上火", "天上火",
    "石榴木", "石榴木", "大海水", "大海水"
  ];

  var CHONG = "午未申酉戌亥子丑寅卯辰巳";
  var LIUHE = { 子丑: "土", 寅亥: "木", 卯戌: "火", 辰酉: "金", 巳申: "水", 午未: "土" };
  var HAI = ["子未", "丑午", "寅巳", "卯辰", "申亥", "酉戌"];
  var PO = ["子酉", "午卯", "寅亥", "巳申", "辰丑", "戌未"];
  var XING = ["寅巳", "巳申", "寅申", "丑戌", "戌未", "未丑", "子卯", "卯子"];
  var SELF_XING = "辰午酉亥";
  var ANHE = { 子巳: "土", 丑寅: "土", 寅未: "土", 卯申: "木", 辰亥: "木",
               午亥: "木", 巳酉: "金", 子戌: "土" };
  var SANHE = [["申子辰", "水"], ["寅午戌", "火"], ["亥卯未", "木"], ["巳酉丑", "金"]];
  var SANHUI = [["亥子丑", "水"], ["寅卯辰", "木"], ["巳午未", "火"], ["申酉戌", "金"]];
  var WX_SHENG = { 木: "火", 火: "土", 土: "金", 金: "水", 水: "木" };
  var WX_KE = { 木: "土", 土: "水", 水: "火", 火: "金", 金: "木" };

  function gzIndex(gz) {
    var g = GAN.indexOf(gz[0]), z = ZHI.indexOf(gz[1]);
    for (var i = 0; i < 60; i++) if (i % 10 === g && i % 12 === z) return i;
    throw new Error("非法干支: " + gz);
  }
  function gzFromIndex(i) { i = ((i % 60) + 60) % 60; return GAN[i % 10] + ZHI[i % 12]; }
  function nayin(gz) { return NAYIN[gzIndex(gz)]; }
  function yearGz(year) { return gzFromIndex(year - 1984); }
  function xunKong(gz) {
    var i = gzIndex(gz), start = i - (i % 10);
    return [gzFromIndex(start + 10)[1], gzFromIndex(start + 11)[1]];
  }
  function tenGod(dayGan, targetGan) {
    var me = GAN_WX[GAN.indexOf(dayGan)], other = GAN_WX[GAN.indexOf(targetGan)];
    var same = (GAN.indexOf(dayGan) % 2) === (GAN.indexOf(targetGan) % 2);
    if (me === other) return same ? "比肩" : "劫财";
    if (WX_SHENG[me] === other) return same ? "食神" : "伤官";
    if (WX_KE[me] === other) return same ? "偏财" : "正财";
    if (WX_KE[other] === me) return same ? "七杀" : "正官";
    return same ? "偏印" : "正印";
  }

  function unique(arr) {
    var seen = {}, out = [];
    arr.forEach(function (v) { if (!seen[v]) { seen[v] = 1; out.push(v); } });
    return out;
  }
  /** 两位小数 + 银行家舍入（对齐 Python round 的口径，避免 8.125 → 8.13 的偏差）。 */
  function r2(x) {
    var y = x * 100, f = Math.floor(y), diff = y - f;
    if (Math.abs(diff - 0.5) < 1e-9) return (f % 2 === 0 ? f : f + 1) / 100;
    return Math.round(y) / 100;
  }

  function has(list, a, b) {
    for (var i = 0; i < list.length; i++) {
      var s = list[i];
      if ((s[0] === a && s[1] === b) || (s[0] === b && s[1] === a)) return true;
    }
    return false;
  }

  /** 返回 branch 与 pool 各支的冲/合/害/刑/破/暗合/伏吟/三合/半合/三会（与 Python 同口径）。 */
  function relations(branch, pool, labels) {
    labels = labels || ["年", "月", "日", "时"];
    var out = [];
    pool.forEach(function (m, i) {
      var tag = labels[i] || String(i);
      if (CHONG[ZHI.indexOf(branch)] === m) out.push("冲" + tag + m);
      if (LIUHE[branch + m] || LIUHE[m + branch]) out.push("六合" + tag + m);
      if (has(HAI, branch, m)) out.push("害" + tag + m);
      if (branch === m) {
        if (SELF_XING.indexOf(branch) >= 0) out.push("自刑" + tag + m);
      } else if (has(XING, branch, m)) out.push("刑" + tag + m);
      if (has(PO, branch, m)) out.push("破" + tag + m);
      if (ANHE[branch + m] || ANHE[m + branch]) out.push("暗合" + tag + m);
      if (branch === m) out.push("伏吟" + tag + m);
    });
    SANHE.forEach(function (pair) {
      var key = pair[0], wx = pair[1];
      if (key.indexOf(branch) < 0) return;
      var mates = unique(pool.filter(function (m) { return key.indexOf(m) >= 0 && m !== branch; }));
      if (mates.length + 1 >= 3) out.push("三合" + wx + "局");
      else if (mates.length) out.push("半合" + wx + "(" + branch + "+" + mates.slice().sort().join("") + ")");
    });
    SANHUI.forEach(function (pair) {
      var key = pair[0], wx = pair[1];
      if (key.indexOf(branch) < 0) return;
      var mates = unique(pool.filter(function (m) { return key.indexOf(m) >= 0 && m !== branch; }));
      if (mates.length + 1 >= 3) out.push("三会" + wx + "局");
    });
    return out;
  }

  /** 五行占比（含藏干）：天干各 10，地支按藏干权重 ×0.3，归一化成百分比（两位小数）。 */
  function wuxingStats(stems, branches) {
    var M = { 木: 0, 火: 0, 土: 0, 金: 0, 水: 0 };
    stems.forEach(function (g) { M[GAN_WX[GAN.indexOf(g)]] += 10; });
    branches.forEach(function (z) {
      (CANGGAN[z] || []).forEach(function (cg) { M[GAN_WX[GAN.indexOf(cg[0])]] += cg[1] / 10 * 3; });
    });
    var total = 0;
    Object.keys(M).forEach(function (k) { total += M[k]; });
    total = total || 1;
    var out = {};
    Object.keys(M).forEach(function (k) { out[k] = r2(M[k] / total * 100); });
    return out;
  }

  /** 明面八字：只数四个天干与四个地支的本气，各占 1/8（对照口径，不含藏干）。 */
  function wuxingVisible(stems, branches) {
    var M = { 木: 0, 火: 0, 土: 0, 金: 0, 水: 0 };
    stems.forEach(function (g) { M[GAN_WX[GAN.indexOf(g)]] += 1; });
    branches.forEach(function (z) { M[ZHI_WX[z]] += 1; });
    var out = {};
    Object.keys(M).forEach(function (k) { out[k] = r2(M[k] / 8 * 100); });
    return out;
  }

  /** 五行占比明细：每一项来源、原始权重、归一化百分比；用来核对「0% 还是 1.88%」。 */
  function wuxingBreakdown(stems, branches, labels) {
    var L = labels || ["年", "月", "日", "时"];
    var items = [];
    stems.forEach(function (g, i) {
      items.push({ el: GAN_WX[GAN.indexOf(g)], raw: 10, src: L[i] + "干 " + g, hidden: false });
    });
    branches.forEach(function (z, i) {
      (CANGGAN[z] || []).forEach(function (cg) {
        items.push({ el: GAN_WX[GAN.indexOf(cg[0])], raw: cg[1] / 10 * 3,
          src: L[i] + "支 " + z + " 藏 " + cg[0] + "（本气权重 " + cg[1] + "）", hidden: true });
      });
    });
    var total = items.reduce(function (s, x) { return s + x.raw; }, 0) || 1;
    items.forEach(function (x) { x.pct = r2(x.raw / total * 100); });
    return { total: total, items: items };
  }

  // 神煞（表驱动，仅展示"临/不临"，规则写进结果里便于核对）
  var SHENSHA = {
    TIANYI: { 甲: "丑未", 乙: "子申", 丙: "亥酉", 丁: "亥酉", 戊: "丑未", 己: "子申", 庚: "丑未", 辛: "午寅", 壬: "卯巳", 癸: "卯巳" },
    YIMA: { 寅: "申", 午: "申", 戌: "申", 申: "寅", 子: "寅", 辰: "寅", 巳: "亥", 酉: "亥", 丑: "亥", 亥: "巳", 卯: "巳", 未: "巳" },
    TAOHUA: { 寅: "卯", 午: "卯", 戌: "卯", 申: "酉", 子: "酉", 辰: "酉", 巳: "午", 酉: "午", 丑: "午", 亥: "子", 卯: "子", 未: "子" },
    HUAGAI: { 寅: "戌", 午: "戌", 戌: "戌", 申: "辰", 子: "辰", 辰: "辰", 巳: "丑", 酉: "丑", 丑: "丑", 亥: "未", 卯: "未", 未: "未" },
    JIANGXING: { 寅: "午", 午: "午", 戌: "午", 申: "子", 子: "子", 辰: "子", 巳: "酉", 酉: "酉", 丑: "酉", 亥: "卯", 卯: "卯", 未: "卯" },
    JIESHA: { 寅: "亥", 午: "亥", 戌: "亥", 申: "巳", 子: "巳", 辰: "巳", 巳: "寅", 酉: "寅", 丑: "寅", 亥: "申", 卯: "申", 未: "申" },
    WANGSHEN: { 寅: "寅", 午: "寅", 戌: "寅", 申: "亥", 子: "亥", 辰: "亥", 巳: "申", 酉: "申", 丑: "申", 亥: "巳", 卯: "巳", 未: "巳" },
    LU: { 甲: "寅", 乙: "卯", 丙: "巳", 丁: "午", 戊: "巳", 己: "午", 庚: "申", 辛: "酉", 壬: "亥", 癸: "子" },
    YANGREN: { 甲: "卯", 乙: "寅", 丙: "午", 丁: "巳", 戊: "午", 己: "巳", 庚: "酉", 辛: "申", 壬: "子", 癸: "亥" },
    WENCHANG: { 甲: "亥", 乙: "午", 丙: "寅", 丁: "酉", 戊: "寅", 己: "酉", 庚: "巳", 辛: "子", 壬: "申", 癸: "卯" }
  };

  function shensha(pillars) {
    var pos = { 年: pillars[0].zhi, 月: pillars[1].zhi, 日: pillars[2].zhi, 时: pillars[3].zhi };
    var ys = pillars[0], ds = pillars[2];
    var rules = [
      ["天乙贵人(日干)", ds.gan + "见" + SHENSHA.TIANYI[ds.gan], SHENSHA.TIANYI[ds.gan].split("")],
      ["文昌(日干)", ds.gan + "见" + SHENSHA.WENCHANG[ds.gan], [SHENSHA.WENCHANG[ds.gan]]],
      ["禄神(日干)", ds.gan + "禄在" + SHENSHA.LU[ds.gan], [SHENSHA.LU[ds.gan]]],
      ["羊刃(日干)", ds.gan + "刃在" + SHENSHA.YANGREN[ds.gan], [SHENSHA.YANGREN[ds.gan]]],
      ["驿马(年支)", ys.zhi + "马在" + SHENSHA.YIMA[ys.zhi], [SHENSHA.YIMA[ys.zhi]]],
      ["桃花(日支)", ds.zhi + "桃在" + SHENSHA.TAOHUA[ds.zhi], [SHENSHA.TAOHUA[ds.zhi]]],
      ["华盖(年支)", ys.zhi + "盖在" + SHENSHA.HUAGAI[ys.zhi], [SHENSHA.HUAGAI[ys.zhi]]],
      ["将星(日支)", ds.zhi + "将在" + SHENSHA.JIANGXING[ds.zhi], [SHENSHA.JIANGXING[ds.zhi]]],
      ["劫煞(年支)", ys.zhi + "劫在" + SHENSHA.JIESHA[ys.zhi], [SHENSHA.JIESHA[ys.zhi]]],
      ["亡神(年支)", ys.zhi + "亡在" + SHENSHA.WANGSHEN[ys.zhi], [SHENSHA.WANGSHEN[ys.zhi]]]
    ];
    return rules.map(function (r) {
      var hits = Object.keys(pos).filter(function (k) { return r[2].indexOf(pos[k]) >= 0; });
      return { name: r[0], rule: r[1], hits: hits, hit: hits.length > 0 };
    });
  }

  XS.gz = {
    GAN: GAN, ZHI: ZHI, GAN_WX: GAN_WX, ZHI_WX: ZHI_WX, CANGGAN: CANGGAN, NAYIN: NAYIN,
    WX_SHENG: WX_SHENG, WX_KE: WX_KE, CHONG: CHONG,
    gzIndex: gzIndex, gzFromIndex: gzFromIndex, nayin: nayin, yearGz: yearGz,
    xunKong: xunKong, tenGod: tenGod, relations: relations, wuxingStats: wuxingStats,
    wuxingVisible: wuxingVisible, wuxingBreakdown: wuxingBreakdown,
    shensha: shensha, r2: r2
  };
})(typeof window !== "undefined" ? window : globalThis);
