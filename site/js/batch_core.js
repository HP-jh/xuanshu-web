/* 批量单盘计算：主线程与 Worker 共用同一段逻辑，避免两条路径算出两种结果。
 * 依赖 core / calendar / bazi / bazi_plus 已先加载。
 */
(function (root) {
  "use strict";
  var XS = root.XS || (root.XS = {});

  function one(b) {
    var C = XS.cal, P = XS.baziPlus;
    var core = C.buildPillars(b.y, b.m, b.d, b.h, b.mi, {
      gender: b.gender || "男", longitude: b.lon, trueSolar: b.trueSolar !== false && b.lon != null
    });
    var w = P.wangshuai(core), gj = P.geju(core), th = P.tiaohou(core);
    return {
      id: b.id, ok: true, bazi: core.bazi, pct: w.pct, verdict: w.verdict,
      geju: gj.name, tiaohou: th.list.map(function (x) { return x.gan + x.status; }).join("·")
    };
  }

  function run(list) {
    var out = [];
    for (var i = 0; i < list.length; i++) {
      try { out.push(one(list[i])); }
      catch (err) { out.push({ id: list[i] && list[i].id, ok: false, error: String(err && err.message || err) }); }
    }
    return out;
  }

  XS.batchCore = { one: one, run: run };
})(typeof window !== "undefined" ? window : globalThis);
