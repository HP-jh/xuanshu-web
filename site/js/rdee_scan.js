/* 玄枢 · RDEE 多线程稳健性扫描（高端设备尝鲜版）
 *
 * 对卷积核、门控、交叉混合权重和收敛阈值做微扰，把同一组三域输入跑 N 次。
 * 用 Blob Worker，确保 file:// 双击打开时也能多线程；Worker 不可用时自动降级为主线程。
 * 不联网、不上传，只把本地归一化后的证据图交给 Worker。
 */
(function (root) {
  "use strict";
  var XS = root.XS || (root.XS = {});
  var FN = ["Ni", "Ne", "Si", "Se", "Ti", "Te", "Fi", "Fe"];
  var CATS = ["比劫", "印", "食伤", "财", "官杀"];
  var COGK = ["gf", "gv", "wm", "speed"];
  var GOD_TO_FUNC = {
    "比劫": ["Fi", "Fe"], "印": ["Ni", "Si"], "食伤": ["Ne", "Se"],
    "财": ["Te", "Se"], "官杀": ["Te", "Ti"]
  };
  var COG_FROM_FN = { gf: ["Ti", "Ni", "Ne"], gv: ["Se", "Te"], wm: ["Si", "Ni"], speed: ["Se", "Te"] };
  var BASE_CONFIG = {
    kernels: [[0.25, 0.50, 0.25], [-0.35, 1.70, -0.35], [0.55, 0.10, 0.35], [0.12, 0.22, 0.40, 0.16, 0.10]],
    gateBase: 0.20, gateSpan: 0.80, maxIter: 24, converge: 0.004, mix: [0.70, 0.18, 0.12]
  };

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function sumMap(o, keys) { var s = 0; (keys || Object.keys(o)).forEach(function (k) { s += (+o[k] || 0); }); return s; }
  function normMap(o, keys) {
    var s = sumMap(o, keys), out = {};
    (keys || Object.keys(o)).forEach(function (k) { out[k] = s > 0 ? (+o[k] || 0) / s : 0; });
    return out;
  }
  function avg(a) { return a.length ? a.reduce(function (s, v) { return s + v; }, 0) / a.length : 0; }
  function quantile(a, p) {
    if (!a.length) return 0;
    var s = a.slice().sort(function (x, y) { return x - y; });
    var i = Math.max(0, Math.min(s.length - 1, Math.round((s.length - 1) * p)));
    return s[i];
  }

  function makeConfig(seed, base) {
    var b = base || BASE_CONFIG;
    var state = seed >>> 0;
    function rnd() {
      state += 0x6D2B79F5;
      var t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    function jitter(v, p) { return v * (1 + (rnd() * 2 - 1) * p); }
    var kernels = b.kernels.map(function (k) { return k.map(function (v) { return jitter(v, 0.12); }); });
    var mix = [jitter(b.mix[0], 0.08), jitter(b.mix[1], 0.20), jitter(b.mix[2], 0.20)];
    return {
      kernels: kernels,
      gateBase: clamp(b.gateBase + (rnd() * 2 - 1) * 0.030, 0.08, 0.40),
      gateSpan: clamp(b.gateSpan + (rnd() * 2 - 1) * 0.060, 0.55, 0.95),
      maxIter: Math.max(14, Math.min(32, Math.round(b.maxIter + (rnd() * 2 - 1) * 7))),
      converge: clamp(b.converge * (0.75 + rnd() * 0.5), 0.0015, 0.007),
      mix: mix
    };
  }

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

  function convGroup(v, known, rel, cfg) {
    var ks = (cfg && cfg.kernels) || BASE_CONFIG.kernels;
    var c0 = conv1d(v, ks[0]), c1 = conv1d(v, ks[1]), c2 = conv1d(v, ks[2]);
    var gateBase = cfg && cfg.gateBase != null ? cfg.gateBase : 0.20;
    var gateSpan = cfg && cfg.gateSpan != null ? cfg.gateSpan : 0.80;
    return v.map(function (x, i) {
      if (!known[i]) return x;
      var y = clamp(x + 0.42 * (c1[i] - x) + 0.22 * (c0[i] - x) + 0.08 * (c2[i] - x), 0, 1);
      var gate = gateBase + gateSpan * clamp(rel[i], 0, 1);
      return clamp(gate * y + (1 - gate) * x, 0, 1);
    });
  }

  function crossUpdate(fn, cog, bz, rel, known, cfg) {
    var convFn = convGroup(FN.map(function (f) { return fn[f]; }), FN.map(function (f) { return known["fn." + f]; }), FN.map(function (f) { return rel["fn." + f]; }), cfg);
    var convCog = convGroup(COGK.map(function (k) { return cog[k]; }), COGK.map(function (k) { return known["cog." + k]; }), COGK.map(function (k) { return rel["cog." + k]; }), cfg);
    var convBz = convGroup(CATS.map(function (c) { return bz[c]; }), CATS.map(function (c) { return known["bz." + c]; }), CATS.map(function (c) { return rel["bz." + c]; }), cfg);
    var mix = (cfg && cfg.mix) || [0.70, 0.18, 0.12];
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
    return { fn: normMap(nfn, FN), cog: ncog, bz: normMap(nbz, CATS) };
  }

  function runCore(x, cfg) {
    var fn = x.fn, cog = x.cog, bz = x.bz;
    var maxIter = cfg && cfg.maxIter != null ? cfg.maxIter : 24;
    var threshold = cfg && cfg.converge != null ? cfg.converge : 0.004;
    var iter, delta = 1, converged = false, rounds = 0;
    for (iter = 0; iter < maxIter; iter++) {
      var next = crossUpdate(fn, cog, bz, x.rel, x.known, cfg);
      var d = 0;
      FN.forEach(function (f) { d = Math.max(d, Math.abs(next.fn[f] - fn[f])); });
      COGK.forEach(function (k) { d = Math.max(d, Math.abs(next.cog[k] - cog[k])); });
      CATS.forEach(function (c) { d = Math.max(d, Math.abs(next.bz[c] - bz[c])); });
      fn = next.fn; cog = next.cog; bz = next.bz;
      delta = d; rounds = iter + 1;
      if (iter >= 2 && d < threshold) { converged = true; break; }
    }
    return { fn: fn, cog: cog, bz: bz, iterations: rounds, delta: delta, converged: converged };
  }

  /* 独立 Worker 源码：不 import 任何外部文件，file:// 双击也能用。 */
  var WORKER_SRC = `
(function(){
  "use strict";
  var FN=["Ni","Ne","Si","Se","Ti","Te","Fi","Fe"];
  var CATS=["比劫","印","食伤","财","官杀"];
  var COGK=["gf","gv","wm","speed"];
  var GOD_TO_FUNC={"比劫":["Fi","Fe"],"印":["Ni","Si"],"食伤":["Ne","Se"],"财":["Te","Se"],"官杀":["Te","Ti"]};
  var COG_FROM_FN={gf:["Ti","Ni","Ne"],gv:["Se","Te"],wm:["Si","Ni"],speed:["Se","Te"]};
  var BASE={kernels:[[0.25,0.50,0.25],[-0.35,1.70,-0.35],[0.55,0.10,0.35],[0.12,0.22,0.40,0.16,0.10]],gateBase:0.20,gateSpan:0.80,maxIter:24,converge:0.004,mix:[0.70,0.18,0.12]};
  function clamp(v,lo,hi){return Math.max(lo,Math.min(hi,v));}
  function sumMap(o,keys){var s=0;(keys||Object.keys(o)).forEach(function(k){s+=(+o[k]||0);});return s;}
  function normMap(o,keys){var s=sumMap(o,keys),out={};(keys||Object.keys(o)).forEach(function(k){out[k]=s>0?(+o[k]||0)/s:0;});return out;}
  function avg(a){return a.length?a.reduce(function(s,v){return s+v;},0)/a.length:0;}
  function makeConfig(seed,base){
    var b=base||BASE,state=seed>>>0;
    function rnd(){state+=0x6D2B79F5;var t=state;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296;}
    function jitter(v,p){return v*(1+(rnd()*2-1)*p);}
    var kernels=b.kernels.map(function(k){return k.map(function(v){return jitter(v,0.12);});});
    var mix=[jitter(b.mix[0],0.08),jitter(b.mix[1],0.20),jitter(b.mix[2],0.20)];
    return {kernels:kernels,gateBase:clamp(b.gateBase+(rnd()*2-1)*0.030,0.08,0.40),gateSpan:clamp(b.gateSpan+(rnd()*2-1)*0.060,0.55,0.95),maxIter:Math.max(14,Math.min(32,Math.round(b.maxIter+(rnd()*2-1)*7))),converge:clamp(b.converge*(0.75+rnd()*0.5),0.0015,0.007),mix:mix};
  }
  function conv1d(v,k){var n=v.length,out=[],half=Math.floor(k.length/2);var ks=k.reduce(function(s,x){return s+Math.abs(x);},0)||1;for(var i=0;i<n;i++){var s=0;for(var j=0;j<k.length;j++){var idx=i+j-half;if(idx<0)idx=-idx;if(idx>=n)idx=2*n-idx-2;s+=k[j]*v[clamp(idx,0,n-1)];}out.push(s/ks);}return out;}
  function convGroup(v,known,rel,cfg){var ks=(cfg&&cfg.kernels)||BASE.kernels;var c0=conv1d(v,ks[0]),c1=conv1d(v,ks[1]),c2=conv1d(v,ks[2]);var gateBase=cfg&&cfg.gateBase!=null?cfg.gateBase:0.20;var gateSpan=cfg&&cfg.gateSpan!=null?cfg.gateSpan:0.80;return v.map(function(x,i){if(!known[i])return x;var y=clamp(x+0.42*(c1[i]-x)+0.22*(c0[i]-x)+0.08*(c2[i]-x),0,1);var gate=gateBase+gateSpan*clamp(rel[i],0,1);return clamp(gate*y+(1-gate)*x,0,1);});}
  function crossUpdate(fn,cog,bz,rel,known,cfg){var convFn=convGroup(FN.map(function(f){return fn[f];}),FN.map(function(f){return known["fn."+f];}),FN.map(function(f){return rel["fn."+f];}),cfg);var convCog=convGroup(COGK.map(function(k){return cog[k];}),COGK.map(function(k){return known["cog."+k];}),COGK.map(function(k){return rel["cog."+k];}),cfg);var convBz=convGroup(CATS.map(function(c){return bz[c];}),CATS.map(function(c){return known["bz."+c];}),CATS.map(function(c){return rel["bz."+c];}),cfg);var mix=(cfg&&cfg.mix)||[0.70,0.18,0.12];var mixSum=mix[0]+mix[1]+mix[2]||1;var wOld=mix[0]/mixSum,wConv=mix[1]/mixSum,wCross=mix[2]/mixSum;var bzToFn={},cogFromFn={},bzFromFn={};FN.forEach(function(f){var cats=CATS.filter(function(c){return GOD_TO_FUNC[c]&&GOD_TO_FUNC[c].indexOf(f)>=0;});bzToFn[f]=cats.length?avg(cats.map(function(c){return bz[c];})):0;});COGK.forEach(function(k){var fs=COG_FROM_FN[k]||[];cogFromFn[k]=fs.length?avg(fs.map(function(f){return fn[f];})):0;});CATS.forEach(function(c){var fs=GOD_TO_FUNC[c]||[];bzFromFn[c]=fs.length?avg(fs.map(function(f){return fn[f];})):0;});var nfn={},ncog={},nbz={};FN.forEach(function(f,i){var old=fn[f];nfn[f]=wOld*old+wConv*convFn[i]+wCross*bzToFn[f];if(!known["fn."+f])nfn[f]=old;});COGK.forEach(function(k,i){var old=cog[k];ncog[k]=wOld*old+wConv*convCog[i]+wCross*cogFromFn[k];if(!known["cog."+k])ncog[k]=old;});CATS.forEach(function(c,i){var old=bz[c];nbz[c]=wOld*old+wConv*convBz[i]+wCross*bzFromFn[c];if(!known["bz."+c])nbz[c]=old;});return {fn:normMap(nfn,FN),cog:ncog,bz:normMap(nbz,CATS)};}
  function runCore(x,cfg){var fn=x.fn,cog=x.cog,bz=x.bz;var maxIter=cfg&&cfg.maxIter!=null?cfg.maxIter:24;var threshold=cfg&&cfg.converge!=null?cfg.converge:0.004;var iter,delta=1,converged=false,rounds=0;for(iter=0;iter<maxIter;iter++){var next=crossUpdate(fn,cog,bz,x.rel,x.known,cfg);var d=0;FN.forEach(function(f){d=Math.max(d,Math.abs(next.fn[f]-fn[f]));});COGK.forEach(function(k){d=Math.max(d,Math.abs(next.cog[k]-cog[k]));});CATS.forEach(function(c){d=Math.max(d,Math.abs(next.bz[c]-bz[c]));});fn=next.fn;cog=next.cog;bz=next.bz;delta=d;rounds=iter+1;if(iter>=2&&d<threshold){converged=true;break;}}return {fn:fn,cog:cog,bz:bz,iterations:rounds,delta:delta,converged:converged};}
  self.onmessage=function(e){var d=e.data;if(!d||d.type!=="run")return;try{var results=[];for(var i=d.start;i<d.start+d.count;i++){var cfg=makeConfig(d.seed+i,d.baseConfig);results.push(runCore(d.x,cfg));if((i-d.start+1)%32===0||i===d.start+d.count-1){self.postMessage({type:"progress",done:i-d.start+1,total:d.count});}}self.postMessage({type:"done",results:results});}catch(err){self.postMessage({type:"error",message:String(err&&err.message||err)});}};
})();
`;

  function makeWorkerUrl() {
    return URL.createObjectURL(new Blob([WORKER_SRC], { type: "text/javascript" }));
  }

  function relMeanOf(x) {
    var vals = [];
    FN.forEach(function (f) { if (x.known["fn." + f]) vals.push(x.rel["fn." + f]); });
    COGK.forEach(function (k) { if (x.known["cog." + k]) vals.push(x.rel["cog." + k]); });
    CATS.forEach(function (c) { if (x.known["bz." + c]) vals.push(x.rel["bz." + c]); });
    return vals.length ? avg(vals) : 0;
  }

  function aggregate(results, x, meta) {
    var count = x.coverage.jung + x.coverage.bazi + x.coverage.cog;
    var relMean = relMeanOf(x);
    var hyp = {}, confs = [], iters = [], conv = 0, deltas = [], fnTops = {}, cogTops = {}, bzTops = {};
    results.forEach(function (res) {
      var rank = XS.rdee.rankProfile(res.fn, res.cog, res.bz, x.coverage);
      var top = rank.ranked[0];
      if (!hyp[top.id]) hyp[top.id] = { id: top.id, name: top.name, count: 0, scoreSum: 0 };
      hyp[top.id].count++; hyp[top.id].scoreSum += top.score;
      var c = XS.rdee.confidenceFor(count, relMean, res.delta, x.quality);
      confs.push(c); iters.push(res.iterations); if (res.converged) conv++;
      deltas.push(res.delta);
      var ft = FN.slice().sort(function (a, b) { return res.fn[b] - res.fn[a]; })[0]; fnTops[ft] = (fnTops[ft] || 0) + 1;
      var ct = COGK.slice().sort(function (a, b) { return res.cog[b] - res.cog[a]; })[0]; cogTops[ct] = (cogTops[ct] || 0) + 1;
      var bt = CATS.slice().sort(function (a, b) { return res.bz[b] - res.bz[a]; })[0]; bzTops[bt] = (bzTops[bt] || 0) + 1;
    });
    var topDistribution = Object.keys(hyp).map(function (id) {
      var h = hyp[id];
      return { id: id, name: h.name, count: h.count, freq: h.count / results.length, meanScore: h.scoreSum / h.count };
    }).sort(function (a, b) { return b.freq - a.freq; });
    var topStability = topDistribution.length ? topDistribution[0].freq : 0;
    var stable = topStability >= 0.60 && topDistribution[0].freq - (topDistribution[1] ? topDistribution[1].freq : 0) >= 0.08;
    var verdict = stable
      ? "结论稳定：多数微扰下仍是「" + topDistribution[0].name + "」"
      : "结论摇摆：微扰会改写第一解释，别把它当定论";
    function mode(obj) { return Object.keys(obj).sort(function (a, b) { return obj[b] - obj[a]; })[0] || "—"; }
    return {
      version: "rdee-scan-0.9.3-he",
      runs: results.length,
      workers: meta.workers,
      elapsedMs: meta.elapsedMs,
      fallback: !!meta.fallback,
      fallbackReason: meta.fallbackReason || null,
      topDistribution: topDistribution.slice(0, 4),
      topStability: Math.round(topStability * 1000) / 10,
      verdict: verdict,
      confidence: {
        p10: Math.round(quantile(confs, 0.10) * 1000) / 1000,
        p50: Math.round(quantile(confs, 0.50) * 1000) / 1000,
        p90: Math.round(quantile(confs, 0.90) * 1000) / 1000,
        mean: Math.round(avg(confs) * 1000) / 1000
      },
      iterations: {
        p50: quantile(iters, 0.50),
        min: Math.min.apply(null, iters),
        max: Math.max.apply(null, iters),
        convergenceRate: Math.round(conv / results.length * 1000) / 10
      },
      deltaP50: Math.round(quantile(deltas, 0.5) * 10000) / 10000,
      peaks: {
        fn: mode(fnTops), fnFreq: Math.round((fnTops[mode(fnTops)] || 0) / results.length * 1000) / 10,
        cog: mode(cogTops), cogFreq: Math.round((cogTops[mode(cogTops)] || 0) / results.length * 1000) / 10,
        bz: mode(bzTops), bzFreq: Math.round((bzTops[mode(bzTops)] || 0) / results.length * 1000) / 10
      },
      baseCount: count,
      note: "扫描只微扰本文件里的卷积核、门控、交叉混合权重与收敛阈值；没有随机生成人格或命盘数据。"
    };
  }

  function runSequential(x, total, base, seed, meta) {
    var results = [];
    for (var i = 0; i < total; i++) {
      var cfg = makeConfig(seed + i, base);
      var res = XS.rdee.runCore(x, cfg);
      results.push(res);
      if (meta && meta.onProgress) meta.onProgress(i + 1, total);
    }
    return results;
  }

  function syncFromX(x, opts) {
    var total = opts && opts.runs || (XS.device && XS.device.recommendedRuns) || 64;
    var started = Date.now();
    var results = runSequential(x, total, (opts && opts.baseConfig) || BASE_CONFIG, (opts && opts.seed) || 93031, opts);
    return aggregate(results, x, { workers: 1, elapsedMs: Date.now() - started, fallback: true, fallbackReason: "sync" });
  }

  function sync(input, opts) {
    var x = XS.rdee.extract(input || {});
    x.jung = input && input.jung;
    return syncFromX(x, opts || {});
  }

  function run(input, opts) {
    opts = opts || {};
    var x = XS.rdee.extract(input || {});
    x.jung = input && input.jung;
    var total = Math.max(8, Math.min(4096, Math.round(opts.runs || (XS.device && XS.device.recommendedRuns) || 256)));
    var workerCount = Math.max(1, Math.min(total, Math.round(opts.workers || (XS.device && XS.device.recommendedWorkers) || 4)));
    var seed = opts.seed || 93031;
    if (!XS.device || !XS.device.canThread || opts.forceSync) {
      return Promise.resolve(syncFromX(x, { runs: total, baseConfig: opts.baseConfig, seed: seed, onProgress: opts.onProgress }));
    }
    var started = Date.now(), done = 0, results = [], workers = [], settled = false;
    var urls = [];
    return new Promise(function (resolve) {
      function finish(meta) {
        if (settled) return;
        settled = true;
        workers.forEach(function (w) { try { w.terminate(); } catch (e) {} });
        urls.forEach(function (u) { try { URL.revokeObjectURL(u); } catch (e) {} });
        resolve(aggregate(results, x, meta));
      }
      function fallback(reason) {
        if (settled) return;
        workers.forEach(function (w) { try { w.terminate(); } catch (e) {} });
        urls.forEach(function (u) { try { URL.revokeObjectURL(u); } catch (e) {} });
        var seq = syncFromX(x, { runs: total, baseConfig: opts.baseConfig, seed: seed, onProgress: opts.onProgress });
        seq.workers = 1; seq.fallback = true; seq.fallbackReason = reason;
        settled = true; resolve(seq);
      }
      try {
        var n = Math.min(workerCount, total);
        var base = Math.floor(total / n), rem = total % n, start = 0;
        for (var i = 0; i < n; i++) {
          var count = base + (i < rem ? 1 : 0);
          var url = makeWorkerUrl(); urls.push(url);
          var w = new Worker(url);
          workers.push(w);
          w.onmessage = (function (w) {
            return function (e) {
              var d = e.data || {};
              if (d.type === "progress") {
                done += d.done || 0;
                if (opts.onProgress) opts.onProgress(Math.min(total, done), total);
              } else if (d.type === "done") {
                results = results.concat(d.results || []);
                if (results.length >= total) finish({ workers: workers.length, elapsedMs: Date.now() - started, fallback: false });
              } else if (d.type === "error") {
                fallback(d.message || "worker error");
              }
            };
          })(w);
          w.onerror = function (e) { fallback(e && e.message ? e.message : "worker unavailable"); };
          w.postMessage({ type: "run", x: x, baseConfig: opts.baseConfig || BASE_CONFIG, seed: seed, start: start, count: count });
          start += count;
        }
      } catch (e) { fallback(String(e && e.message || e)); }
    });
  }

  XS.scan = { run: run, sync: sync, makeConfig: makeConfig, BASE_CONFIG: BASE_CONFIG, WORKER_SRC: WORKER_SRC };
})(typeof window !== "undefined" ? window : globalThis);
