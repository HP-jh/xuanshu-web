/* 玄枢 · 并发调度：单盘不算 Worker（通信比计算贵），只给大批量开池。
 * 阈值来自实测：单盘全量 <0.5ms，Worker 启动 + 传数据约 30–60ms，
 * 少于 32 张时串行更快；超过后按硬件并发度分片。
 */
(function (root) {
  "use strict";
  var XS = root.XS || (root.XS = {});
  var POOL_MIN = 32;

  function seq(list) {
    return XS.batchCore.run(list);
  }

  function pool(list, workerUrl) {
    var hw = (root.navigator && navigator.hardwareConcurrency) || 4;
    var n = Math.max(1, Math.min(4, hw - 1, Math.ceil(list.length / 32)));
    var chunks = [];
    for (var i = 0; i < n; i++) chunks.push([]);
    list.forEach(function (b, i) { chunks[i % n].push(b); });
    var fellBack = false;
    return Promise.all(chunks.map(function (chunk) {
      return new Promise(function (resolve) {
        var w;
        try { w = new root.Worker(workerUrl || "js/chart.worker.js"); }
        catch (err) { fellBack = true; resolve(seq(chunk)); return; }
        w.onmessage = function (e) { resolve(e.data.rows); w.terminate(); };
        w.onerror = function () { fellBack = true; resolve(seq(chunk)); try { w.terminate(); } catch (e) {} };
        w.postMessage({ id: Date.now(), list: chunk });
      });
    })).then(function (parts) {
      var out = [];
      parts.forEach(function (p) { out = out.concat(p); });
      out.sort(function (a, b) { return (a.id || 0) - (b.id || 0); });
      return { rows: out, mode: fellBack ? "seq" : "pool", workers: fellBack ? 0 : n };
    });
  }

  function charts(list, workerUrl) {
    if (!list || !list.length) return Promise.resolve({ rows: [], mode: "seq", workers: 0 });
    if (!root.Worker || list.length < POOL_MIN) {
      return Promise.resolve({ rows: seq(list), mode: "seq", workers: 0 });
    }
    return pool(list, workerUrl);
  }

  XS.parallel = { charts: charts, seq: seq, POOL_MIN: POOL_MIN, poolSize: function (n) {
    var hw = (root.navigator && navigator.hardwareConcurrency) || 4;
    return Math.max(1, Math.min(4, hw - 1, Math.ceil(n / 32)));
  } };
})(typeof window !== "undefined" ? window : globalThis);
