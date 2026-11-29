/* 玄枢 · 荣格八维（主推模块，JS 版）
 * 24 题 × 5 点量表；输出：八维分数、主轴/辅助/第三/盲点、分化度 D、
 * 十六型对照、命盘先验对照。叙述由「模板库 + seed」组合，同一个人稳定、不同人不同。
 */
(function (root) {
  "use strict";
  var XS = root.XS || (root.XS = {});

  var FUNCS = ["Ni", "Ne", "Si", "Se", "Ti", "Te", "Fi", "Fe"];
  var FUNC_NAME = { Ni: "内倾直觉", Ne: "外倾直觉", Si: "内倾感觉", Se: "外倾感觉",
                    Ti: "内倾思考", Te: "外倾思考", Fi: "内倾情感", Fe: "外倾情感" };
  var JUDGING = ["Ti", "Te", "Fi", "Fe"];
  var PERCEIVING = ["Ni", "Ne", "Si", "Se"];

  var ITEMS = [
    ["Ni1", "Ni", "我常在事情发生前就隐约知道结局，事后能说清是怎么感觉到的。"],
    ["Ni2", "Ni", "我会把零散信息自动收拢成一个整体图景，而不是逐条记住。"],
    ["Ni3", "Ni", "我更容易被「这件事的深层意义」吸引，而不是它当下的用处。"],
    ["Ne1", "Ne", "一个话题能让我瞬间联想到五六个不相关的方向。"],
    ["Ne2", "Ne", "我喜欢同时开很多个头，享受可能性多于收尾。"],
    ["Ne3", "Ne", "别人说一件事，我第一反应是「那如果换个前提会怎样」。"],
    ["Si1", "Si", "我能清楚记得某次经历的具体细节（气味、光线、顺序）。"],
    ["Si2", "Si", "我倾向用验证过的方法做事，不喜欢临时换流程。"],
    ["Si3", "Si", "身体不舒服或环境变化，我会比别人更早察觉。"],
    ["Se1", "Se", "我反应快，现场变化能立刻跟上并动手。"],
    ["Se2", "Se", "我更喜欢真实可触的东西，而不是讨论概念。"],
    ["Se3", "Se", "压力大时我更想去做点什么（运动、动手），而不是坐着想。"],
    ["Ti1", "Ti", "我会为了「逻辑上说得通」去拆解一个说法，哪怕它结论没错。"],
    ["Ti2", "Ti", "我自己的判断体系比外部权威更重要。"],
    ["Ti3", "Ti", "解释一件事时，我常先定义概念再往下讲。"],
    ["Te1", "Te", "我习惯把目标拆成步骤、定截止时间、看结果。"],
    ["Te2", "Te", "效率低下的流程会让我很难受，我会直接去改它。"],
    ["Te3", "Te", "我评估方案时先看成本和产出，而不是它漂不漂亮。"],
    ["Fi1", "Fi", "什么事对不对，我内心有很硬的底线，说不清但改不了。"],
    ["Fi2", "Fi", "我会因为一件事不符合我的价值观而放弃实际好处。"],
    ["Fi3", "Fi", "我更在意自己是否真诚，而不是别人是否满意。"],
    ["Fe1", "Fe", "进一个房间我能立刻感到气氛，并会去调整它。"],
    ["Fe2", "Fe", "别人情绪不好时我会先照顾场面，再处理事情。"],
    ["Fe3", "Fe", "我容易因为群体的期待而改变自己的表达方式。"]
  ];

  /* 2.0 增补：O/B 与 A/H 两组偏好各 2 题（共 8 题），拼成 32 题版。
   * 说明：64 型框架（8 外显气质 × 8 互动模式）来自荣格斯公开理论页；
   * 本工具按公开描述独立实现，不是官方量表，也不代表其评分参数。 */
  var EXTRA = [
    ["O1", "O", "进一个陌生场合，我先注意到具体的人或物，而不是整体气氛。"],
    ["O2", "O", "我能把一件事从它的背景里单独拎出来看，不让场合影响判断。"],
    ["B1", "B", "我更容易先感到一个地方的整体气氛，而不是某个具体细节。"],
    ["B2", "B", "理解一件事，我要连着它所在的环境一起看，单拎出来会失真。"],
    ["A1", "A", "我倾向先定原则，再用同一套标准处理不同场合。"],
    ["A2", "A", "对错我要求跨场合一致，不因为对象不同就改口径。"],
    ["H1", "H", "同一件事换个场合，我的处理方式会跟着变。"],
    ["H2", "H", "遇到冲突我先看关系和处境，而不是先套规则。"]
  ];
  var ALL_ITEMS = ITEMS.concat(EXTRA);

  /* ---------- 64 型：8 外显气质 × 8 互动模式（荣格斯公开框架） ---------- */
  var FAMILY_NAME = { ENT: "开拓者", INT: "思想者", ENF: "宣讲者", INF: "理想者",
                      ISF: "支持者", ESF: "社交家", IST: "实操者", EST: "企业家" };
  var MODE_NAME = { JBH: "灵活效能型", JOH: "圆融自持型", JBA: "周全践行型", JOA: "计划规则型",
                    PBH: "变通适应型", POH: "求同寻趣型", PBA: "情境表达型", POA: "自我风格型" };
  var MODES = ["JBH", "JOH", "JBA", "JOA", "PBH", "POH", "PBA", "POA"];
  var TYPE64_NAMES = {
    ENT: { JBH: "总设计师", JOH: "宏图伟业", JBA: "指点江山", JOA: "霸道总裁", PBH: "头脑风暴", POH: "领异标新", PBA: "未来史学家", POA: "辩论高手" },
    INT: { JBH: "冷峻掌门", JOH: "内圣外王", JBA: "运筹帷幄", JOA: "铁腕书记", PBH: "辩证大师", POH: "格物致知", PBA: "奇思妙想", POA: "逻辑学家" },
    ENF: { JBH: "大爱无疆", JOH: "社交名士", JBA: "为爱而战", JOA: "传道解惑", PBH: "革命勇者", POH: "随性不拘", PBA: "未来狂想者", POA: "古灵精怪" },
    INF: { JBH: "优雅平和", JOH: "润物无声", JBA: "梦幻仙灵", JOA: "心灵引路人", PBH: "乌托邦理想者", POH: "傲骨文人", PBA: "心有洞天", POA: "宁静哲思" },
    ISF: { JBH: "温柔体贴", JOH: "宅心仁厚", JBA: "倾情守护", JOA: "传统持家", PBH: "寄情山水", POH: "心灵手巧", PBA: "小王子/小公主", POA: "即兴歌者" },
    ESF: { JBH: "守成安心", JOH: "古道热肠", JBA: "热情周到", JOA: "一家之长", PBH: "江湖侠士", POH: "绿林好汉/啦啦队长", PBA: "演艺达人", POA: "激情四射" },
    IST: { JBH: "脚踏实地", JOH: "老成持重", JBA: "一丝不苟", JOA: "钢铁卫士", PBH: "技艺多端", POH: "能工巧匠", PBA: "大侦探", POA: "庖丁解牛" },
    EST: { JBH: "殖产兴业", JOH: "当家作主", JBA: "大将之才", JOA: "正风肃纪", PBH: "推销能手", POH: "探险家", PBA: "机言敏行", POA: "运动健将" }
  };
  var FAMILIES = ["ENT", "INT", "ENF", "INF", "ISF", "ESF", "IST", "EST"];

  var TYPE_STACKS = {
    INTJ: ["Ni", "Te", "Fi", "Se"], INTP: ["Ti", "Ne", "Si", "Fe"],
    ENTJ: ["Te", "Ni", "Se", "Fi"], ENTP: ["Ne", "Ti", "Fe", "Si"],
    INFJ: ["Ni", "Fe", "Ti", "Se"], INFP: ["Fi", "Ne", "Si", "Te"],
    ENFJ: ["Fe", "Ni", "Se", "Ti"], ENFP: ["Ne", "Fi", "Te", "Si"],
    ISTJ: ["Si", "Te", "Fi", "Ne"], ISFJ: ["Si", "Fe", "Ti", "Ne"],
    ESTJ: ["Te", "Si", "Ne", "Fi"], ESFJ: ["Fe", "Si", "Ne", "Ti"],
    ISTP: ["Ti", "Se", "Ni", "Fe"], ISFP: ["Fi", "Se", "Ni", "Te"],
    ESTP: ["Se", "Ti", "Fe", "Ni"], ESFP: ["Se", "Fi", "Te", "Ni"]
  };

  var DESC = {
    Ni: "把碎片收成一个远景，先看到「会走向哪」，再回头补路径",
    Ne: "向外发散，一个点炸出一片可能性，擅长开局不擅长收口",
    Si: "用过去的实感做标尺，稳、准、可复现，但怕突变",
    Se: "活在当下的现场感，反应快、手上有准头",
    Ti: "向内建模型，先要自洽再谈有用",
    Te: "向外要结果，拆步骤、定指标、推着事情落地",
    Fi: "向内守价值，说不清但底线极硬",
    Fe: "向外读气氛，先让人舒服再谈对错"
  };
  var BLIND = {
    Ni: "看不到远期走向，容易被眼前的事牵着走",
    Ne: "选项一多就僵住，不敢开新局",
    Si: "细节和历史经验存不住，重复踩同一个坑",
    Se: "现场反应慢半拍，身体与环境信号接收迟",
    Ti: "讲不清「为什么」，只能靠感觉或权威拍板",
    Te: "落不了地，计划永远停在想法阶段",
    Fi: "不知道自己真正要什么，容易被别人定义",
    Fe: "读不懂场面，话一出口就得罪人"
  };
  var AUX_ACTION = {
    Ni: "每次做完一件事，写三行「这件事三个月后会引到哪里」",
    Ne: "给自己设「三个备选方案」的硬规矩，逼自己发散",
    Si: "把重复性流程写成清单，减少临场发挥",
    Se: "每周安排一次必须动手、必须当下反应的活动",
    Ti: "争论前先把定义写下来，再谈结论",
    Te: "任何想法当天写下一步和截止时间",
    Fi: "每周写一次「我真正想要的是什么」，不许写别人期待",
    Fe: "重要对话前先预判对方情绪，再决定说法"
  };
  var COMBO = {
    "Ni+Te": ["战略执行型", "长期规划与落地"], "Ni+Fe": ["洞察共情型", "看懂人并带人"],
    "Ni+Ti": ["深潜分析型", "把复杂系统讲清楚"], "Ni+Fi": ["价值洞察型", "为意义做事"],
    "Ne+Ti": ["发散解构型", "新点子+逻辑校验"], "Ne+Fi": ["创意价值型", "把想象变成有温度的东西"],
    "Ne+Te": ["机会落地型", "抓机会并能推进"], "Ne+Fe": ["连接激发型", "把人和想法连起来"],
    "Si+Te": ["稳健执行型", "把复杂流程做稳"], "Si+Fe": ["照料秩序型", "把人和事都安排好"],
    "Si+Ti": ["精工校验型", "抠细节抠到对"], "Si+Fi": ["守护传统型", "守住该守的东西"],
    "Se+Ti": ["现场拆解型", "边干边修"], "Se+Te": ["冲锋结果型", "拿结果"],
    "Se+Fi": ["体验审美型", "把当下做美"], "Se+Fe": ["场面掌控型", "现场气氛与节奏"]
  };

  var TEMPLATE = {
    open: [
      "这套结果不是给你贴标签，是给你一张「功能地图」。",
      "先说清楚：八维不是八个分数，是八种「处理世界的方式」，分数只反映你当前用哪几把刀最顺手。",
      "下面按「主轴—辅助—盲点—发展」四段走，你可以只看跟自己对得上的部分。"
    ],
    dominant: [
      "你的主轴是 {dom}（{dom_name}）：{dom_desc}。这不是「你擅长什么」，而是「你不自觉地先做什么」——它往往在你没意识到的时候已经启动了。",
      "{dom} 在你身上是默认档：别人要刻意才能做到的事，你是顺手。代价是它太好用，导致你很少练别的。",
      "主轴 {dom} 的意思是：遇到新问题，你脑子里第一个亮起来的开关是它，而不是别的七个。"
    ],
    aux: [
      "辅助轴是 {aux}（{aux_name}）：{aux_desc}。主轴负责「往哪看」，辅助负责「怎么落地」。你的组合是 {dom}+{aux}，属于 {combo_style}。",
      "真正决定你做事手感的不是主轴，是 {dom} 和 {aux} 的配合：一个给方向，一个给方法。这对组合让你在 {combo_field} 上比同龄人顺。"
    ],
    blind: [
      "盲点在 {blind}（{blind_name}）：{blind_desc}。这不是缺陷，是你把资源全押在 {dom} 上的必然结果。",
      "最低分是 {blind}，意味着压力来的时候你会「退化」到这里——不是变成另一个人，是变成更粗糙的自己。",
      "你可能一直觉得自己「这方面不行」，其实不是不行，是从来没分配注意力给 {blind_name}。"
    ],
    diff: [
      "分化度 D={d}：{d_text}",
      "八维极差 / 最高分 = {d}，{d_text}"
    ],
    dev: [
      "接下来三个月最划算的一件事：把 {aux} 从「会用」练到「敢用」，具体做法是 {aux_action}。",
      "别急着补盲点。先把 {aux} 用熟，比硬补 {blind} 见效快——盲点靠「借人」比靠「自修」便宜。",
      "你的成长路径不是「变成全能」，是「主轴更利、辅助更稳、盲点外包」。{blind} 这块，找个人替你盯。"
    ]
  };

  /* ---------- SHA-256（只为 seed 稳定，不涉安全） ---------- */
  function sha256(str) {
    var K = [0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
      0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
      0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
      0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
      0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
      0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
      0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
      0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2];
    var H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    var bytes = [];
    for (var i = 0; i < str.length; i++) {
      var c = str.charCodeAt(i);
      if (c < 0x80) bytes.push(c);
      else if (c < 0x800) bytes.push(0xc0 | (c >> 6), 0x80 | (c & 63));
      else if (c < 0xd800 || c >= 0xe000) bytes.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
      else {
        i++;
        var c2 = 0x10000 + ((c - 0xd800) << 10) + (str.charCodeAt(i) - 0xdc00);
        bytes.push(0xf0 | (c2 >> 18), 0x80 | ((c2 >> 12) & 63), 0x80 | ((c2 >> 6) & 63), 0x80 | (c2 & 63));
      }
    }
    var l = bytes.length * 8;
    bytes.push(0x80);
    while (bytes.length % 64 !== 56) bytes.push(0);
    for (var i2 = 7; i2 >= 0; i2--) bytes.push((l / Math.pow(2, i2 * 8)) & 255);
    function rotr(x, n) { return (x >>> n) | (x << (32 - n)); }
    for (var off = 0; off < bytes.length; off += 64) {
      var w = new Array(64);
      for (var t = 0; t < 16; t++) {
        w[t] = (bytes[off + t * 4] << 24) | (bytes[off + t * 4 + 1] << 16) | (bytes[off + t * 4 + 2] << 8) | bytes[off + t * 4 + 3];
      }
      for (var t2 = 16; t2 < 64; t2++) {
        var s0 = rotr(w[t2 - 15], 7) ^ rotr(w[t2 - 15], 18) ^ (w[t2 - 15] >>> 3);
        var s1 = rotr(w[t2 - 2], 17) ^ rotr(w[t2 - 2], 19) ^ (w[t2 - 2] >>> 10);
        w[t2] = (w[t2 - 16] + s0 + w[t2 - 7] + s1) >>> 0;
      }
      var a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
      for (var t3 = 0; t3 < 64; t3++) {
        var S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
        var ch = (e & f) ^ (~e & g);
        var temp1 = (h + S1 + ch + K[t3] + w[t3]) >>> 0;
        var S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        var maj = (a & b) ^ (a & c) ^ (b & c);
        var temp2 = (S0 + maj) >>> 0;
        h = g; g = f; f = e; e = (d + temp1) >>> 0;
        d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
      }
      H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0; H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0;
      H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0; H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0;
    }
    return H.map(function (x) { return ("00000000" + x.toString(16)).slice(-8); }).join("");
  }

  /** 小型确定性 PRNG（xorshift32），保证同 seed 同措辞。 */
  function rng(seedStr) {
    var h = sha256(seedStr || "anon");
    var s = parseInt(h.slice(0, 8), 16) || 1;
    return function () {
      s ^= s << 13; s >>>= 0;
      s ^= s >>> 17;
      s ^= s << 5; s >>>= 0;
      return s / 4294967296;
    };
  }
  function pick(rand, arr) { return arr[Math.floor(rand() * arr.length) % arr.length]; }
  function fmt(str, map) {
    return str.replace(/\{(\w+)\}/g, function (m, k) { return map[k] == null ? m : map[k]; });
  }

  function scoreAnswers(answers) {
    var raw = {}, cnt = {};
    FUNCS.forEach(function (f) { raw[f] = 0; cnt[f] = 0; });
    ITEMS.forEach(function (it) {
      raw[it[1]] += answers[it[0]] || 3;
      cnt[it[1]] += 1;
    });
    var out = {};
    FUNCS.forEach(function (f) { out[f] = raw[f] / cnt[f]; });
    return out;
  }

  /** O/B、A/H 两组偏好：各 2 题，取均值差，差值即偏好强度（-4…4）。 */
  function scoreBipolar(answers) {
    var m = {}, cnt = { O: 0, B: 0, A: 0, H: 0 };
    ["O", "B", "A", "H"].forEach(function (k) { m[k] = 0; });
    EXTRA.forEach(function (it) { m[it[1]] += answers[it[0]] == null ? 3 : answers[it[0]]; cnt[it[1]]++; });
    ["O", "B", "A", "H"].forEach(function (k) { m[k] = m[k] / cnt[k]; });
    var dOB = m.O - m.B, dHA = m.A - m.H;
    return {
      O: m.O, B: m.B, A: m.A, H: m.H,
      obSide: dOB >= 0 ? "O" : "B", obDiff: dOB,
      haSide: dHA >= 0 ? "A" : "H", haDiff: dHA,
      obPct: Math.max(2, Math.min(98, 50 + dOB / 4 * 50)),
      haPct: Math.max(2, Math.min(98, 50 + dHA / 4 * 50))
    };
  }

  /** 六字母 64 型：E/I + N/S + T/F（外显气质）+ J/P + O/B + H/A（互动模式）。 */
  function type64(adj, ob) {
    var dom = Object.keys(adj).sort(function (a, b) { return adj[b] - adj[a]; })[0];
    var e = ("Se Ne Te Fe".split(" ").indexOf(dom) >= 0) ? "E" : "I";
    var n = ((adj.Ni + adj.Ne) / 2 >= (adj.Si + adj.Se) / 2) ? "N" : "S";
    var t = ((adj.Ti + adj.Te) / 2 >= (adj.Fi + adj.Fe) / 2) ? "T" : "F";
    var jp = ((adj.Te + adj.Fe) >= (adj.Se + adj.Ne)) ? "J" : "P";
    var family = e + n + t;
    var mode = jp + ob.obSide + ob.haSide;
    return {
      code: family + mode, family: family, familyName: FAMILY_NAME[family] || "",
      mode: mode, modeName: MODE_NAME[mode] || "",
      name: (TYPE64_NAMES[family] || {})[mode] || ""
    };
  }

  /** 16 功能：感知按 O/B 比例拆分，判断按 A/H 比例拆分。 */
  function sixteenFuncs(adj, ob) {
    var oR = ob.O / Math.max(1e-9, ob.O + ob.B), aR = ob.A / Math.max(1e-9, ob.A + ob.H);
    var out = [];
    PERCEIVING.forEach(function (f) {
      out.push({ code: f + (ob.obSide === "O" ? "-O" : "-B"), base: f, side: ob.obSide,
                 score: adj[f] * (ob.obSide === "O" ? oR : 1 - oR) * 2 });
      out.push({ code: f + (ob.obSide === "O" ? "-B" : "-O"), base: f, side: ob.obSide === "O" ? "B" : "O",
                 score: adj[f] * (ob.obSide === "O" ? 1 - oR : oR) * 2 });
    });
    JUDGING.forEach(function (f) {
      out.push({ code: f + (ob.haSide === "A" ? "-A" : "-H"), base: f, side: ob.haSide,
                 score: adj[f] * (ob.haSide === "A" ? aR : 1 - aR) * 2 });
      out.push({ code: f + (ob.haSide === "A" ? "-H" : "-A"), base: f, side: ob.haSide === "A" ? "H" : "A",
                 score: adj[f] * (ob.haSide === "A" ? 1 - aR : aR) * 2 });
    });
    return out.sort(function (x, y) { return y.score - x.score; });
  }
  function confidenceOf(answers) {
    var out = {}, low = [];
    FUNCS.forEach(function (f) {
      var vals = ITEMS.filter(function (it) { return it[1] === f; })
        .map(function (it) { return answers[it[0]] == null ? 3 : answers[it[0]]; });
      var m = vals.reduce(function (a, b) { return a + b; }, 0) / vals.length;
      var sd = Math.sqrt(vals.reduce(function (a, b) { return a + (b - m) * (b - m); }, 0) / Math.max(1, vals.length - 1));
      var sem = sd / Math.sqrt(vals.length);
      var ci = 2.0 * sem;
      out[f] = { mean: m, sd: sd, ci: ci, low: ci >= 0.9 };
      if (ci >= 0.9) low.push(f);
    });
    return { byFunc: out, low: low };
  }

  /** 按人中心化：压掉「逢题就点 4」的默许偏差，保留相对高低。 */
  function ipsatize(answers, sc) {
    var all = [];
    ITEMS.forEach(function (it) { all.push(answers[it[0]] == null ? 3 : answers[it[0]]); });
    var grand = all.reduce(function (a, b) { return a + b; }, 0) / all.length;
    var adj = {};
    FUNCS.forEach(function (f) { adj[f] = 3 + (sc[f] - grand) * 0.9; });
    return adj;
  }

  /** 八维向量与十六型功能栈（4/3/2/1）的余弦相似度。 */
  function stackMatch(adj) {
    var v = FUNCS.map(function (f) { return adj[f] - 3; });
    var normV = Math.sqrt(v.reduce(function (a, b) { return a + b * b; }, 0)) || 1e-9;
    var out = Object.keys(TYPE_STACKS).map(function (t) {
      var st = TYPE_STACKS[t];
      var w = FUNCS.map(function (f) {
        var k = st.indexOf(f);
        return k < 0 ? 0 : (4 - k);
      });
      var mw = w.reduce(function (a, b) { return a + b; }, 0) / w.length;
      var wz = w.map(function (x) { return x - mw; });
      var normW = Math.sqrt(wz.reduce(function (a, b) { return a + b * b; }, 0)) || 1e-9;
      var dot = v.reduce(function (a, x, i) { return a + x * wz[i]; }, 0);
      return { type: t, sim: Math.max(0, dot / (normV * normW)) };
    });
    out.sort(function (a, b) { return b.sim - a.sim; });
    return out;
  }

  function pickAux(dom, sc) {
    var pool = JUDGING.indexOf(dom) >= 0 ? PERCEIVING : JUDGING;
    var ranked = pool.slice().sort(function (a, b) { return sc[b] - sc[a]; });
    return [ranked[0], ranked[1]];
  }

  function analyze(answers, seed) {
    var sc = scoreAnswers(answers);
    var adj = ipsatize(answers, sc);
    var conf = confidenceOf(answers);
    var ob = scoreBipolar(answers);
    var t64 = type64(adj, ob);
    var sixteen = sixteenFuncs(adj, ob);
    var order = FUNCS.slice().sort(function (a, b) { return adj[b] - adj[a]; });
    var dom = order[0];
    var auxTer = pickAux(dom, adj), aux = auxTer[0], ter = auxTer[1];
    var blind = order[order.length - 1];
    var top = sc[dom], bottom = sc[blind];
    var D = (top - bottom) / Math.max(top, 1e-6);
    var dLevel, dText;
    if (D >= 0.45) { dLevel = "高分化"; dText = "主轴非常清楚，代价是其他功能明显生疏，遇事容易一条道走到黑"; }
    else if (D >= 0.25) { dLevel = "中分化"; dText = "主轴清楚但仍有弹性，是最舒服的区间：有手感也不僵"; }
    else { dLevel = "低分化"; dText = "八维分不开，说明还在「样样通、样样松」的阶段，先选一个主攻比补短板重要"; }

    var missing = 0;
    ALL_ITEMS.forEach(function (it) { if (answers[it[0]] == null) missing++; });
    var consistency = Math.max(0, 1 - missing / ALL_ITEMS.length * 0.6 - (D < 0.1 ? 0.2 : 0));

    var matches = stackMatch(adj);
    var guess = matches[0] && matches[0].sim > 0.05 ? matches[0].type : "未定型";
    var combo = COMBO[dom + "+" + aux] || ["混合型", "跨域整合"];
    var rand = rng(seed);
    var vars = {
      dom: dom, dom_name: FUNC_NAME[dom], dom_desc: DESC[dom],
      aux: aux, aux_name: FUNC_NAME[aux], aux_desc: DESC[aux],
      blind: blind, blind_name: FUNC_NAME[blind], blind_desc: BLIND[blind],
      d: D.toFixed(2), d_text: dText,
      combo_style: combo[0], combo_field: combo[1],
      aux_action: AUX_ACTION[aux]
    };
    var narrative = [
      pick(rand, TEMPLATE.open),
      fmt(pick(rand, TEMPLATE.dominant), vars),
      fmt(pick(rand, TEMPLATE.aux), vars),
      fmt(pick(rand, TEMPLATE.diff), vars),
      fmt(pick(rand, TEMPLATE.blind), vars),
      fmt(pick(rand, TEMPLATE.dev), vars),
      "参照十六型：" + guess + "（功能栈 " + (TYPE_STACKS[guess] || []).join("/") + "）。这只是对照，不是结论——" +
        "你的实际排序是 " + order.slice(0, 4).join("/") + "，与标准栈的差异本身就是信息。",
      "64 型定位：" + t64.code + " " + t64.name + "（" + t64.family + " " + t64.familyName + " × " + t64.mode + " " + t64.modeName + "）。六字母 = 外显气质（E/I·N/S·T/F）+ 互动方式（J/P·O/B·H/A）；按公开框架独立推算，不是官方量表结论。",
      "感知偏 " + (ob.obSide === "O" ? "主体（O）：先抓焦点对象，能把事从背景里拎出来" : "背景（B）：连着场域读信息，先顾整体气氛")
        + "；判断偏 " + (ob.haSide === "A" ? "分析（A）：先定原则，跨场合保持一致" : "整体（H）：看关系与处境，随场合调口径")
        + "。两项强度分别 " + ob.obDiff.toFixed(1) + " / " + ob.haDiff.toFixed(1) + "（范围 −4…4，越接近 0 越居中）。",
      conf.low.length
        ? "注意置信区间：" + conf.low.join("/") + " 的 3 道题分歧较大，轨道底部的白线已标出可能落点，先当倾向看；补答或隔周重测会更稳。"
        : "这次各维度的 3 道题内部一致，结果可当稳定倾向看；跨月重测仍建议做一次。"
    ];

    return {
      scores: sc, adjScores: adj, order: order, dominant: dom, auxiliary: aux, tertiary: ter, blind: blind,
      differentiation: D, dLevel: dLevel, typeGuess: guess, typeMatch: matches.slice(0, 3),
      consistency: consistency, narrative: narrative, comboStyle: combo[0], comboField: combo[1],
      confidence: conf.byFunc, lowConfidence: conf.low,
      type64: t64, sixteen: sixteen, obha: ob
    };
  }

  /** 盘面先验（仅对照，不替代自评）：火旺→Se/Te，金弱→Ti/Te 需练，土水重→Ni/Si。 */
  function fromChartPrior(wuxing) {
    var out = {}, fire = wuxing["火"] || 0, metal = wuxing["金"] || 0;
    var earthWater = (wuxing["土"] || 0) + (wuxing["水"] || 0);
    ITEMS.forEach(function (it) {
      var f = it[1], base = 3;
      if ((f === "Se" || f === "Te" || f === "Fe") && fire >= 25) base = 4;
      if ((f === "Ti" || f === "Te") && metal <= 5) base = 2;
      if ((f === "Ni" || f === "Si") && earthWater >= 35) base = 4;
      out[it[0]] = base;
    });
    return out;
  }

  XS.jung8 = { FUNCS: FUNCS, FUNC_NAME: FUNC_NAME, ITEMS: ITEMS, TYPE_STACKS: TYPE_STACKS,
               EXTRA: EXTRA, ALL_ITEMS: ALL_ITEMS, MODES: MODES, FAMILIES: FAMILIES,
               TYPE64_NAMES: TYPE64_NAMES, FAMILY_NAME: FAMILY_NAME, MODE_NAME: MODE_NAME,
               analyze: analyze, scoreAnswers: scoreAnswers, scoreBipolar: scoreBipolar,
               type64: type64, sixteenFuncs: sixteenFuncs,
               fromChartPrior: fromChartPrior, sha256: sha256 };
})(typeof window !== "undefined" ? window : globalThis);
