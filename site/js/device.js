/* 玄枢 · 本机设备适配（高端设备尝鲜版 · 多维深扫）
 * 只读 navigator 的公开能力，不收集指纹、不上传。
 * high: 12+ 逻辑线程 / 8GB+ 内存，普通扫描 12 Worker / 8192 次，深度扫描 16 Worker / 65536 次。
 */
(function (root) {
  "use strict";
  var XS = root.XS || (root.XS = {});
  var nav = root.navigator || {};
  var ua = nav.userAgent || "";
  var cores = Math.max(1, +nav.hardwareConcurrency || 4);
  var mem = +nav.deviceMemory || 4;
  var platform = (nav.userAgentData && nav.userAgentData.platform) || (/Windows/i.test(ua) ? "Windows" : /Mac/i.test(ua) ? "macOS" : /Android/i.test(ua) ? "Android" : /Linux/i.test(ua) ? "Linux" : "unknown");
  var tier = cores >= 12 && mem >= 8 ? "high" : cores >= 8 ? "balanced" : "lite";
  var workers = tier === "high" ? Math.min(12, Math.max(4, cores - 4)) : tier === "balanced" ? Math.min(8, Math.max(2, cores - 2)) : 2;
  var deepWorkers = tier === "high" ? Math.min(16, Math.max(4, cores)) : tier === "balanced" ? Math.min(8, Math.max(2, cores - 2)) : 2;
  var runs = tier === "high" ? 8192 : tier === "balanced" ? 2048 : 256;
  var deepRuns = tier === "high" ? 65536 : tier === "balanced" ? 16384 : 4096;
  var tierLabel = tier === "high" ? "高端设备可用" : tier === "balanced" ? "均衡模式" : "兼容模式";
  var memoryLabel = mem >= 8 ? "≥8GB" : "约 " + mem + "GB";

  XS.device = {
    platform: platform,
    cores: cores,
    threads: cores,
    memoryGB: mem,
    memoryLabel: memoryLabel,
    tier: tier,
    tierLabel: tierLabel,
    recommendedWorkers: workers,
    recommendedRuns: runs,
    deepWorkers: deepWorkers,
    deepRuns: deepRuns,
    canThread: typeof root.Worker !== "undefined" && typeof root.Blob !== "undefined" && typeof root.URL !== "undefined",
    note: tier === "high"
      ? "检测到 " + cores + " 逻辑线程 / " + memoryLabel + " 内存：普通档 " + workers + " 个 Worker / " + runs + " 次，深度档 " + deepWorkers + " 个 Worker / " + deepRuns + " 次。"
      : "当前设备按 " + tierLabel + " 运行：普通档 " + workers + " 个 Worker / " + runs + " 次，深度档 " + deepWorkers + " 个 Worker / " + deepRuns + " 次。"
  };
})(typeof window !== "undefined" ? window : globalThis);
