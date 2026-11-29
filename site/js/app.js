/* 玄枢 · 静态站交互层
 * 无网络请求：所有计算在本地完成，输入只进 localStorage。
 */
(function () {
  "use strict";
  var XS = window.XS, J = XS.jung8, B = XS.bazi, C = XS.cal, P = XS.baziPlus;

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function esc(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;")
      .replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function num(v, d) { var n = Number(v); return isFinite(n) ? n.toFixed(d == null ? 0 : d) : "—"; }
  var toastTimer = null;
  function toast(msg) {
    var t = $("#toast");
    if (!t) { t = document.createElement("div"); t.id = "toast"; t.className = "toast"; document.body.appendChild(t); }
    t.textContent = msg;
    t.className = "toast show";
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.className = "toast"; }, 2600);
  }

  var LS = {
    get: function (k, d) {
      try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; }
    },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
    del: function (k) { try { localStorage.removeItem(k); } catch (e) {} }
  };
  var synthInput = null;

  var CITIES = {
    金华: 119.65, 杭州: 120.15, 上海: 121.47, 北京: 116.40, 广州: 113.26, 成都: 104.07,
    深圳: 114.06, 南京: 118.78, 武汉: 114.30, 西安: 108.94, 重庆: 106.55, 昆明: 102.83,
    乌鲁木齐: 87.62, 哈尔滨: 126.53, 香港: 114.17, 台北: 121.52, 宁波: 121.55, 温州: 120.70,
    绍兴: 120.58, 嘉兴: 120.75, 台州: 121.42, 义乌: 120.07, 苏州: 120.62, 无锡: 120.30,
    常州: 119.97, 南通: 120.86, 徐州: 117.18, 合肥: 117.28, 济南: 117.00, 青岛: 120.38,
    郑州: 113.65, 长沙: 112.98, 南昌: 115.89, 福州: 119.30, 厦门: 118.09, 石家庄: 114.51,
    太原: 112.55, 沈阳: 123.43, 长春: 125.32, 呼和浩特: 111.75, 兰州: 103.83, 西宁: 101.78,
    银川: 106.23, 贵阳: 106.63, 南宁: 108.37, 海口: 110.35, 拉萨: 91.11, 天津: 117.20, 澳门: 113.55
  };

  /* ---------------------------------------------------------------- 导航 */
  function showView(v) {
    $$(".view").forEach(function (s) { s.classList.toggle("on", s.id === "view-" + v); });
    $$("#tabs button, #bottomNav button").forEach(function (b) { b.classList.toggle("on", b.dataset.view === v); });
    if (location.hash !== "#" + v) history.replaceState(null, "", "#" + v);
    window.scrollTo({ top: 0, behavior: "instant" in window ? "instant" : "auto" });
    if (v === "chart") { ensureChartForm(); renderChartIfAny(); }
    if (v === "jung") refreshJungPrior();
    if (v === "synth") renderSynth();
    if (v === "cog" && XS.cogApp) XS.cogApp.mount();
  }
  /** 已有结果时切回人格：若刚排过盘，把「盘面先验 vs 自评」补上。 */
  function refreshJungPrior() {
    var r = LS.get("xs_jung_result", null);
    if (!r || !r.res || !LS.get("xs_birth", null)) return;
    var prior = $(".prior");
    if (prior && prior.textContent.indexOf("盘面先验 vs") >= 0) return;
    renderJung(r.res);
    $("#jungIntro").hidden = true;
    $("#jungResult").hidden = false;
  }
  $$("#tabs button, #bottomNav button").forEach(function (b) {
    b.addEventListener("click", function () { showView(b.dataset.view); });
  });

  /* ================================================================ 人格 */
  var quiz = { i: 0, answers: {}, started: false };
  var lastJung = null;

  function savedAnswers() { return LS.get("xs_answers", null); }

  function refreshResume() {
    var a = savedAnswers();
    var hint = $("#jungResumeHint");
    if (!hint) return;
    if (a && Object.keys(a).length) {
      var n = Object.keys(a).length;
      hint.innerHTML = "上次已答 <b style='color:var(--gold2)'>" + n + "</b> 题，点开始测评可继续（也可重测）。";
      $("#jungStart").textContent = n >= J.ALL_ITEMS.length ? "查看上次结果" : "继续测评（第 " + (n + 1) + " 题）";
    } else {
      hint.textContent = "";
    }
  }

  function startQuiz(fresh) {
    if (fresh) { quiz.answers = {}; quiz.i = 0; LS.del("xs_answers"); LS.del("xs_jung_result"); }
    else {
      quiz.answers = savedAnswers() || {};
      var done = Object.keys(quiz.answers).length;
      quiz.i = Math.min(J.ALL_ITEMS.length - 1, done);
    }
    if (Object.keys(quiz.answers).length >= J.ALL_ITEMS.length) { finish(); return; }
    quiz.started = true;
    $("#jungIntro").hidden = true;
    $("#jungResult").hidden = true;
    $("#jungQuiz").hidden = false;
    renderQuestion();
  }

  function renderQuestion() {
    var it = J.ALL_ITEMS[quiz.i];
    $("#qCount").textContent = "第 " + (quiz.i + 1) + " / " + J.ALL_ITEMS.length + " 题";
    $("#qBar").style.width = ((quiz.i) / J.ALL_ITEMS.length * 100).toFixed(1) + "%";
    $("#qText").textContent = it[2];
    var picked = quiz.answers[it[0]];
    $$("#scale button").forEach(function (b) {
      b.classList.toggle("picked", picked != null && +b.dataset.v === picked);
    });
    $("#qPrev").disabled = quiz.i === 0;
  }

  function pick(v) {
    var it = J.ALL_ITEMS[quiz.i];
    quiz.answers[it[0]] = v;
    LS.set("xs_answers", quiz.answers);
    var btn = $('#scale button[data-v="' + v + '"]');
    if (btn) btn.classList.add("picked");
    setTimeout(function () {
      if (quiz.i < J.ALL_ITEMS.length - 1) { quiz.i++; renderQuestion(); }
      else finish();
    }, 160);
  }

  $$("#scale button").forEach(function (b) {
    b.addEventListener("click", function () { pick(+b.dataset.v); });
  });
  $("#qPrev").addEventListener("click", function () {
    if (quiz.i > 0) { quiz.i--; renderQuestion(); }
  });
  $("#qSkip").addEventListener("click", function () {
    var it = J.ALL_ITEMS[quiz.i];
    delete quiz.answers[it[0]];
    LS.set("xs_answers", quiz.answers);
    if (quiz.i < J.ALL_ITEMS.length - 1) { quiz.i++; renderQuestion(); } else finish();
  });
  $("#qQuit").addEventListener("click", function () {
    $("#jungQuiz").hidden = true;
    $("#jungIntro").hidden = false;
    refreshResume();
  });
  $("#jungStart").addEventListener("click", function () {
    var a = savedAnswers() || {};
    var complete = Object.keys(a).length >= J.ALL_ITEMS.length;
    if (complete) { quiz.answers = a; finish(); }
    else startQuiz(false);
  });
  $("#jungAgain").addEventListener("click", function () { startQuiz(true); });
  $("#jungToChart").addEventListener("click", function () { showView("chart"); });
  $("#jungCopy").addEventListener("click", function () {
    if (lastJung) copyJung(lastJung); else toast("先完成测评再复制");
  });

  function finish() {
    $("#qBar").style.width = "100%";
    quiz.started = false;
    var a = quiz.answers;
    LS.set("xs_answers", a);
    var seed = J.sha256(JSON.stringify(J.ALL_ITEMS.map(function (it) { return a[it[0]] || 3; })).slice(0, 32));
    var res = J.analyze(a, seed);
    LS.set("xs_jung_result", { at: Date.now(), res: res, answers: a });
    renderJung(res);
    $("#jungQuiz").hidden = true;
    $("#jungIntro").hidden = true;
    $("#jungResult").hidden = false;
    window.scrollTo({ top: 0 });
  }

  function radarSVG(res) {
    var cx = 150, cy = 132, R = 96, n = 8;
    var pts = J.FUNCS.map(function (f, i) {
      var a = -Math.PI / 2 + i * 2 * Math.PI / n;
      var v = Math.max(0, Math.min(1, (res.scores[f] - 1) / 4));
      var r = 24 + v * R;
      return { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r, lx: cx + Math.cos(a) * (R + 24), ly: cy + Math.sin(a) * (R + 24), f: f };
    });
    var poly = pts.map(function (p) { return p.x.toFixed(1) + "," + p.y.toFixed(1); }).join(" ");
    var grid = [0.33, 0.66, 1].map(function (k) {
      var ring = J.FUNCS.map(function (f, i) {
        var a = -Math.PI / 2 + i * 2 * Math.PI / n;
        return (cx + Math.cos(a) * (24 + R * k)).toFixed(1) + "," + (cy + Math.sin(a) * (24 + R * k)).toFixed(1);
      }).join(" ");
      return '<polygon points="' + ring + '" fill="none" stroke="rgba(255,255,255,.07)" />';
    }).join("");
    var labels = pts.map(function (p) {
      var anchor = p.lx < cx - 8 ? "end" : (p.lx > cx + 8 ? "start" : "middle");
      return '<text x="' + p.lx.toFixed(1) + '" y="' + (p.ly + 4).toFixed(1) + '" text-anchor="' + anchor +
        '" font-size="11" fill="#8e8272">' + p.f + "</text>";
    }).join("");
    return '<svg viewBox="0 0 300 264" role="img" aria-label="八维雷达图">' + grid +
      '<polygon points="' + poly + '" fill="rgba(201,162,39,.18)" stroke="#c9a227" stroke-width="1.6" />' +
      labels + "</svg>";
  }

  function renderJung(res) {
    var domName = J.FUNC_NAME[res.dominant], auxName = J.FUNC_NAME[res.auxiliary], blindName = J.FUNC_NAME[res.blind];
    var hero = '<div class="hero">'
      + '<div class="lbl">你的主轴</div>'
      + '<div class="big">' + res.dominant + "<small>" + esc(domName) + "</small></div>"
      + '<div class="sub">辅助 <b style="color:var(--gold2)">' + res.auxiliary + " · " + esc(auxName) + "</b>　盲点 <b style='color:var(--cinnabar)'>"
        + res.blind + " · " + esc(blindName) + "</b></div>"
      + '<div class="tagline">'
      + '<span class="pill">组合 <b>' + esc(res.comboStyle) + "</b></span>"
      + '<span class="pill">分化度 <b>' + num(res.differentiation, 2) + "</b> · " + esc(res.dLevel) + "</span>"
      + '<span class="pill jade">参照 <b>' + esc(res.typeGuess) + "</b></span>"
      + "</div></div>";

    var bars = '<div class="panel"><h3>八维分数（1–5）</h3><div class="bars">' + J.FUNCS.map(function (f, i) {
      var v = res.scores[f];
      var c = res.confidence && res.confidence[f];
      var low = c && c.low;
      var rng = "";
      if (low) {
        var lo = Math.max(1, v - c.ci), hi = Math.min(5, v + c.ci);
        rng = '<i class="rng" style="left:' + (lo / 5 * 100).toFixed(1) + '%;width:' + ((hi - lo) / 5 * 100).toFixed(1) + '%"></i>';
      }
      return '<div class="bar"><span class="fn">' + f + (low ? '<em class="lowc" title="该维度 3 题分歧较大">?</em>' : "") + "</span>"
        + '<div class="track"><i class="fill' + (res.order.indexOf(f) < 4 ? "" : " dim") + '" style="width:' + (v / 5 * 100).toFixed(1) + '%"></i>' + rng + '</div>'
        + '<span class="val">' + num(v, 1) + "</span></div>";
    }).join("") + "</div>"
      + '<p class="tiny" style="margin-top:10px">排序按「去个人风格偏差」后的相对分；? 表示该维 3 题分歧大，轨道底部的白线是可能的落点区间（按 1–5 截断），先当倾向看。</p></div>';

    var radar = '<div class="panel"><h3>形状</h3><div class="radar">' + radarSVG(res) + "</div></div>";

    var narr = '<div class="panel"><h3>读法</h3><div class="narr">' + res.narrative.map(function (t, i) {
      return '<div class="nc"><p><em>' + ("0" + (i + 1)).slice(-2) + "</em>" + esc(t) + "</p></div>";
    }).join("") + "</div></div>";

    var typeSide = '<div class="panel"><h3>对照，不是结论</h3>'
      + '<div class="kv">'
      + '<div class="row"><span>实际排序（前四）</span><b>' + res.order.slice(0, 4).join(" / ") + "</b></div>"
      + '<div class="row"><span>' + esc(res.typeGuess) + " 标准栈</span><b>" + (J.TYPE_STACKS[res.typeGuess] || []).join(" / ") + "</b></div>"
      + '<div class="row"><span>答案一致性</span><b>' + num(res.consistency * 100, 0) + "%</b></div>"
      + '<div class="row"><span>第三功能 / 盲点</span><b>' + res.tertiary + " / " + res.blind + "</b></div>"
      + "</div>"
      + (res.typeMatch ? '<div class="matches">' + res.typeMatch.map(function (m, i) {
        return '<div class="mrow' + (i === 0 ? " top" : "") + '"><span>' + m.type + "</span>"
          + '<div class="track"><i style="width:' + (m.sim * 100).toFixed(0) + '%"></i></div>'
          + "<b>" + num(m.sim * 100, 0) + "%</b></div>";
      }).join("") + '<p class="tiny" style="margin:8px 0 0">功能栈余弦相似度，取前三；百分比是形状接近程度，不是「命中率」。</p></div>' : "")
      + "</div>";

    var prior = renderCross(res);
    $("#jungBody").innerHTML = hero + radar + renderType64(res) + prior + bars + narr + typeSide;
    lastJung = res;
  }

  /** 64 型（2.0）：六字母代码 + 外显气质 × 互动模式 + 16 功能前六。 */
  function renderType64(res) {
    var t = res.type64;
    if (!t) return "";
    var six = (res.sixteen || []).slice(0, 6);
    return '<div class="panel t64"><h3>64 型定位（2.0 框架）</h3>'
      + '<div class="t64code"><b>' + esc(t.code) + '</b><span>' + esc(t.name) + "</span></div>"
      + '<div class="kv">'
      + '<div class="row"><span>外显气质</span><b>' + esc(t.family) + " · " + esc(t.familyName) + "</b></div>"
      + '<div class="row"><span>互动模式</span><b>' + esc(t.mode) + " · " + esc(t.modeName) + "</b></div>"
      + '<div class="row"><span>O/B · A/H 强度</span><b>' + (res.obha.obDiff > 0 ? "+" : "") + num(res.obha.obDiff, 1)
      + " / " + (res.obha.haDiff > 0 ? "+" : "") + num(res.obha.haDiff, 1) + "</b></div>"
      + "</div>"
      + '<div class="six16">' + six.map(function (x, i) {
        return '<span class="' + (i === 0 ? "top" : "") + '">' + esc(x.code) + "</span>";
      }).join("") + "</div>"
      + '<p class="tiny">六字母 = 外显气质（E/I·N/S·T/F）+ 互动方式（J/P·O/B·H/A）。64 型框架取自荣格斯公开理论（8×8），本页为独立推算，不是官方量表，也没有官方常模；代码用于定位阅读，不用于比较高低。</p></div>';
  }

  /** 八字 × 八维：结构对照（不是因果）。 */
  function renderCross(res) {
    var birth = LS.get("xs_birth", null);
    if (!birth) {
      return '<div class="prior"><h3>八字 × 八维（深度对照）</h3>'
        + '<p>填一次出生信息，这里会把「十神/格局/调候/大运」与八维逐条对照：哪里同向、哪里互补、哪里打架。去「命盘」排一张，回来自动出现。</p></div>';
    }
    var core = buildCore(birth);
    if (!core || !XS.cross) return "";
    var cx = XS.cross.analyze(core, res);
    if (!cx) return "";
    return '<div class="panel xpanel"><h3>八字 × 八维（深度对照）</h3>'
      + '<div class="xhead"><b>' + num(cx.sim, 0) + "%</b><span>功能分布重叠 · " + esc(cx.simLabel)
      + " · 同向 " + cx.same + " · 张力 " + cx.tension + "</span></div>"
      + '<div class="xgaps">错位最大：' + cx.gaps.map(function (g) {
        return g.f + " " + (g.d > 0 ? "+" : "") + num(g.d, 0);
      }).join("　") + "</div>"
      + '<p class="tiny">重叠 = 两套八维分布的「交集面积」，高只说明大头一致，不保证每个功能都对得上；错位点才是信息。相似高不代表命定，低也不代表测错——差异通常来自「后天练出来的部分」。</p>'
      + cx.rows.map(function (r) {
        return '<div class="xrow"><div class="xt"><b>' + esc(r.title) + '</b><span class="xh ' + r.cls + '">' + esc(r.head) + "</span></div>"
          + '<div class="xb">盘：' + esc(r.bz) + "</div>"
          + '<div class="xp">人：' + esc(r.pr) + "</div>"
          + '<div class="xn">' + esc(r.note) + "</div></div>";
      }).join("")
      + '<h4 class="subh">八功能来源：天生的，还是练出来的</h4><div class="fsrc">'
      + (cx.support || []).map(function (s) {
        var cls = s.status === "自练" ? "self" : (s.status === "待接" ? "wait" : "ok");
        return '<div class="frow"><div class="ft"><b>' + s.f + '</b><span class="st ' + cls + '">' + s.status
          + "</span><i>" + num(s.prior, 0) + "% → " + num(s.self, 0) + "%</i></div>"
          + '<p>' + esc(s.note) + "</p></div>";
      }).join("") + "</div>"
      + '<h4 class="subh">交叉读法</h4>'
      + '<div class="narr xnar">' + cx.narrative.map(function (t, i) {
        return '<div class="nc"><p><em>' + ("0" + (i + 1)).slice(-2) + "</em>" + esc(t) + "</p></div>";
      }).join("") + "</div>"
      + '<h4 class="subh">互补处方</h4><ol class="rx">' + (cx.prescription || []).map(function (t) {
        return "<li>" + esc(t) + "</li>";
      }).join("") + "</ol>"
      + '<p class="tiny">盘：' + esc(core.bazi) + "　日主 " + core.pillars[2].gan + "　" + cx.year + " 年在 " + esc(cx.rows[5].bz.split("｜")[0]) + "</p></div>";
  }

  /** RDEE：人格、盘面、认知三域递归合参。 */
  function renderSynth() {
    var box = $("#synthBody");
    if (!box) return;
    if (!XS.rdee) {
      box.innerHTML = '<div class="synthempty"><h3>合参引擎未加载</h3><p>刷新页面后再试。</p></div>';
      return;
    }
    var birth = LS.get("xs_birth", null);
    var core = birth ? buildCore(birth) : null;
    var jr = LS.get("xs_jung_result", null);
    var st = XS.cogApp ? XS.cogApp.store() : {};
    var hasCog = !!(st.game2048 || st.span || st.matrix);
    var age = birth && XS.cog ? XS.cog.ageYears(birth) : null;
    var an = hasCog && XS.cog ? XS.cog.analyze(st, jr && jr.res, core, { age: age }) : null;
    var input = { jung: jr && jr.res, core: core, cog: an, metrics: st, age: age };
    synthInput = input;
    var r = XS.rdee.evaluate(input);
    if (r.count === 0) {
      box.innerHTML = '<div class="synthempty"><h3>还差数据，合参跑不起来</h3>'
        + '<p>至少要有两域：先做一次人格测评，再去命盘排一张，认知三局做完任意两局。RDEE 会把已有的部分先接上；缺的那一域会明确标出来。</p>'
        + '<div class="btnrow"><button class="btn" data-go="jung">去人格测评</button>'
        + '<button class="btn" data-go="chart">去排盘</button>'
        + '<button class="btn" data-go="cog">去认知三局</button></div></div>';
      $$("#synthBody [data-go]").forEach(function (b) {
        b.addEventListener("click", function () { showView(b.dataset.go); });
      });
      return;
    }
    var miss = [];
    if (!r.coverage.jung) miss.push("人格八维");
    if (!r.coverage.bazi) miss.push("八字盘面");
    if (!r.coverage.cog) miss.push("认知三局");
    var status = '<div class="synthstatus"><div><div class="conf">' + Math.round(r.confidence * 100) + '%<small>合参置信度</small></div></div>'
      + '<div><div class="meta"><b>' + r.count + "/3 域</b>"
      + "<span>" + (r.converged ? "递归收敛" : "未收敛（取最后一轮）") + "</span>"
      + "<span>" + r.iterations + " 轮</span><span>Δ " + (r.delta == null ? "—" : r.delta.toFixed(4)) + "</span>"
      + (miss.length ? "<span>缺 " + esc(miss.join(" / ")) + "</span>" : "<span>三域齐全</span>")
      + '</div><p class="note">' + esc(r.note) + '</p></div></div>';
    var summary = '<p class="synthsummary">' + esc(r.summary) + "</p>";
    var hyps = r.top.map(function (h, i) {
      var pct = Math.max(4, Math.min(100, Math.round(h.score * 100)));
      return '<div class="synthhyp"><div class="r">0' + (i + 1) + '</div><div class="name"><b>' + esc(h.name) + "</b><small>"
        + esc(h.desc) + '</small></div><div class="pct">' + pct + '%</div><div class="track"><i style="width:' + pct + '%"></i></div></div>';
    }).join("");
    var groupName = { fn: "八维功能", cog: "认知维度", bz: "十神类别" };
    var maxBy = {};
    r.peaks.forEach(function (p) { maxBy[p.group] = Math.max(maxBy[p.group] || 0, p.value); });
    var peaks = ["fn", "cog", "bz"].map(function (g) {
      var rows = r.peaks.filter(function (p) { return p.group === g; });
      return '<div class="synthgroup">' + groupName[g] + "</div>" + rows.map(function (p) {
        var w = Math.max(3, Math.min(100, Math.round(p.value / (maxBy[g] || 1) * 100)));
        return '<div class="synthbar"><span>' + esc(p.label) + '</span><div class="track"><i style="width:' + w + '%"></i></div><b>'
          + Math.round(p.value * 100) + "</b></div>";
      }).join("");
    }).join("");
    var tens = r.tensions.length
      ? '<ul>' + r.tensions.map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("") + "</ul>"
      : '<p class="tiny">没有触发明显张力。不是没有差异，而是当前数据还没到能判定的阈值；先补数据或复测，再下结论。</p>';
    var inputs = '<ul class="synthinputs">' + r.inputs.map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("") + "</ul>";
    var dev = XS.device || { tier: "lite", tierLabel: "兼容模式", threads: 4, memoryLabel: "未知", recommendedWorkers: 2, recommendedRuns: 64 };
    var maxRuns = Math.min(4096, (dev.recommendedRuns || 256) * 2);
    var scanPanel = '<div class="synthcard synthscan">'
      + '<div class="scanhead"><h3>本机尝鲜 · 多线程稳健性扫描</h3><span class="devtag ' + (dev.tier === "high" ? "on" : "") + '">' + esc(dev.tierLabel) + '</span></div>'
      + '<p class="scanlead">检测到 <b>' + esc(dev.threads) + ' 逻辑线程</b> · <b>' + esc(dev.memoryLabel) + '</b> 内存。把卷积核、门控、交叉混合权重和收敛阈值做微扰，用 <b>' + esc(dev.recommendedWorkers) + ' 个 Worker</b> 并行跑，看看结论换个参数会不会翻。</p>'
      + '<div class="scanbtns"><button class="btn primary" data-scan data-runs="' + esc(dev.recommendedRuns) + '">跑 ' + esc(dev.recommendedRuns) + ' 次</button>'
      + '<button class="btn ghost" data-scan data-runs="' + esc(maxRuns) + '">跑 ' + esc(maxRuns) + ' 次</button>'
      + '<span class="tiny">CPU 占用可控，可随时刷新页面中止</span></div>'
      + '<div class="scanprog" id="scanProg" hidden><div class="track"><i id="scanProgBar"></i></div><span id="scanProgText">0 / ' + esc(dev.recommendedRuns) + '</span></div>'
      + '<div id="scanOut" class="scanout"><p class="tiny">点一下开始。结果会显示第一解释的占比、置信度 P10/P50/P90、收敛率、峰值稳定性和实际 Worker 数；不是拿随机数改命，是检验参数敏感性。</p></div>'
      + '</div>';
    box.innerHTML = status + summary
      + '<div class="synthgrid"><div class="synthcard"><h3>解释假设竞争</h3>' + hyps + "</div>"
      + '<div class="synthcard"><h3>证据峰</h3>' + peaks + "</div></div>"
      + '<div class="synthgrid" style="margin-top:12px"><div class="synthcard synthtension"><h3>需要解释的张力</h3>' + tens + "</div>"
      + '<div class="synthcard"><h3>喂进模型的原始指标</h3>' + inputs + "</div></div>"
      + scanPanel
      + '<p class="synthnoet">RDEE 只做结构解释，不做因果断言；它不会把「合参置信度」变成人格判定或命运结论。缺少一域时，所有分数都会打折，不会用缺失值硬凑。</p>'
      + (miss.length ? '<div class="btnrow" style="margin-top:12px"><button class="btn ghost" data-go="jung">补人格</button>'
        + '<button class="btn ghost" data-go="chart">补盘面</button><button class="btn ghost" data-go="cog">补认知</button></div>' : "");
    $$("#synthBody [data-go]").forEach(function (b) {
      b.addEventListener("click", function () { showView(b.dataset.go); });
    });
    $$("#synthBody [data-scan]").forEach(function (b) {
      b.addEventListener("click", function () { runSynthScan(b, r); });
    });
  }

  function runSynthScan(btn, baseline) {
    var out = $("#scanOut"), prog = $("#scanProg"), bar = $("#scanProgBar"), txt = $("#scanProgText");
    if (!out || !synthInput) return;
    if (!XS.scan) {
      out.innerHTML = '<p class="scanwait">多线程扫描脚本没加载；刷新页面再试。</p>';
      return;
    }
    var dev = XS.device || { recommendedWorkers: 2 };
    var runs = Math.max(8, Math.min(4096, +btn.dataset.runs || 256));
    var buttons = $$("#synthBody [data-scan]");
    buttons.forEach(function (b) { b.disabled = true; });
    prog.hidden = false;
    bar.style.width = "0%";
    txt.textContent = "0 / " + runs;
    out.innerHTML = '<p class="scanwait">正在启动 Worker 池……</p>';
    var started = Date.now();
    XS.scan.run(synthInput, {
      runs: runs,
      workers: Math.min(dev.recommendedWorkers || 2, runs),
      onProgress: function (done, total) {
        var pct = Math.round(done / total * 100);
        bar.style.width = pct + "%";
        txt.textContent = done + " / " + total;
      }
    }).then(function (s) {
      renderScanResult(out, s, baseline, Date.now() - started);
      buttons.forEach(function (b) { b.disabled = false; });
      prog.hidden = true;
    }).catch(function (e) {
      out.innerHTML = '<p class="scanwait">扫描失败：' + esc(e && e.message ? e.message : e) + '</p>';
      buttons.forEach(function (b) { b.disabled = false; });
      prog.hidden = true;
    });
  }

  function renderScanResult(out, s, baseline, wallMs) {
    var top = s.topDistribution && s.topDistribution[0];
    if (!top) {
      out.innerHTML = '<p class="scanwait">扫描没有产出结果。</p>';
      return;
    }
    var baseTop = baseline && baseline.top && baseline.top[0];
    var same = baseTop && baseTop.id === top.id;
    var cmp = same ? "与单次合参一致" : "单次首选「" + esc(baseTop ? baseTop.name : "—") + "」，扫描多数指向「" + esc(top.name) + "」";
    var bars = s.topDistribution.map(function (h, i) {
      var pct = Math.max(3, Math.round(h.freq * 100));
      return '<div class="scanbar"><span>' + (i + 1) + ". " + esc(h.name) + '</span><div class="track"><i style="width:' + pct + '%"></i></div><b>' + pct + "%</b></div>";
    }).join("");
    var workers = s.fallback ? "单线程回退" : s.workers + " Worker 并行";
    out.innerHTML = '<div class="scangrid">'
      + '<div class="scanmetric"><b>' + Math.round(top.freq * 100) + '%</b><span>第一解释占比</span><small>' + esc(top.name) + '</small></div>'
      + '<div class="scanmetric"><b>' + Math.round(s.confidence.p10 * 100) + "–" + Math.round(s.confidence.p90 * 100) + '%</b><span>置信度 P10–P90</span><small>中位 ' + Math.round(s.confidence.p50 * 100) + '%</small></div>'
      + '<div class="scanmetric"><b>' + esc(s.iterations.p50) + '</b><span>收敛轮数中位</span><small>' + esc(s.iterations.convergenceRate) + '% 收敛 · Δ ' + esc(s.deltaP50) + '</small></div>'
      + '<div class="scanmetric"><b>' + esc(workers) + '</b><span>实际执行</span><small>' + esc(s.runs) + ' 次 · ' + esc(wallMs) + ' ms</small></div>'
      + '</div>'
      + '<p class="scanverdict ' + (same && s.topStability >= 60 ? "ok" : "warn") + '">' + esc(s.verdict) + ' · ' + esc(cmp) + '</p>'
      + '<div class="scanbars">' + bars + '</div>'
      + '<p class="tiny scannote">证据峰多数：' + esc(s.peaks.fn) + '（' + esc(s.peaks.fnFreq) + '%） / ' + esc(s.peaks.cog) + '（' + esc(s.peaks.cogFreq) + '%） / ' + esc(s.peaks.bz) + '（' + esc(s.peaks.bzFreq) + '%）。' + esc(s.note) + (s.fallback ? ' 当前环境不支持 Blob Worker 或启动失败，已自动回退主线程；换 Chrome/Edge 可开满。' : '') + '</p>';
  }

  function renderPrior(res) {
    var birth = LS.get("xs_birth", null);
    if (!birth) {
      return '<div class="prior"><h3>盘面先验（可选）</h3>'
        + '<p>填一次出生信息，就能看到「你自评的八维」与「盘面推的先验」差在哪。去「命盘」排一张，回来这里自动出现对照。</p></div>';
    }
    var core = buildCore(birth);
    if (!core) return "";
    var priorAns = J.fromChartPrior(core.wuxing);
    var priorSc = J.scoreAnswers(priorAns);
    var rows = J.FUNCS.map(function (f) {
      return { f: f, self: res.scores[f], prior: priorSc[f], d: res.scores[f] - priorSc[f] };
    }).sort(function (a, b) { return Math.abs(b.d) - Math.abs(a.d); });
    var top = rows.slice(0, 4);
    return '<div class="prior"><h3>盘面先验 vs 你的自评</h3>'
      + '<p>盘面先验只按五行结构给一个「假设倾向」（火旺→Se/Te，金弱→Ti/Te 需后天练，土水重→Ni/Si），不替代自评。差异越大，越值得想一想。</p>'
      + top.map(function (r) {
        var sign = r.d > 0 ? "up" : "dn";
        return '<div class="diffrow"><span>' + r.f + " " + esc(J.FUNC_NAME[r.f]) + "</span>"
          + "<b>自评 " + num(r.self, 1) + " / 盘面 " + num(r.prior, 1) + " <span class='" + sign + "'>"
          + (r.d > 0 ? "+" : "") + num(r.d, 1) + "</span></b></div>";
      }).join("")
      + '<p style="margin-top:10px">盘：' + esc(core.bazi) + "　日主 " + core.pillars[2].gan
      + "　同党 " + num(B.strength(core).samePct, 2) + "%</p></div>";
  }

  function copyJung(res) {
    var txt = ["玄枢 · 人格结果", "主轴 " + res.dominant + "（" + J.FUNC_NAME[res.dominant] + "） / 辅助 " + res.auxiliary
      + " / 盲点 " + res.blind + " / 分化度 D=" + num(res.differentiation, 2) + " " + res.dLevel,
      "64 型：" + (res.type64 ? res.type64.code + " " + res.type64.name : "—"),
      "八维：" + J.FUNCS.map(function (f) { return f + " " + num(res.scores[f], 1); }).join("　"),
      ""].concat(res.narrative).join("\n");
    var birth = LS.get("xs_birth", null), core = birth ? buildCore(birth) : null;
    if (core && XS.cross) {
      var cx = XS.cross.analyze(core, res);
      if (cx) txt += "\n\n八字 × 八维（形状相似度 " + num(cx.sim, 0) + "%）\n" + cx.narrative.join("\n");
    }
    copyText(txt);
  }

  function copyText(txt) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(function () { toast("已复制到剪贴板"); },
        function () { toast("复制失败，可手动选择文本"); });
    } else {
      var ta = document.createElement("textarea");
      ta.value = txt; document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy"); toast("已复制到剪贴板"); } catch (e) { toast("复制失败"); }
      document.body.removeChild(ta);
    }
  }

  /* ================================================================ 命盘 */
  function fillCities() {
    var sel = $("#f-city");
    if (!sel || sel.dataset.ready) return;
    sel.innerHTML = Object.keys(CITIES).map(function (c) { return '<option value="' + c + '">' + c + "</option>"; }).join("");
    sel.dataset.ready = "1";
    sel.value = "金华";
  }

  function ensureChartForm() {
    fillCities();
    if (ensureChartForm.done) return;
    ensureChartForm.done = true;
    var b = LS.get("xs_birth", null);
    if (b) {
      $("#f-date").value = b.date || "";
      $("#f-time").value = b.time || "";
      $("#f-gender").value = b.gender || "男";
      if (b.city && CITIES[b.city]) $("#f-city").value = b.city;
      $("#f-true").checked = b.trueSolar !== false;
      if (b.lon) $("#f-lon").value = b.lon;
    }
    $("#chartForm").addEventListener("submit", function (e) {
      e.preventDefault();
      var date = $("#f-date").value;
      if (!date) { toast("先填出生日期"); return; }
      var birth = {
        date: date,
        time: $("#f-time").value || "",
        gender: $("#f-gender").value,
        city: $("#f-city").value,
        trueSolar: $("#f-true").checked,
        lon: $("#f-lon").value ? +$("#f-lon").value : null
      };
      LS.set("xs_birth", birth);
      var core = buildCore(birth);
      if (!core) { toast("日期超出 1900–2100 支持范围"); return; }
      LS.set("xs_chart_last", { at: Date.now(), bazi: core.bazi, birth: birth });
      renderChart(core);
    });
  }

  var coreCache = {}, coreOrder = [];
  function buildCore(birth) {
    var key = JSON.stringify(birth);
    if (coreCache[key]) return coreCache[key];
    var d = birth.date.split("-");
    var y = +d[0], m = +d[1], dd = +d[2];
    if (y < 1900 || y > 2100) return null;
    var h = 12, mi = 0;
    if (birth.time) { var t = birth.time.split(":"); h = +t[0]; mi = +t[1] || 0; }
    var lon = birth.lon != null ? birth.lon : (CITIES[birth.city] != null ? CITIES[birth.city] : null);
    var core = C.buildPillars(y, m, dd, h, mi, {
      gender: birth.gender, longitude: lon, trueSolar: birth.trueSolar !== false && lon != null
    });
    coreCache[key] = core;
    coreOrder.push(key);
    if (coreOrder.length > 6) delete coreCache[coreOrder.shift()];
    return core;
  }

  function renderChartIfAny() {
    if (renderChartIfAny.shown) return;
    var birth = LS.get("xs_birth", null);
    if (!birth) return;
    renderChartIfAny.shown = true;
    var core = buildCore(birth);
    if (core) renderChart(core);
  }

  /** 命盘页的合参卡：有自评结果时，把 64 型、分布重叠、最大错位和一句阶段提示放进来。 */
  function renderCrossMini(core) {
    var r = LS.get("xs_jung_result", null);
    if (!r || !r.res || !XS.cross || !r.res.type64) return "";
    var cx = XS.cross.analyze(core, r.res);
    if (!cx) return "";
    var t = r.res.type64;
    var trained = (cx.support || []).filter(function (s) { return s.status === "自练"; })
      .sort(function (a, b) { return b.d - a.d; })[0];
    var untapped = (cx.support || []).filter(function (s) { return s.status === "待接"; })
      .sort(function (a, b) { return a.d - b.d; })[0];
    var line = trained
      ? trained.f + " 比盘面高 " + trained.d.toFixed(0) + " 个点：这是后天练出来的，当前 " + cx.year + " 年运正好用得上。"
      : (untapped
        ? untapped.f + " 盘里有、你还没接上（" + untapped.prior.toFixed(0) + "% → " + untapped.self.toFixed(0) + "%），这步运是补它的窗口。"
        : "两套结构大体同向，当前阶段以稳为主，不必改打法。");
    return '<div class="panel xmini"><h3>人格 × 八字（合参）</h3>'
      + '<div class="xminitop"><b>' + esc(t.code) + "</b><span>" + esc(t.name) + " · 主轴 " + r.res.dominant
      + " / 辅助 " + r.res.auxiliary + "</span></div>"
      + '<div class="xgaps">分布重叠 ' + num(cx.sim, 0) + "% · " + esc(cx.simLabel) + "　错位 "
      + cx.gaps.map(function (g) { return g.f + " " + (g.d > 0 ? "+" : "") + num(g.d, 0); }).join("　") + "</div>"
      + "<p>" + esc(line) + "</p></div>";
  }

  function renderChart(core) {
    var sig = core.ms + "|" + core.bazi + "|" + core.trueSolar + "|" + core.dayun.forward;
    if (renderChart.lastSig === sig && !$("#chartOut").hidden) return;   // 同一盘不重复重建 DOM
    renderChart.lastSig = sig;
    var st = B.strength(core), fav = B.favorite(core, st.samePct);
    var sy = B.sanyuan(core);
    var nowYear = new Date().getFullYear();
    var tb = B.table(core, nowYear, 12);
    var tbP = P.tablePlus(core, nowYear, 12, tb.rows);
    var pmap = {};
    tbP.rows.forEach(function (r) { pmap[r.year] = r; });
    var wAdv = P.wangshuai(core), th = P.tiaohou(core), gj = P.geju(core);
    var cl = B.claims(core, st, sy);
    var mini = renderCrossMini(core);

    var head = '<div class="bazihead"><b>' + esc(core.bazi) + "</b>"
      + "<span>" + core.pillars[2].gan + " 日主 · " + st.verdict + " " + num(st.samePct, 2) + "%</span>"
      + "<span>" + (core.trueSolar ? "真太阳时 " + core.use : "钟表时 " + core.clock) + "</span></div>";

    var pgrid = '<div class="pgrid">' + core.pillars.map(function (p, i) {
      var hidden = p.hidden.map(function (cg) { return cg[0]; }).join("");
      return '<div class="pcard' + (i === 2 ? " day" : "") + '">'
        + '<span class="lab">' + p.label + "柱</span>"
        + '<span class="god">' + (i === 2 ? "日主" : p.tenGod) + "</span>"
        + '<div class="gz"><b>' + p.gan + '</b><b class="zhi">' + p.zhi + "</b></div>"
        + '<div class="hide">藏干 ' + hidden + "　" + (i === 2 ? "（本气 " + p.hidden[0][0] + "）" : "") + "</div>"
        + '<div class="ny">' + p.nayin + "</div></div>";
    }).join("") + "</div>";

    var meta = '<div class="pmeta">'
      + '<span class="pill">胎元 <b>' + sy.胎元 + "</b></span>"
      + '<span class="pill">命宫 <b>' + sy.命宫 + "</b></span>"
      + '<span class="pill">身宫 <b>' + sy.身宫 + "</b></span>"
      + '<span class="pill red">旬空 <b>' + core.xunkong.join("") + "</b></span>"
      + '<span class="pill">月令 <b>' + core.monthJie + "</b></span>"
      + '<span class="pill jade">喜 <b>' + fav.like.join("·") + "</b></span>"
      + "</div>";

    var adv = '<div class="panel plus"><h3>旺衰进阶（得令 · 得地 · 得势）</h3>'
      + '<div class="wsum"><b>' + num(wAdv.pct, 1) + '%</b><span class="verdict ' + esc(wAdv.verdict) + '">' + esc(wAdv.verdict) + "</span>"
      + "<em>旧法同党占比 " + num(st.samePct, 2) + "%（" + esc(st.verdict) + "）</em></div>"
      + '<div class="pmeta" style="margin:8px 0 4px">'
      + ["得令", "得地", "得势"].map(function (k) {
        return '<span class="pill' + (wAdv.flags[k] ? " jade" : "") + '">' + k + " <b>" + (wAdv.flags[k] ? "是" : "否") + "</b></span>";
      }).join("")
      + "</div>"
      + '<p class="tiny">月令本气 ' + esc(wAdv.monthMain) + " 为" + esc(wAdv.monthCat) + " → " + (wAdv.flags.得令 ? "得令" : "失令")
      + "。位置加权：月支 3.0 / 日支 2.0 / 年时支 1.5 / 干 1.0，藏干按 60·30·10 折。阈值 55% / 35%。</p>"
      + '<div class="bars" style="margin-top:10px">' + Object.keys(wAdv.cats).map(function (k) {
        var max = Math.max.apply(null, Object.keys(wAdv.cats).map(function (x) { return wAdv.cats[x]; })) || 1;
        var same = k === "比劫" || k === "印";
        return '<div class="bar"><span class="fn">' + k + "</span>"
          + '<div class="track"><i class="fill' + (same ? "" : " dim") + '" style="width:' + (wAdv.cats[k] / max * 100).toFixed(1) + '%"></i></div>'
          + '<span class="val">' + num(wAdv.cats[k], 2) + "</span></div>";
      }).join("") + "</div></div>";

    var tiaohou = '<div class="panel plus"><h3>调候用神（《穷通宝鉴》）</h3>'
      + '<p class="tiny">' + esc(th.season) + "季：" + esc(th.note) + "</p>"
      + '<div class="tagline thlist">' + th.list.map(function (x) {
        var cls = x.status === "透干" ? "ok" : (x.status === "藏支" ? "mid" : "miss");
        return '<span class="thitem ' + cls + '" title="' + esc((x.where || []).join("、") || "命局未见") + '"><b>' + esc(x.gan) + "</b><i>"
          + esc(x.status) + "</i></span>";
      }).join("") + "</div>"
      + '<p class="tiny" style="margin-top:10px">' + esc(th.basis) + "。调候看寒暖燥湿，扶抑看强弱，两者冲突时冬夏先看调候。</p></div>";

    var geju = '<div class="panel plus"><h3>格局（月令取格）</h3>'
      + '<div class="wsum"><b style="font-size:26px">' + esc(gj.name) + "</b>"
      + '<span class="pill ' + (gj.kind === "吉神" ? "jade" : "red") + '">' + esc(gj.kind) + " · " + (gj.kind === "吉神" ? "顺用" : "逆用") + "</span></div>"
      + "<p>" + esc(gj.use) + "</p>"
      + (gj.notes.length ? '<ul class="tiny" style="margin:6px 0 0;padding-left:18px">' + gj.notes.map(function (n) { return "<li>" + esc(n) + "</li>"; }).join("") + "</ul>" : "")
      + '<p class="tiny" style="margin-top:8px">' + esc(gj.basis) + "</p></div>";

    function wxBarSet(obj) {
      return Object.keys(obj).map(function (k) {
        var v = obj[k], hot = fav.like.indexOf(k) < 0;
        return '<div class="bar"><span class="fn">' + k + "</span>"
          + '<div class="track"><i class="fill' + (hot ? " hot" : "") + '" style="width:' + Math.min(100, v) + '%"></i></div>'
          + '<span class="val">' + num(v, 2) + "%</span></div>";
      }).join("");
    }
    var goldItems = (core.wxBreak ? core.wxBreak.items : []).filter(function (x) { return x.el === "金"; });
    var goldWhy = goldItems.length
      ? "金 " + num(core.wuxing["金"], 2) + "% 的来源：" + goldItems.map(function (x) {
        return esc(x.src) + " 原权重 " + num(x.raw, 2) + " → " + num(x.pct, 2) + "%";
      }).join("；")
      : "金 0.00%：四个天干、四个地支及其全部藏干里都没有金。";
    var wxbars = '<div class="wx"><h3>五行占比 <span class="pill jade">含藏干</span></h3><div class="bars">' + wxBarSet(core.wuxing) + "</div>"
      + '<p class="tiny wxnote">主口径：天干各 10，地支藏干按 60/30/10 折 0.3 后归一化。所以「藏着的庚辛」也会计入，和只看八个字的软件会不一样。</p>'
      + '<p class="tiny wxnote"><b>' + goldWhy + "</b></p>"
      + '<details class="wxalt"><summary>对照：明面八字口径（只数八个字，各 12.5%）</summary><div class="bars">' + wxBarSet(core.wuxingVisible) + "</div>"
      + '<p class="tiny">这一口径下没有藏干，金为 ' + num(core.wuxingVisible["金"], 2) + "%。两个数都对，差别只在「藏干算不算」。别再拿一个口径的 0% 去对另一个口径的 1.88%。</p></details>"
      + '<p class="tiny" style="margin-top:10px">金色＝喜用，朱红＝非喜用（只作方向提示）。' + esc(st.basis) + "　" + esc(fav.basis) + "</p></div>";

    var dy = '<div class="dyband"><h3>大运（' + (core.dayun.forward ? "顺行" : "逆行") + "，起运 "
      + core.dayun.qiyun.years + "年" + core.dayun.qiyun.months + "月" + core.dayun.qiyun.days + "日）</h3>"
      + '<div class="dyscroll">' + core.dayun.list.filter(function (d) { return d.ganzhi; }).map(function (d) {
        var on = nowYear >= d.start_year && nowYear <= d.end_year;
        return '<div class="dychip' + (on ? " on" : "") + '"><div class="g">' + d.ganzhi + "</div>"
          + '<div class="y">' + d.start_year + "–" + d.end_year + "</div>"
          + '<div class="y">' + d.start_age + "–" + d.end_age + " 岁</div></div>";
      }).join("") + "</div></div>";

    var ln = '<div class="panel"><h3>流年十二年（从 ' + tb.start + " 起）</h3>"
      + '<p class="tiny" style="margin:-4px 0 10px">' + esc(tb.basis) + "。" + esc(tb.note) + "</p>"
      + '<p class="tiny" style="margin:-4px 0 10px">两套身强弱并列：进阶位置加权 ' + num(wAdv.pct, 2) + "%（" + esc(wAdv.verdict)
      + "），旧法 " + num(st.samePct, 2) + "%（" + esc(st.verdict) + "）。基础分沿用旧法喜忌，进阶分只修正大运相位。</p>" + '<div class="lnlist">'
      + tb.rows.map(function (r, idx) {
        var pr = pmap[r.year];
        return '<div class="lnrow" data-i="' + idx + '"><div class="head">'
          + '<span class="yr">' + r.year + '</span><span class="gz">' + r.ganzhi + "</span>"
          + '<span class="lv ' + r.level + '">' + r.level + '</span>'
          + '<span class="sc">' + (r.score > 0 ? "+" : "") + num(r.score, 1)
          + (pr ? '<i>→ ' + (pr.plusScore > 0 ? "+" : "") + num(pr.plusScore, 1) + "</i>" : "") + '</span></div>'
          + (r.tags.length ? '<div class="tags">' + r.tags.map(function (t) { return "<span>" + esc(t) + "</span>"; }).join("") + "</div>" : "")
          + '<ul class="reasons">' + r.reasons.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("")
          + (pr ? '<li class="adv">进阶：大运「' + esc(pr.phase.dayun || "—") + "」" + esc(pr.phase.phase)
          + "，" + (pr.delta > 0 ? "+" : "") + num(pr.delta, 1) + " → " + (pr.plusScore > 0 ? "+" : "") + num(pr.plusScore, 1) + "</li>" : "")
          + "</ul></div>";
      }).join("") + "</div>"
      + '<p class="tiny" style="margin-top:10px">顺 ' + tb.counts["顺"] + " · 平 " + tb.counts["平"] + " · 滞 " + tb.counts["滞"]
      + "。左侧为旧基础分，箭头后为「三七互涉 + 方向化岁运并临」的进阶分（点任意一年展开手算过程）。</p></div>";

    var claims = '<div class="panel"><h3>断语（带依据）</h3><div class="claims">' + cl.map(function (c) {
      return '<div class="claim"><span class="conf">' + (c.confidence === "high" ? "高" : "中") + "</span>"
        + '<div class="c">' + esc(c.claim) + "</div>"
        + '<div class="b">' + esc((c.basis || []).join(" · ")) + "</div></div>";
    }).join("") + "</div></div>";

    var ss = '<div class="panel"><h3>神煞（临 / 不临）</h3><div class="shensha">' + core.shensha.map(function (s) {
      return '<span class="' + (s.hit ? "hit" : "") + '" title="' + esc(s.rule) + '">' + esc(s.name.replace(/\(.*\)/, ""))
        + (s.hit ? "·" + s.hits.join("") : "") + "</span>";
    }).join("") + "</div></div>";

    $("#chartOut").innerHTML = head + pgrid + meta + adv + tiaohou + geju + wxbars + dy + ln + mini + claims + ss
      + '<div class="rowbtns"><button class="btn ghost" id="chartCopy">复制摘要</button>'
      + '<button class="btn" id="chartToJung">去看人格测评</button></div>';
    $("#chartOut").hidden = false;
    $$(".lnrow").forEach(function (row) {
      row.querySelector(".head").addEventListener("click", function () { row.classList.toggle("open"); });
    });
    $("#chartCopy").addEventListener("click", function () { copyChart(core, st, fav, tb, sy, cl, wAdv, th, gj, tbP); });
    $("#chartToJung").addEventListener("click", function () { showView("jung"); });
    window.scrollTo({ top: 0 });
  }

  function copyChart(core, st, fav, tb, sy, cl, wAdv, th, gj, tbP) {
    var txt = ["玄枢 · 命盘摘要",
      "四柱 " + core.bazi + "　日主 " + core.pillars[2].gan + "（旧法 " + st.verdict + " " + num(st.samePct, 2) + "% / 进阶 " + wAdv.verdict + " " + num(wAdv.pct, 1) + "%）",
      "胎元 " + sy.胎元 + "　命宫 " + sy.命宫 + "　身宫 " + sy.身宫 + "　旬空 " + core.xunkong.join(""),
      "五行 " + Object.keys(core.wuxing).map(function (k) { return k + num(core.wuxing[k], 2) + "%"; }).join(" "),
      "喜 " + fav.like.join("·") + "（" + fav.basis + "）",
      "调候：" + th.list.map(function (x) { return x.gan + "(" + x.status + ")"; }).join("、") + "（" + th.basis + "）",
      "格局：" + gj.name + "（" + gj.kind + "·" + (gj.kind === "吉神" ? "顺用" : "逆用") + "）",
      "大运：" + core.dayun.list.filter(function (d) { return d.ganzhi; }).map(function (d) {
        return d.ganzhi + "(" + d.start_age + "–" + d.end_age + "岁)";
      }).join(" → "),
      "流年：" + tbP.rows.slice(0, 6).map(function (r) { return r.year + " " + r.ganzhi + " " + num(r.plusScore, 1) + " " + r.level; }).join("；"),
      "", "断语："].concat(cl.map(function (c) { return "- " + c.claim; })).join("\n");
    copyText(txt);
  }

  function setupDeviceBanner() {
    var d = XS.device, el = $("#highEndBanner");
    if (!d || !el) return;
    var high = d.tier === "high";
    el.className = "highnote" + (high ? " high" : "");
    el.innerHTML = high
      ? "本机适配尝鲜版 · <b>高端设备可用</b>：检测到 " + esc(d.threads) + " 逻辑线程 / " + esc(d.memoryLabel) + " 内存，合参页默认开 " + esc(d.recommendedWorkers) + " 个 Worker、跑 " + esc(d.recommendedRuns) + " 次稳健性扫描。"
      : "本机适配尝鲜版 · 兼容模式：检测到 " + esc(d.threads) + " 逻辑线程 / " + esc(d.memoryLabel) + " 内存；高端设备（12+ 线程 / 8GB+）可开满 12 个 Worker / 1024 次。";
  }

  /* ---------------------------------------------------------------- 启动 */
  setupDeviceBanner();
  fillCities();
  refreshResume();
  var saved = LS.get("xs_jung_result", null);
  if (saved && saved.res) {
    renderJung(saved.res);
    $("#jungIntro").hidden = true;
    $("#jungResult").hidden = false;
    refreshResume();
  }
  var v = (location.hash || "").replace("#", "");
  if (["jung", "chart", "synth", "cog", "about"].indexOf(v) >= 0) showView(v);
  else showView("jung");

  XS.app = { showView: showView, renderSynth: renderSynth };

  if ("serviceWorker" in navigator && /^https?/.test(location.protocol)) {
    navigator.serviceWorker.register("sw.js").catch(function () {});
  }
})();
