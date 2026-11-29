/* 玄枢 · 批量排盘 Worker：一次吃多张盘，避开主线程排队。
 * 只做纯计算，不碰 DOM；算法与主线程共用 batch_core.js。
 */
importScripts("../data/jieqi.js", "../js/core.js", "../js/calendar.js", "../js/bazi.js", "../js/bazi_plus.js", "../js/batch_core.js");

self.onmessage = function (e) {
  var d = e.data || {};
  self.postMessage({ id: d.id, rows: XS.batchCore.run(d.list || []) });
};
