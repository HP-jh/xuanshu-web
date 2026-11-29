/* 玄枢 · 历法层（JS 版）
 * 与 xuanshu/core/calendar.py 同口径：
 *   年柱看立春、月柱看十二「节」、日柱以 23:00 换日（sect 2，晚子时归次日）。
 * 节气时刻来自 data/jieqi.js（1900–2100，北京时间的伪 UTC 毫秒），
 * 出生时间也按「钟表时间当 UTC」构造同一个伪时间戳，因此不受设备时区影响。
 */
(function (root) {
  "use strict";
  var XS = root.XS || (root.XS = {});
  var G = XS.gz;

  var JQ = root.XS_JIEQI || {};
  var JIE = ["小寒", "立春", "惊蛰", "清明", "立夏", "芒种", "小暑", "立秋", "白露", "寒露", "立冬", "大雪"];
  var JIE_ZHI = { 立春: "寅", 惊蛰: "卯", 清明: "辰", 立夏: "巳", 芒种: "午", 小暑: "未",
                  立秋: "申", 白露: "酉", 寒露: "戌", 立冬: "亥", 大雪: "子", 小寒: "丑" };
  var WUHU = { 甲: "丙", 己: "丙", 乙: "戊", 庚: "戊", 丙: "庚", 辛: "庚",
               丁: "壬", 壬: "壬", 戊: "甲", 癸: "甲" };

  function tms(y, m, d, h, mi, s) { return Date.UTC(y, m - 1, d, h || 0, mi || 0, s || 0); }
  function parts(ms) {
    var d = new Date(ms);
    return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(),
             h: d.getUTCHours(), mi: d.getUTCMinutes(), s: d.getUTCSeconds() };
  }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function fmt(ms) {
    var p = parts(ms);
    return p.y + "-" + pad(p.m) + "-" + pad(p.d) + " " + pad(p.h) + ":" + pad(p.mi);
  }

  /** 某年某节气时刻；超出 1900–2100 时取最近年份并等比平移。 */
  function term(year, name) {
    var row = JQ[year];
    if (row && row[name]) return row[name];
    var keys = Object.keys(JQ);
    var near = keys.reduce(function (a, b) {
      return Math.abs(+b - year) < Math.abs(+a - year) ? b : a;
    }, keys[0]);
    var base = JQ[near][name];
    return base + (year - (+near)) * 365.2422 * 86400000;
  }
  function termsOf(year, names) {
    return names.map(function (n) { return { name: n, t: term(year, n) }; });
  }

  function dayOfYear(y, m, d) {
    var a = Date.UTC(y, m - 1, d), b = Date.UTC(y, 0, 1);
    return Math.floor((a - b) / 86400000) + 1;
  }
  /** 均时差（分钟），Spencer 近似，与 Python 同一公式。 */
  function equationOfTime(doy) {
    var b = 2 * Math.PI * (doy - 81) / 364.0;
    return 9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b);
  }

  /** 真太阳时：经度时差 + 均时差，返回伪 UTC 毫秒。 */
  function trueSolar(ms, longitude, tz) {
    if (longitude == null) return ms;
    tz = tz == null ? 8 : tz;
    var p = parts(ms);
    var doy = dayOfYear(p.y, p.m, p.d);
    var minutes = (longitude - tz * 15) * 4 + equationOfTime(doy);
    return ms + minutes * 60000;
  }

  /** 儒略日（格里高利历，取当日 12:00）。 */
  function jdn(y, m, d) {
    var a = Math.floor((14 - m) / 12), yy = y + 4800 - a, mm = m + 12 * a - 3;
    return d + Math.floor((153 * mm + 2) / 5) + 365 * yy + Math.floor(yy / 4)
      - Math.floor(yy / 100) + Math.floor(yy / 400) - 32045;
  }
  /** 日柱序号：JDN+49 对 60 取模（已用 lunar_python 多点校验）。 */
  function dayGzIndex(y, m, d) { return ((jdn(y, m, d) + 49) % 60 + 60) % 60; }

  function yearPillar(ms) {
    var p = parts(ms);
    var lichun = term(p.y, "立春");
    var y = ms < lichun ? p.y - 1 : p.y;
    return { year: y, gz: G.yearGz(y) };
  }

  function monthPillar(ms, yearGan) {
    var p = parts(ms);
    var list = [];
    [p.y - 1, p.y, p.y + 1].forEach(function (y) {
      JIE.forEach(function (n) { list.push({ name: n, zhi: JIE_ZHI[n], t: term(y, n) }); });
    });
    list.sort(function (a, b) { return a.t - b.t; });
    var cur = list[0];
    for (var i = 0; i < list.length; i++) if (list[i].t <= ms) cur = list[i];
    var n = (G.ZHI.indexOf(cur.zhi) - 2 + 12) % 12 + 1;   // 寅=1
    var start = G.GAN.indexOf(WUHU[yearGan]);
    var gan = G.GAN[(start + n - 1) % 10];
    return { gz: gan + cur.zhi, jie: cur.name, jieT: cur.t };
  }

  function hourPillar(ms, dayGan) {
    var p = parts(ms);
    var zhiIdx = Math.floor((p.h + 1) / 2) % 12;
    var zi = (G.GAN.indexOf(dayGan) % 5) * 2;
    return G.GAN[(zi + zhiIdx) % 10] + G.ZHI[zhiIdx];
  }

  /** 排四柱。opts: {longitude, trueSolar, tz} */
  function buildPillars(y, m, d, h, mi, opts) {
    opts = opts || {};
    var raw = tms(y, m, d, h, mi || 0, 0);
    var ms = opts.trueSolar && opts.longitude != null ? trueSolar(raw, opts.longitude, opts.tz) : raw;
    var p = parts(ms);

    var yp = yearPillar(ms);
    var mp = monthPillar(ms, yp.gz[0]);
    // 日柱按当日（sect 2：晚子时不改日柱）；23 点后的子时，时干取「次日日干」
    var dIdx = dayGzIndex(p.y, p.m, p.d);
    var dayGz = G.gzFromIndex(dIdx);
    var hourGanFrom = p.h >= 23 ? G.gzFromIndex(dIdx + 1) : dayGz;
    var hp = hourPillar(ms, hourGanFrom[0]);

    var labels = ["年", "月", "日", "时"];
    var gzs = [yp.gz, mp.gz, dayGz, hp];
    var pillars = gzs.map(function (gz, i) {
      return {
        label: labels[i], gz: gz, gan: gz[0], zhi: gz[1],
        nayin: G.nayin(gz), hidden: G.CANGGAN[gz[1]],
        tenGod: G.tenGod(dayGz[0], gz[0])
      };
    });

    var pools = pillars.map(function (x) { return x.zhi; });
    var rels = [];
    for (var i = 0; i < 4; i++) rels = rels.concat(G.relations(pools[i], pools, labels));
    rels = uniq(rels);

    var wx = G.wuxingStats(pillars.map(function (x) { return x.gan; }), pools);
    var wxv = G.wuxingVisible(pillars.map(function (x) { return x.gan; }), pools);
    var wxb = G.wuxingBreakdown(pillars.map(function (x) { return x.gan; }), pools, labels);

    var core = {
      ms: ms, raw: raw, clock: fmt(raw), use: fmt(ms),
      trueSolar: !!(opts.trueSolar && opts.longitude != null),
      longitude: opts.longitude == null ? null : opts.longitude,
      pillars: pillars, bazi: gzs.join(" "),
      year: yp.year, monthJie: mp.jie, monthJieT: mp.jieT,
      xunkong: G.xunKong(dayGz), wuxing: wx, wuxingVisible: wxv, wxBreak: wxb, relations: rels,
      shensha: G.shensha(pillars)
    };
    core.dayun = dayun(core, opts.gender || "男");   // 大运随盘一起算好，下游直接取
    return core;
  }

  function uniq(arr) {
    var seen = {}, out = [];
    arr.forEach(function (v) { if (!seen[v]) { seen[v] = 1; out.push(v); } });
    return out.sort();
  }

  function prevNextJie(ms) {
    var p = parts(ms);
    var list = [];
    [p.y - 1, p.y, p.y + 1].forEach(function (y) {
      JIE.forEach(function (n) { list.push({ name: n, t: term(y, n) }); });
    });
    list.sort(function (a, b) { return a.t - b.t; });
    var prev = list[0], next = list[list.length - 1];
    for (var i = 0; i < list.length; i++) {
      if (list[i].t <= ms) prev = list[i];
      if (list[i].t > ms) { next = list[i]; break; }
    }
    return { prev: prev, next: next };
  }

  function addMonths(ms, months) {
    var p = parts(ms);
    var y = p.y + Math.floor((p.m - 1 + months) / 12);
    var m = ((p.m - 1 + months) % 12 + 12) % 12 + 1;
    var last = new Date(Date.UTC(y, m, 0)).getUTCDate();
    return tms(y, m, Math.min(p.d, last), p.h, p.mi, p.s);
  }
  function addDays(ms, days) { return ms + days * 86400000; }

  /** 大运：起运按「3 天 = 1 年，1 天 = 4 月，1 时辰 = 10 天」（lunar_python sect 1 同法）。 */
  function dayun(core, gender) {
    var yearGan = core.pillars[0].gan;
    var yang = G.GAN.indexOf(yearGan) % 2 === 0;
    var male = gender !== "女";
    var forward = (yang && male) || (!yang && !male);

    var jj = prevNextJie(core.ms);
    var start = forward ? core.ms : jj.prev.t;
    var end = forward ? jj.next.t : core.ms;
    var startP = parts(start), endP = parts(end);
    // 23:00 按 11（亥）计，与 lunar_python 的起运口径一致；否则 23 点的子时会多算一天
    var zhiIdx = function (p) { return p.h === 23 ? 11 : Math.floor((p.h + 1) / 2) % 12; };
    var hourDiff = zhiIdx(endP) - zhiIdx(startP);
    var dayDiff = Math.round((Date.UTC(endP.y, endP.m - 1, endP.d) - Date.UTC(startP.y, startP.m - 1, startP.d)) / 86400000);
    if (hourDiff < 0) { hourDiff += 12; dayDiff -= 1; }
    var monthDiff = Math.floor(hourDiff * 10 / 30);
    var months = dayDiff * 4 + monthDiff;
    var days = hourDiff * 10 - monthDiff * 30;
    var years = Math.floor(months / 12);
    months = months - years * 12;

    var startMs = addDays(addMonths(addMonths(core.raw, years * 12), months), days);
    var startP2 = parts(startMs);
    var birthYear = parts(core.raw).y;

    var list = [];
    list.push({ index: 0, ganzhi: "", start_year: birthYear, end_year: startP2.y - 1,
                start_age: 1, end_age: startP2.y - birthYear });
    var baseIdx = G.gzIndex(core.pillars[1].gz);
    for (var i = 1; i <= 9; i++) {
      var off = baseIdx + (forward ? i : -i);
      var gz = G.gzFromIndex(off);
      var sy = startP2.y + (i - 1) * 10;
      list.push({ index: i, ganzhi: gz, start_year: sy, end_year: sy + 9,
                  start_age: sy - birthYear + 1, end_age: sy - birthYear + 10 });
    }
    return { forward: forward, qiyun: { years: years, months: months, days: days,
             solar: fmt(startMs) }, list: list };
  }

  XS.cal = { buildPillars: buildPillars, dayun: dayun, term: term, trueSolar: trueSolar,
             equationOfTime: equationOfTime, fmt: fmt, parts: parts, tms: tms, JIE: JIE };
})(typeof window !== "undefined" ? window : globalThis);
