/* 玄枢 · 认知实验室 UI（2048 / 数字广度 / 矩阵与数列）
 * 纯前端、本地存储；分数口径在 cog_core.js，界面只负责跑流程。
 */
(function (root) {
  "use strict";
  var XS = root.XS || (root.XS = {});
  var COG = XS.cog;
  var KEY = "xs_cog";

  function $(s, el) { return (el || document).querySelector(s); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]; }); }
  function store() { try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch (e) { return {}; } }
  function save(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) {} }

  var mounted = false, g2048 = null, span = null, mx = null;

  function seedOf() { return (Date.now() % 100000) + 7; }

  function birthObj() {
    try { return JSON.parse(localStorage.getItem("xs_birth") || "null"); } catch (e) { return null; }
  }
  function ageOfBirth() {
    var b = birthObj();
    return b ? COG.ageYears(b) : null;
  }
  function ageNoteText() {
    var age = ageOfBirth(), b = birthObj();
    if (age == null) return "未填生日：按成人基准；去「命盘」填出生日期后，会自动按同龄基线校正。";
    if (age < 7) return "当前 " + age + " 岁：低于 7 岁，三局题面不适合做年龄校正，只记录不算分。";
    if (age > 80) return "当前 " + age + " 岁：按 80 岁上限基线校正。";
    return "按 " + age + " 岁（" + b.date + "）同龄基线校正；50 = 同龄典型，年龄基线是发展曲线，不是实测常模。";
  }
  function refreshAgeNote() {
    var el = $("#cogAgeNote");
    if (el) el.textContent = ageNoteText();
  }

  /* ---------------- 2048 ---------------- */
  function render2048() {
    var b = g2048.board, cls, txt;
    $("#g2048Board").innerHTML = b.map(function (v) {
      cls = v ? "t" + (v > 2048 ? "big" : v) : "empty";
      txt = v ? v : "";
      return '<div class="cell ' + cls + '">' + txt + "</div>";
    }).join("");
    $("#g2048Score").textContent = g2048.score;
    $("#g2048Moves").textContent = g2048.moves;
    $("#g2048Max").textContent = COG.maxTile(b);
  }
  function start2048() {
    g2048 = { board: COG.newBoard(), score: 0, moves: 0, started: Date.now(),
      lastAt: Date.now(), play: true, log: [] };
    $("#g2048Idle").hidden = true; $("#g2048Play").hidden = false;
    $("#g2048Done").textContent = "";
    render2048();
  }
  function finish2048(reason) {
    if (!g2048 || !g2048.play) return;
    g2048.play = false;
    var log = g2048.log.filter(function (x) { return x.valid; });
    var rts = log.map(function (x) { return x.rtMs; }).filter(function (x) { return x != null && x > 0; });
    var gains = log.map(function (x) { return x.gained || 0; });
    var med = COG.median(rts);
    var c = COG.robustCv(rts);
    var md = COG.mad(rts);
    var iqrr = COG.iqr(rts);
    var scorePerMove = g2048.moves ? g2048.score / g2048.moves : 0;
    var emptyRatio = log.length ? log.reduce(function (s, x) { return s + (x.empty || 0); }, 0) / log.length / 16 : 0;
    var longPauseRatio = rts.length && med ? rts.filter(function (x) { return x > med * 3; }).length / rts.length : 0;
    var planningPause = 0;
    if (log.length) {
      var topGain = gains.slice().sort(function (a, b) { return a - b; })[Math.floor(gains.length * .75)] || 8;
      log.forEach(function (x) { if ((x.gained || 0) >= topGain) planningPause = Math.max(planningPause, x.rtMs || 0); });
    }
    var st = store();
    st.game2048 = { score: g2048.score, maxTile: COG.maxTile(g2048.board), moves: g2048.moves,
      sec: Math.round((Date.now() - g2048.started) / 1000),
      medianSec: med == null ? null : Math.round(med / 100) / 10,
      rtCv: c == null ? null : Math.round(c * 100) / 100,
      rtMad: md == null ? null : Math.round(md / 100) / 10,
      rtIqr: iqrr == null ? null : Math.round(iqrr / 100) / 10,
      longPauseRatio: Math.round(longPauseRatio * 100) / 100,
      validMoves: log.length,
      invalidMoves: g2048.log.filter(function (x) { return !x.valid; }).length,
      scorePerMove: Math.round(scorePerMove * 10) / 10,
      emptyRatio: Math.round(emptyRatio * 100) / 100,
      planningPause: planningPause ? Math.round(planningPause / 100) / 10 : 0,
      endedBy: reason || "",
      log: log.slice(-400) };
    st.at = Date.now(); save(st);
    $("#g2048Play").hidden = true; $("#g2048Idle").hidden = false;
    $("#g2048Done").textContent = "已记录：" + st.game2048.maxTile + " 最大块 / " + st.game2048.score
      + " 分 / " + st.game2048.moves + " 步" + (st.game2048.medianSec != null ? " · 决策中位 " + st.game2048.medianSec + " 秒" : "")
      + (reason ? "（" + reason + "）" : "");
    refreshStatus();
  }
  function move2048(dir) {
    if (!g2048 || !g2048.play) return;
    var now = Date.now();
    var rt = now - (g2048.lastAt || now);
    g2048.lastAt = now;
    var r = COG.move(g2048.board, dir);
    if (!r.moved) {
      g2048.log.push({ t: now, dir: dir, rtMs: rt, valid: false });
      return;
    }
    g2048.board = COG.addTile(r.board);
    g2048.score += r.gained;
    g2048.moves++;
    g2048.log.push({ t: now, dir: dir, rtMs: rt, valid: true, gained: r.gained,
      empty: COG.emptyCells(g2048.board).length, maxTile: COG.maxTile(g2048.board) });
    render2048();
    if (!COG.canMove(g2048.board)) finish2048("棋盘已满且无法合并");
  }

  /* ---------------- 数字广度 ---------------- */
  function spanSeq(n) {
    var out = [], prev = -1;
    for (var i = 0; i < n; i++) {
      var d;
      do { d = Math.floor(Math.random() * 10); } while (d === prev && n < 10);
      out.push(d); prev = d;
    }
    return out;
  }
  function startSpan() {
    span = { phase: "fwd", len: 4, maxFwd: 0, maxBack: 0, attempts: 0, seq: [], expected: "", accepting: false, timer: null, finished: false, t0: 0, trials: [] };
    $("#spanIdle").hidden = true; $("#spanPlay").hidden = false;
    $("#spanDone").textContent = "";
    askSpan();
  }
  function askSpan() {
    if (span.phase === "fwd" && span.len > 10) return endSpanPhase();
    if (span.phase === "back" && span.len > 8) return finishSpan();
    span.accepting = false;
    span.seq = spanSeq(span.len);
    span.expected = span.phase === "fwd" ? span.seq.join("") : span.seq.slice().reverse().join("");
    $("#spanPhase").textContent = (span.phase === "fwd" ? "正背" : "倒背") + " · " + span.len + " 位"
      + "（第 " + (span.attempts + 1) + " 次机会）";
    $("#spanMsg").textContent = "";
    $("#spanStage").textContent = span.seq.join(" ");
    $("#spanStage").classList.add("show");
    $("#spanInput").value = ""; $("#spanInput").disabled = true; $("#spanSubmit").disabled = true;
    clearTimeout(span.timer);
    span.timer = setTimeout(function () {
      $("#spanStage").textContent = "输入你看到的" + (span.phase === "fwd" ? "顺序" : "倒序");
      $("#spanStage").classList.remove("show");
      $("#spanInput").disabled = false; $("#spanSubmit").disabled = false;
      span.accepting = true;
      span.t0 = Date.now();
      $("#spanInput").focus();
    }, 1600);
  }
  function spanErr(got, expected) {
    if (!got) return "empty";
    if (got.length < expected.length) return "omission";
    if (got.length > expected.length) return "intrusion";
    return "order";
  }
  function submitSpan() {
    if (!span || !span.accepting) return;
    span.accepting = false;
    $("#spanInput").disabled = true; $("#spanSubmit").disabled = true;
    var got = $("#spanInput").value.replace(/\D/g, "");
    var ok = got === span.expected;
    span.trials.push({ phase: span.phase, len: span.len, attempt: span.attempts + 1,
      correct: ok, rtMs: span.t0 ? Date.now() - span.t0 : null,
      expected: span.expected, response: got, errorType: ok ? null : spanErr(got, span.expected) });
    if (ok) {
      if (span.phase === "fwd") span.maxFwd = Math.max(span.maxFwd, span.len);
      else span.maxBack = Math.max(span.maxBack, span.len);
      $("#spanMsg").textContent = "正确。" + (span.phase === "fwd" ? " 加一位。" : " 再加一位。");
      span.len++; span.attempts = 0;
      setTimeout(askSpan, 800);
    } else {
      span.attempts++;
      $("#spanMsg").textContent = "不对，正确是 " + span.expected + "。" + (span.attempts >= 2 ? "" : " 还有一次机会。");
      if (span.attempts >= 2) {
        if (span.phase === "fwd") setTimeout(endSpanPhase, 900);
        else setTimeout(finishSpan, 900);
      } else setTimeout(askSpan, 900);
    }
  }
  function endSpanPhase() {
    span.phase = "back"; span.len = 3; span.attempts = 0;
    $("#spanMsg").textContent = "正背最高 " + span.maxFwd + " 位。接下来倒背：把数字从后往前输入。";
    setTimeout(askSpan, 1000);
  }
  function finishSpan() {
    if (!span || span.finished) return;
    span.finished = true;
    clearTimeout(span.timer);
    var st = store();
    var rts = span.trials.map(function (t) { return t.rtMs; }).filter(function (x) { return x != null && x > 0; });
    var thF = COG.spanThreshold(span.trials, "fwd");
    var thB = COG.spanThreshold(span.trials, "back");
    st.span = { fwd: span.maxFwd, back: span.maxBack, fwdThreshold: thF ? thF.theta : null,
      backThreshold: thB ? thB.theta : null, fwdSe: thF ? thF.se : null, backSe: thB ? thB.se : null,
      trials: span.trials,
      medianSec: rts.length ? Math.round(COG.median(rts) / 100) / 10 : null,
      rtCv: rts.length > 1 ? Math.round(COG.robustCv(rts) * 100) / 100 : null };
    st.at = Date.now(); save(st);
    $("#spanPlay").hidden = true; $("#spanIdle").hidden = false;
    $("#spanDone").textContent = "已记录：正背 " + span.maxFwd + " 位 / 倒背 " + span.maxBack + " 位";
    refreshStatus();
  }

  /* ---------------- 矩阵与数列 ---------------- */
  function glyph(shape, count) {
    var s = "";
    for (var i = 0; i < count; i++) s += shape;
    return s;
  }
  function startMatrix() {
    mx = { items: COG.makeItems(seedOf()), idx: 0, correct: 0, times: [], t0: 0, locked: false, log: [] };
    $("#matrixIdle").hidden = true; $("#matrixPlay").hidden = false;
    $("#matrixDone").textContent = "";
    renderMatrix();
  }
  function renderMatrix() {
    var it = mx.items[mx.idx];
    mx.locked = false; mx.t0 = Date.now();
    $("#matrixCount").textContent = "第 " + (mx.idx + 1) + " / " + mx.items.length + " 题";
    var h = "";
    if (it.kind === "matrix") {
      h = '<div class="mgrid">';
      for (var r = 0; r < 3; r++) for (var c = 0; c < 3; c++) {
        var cell = it.grid[r][c];
        h += (r === 2 && c === 2)
          ? '<div class="mcell q">?</div>'
          : '<div class="mcell">' + glyph(cell.shape, cell.count) + "</div>";
      }
      h += '</div><p class="tiny">每一行形状相同，每一列数量递增；选右下角。</p>';
    } else {
      h = '<div class="seqline">' + it.seq.join("，") + "，<b>?</b></div><p class=\"tiny\">找数列的下一个数。</p>";
    }
    h += '<div class="mopts">' + it.options.map(function (o, i) {
      var label = it.kind === "matrix" ? glyph(o.shape, o.count) : String(o);
      return '<button class="mopt" data-i="' + i + '">' + label + "</button>";
    }).join("") + "</div>";
    $("#matrixBody").innerHTML = h;
  }
  function answerMatrix(i) {
    if (!mx || mx.locked) return;
    mx.locked = true;
    var it = mx.items[mx.idx];
    var ok = i === it.answerIndex;
    if (ok) mx.correct++;
    var sec = (Date.now() - mx.t0) / 1000;
    mx.times.push(sec);
    mx.log.push({ id: it.id, kind: it.kind, difficulty: it.difficulty, selected: i,
      answerIndex: it.answerIndex, correct: ok, rtSec: Math.round(sec * 10) / 10 });
    $("#matrixBody").querySelectorAll(".mopt").forEach(function (b, k) {
      b.disabled = true;
      if (k === it.answerIndex) b.classList.add("ok");
      if (k === i && !ok) b.classList.add("bad");
    });
    setTimeout(function () {
      mx.idx++;
      if (mx.idx >= mx.items.length) finishMatrix();
      else renderMatrix();
    }, ok ? 550 : 900);
  }
  function finishMatrix() {
    var total = mx.items.length, avg = mx.times.reduce(function (s, x) { return s + x; }, 0) / (mx.times.length || 1);
    var p = COG.scoreMatrixPure({ correct: mx.correct, total: total });
    var st = store();
    st.matrix = { correct: mx.correct, total: total, avgSec: Math.round(avg * 10) / 10,
      medianSec: Math.round(COG.median(mx.times) * 10) / 10,
      rtCv: Math.round(COG.robustCv(mx.times) * 100) / 100,
      seAcc: p.seAcc, wilsonLow: p.wilsonLow, wilsonHigh: p.wilsonHigh, reliability: p.reliability,
      log: mx.log };
    st.at = Date.now(); save(st);
    $("#matrixPlay").hidden = true; $("#matrixIdle").hidden = false;
    $("#matrixDone").textContent = "已记录：" + mx.correct + "/" + total + " 正确，平均 " + st.matrix.avgSec + " 秒/题";
    refreshStatus();
  }

  /* ---------------- 状态与结果 ---------------- */
  function refreshStatus() {
    var st = store();
    var d1 = !!st.game2048, d2 = !!st.span, d3 = !!st.matrix;
    $("#cogP1").textContent = d1 ? "2048 ✓" : "2048 未完成";
    $("#cogP2").textContent = d2 ? "数字广度 ✓" : "数字广度 未完成";
    $("#cogP3").textContent = d3 ? "矩阵 ✓" : "矩阵 未完成";
    $("#cogP1").classList.toggle("done", d1); $("#cogP2").classList.toggle("done", d2); $("#cogP3").classList.toggle("done", d3);
    if (st.game2048) $("#g2048Done").textContent = "已记录：" + st.game2048.maxTile + " 最大块 / "
      + st.game2048.score + " 分 / " + st.game2048.moves + " 步";
    if (st.span) $("#spanDone").textContent = "已记录：正背 " + st.span.fwd + " 位 / 倒背 " + st.span.back + " 位";
    if (st.matrix) $("#matrixDone").textContent = "已记录：" + st.matrix.correct + "/" + st.matrix.total
      + " 正确，平均 " + st.matrix.avgSec + " 秒/题";
    refreshAgeNote();
    renderResult();
    if (d1 && d2 && d3 && !refreshStatus.scrolled) {
      refreshStatus.scrolled = true;
      setTimeout(function () {
        var box = $("#cogResult");
        if (box && box.scrollIntoView) box.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 120);
    }
  }

  function buildCore() {
    var b = null;
    try { b = JSON.parse(localStorage.getItem("xs_birth") || "null"); } catch (e) {}
    if (!b || !b.date) return null;
    var d = b.date.split("-"), y = +d[0], m = +d[1], dd = +d[2];
    if (y < 1900 || y > 2100) return null;
    var h = 12, mi = 0;
    if (b.time) { var t = b.time.split(":"); h = +t[0]; mi = +t[1] || 0; }
    return XS.cal.buildPillars(y, m, dd, h, mi, {
      gender: b.gender || "男", longitude: b.lon == null ? null : b.lon,
      trueSolar: !!(b.trueSolar && b.lon != null)
    });
  }

  function renderResult() {
    var st = store();
    var box = $("#cogResult");
    var all = st.game2048 && st.span && st.matrix;
    if (!all) {
      box.hidden = false;
      box.innerHTML = '<div class="cogresult-empty"><h3>结果还差一局</h3><p>三局都记录后，这里会给四维分数与一个娱乐性区间。已经完成的不会丢。</p></div>';
      return;
    }
    var savedJ = null;
    try { savedJ = JSON.parse(localStorage.getItem("xs_jung_result") || "null"); } catch (e) {}
    var b = birthObj(), age = COG.ageYears(b);
    var an = COG.analyze(st, savedJ && savedJ.res, buildCore(), { age: age });
    var d = an.dims, e = an.estimate || {}, ai = an.ageInfo, q = an.quality;
    var exp = ai && ai.expected ? ai.expected : null;
    var hasEst = e.index != null && e.low != null && e.high != null;
    function bar(label, v, note) {
      var has = v != null && isFinite(v);
      return '<div class="crbar"><span>' + label + '</span><div class="track"><i style="width:'
        + (has ? Math.max(2, Math.min(100, v)) : 0) + '%"></i></div><b>' + (has ? Math.round(v) : "—")
        + "</b><em>" + (note || "") + "</em></div>";
    }
    var ageLine;
    if (!ai) {
      ageLine = '<div class="cogage">未填生日：按成人基准。去「命盘」填出生日期后，会自动按同龄基线校正。</div>';
    } else if (ai.eligible === false) {
      ageLine = '<div class="cogage"><b>' + ai.years + ' 岁</b> · 7 岁以下只记录过程，不出分。题面与触屏操作还没有为这个年龄做控制。</div>';
    } else {
      ageLine = '<div class="cogage"><b>' + ai.years + ' 岁</b> · ' + esc(ai.band)
        + ' 同龄基线（50 = 同龄典型）' + (ai.capped ? " · 已按 80 岁上限" : "")
        + '<span>' + esc(ai.ops) + "</span></div>";
    }
    var gvNote = "最大块 " + st.game2048.maxTile + " · " + st.game2048.moves + " 步"
      + (st.game2048.medianSec != null ? " · 决策 " + st.game2048.medianSec + "s" : "")
      + (exp ? " · 同龄预期 " + Math.round(exp.gv) : "");
    var fT = st.span.fwdThreshold, bT = st.span.backThreshold;
    var spanNote = "正背 " + (fT != null ? fT : st.span.fwd) + " / 倒背 " + (bT != null ? bT : st.span.back)
      + (fT != null || bT != null ? "（logistic 阈限）" : "") + (exp ? " · 同龄预期 " + Math.round(exp.wm) : "");
    var speedNote = (st.game2048.medianSec != null ? "2048 决策中位 " + st.game2048.medianSec + "s" : "平均 " + st.matrix.avgSec + " 秒/题")
      + (exp ? " · 同龄预期 " + Math.round(exp.speed) : "");
    var rangeHtml = hasEst
      ? '<div class="iqband"><b>' + e.low + '–' + e.high + '</b><span>' + (ai ? "同龄内部区间（90% 模型内）" : "娱乐性推测区间") + '</span></div>'
      : '<div class="iqband"><b>—</b><span>' + (ai && ai.eligible === false ? "7 岁以下不出分" : "有效领域不足") + '</span></div>';
    var metaHtml = hasEst
      ? '<p>' + (ai ? "同龄综合指数 <b>" + e.index + "</b>（50 = 同龄典型），模型内百分位 <b>" + e.percentile + "</b>。" : "综合指数 <b>" + e.index + "</b> / 100，约第 <b>" + e.percentile + "</b> 百分位（本工具内部锚点）。") + "</p>"
        + "<p>对应标签：" + esc(e.band) + "。" + (ai ? "年龄基线是 7–80 岁发展曲线的近似，不是实测常模；" : "")
        + "这不是 IQ 测试：没有人群常模、没有计时环境控制，误差很大，只用来观察自己的相对强弱。</p>"
      : "<p>本次不出总指数：" + (ai && ai.eligible === false ? "7 岁以下只记录过程。" : "有效领域少于两个。") + "</p>"
        + "<p>这不是 IQ 测试；没有人群常模时，单项也只是一段内部参照。</p>";
    var rel = an.reliability || {};
    var relText = ["gf", "gv", "wm", "speed"].map(function (k) {
      return ({ gf: "Gf", gv: "Gv", wm: "WM", speed: "Gs" })[k] + " "
        + (rel[k] == null ? "—" : Math.round(rel[k] * 100) + "%");
    }).join(" · ");
    var qualityHtml = "";
    if (q && q.flags && q.flags.length) {
      qualityHtml = '<div class="cogquality ' + (q.level === "blocked" ? "blocked" : "") + '"><b>质量提示</b><ul>'
        + q.flags.map(function (f) { return "<li>" + esc(f.label) + "</li>"; }).join("") + "</ul></div>";
    }
    box.hidden = false;
    box.innerHTML = '<div class="cogresult-head"><p class="kicker">认知侧写</p><h2>你不是一个数字，<br>但这四个方向可以看出形状。</h2></div>'
      + ageLine
      + '<div class="iqbox">' + rangeHtml
      + '<div class="iqmeta">' + metaHtml + "</div></div>"
      + '<div class="crdims">' + bar("抽象推理 Gf", d.gf, "矩阵 " + (an.detail.matrix ? an.detail.matrix.acc + "%" : "未完成") + (exp ? " · 同龄预期 " + Math.round(exp.gf) : ""))
      + bar("空间规划 Gv", d.gv, gvNote)
      + bar("工作记忆 WM", d.wm, spanNote)
      + bar("处理速度", d.speed, speedNote) + "</div>"
      + qualityHtml
      + '<p class="tiny">可靠度估计：' + relText + "；复合 SEM " + (e.seT != null ? e.seT + " T" : "—") + "。</p>"
      + '<div class="cogfit"><h3>和人格对一下</h3>' + (an.fit.lines || []).map(function (t) { return "<p>" + esc(t) + "</p>"; }).join("")
      + (an.fit.score != null ? '<p class="tiny">吻合度 ' + an.fit.score + "%（只数能对照的项，不是心理测量分数）</p>" : "") + "</div>"
      + (an.bazi ? '<div class="cogfit"><h3>和盘面对一下</h3><p>' + esc(an.bazi.text) + "</p></div>" : "")
      + '<button class="linkbtn" id="cogReset">清空三局记录，重玩</button>'
      + '<button class="linkbtn" id="cogToSynth">去「合参」看三域递归评价</button>';
    $("#cogReset").addEventListener("click", function () {
      localStorage.removeItem(KEY);
      if (g2048) g2048.play = false;
      g2048 = span = mx = null;
      refreshStatus.scrolled = false;
      $("#g2048Play").hidden = true; $("#g2048Idle").hidden = false;
      $("#spanPlay").hidden = true; $("#spanIdle").hidden = false;
      $("#matrixPlay").hidden = true; $("#matrixIdle").hidden = false;
      refreshStatus();
    });
    var toSynth = $("#cogToSynth");
    if (toSynth) toSynth.addEventListener("click", function () {
      if (XS.app && XS.app.showView) XS.app.showView("synth");
    });
  }

  /* ---------------- 绑定 ---------------- */
  function mount() {
    if (mounted) { refreshStatus(); return; }
    mounted = true;
    $("#g2048Start").addEventListener("click", start2048);
    $("#g2048End").addEventListener("click", function () { finish2048("手动结束"); });
    $("#g2048Board").addEventListener("touchstart", function (e) {
      if (!g2048) return;
      g2048.touch = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    }, { passive: true });
    $("#g2048Board").addEventListener("touchend", function (e) {
      if (!g2048 || !g2048.touch) return;
      var dx = e.changedTouches[0].clientX - g2048.touch.x;
      var dy = e.changedTouches[0].clientY - g2048.touch.y;
      g2048.touch = null;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
      move2048(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : (dy > 0 ? "down" : "up"));
    }, { passive: true });
    document.querySelectorAll(".padrow [data-dir]").forEach(function (b) {
      b.addEventListener("click", function () { move2048(b.dataset.dir); });
    });
    document.addEventListener("keydown", function (e) {
      if (!g2048 || !g2048.play) return;
      if (!$("#view-cog").classList.contains("on")) return;
      if (/INPUT|TEXTAREA/.test(document.activeElement.tagName)) return;
      var k = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down" }[e.key];
      if (k) { e.preventDefault(); move2048(k); }
    });

    $("#spanStart").addEventListener("click", startSpan);
    $("#spanSubmit").addEventListener("click", submitSpan);
    $("#spanInput").addEventListener("keydown", function (e) { if (e.key === "Enter") submitSpan(); });
    $("#spanEnd").addEventListener("click", function () { if (span) finishSpan(); });

    $("#matrixStart").addEventListener("click", startMatrix);
    $("#matrixBody").addEventListener("click", function (e) {
      var b = e.target.closest(".mopt");
      if (b) answerMatrix(+b.dataset.i);
    });

    refreshStatus();
  }

  XS.cogApp = { mount: mount, start2048: start2048, finish2048: finish2048, move2048: move2048,
    startSpan: startSpan, finishSpan: finishSpan, startMatrix: startMatrix, renderResult: renderResult,
    store: store };
})(typeof window !== "undefined" ? window : globalThis);
