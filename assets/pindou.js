/* ===========================================================
   顺手工具箱 — 图片转拼豆图纸（本地运算，不上传图片）
   =========================================================== */
(function () {
  "use strict";

  var DATA = window.PINDOU_PAL;
  if (!DATA) return;

  var board = 29;          // 一块标准方板 29×29
  var beadMm = 5;          // MARD / midi 珠径 5 mm

  /* ---------------- 颜色空间 ---------------- */
  function lin(v) { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }

  function rgb2lab(r, g, b) {
    var R = lin(r), G = lin(g), B = lin(b);
    var X = (R * 0.4124564 + G * 0.3575761 + B * 0.1804375) / 0.95047;
    var Y = (R * 0.2126729 + G * 0.7151522 + B * 0.0721750) / 1.0;
    var Z = (R * 0.0193339 + G * 0.1191920 + B * 0.9503041) / 1.08883;
    function f(t) { return t > 0.008856 ? Math.cbrt(t) : (7.787 * t + 16 / 116); }
    var fx = f(X), fy = f(Y), fz = f(Z);
    return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
  }

  // CIEDE2000
  function de00(c1, c2) {
    var L1 = c1[0], a1 = c1[1], b1 = c1[2], L2 = c2[0], a2 = c2[1], b2 = c2[2];
    var C1 = Math.sqrt(a1 * a1 + b1 * b1), C2 = Math.sqrt(a2 * a2 + b2 * b2);
    var Cb = (C1 + C2) / 2, Cb7 = Math.pow(Cb, 7), G = 0.5 * (1 - Math.sqrt(Cb7 / (Cb7 + 6103515625)));
    var a1p = (1 + G) * a1, a2p = (1 + G) * a2;
    var C1p = Math.sqrt(a1p * a1p + b1 * b1), C2p = Math.sqrt(a2p * a2p + b2 * b2);
    var h1p = Math.atan2(b1, a1p) * 180 / Math.PI; if (h1p < 0) h1p += 360;
    var h2p = Math.atan2(b2, a2p) * 180 / Math.PI; if (h2p < 0) h2p += 360;
    var dLp = L2 - L1, dCp = C2p - C1p, dhp = 0;
    if (C1p * C2p !== 0) {
      dhp = h2p - h1p;
      if (dhp > 180) dhp -= 360; else if (dhp < -180) dhp += 360;
    }
    var dHp = 2 * Math.sqrt(C1p * C2p) * Math.sin(dhp * Math.PI / 360);
    var Lbp = (L1 + L2) / 2, Cbp = (C1p + C2p) / 2, hbp;
    if (C1p * C2p === 0) hbp = h1p + h2p;
    else if (Math.abs(h1p - h2p) <= 180) hbp = (h1p + h2p) / 2;
    else hbp = (h1p + h2p) < 360 ? (h1p + h2p + 360) / 2 : (h1p + h2p - 360) / 2;
    var T = 1 - 0.17 * Math.cos((hbp - 30) * Math.PI / 180) + 0.24 * Math.cos(2 * hbp * Math.PI / 180)
          + 0.32 * Math.cos((3 * hbp + 6) * Math.PI / 180) - 0.20 * Math.cos((4 * hbp - 63) * Math.PI / 180);
    var dTh = 30 * Math.exp(-Math.pow((hbp - 275) / 25, 2));
    var RC = 2 * Math.sqrt(Math.pow(Cbp, 7) / (Math.pow(Cbp, 7) + 6103515625));
    var SL = 1 + 0.015 * Math.pow(Lbp - 50, 2) / Math.sqrt(20 + Math.pow(Lbp - 50, 2));
    var SC = 1 + 0.045 * Cbp, SH = 1 + 0.015 * Cbp * T;
    var RT = -Math.sin(2 * dTh * Math.PI / 180) * RC;
    var tL = dLp / SL, tC = dCp / SC, tH = dHp / SH;
    return Math.sqrt(tL * tL + tC * tC + tH * tH + RT * tC * tH);
  }

  function hex2rgb(h) {
    return [parseInt(h.substr(1, 2), 16), parseInt(h.substr(3, 2), 16), parseInt(h.substr(5, 2), 16)];
  }

  /* ---------------- 色板准备（去重 + Lab 预计算） ---------------- */
  var palDone = {};

  function buildPalette(key) {
    if (palDone[key]) return palDone[key];
    var out = [], seenHex = {}, src;

    if (key.indexOf("set-") === 0) {
      var size = +key.split("-")[1], set = null, i;
      for (i = 0; i < DATA.sets.length; i++) if (DATA.sets[i].size === size) { set = DATA.sets[i]; break; }
      if (!set) return null;
      var base = DATA.palettes[set.palette];
      var map = {};
      for (i = 0; i < base.colors.length; i++) map[base.colors[i][0]] = base.colors[i];
      src = [];
      for (i = 0; i < set.codes.length; i++) if (map[set.codes[i]]) src.push(map[set.codes[i]]);
    } else {
      var p = DATA.palettes[key];
      if (!p) return null;
      src = p.colors;
    }

    for (var k = 0; k < src.length; k++) {
      var code = src[k][0], hex = src[k][1];
      if (!hex || hex.length !== 7) continue;
      if (seenHex[hex]) continue;                      // 同色不同号（MARD291 的 Q4 / R11）
      var rgb = hex2rgb(hex), lab = rgb2lab(rgb[0], rgb[1], rgb[2]);
      var near = false;
      for (var j = 0; j < out.length; j++) {            // ΔE00 < 2 的近似色只留一个
        if (de00(lab, out[j].lab) < 2) { near = true; break; }
      }
      if (near) { seenHex[hex] = 1; continue; }
      seenHex[hex] = 1;
      out.push({ code: code, hex: hex, rgb: rgb, lab: lab });
    }
    palDone[key] = out;
    return out;
  }

  function nearest(pal, lab, cache, key) {
    var hit = cache[key];
    if (hit !== undefined) return hit;
    var best = -1, bestD = 1e9, i, d, L = lab[0], A = lab[1], B = lab[2];
    var cand = [];
    for (i = 0; i < pal.length; i++) {
      var p = pal[i].lab, dl = L - p[0], da = A - p[1], db = B - p[2];
      d = dl * dl * 1.0 + da * da + db * db;
      if (d < bestD) { bestD = d; best = i; }
      if (cand.length < 12) cand.push([d, i]);
      else {
        var mi = 0, mv = cand[0][0];
        for (var q = 1; q < 12; q++) if (cand[q][0] > mv) { mv = cand[q][0]; mi = q; }
        if (d < mv) cand[mi] = [d, i];
      }
    }
    // 粗筛取 12 个候选，再用 CIEDE2000 精算
    var pick = best, pickD = 1e9;
    for (i = 0; i < cand.length; i++) {
      var dd = de00(lab, pal[cand[i][1]].lab);
      if (dd < pickD) { pickD = dd; pick = cand[i][1]; }
    }
    cache[key] = pick;
    return pick;
  }

  /* ---------------- 主流程 ---------------- */
  var S = { img: null, cols: 29, palette: "mard-221", minCount: 5, trim: true, draw: "color", lineT: "auto", res: null };

  var el = {};
  function grab() {
    ["pd-file", "pd-drop", "pd-pal", "pd-cols", "pd-cols-val", "pd-min", "pd-trim", "pd-run",
     "pd-msg", "pd-canvas", "pd-hover", "pd-pdf", "pd-png", "pd-csv", "pd-legend",
     "pd-s-beads", "pd-s-colors", "pd-s-size", "pd-s-boards", "pd-s-iso", "pd-s-time",
     "pd-out"].forEach(function (id) { el[id] = document.getElementById(id); });
  }

  function say(text, kind) {
    if (!el["pd-msg"]) return;
    el["pd-msg"].textContent = text || "";
    el["pd-msg"].className = kind === "bad" ? "err" : kind === "ok" ? "ok" : "hint";
  }

  function loadFile(file) {
    if (!file) return;
    if (!/^image\//.test(file.type)) { say("❌ 得是图片文件（JPG / PNG / WebP）", "bad"); return; }
    if (file.size > 24 * 1024 * 1024) { say("❌ 图片超过 24 MB，先压一下再传（图片不会上传，只是太大了浏览器处理慢）", "bad"); return; }
    var url = URL.createObjectURL(file);
    var im = new Image();
    im.onload = function () {
      S.img = im;
      say("✅ 已载入 " + im.naturalWidth + "×" + im.naturalHeight + "，选好列数点「生成图纸」", "ok");
      el["pd-drop"].innerHTML = "<em>✓</em><b>" + im.naturalWidth + " × " + im.naturalHeight + "</b><p>" + (file.name || "").slice(0, 40) + "　点这里换一张</p>";
      el["pd-drop"].classList.add("has-img");
      render();
    };
    im.onerror = function () { say("❌ 这张图浏览器解不开（HEIC 常见），先转成 JPG", "bad"); };
    im.src = url;
  }

  /* 边缘是不是「一整片平底色」：越接近 1 越说明这张图有干净背景可以抠。
     做法：取四条边往里 1% 的像素带，找出现最多的那个颜色（主色），
     再数带里有多少像素跟主色的 ΔE00 < 3。照片/渐变底会很低，白底 logo 是 1。 */
  function borderFlat(px, w, h) {
    var t = Math.max(2, Math.floor(Math.min(w, h) / 100));
    var buckets = {}, order = [], i, x, y;
    function add(idx) {
      var p4 = idx * 4;
      if (px[p4 + 3] < 128) return;
      var r = px[p4], g = px[p4 + 1], b = px[p4 + 2];
      var k = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
      if (!buckets[k]) { buckets[k] = { n: 0, r: 0, g: 0, b: 0 }; order.push(k); }
      var e = buckets[k]; e.n++; e.r += r; e.g += g; e.b += b;
    }
    var total = 0;
    for (y = 0; y < t; y++) { for (x = 0; x < w; x++) { add(y * w + x); add((h - 1 - y) * w + x); total += 2; } }
    for (y = 0; y < h; y++) { for (x = 0; x < t; x++) { add(y * w + x); add(y * w + (w - 1 - x)); total += 2; } }
    if (!total) return 0;
    var best = null, bk = -1;
    for (i = 0; i < order.length; i++) {
      var e2 = buckets[order[i]];
      if (!best || e2.n > best.n) { best = e2; bk = order[i]; }
    }
    if (!best || !best.n) return 0;
    var dr = best.r / best.n, dg = best.g / best.n, db = best.b / best.n;
    var domLab = rgb2lab(dr, dg, db);
    // 抽样数跟主色差多少
    var near = 0, seen = 0, step = Math.max(1, Math.floor(total / 6000));
    var list = [];
    for (y = 0; y < t; y++) { for (x = 0; x < w; x++) { list.push(y * w + x, (h - 1 - y) * w + x); } }
    for (y = 0; y < h; y++) { for (x = 0; x < t; x++) { list.push(y * w + x, y * w + (w - 1 - x)); } }
    for (i = 0; i < list.length; i += step) {
      var p5 = list[i] * 4;
      if (px[p5 + 3] < 128) continue;
      seen++;
      if (de00(rgb2lab(px[p5], px[p5 + 1], px[p5 + 2]), domLab) < 3) near++;
    }
    return seen ? near / seen : 0;
  }

  /* 抠背景：从四条边往里的洪水填充。
     关键在容差模型——邻居只跟「当前像素」比（局部容差 tol，能吃下渐变），
     同时限制一条路径上累积的色差不超过 cap（不然一路吃着吃着就把主体也吃了）。
     特征用 Lab，感知均匀，渐变更容易连成片。

     种子必须从四条边取：只在「边缘主色附近」的边像素上起填，
     这样满版的深色海报不会从边上一路吃到中间。 */
  function cutBackground(px, w, h, tol, cap) {
    var n = w * h, mask = new Uint8Array(n), drift = new Float32Array(n);
    var stack = new Int32Array(n), sp = 0, i, x, y;
    var feat = new Float32Array(n * 3);
    var lutLab = {};
    for (i = 0; i < n; i++) {
      var p4 = i * 4, r = px[p4], g = px[p4 + 1], b = px[p4 + 2];
      var key = (r << 16) | (g << 8) | b;
      var lab;
      if (lutLab[key]) lab = lutLab[key];
      else { lab = rgb2lab(r, g, b); lutLab[key] = lab; }
      feat[i * 3] = lab[0]; feat[i * 3 + 1] = lab[1]; feat[i * 3 + 2] = lab[2];
    }
    // 边缘主色（跟 borderFlat 同一套桶），种子必须贴着它，不然会从别的颜色起填
    var t = Math.max(2, Math.floor(Math.min(w, h) / 100));
    var bkt = {}, ord = [], total = 0;
    function badd(idx) {
      var q = idx * 4;
      if (px[q + 3] < 128) return;
      var k = ((px[q] >> 4) << 8) | ((px[q + 1] >> 4) << 4) | (px[q + 2] >> 4);
      if (!bkt[k]) { bkt[k] = { n: 0, r: 0, g: 0, b: 0 }; ord.push(k); }
      var e = bkt[k]; e.n++; e.r += px[q]; e.g += px[q + 1]; e.b += px[q + 2]; total++;
    }
    for (y = 0; y < t; y++) for (x = 0; x < w; x++) { badd(y * w + x); badd((h - 1 - y) * w + x); }
    for (y = 0; y < h; y++) for (x = 0; x < t; x++) { badd(y * w + x); badd(y * w + (w - 1 - x)); }
    var domLab = null, bestN = -1;
    for (i = 0; i < ord.length; i++) {
      var ee = bkt[ord[i]];
      if (ee.n > bestN) { bestN = ee.n; domLab = rgb2lab(ee.r / ee.n, ee.g / ee.n, ee.b / ee.n); }
    }
    var seedTol2 = tol * tol * 4;   // 边缘像素允许离主色远一点，渐变的边也能起填
    function seed(idx) {
      if (mask[idx] || px[idx * 4 + 3] < 128) return;
      var dL = feat[idx * 3] - domLab[0], dA = feat[idx * 3 + 1] - domLab[1], dB = feat[idx * 3 + 2] - domLab[2];
      var d2 = dL * dL + dA * dA + dB * dB;
      if (d2 > seedTol2) return;
      mask[idx] = 1; drift[idx] = Math.sqrt(d2); stack[sp++] = idx;
    }
    for (x = 0; x < w; x++) { seed(x); seed((h - 1) * w + x); }
    for (y = 0; y < h; y++) { seed(y * w); seed(y * w + (w - 1)); }
    for (i = 0; i < n; i++) if (px[i * 4 + 3] < 128) { mask[i] = 1; stack[sp++] = i; }   // 透明像素直接算背景
    var tol2 = tol * tol, cap2 = cap * cap;
    while (sp > 0) {
      var cur = stack[--sp], cx = cur % w, cy = (cur - cx) / w;
      var b0 = cur * 3, L0 = feat[b0], A0 = feat[b0 + 1], B0 = feat[b0 + 2];
      for (var k = 0; k < 4; k++) {
        var nx = cx + (k === 0 ? -1 : k === 1 ? 1 : 0);
        var ny = cy + (k === 2 ? -1 : k === 3 ? 1 : 0);
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        var ni = ny * w + nx;
        if (mask[ni]) continue;
        var b1 = ni * 3;
        // 局部：只跟刚走过来的这个像素比，渐变一步步变过去是允许的
        var dL = feat[b1] - L0, dA = feat[b1 + 1] - A0, dB = feat[b1 + 2] - B0;
        var d2 = dL * dL + dA * dA + dB * dB;
        if (d2 > tol2) continue;
        // 全局：离边缘主色有多远。这里必须用「到主色的距离」，不能沿路径累加——
        // 累加的话，白底上每步 ±2 的噪声走几十步就爆表，背景反而不吃掉了。
        var gL = feat[b1] - domLab[0], gA = feat[b1 + 1] - domLab[1], gB = feat[b1 + 2] - domLab[2];
        var gd2 = gL * gL + gA * gA + gB * gB;
        if (gd2 > cap2) continue;
        mask[ni] = 1; drift[ni] = Math.sqrt(gd2); stack[sp++] = ni;
      }
    }
    return mask;
  }

  /* 线稿模式（独立管线）：
     不做抠背景、不做逐格平均——那两步都是为「彩色还原」服务的，用在文字/线稿上
     只会把细线糊成背景色。这里直接在像素层面判：

     判的是「轮廓」而不是「暗」：每格算格内最大梯度（Sobel 幅度），梯度大的格子说明
     有边缘穿过去。这样不论白底黑线、黑底白线、彩色底深色线，都只是「边缘」，
     不用猜到底该反相还是不该。亮度阈值只在手填时才用来当补充判据。

     1. 每格算最大梯度 + 平均亮度
     2. 阈值：手填梯度值；auto 则对梯度做 Otsu（取平台中点）+ 兜底下限
     3. 3×3 去孤点、补洞，跑 2 轮
     线色：浅底取色板最暗一色，深底取最亮一色。
  */
  function computeLine(px, w, h, pal, cols, nw, nh, lineT) {
    var rows = Math.max(1, Math.round(cols * h / w));
    rows = Math.min(rows, 240);
    var ncell = cols * rows;

    // 线色 = 色板里最暗的一色（深底图则是最亮的一色）
    var dk = 0, lt = 0, dL = 1e9, lL = -1e9, pi;
    for (pi = 0; pi < pal.length; pi++) {
      var pr = pal[pi].rgb, pl = 0.299 * pr[0] + 0.587 * pr[1] + 0.114 * pr[2];
      if (pl < dL) { dL = pl; dk = pi; }
      if (pl > lL) { lL = pl; lt = pi; }
    }

    // 亮度缓存（梯度要跨格取邻居）
    var lum = new Float32Array(w * h);
    for (var q2 = 0; q2 < w * h; q2++) {
      var q4 = q2 * 4;
      lum[q2] = px[q4 + 3] < 128 ? -1 : 0.299 * px[q4] + 0.587 * px[q4 + 1] + 0.114 * px[q4 + 2];
    }

    var cGrad = new Float64Array(ncell), cLum = new Float64Array(ncell);
    var colX = new Int32Array(cols + 1), rowY = new Int32Array(rows + 1);
    for (var k = 0; k <= cols; k++) colX[k] = Math.round(k * w / cols);
    for (k = 0; k <= rows; k++) rowY[k] = Math.round(k * h / rows);

    for (var cy = 0; cy < rows; cy++) {
      var sy = Math.max(1, rowY[cy]), ey = Math.min(h - 1, rowY[cy + 1]); if (ey <= sy) ey = sy + 1;
      for (var cxx = 0; cxx < cols; cxx++) {
        var sx = Math.max(1, colX[cxx]), ex = Math.min(w - 1, colX[cxx + 1]); if (ex <= sx) ex = sx + 1;
        var ci = cy * cols + cxx, gmax = 0, lsum = 0, ln = 0;
        for (var y = sy; y < ey; y++) {
          var off = y * w;
          for (var x = sx; x < ex; x++) {
            var c0 = off + x, v = lum[c0];
            if (v < 0) continue;
            lsum += v; ln++;
            var l1 = lum[c0 - 1], l2 = lum[c0 + 1], l3 = lum[c0 - w], l4 = lum[c0 + w];
            if (l1 < 0 || l2 < 0 || l3 < 0 || l4 < 0) continue;
            var gx = l2 - l1, gy = l4 - l3;
            var gm = Math.sqrt(gx * gx + gy * gy);
            if (gm > gmax) gmax = gm;
          }
        }
        cGrad[ci] = gmax;
        cLum[ci] = ln ? lsum / ln : -1;
      }
    }

    // 线色：永远是色板里最深的一色。
    // 以前按底色亮暗自动反相（深底图用亮色），结果深底海报被画成「白豆」，
    // 白纸上一片空白——预览和打印都是白底，亮色线等于没有。
    var lineI = dk;
    var gsum = 0, gn = 0;
    for (var gi = 0; gi < ncell; gi++) if (cLum[gi] >= 0) { gsum += cLum[gi]; gn++; }
    var gmean = gn ? gsum / gn : 128;
    var inverted = gmean < 110;

    // 阈值：手填就是梯度阈值；auto 用 Otsu（平台中点），并兜一个下限防噪点
    var thr;
    if (lineT === "auto") {
      var hist = new Int32Array(256), nAll = 0, i;
      for (i = 0; i < ncell; i++) { if (cLum[i] < 0) continue; hist[Math.min(255, Math.round(cGrad[i]))]++; nAll++; }
      var w0 = 0, s0 = 0, w1 = nAll, s1 = 0;
      for (i = 0; i < 256; i++) s1 += i * hist[i];
      var bestV = -1e18, lo = -1, hi = -1;
      for (i = 0; i < 256; i++) {
        w0 += hist[i]; s0 += i * hist[i]; w1 -= hist[i]; s1 -= i * hist[i];
        if (!w0 || !w1) continue;
        var m0 = s0 / w0, m1 = s1 / w1;
        var bv = w0 * w1 * (m0 - m1) * (m0 - m1);
        if (bv > bestV + 1e-9) { bestV = bv; lo = hi = i; }
        else if (bv > bestV - 1e-9) hi = i;
      }
      thr = lo >= 0 ? (lo + hi) / 2 : 60;
      if (thr < 40) thr = 40;      // 兜底：低于 40 的梯度多半是压缩噪点
    } else thr = +lineT;
    if (!(thr >= 0 && thr <= 255)) thr = 60;

    // 判定：格内最大梯度越过阈值 → 有轮廓穿过这格
    var grid = new Int32Array(ncell).fill(-1);
    for (var ci2 = 0; ci2 < ncell; ci2++) {
      if (cLum[ci2] < 0) continue;
      if (cGrad[ci2] >= thr) grid[ci2] = lineI;
    }

    // 去孤立点 + 补洞
    for (var pass = 0; pass < 2; pass++) {
      var next = Int32Array.from(grid);
      for (var yy = 0; yy < rows; yy++) {
        for (var xx = 0; xx < cols; xx++) {
          var ii = yy * cols + xx, nb = 0;
          for (var dy = -1; dy <= 1; dy++) {
            for (var dx = -1; dx <= 1; dx++) {
              if (!dx && !dy) continue;
              var nyy = yy + dy, nxx = xx + dx;
              if (nyy < 0 || nyy >= rows || nxx < 0 || nxx >= cols) continue;
              if (grid[nyy * cols + nxx] >= 0) nb++;
            }
          }
          if (grid[ii] >= 0 && nb <= 1) next[ii] = -1;
          else if (grid[ii] < 0 && nb >= 7 && cLum[ii] >= 0) next[ii] = lineI;
        }
      }
      grid = next;
    }

    // 统计
    var total2 = 0, nn = new Int32Array(pal.length), iso2 = 0, edge2 = 0;
    for (var t2 = 0; t2 < ncell; t2++) if (grid[t2] >= 0) { nn[grid[t2]]++; total2++; }
    var colorsUsed2 = 0;
    for (var m2 = 0; m2 < nn.length; m2++) if (nn[m2] > 0) colorsUsed2++;
    for (var y3 = 0; y3 < rows; y3++) {
      for (var x3 = 0; x3 < cols; x3++) {
        var cur3 = grid[y3 * cols + x3];
        if (cur3 < 0) continue;
        var same3 = 0;
        if (x3 > 0 && grid[y3 * cols + x3 - 1] === cur3) same3++;
        if (x3 < cols - 1 && grid[y3 * cols + x3 + 1] === cur3) same3++;
        if (y3 > 0 && grid[(y3 - 1) * cols + x3] === cur3) same3++;
        if (y3 < rows - 1 && grid[(y3 + 1) * cols + x3] === cur3) same3++;
        if (same3 === 0) iso2++;
        if (same3 <= 1) edge2++;
      }
    }
    var list2 = [];
    for (var t3 = 0; t3 < nn.length; t3++) if (nn[t3] > 0) list2.push({ p: pal[t3], n: nn[t3] });
    list2.sort(function (a, b) { return b.n - a.n; });

    return {
      cols: cols, rows: rows, grid: grid, pal: pal, list: list2, total: total2,
      cells: ncell, colors: colorsUsed2, iso: iso2, edge: edge2,
      boardsX: Math.ceil(cols / board), boardsY: Math.ceil(rows / board),
      widthMm: cols * beadMm, heightMm: rows * beadMm,
      nine: list2.length,
      draw: "line", lineT: lineT, lineThr: thr, lineInv: false,
      lineUsed: total2,
      empty: ncell - total2,
      srcW: nw, srcH: nh
    };
  }

  function compute() {
    var img = S.img, cols = S.cols, pal = buildPalette(S.palette);
    var draw = S.draw || "color", lineT = S.lineT || "auto", lineUsed = 0;
    if (!img) { say("先选一张图片", "bad"); return null; }
    if (!pal) { say("色板没加载上，刷新一下页面", "bad"); return null; }

    // 1. 缩到长边 ≤ 1400 再处理（够采样，也不会卡）
    var nw = img.naturalWidth, nh = img.naturalHeight, scale = Math.min(1, 1400 / Math.max(nw, nh));
    var w = Math.max(1, Math.round(nw * scale)), h = Math.max(1, Math.round(nh * scale));
    var cv = document.createElement("canvas"); cv.width = w; cv.height = h;
    var cx = cv.getContext("2d", { willReadFrequently: true });
    cx.imageSmoothingEnabled = true; cx.imageSmoothingQuality = "high";
    cx.drawImage(img, 0, 0, w, h);
    var px = cx.getImageData(0, 0, w, h).data;

    // 线稿模式走另一条路：不做抠背景、不做逐格平均，直接在像素上判「这格有没有线」。
    if (draw === "line") return computeLine(px, w, h, pal, cols, nw, nh, lineT);

    // 2. 看看这是不是「有干净背景」的图（白底 logo、扁平插画），再决定要不要抠。
    //    以前是无条件抠，碰上满版海报/照片会把主体一起吃掉，或者反过来留下整块底色。
    var x0 = 0, y0 = 0, x1 = w, y1 = h;
    var bgMask = null, knockout = false;
    if (S.trim) {
      var flat = borderFlat(px, w, h);
      if (flat >= 0.9) {
        var m = cutBackground(px, w, h, 8, 40);
        var covered = 0, minX = w, minY = h, maxX = -1, maxY = -1, n = 0, yy, xx, ii;
        for (yy = 0; yy < h; yy++) {
          for (xx = 0; xx < w; xx++) {
            ii = yy * w + xx;
            if (m[ii]) { covered++; continue; }
            if (px[ii * 4 + 3] < 128) continue;
            n++;
            if (xx < minX) minX = xx; if (xx > maxX) maxX = xx;
            if (yy < minY) minY = yy; if (yy > maxY) maxY = yy;
          }
        }
        var frac = covered / (w * h);
        if (n > w * h * 0.02 && maxX > minX && maxY > minY && frac > 0.05 && frac < 0.95) {
          x0 = minX; y0 = minY; x1 = maxX + 1; y1 = maxY + 1;
          bgMask = m;
          // 主体是不是「一刀切」的形状（边缘干净）→ 才敢把半格的格子留空；
          // 半格多的图（渐变色块、细线）留空会啃出锯齿，那就干脆铺满。
          var probe = 100, prRows = Math.max(1, Math.round(probe * (y1 - y0) / (x1 - x0)));
          var partN = 0, partT = 0;
          for (var pri = 0; pri < prRows; pri++) {
            var psy = y0 + Math.round(pri * (y1 - y0) / prRows), pey = y0 + Math.round((pri + 1) * (y1 - y0) / prRows);
            if (pey <= psy) pey = psy + 1;
            for (var prj = 0; prj < probe; prj++) {
              var psx = x0 + Math.round(prj * (x1 - x0) / probe), pex = x0 + Math.round((prj + 1) * (x1 - x0) / probe);
              if (pex <= psx) pex = psx + 1;
              var tot = 0, bgc = 0;
              for (var py2 = psy; py2 < pey; py2++) {
                for (var px2 = psx; px2 < pex; px2++) { tot++; if (bgMask[py2 * w + px2]) bgc++; }
              }
              var r2 = tot ? bgc / tot : 1;
              if (r2 > 0.1 && r2 < 0.9) partN++;
              partT++;
            }
          }
          knockout = partT > 0 && (partN / partT) < 0.04;
        }
      }
    }

    var bw = x1 - x0, bh = y1 - y0;
    var rows = Math.max(1, Math.round(cols * bh / bw));
    rows = Math.min(rows, 240);

    // 3. 每一格取「这一格区域的平均色」。
    //    平均而不是众数：众数在细字上会退化成背景色（一格 95% 是底、5% 是白字，
    //    众数给底），整张图就变成噪点。平均至少把字和底混成一个中间色，形状还在。
    //
    //    但形状图有个反例：边缘那一圈抗锯齿像素是「红和白的混血」，平均进去就
    //    变成一圈粉红，颜色数从 3 涨到 8。所以先把前景往里收一格（腐蚀），
    //    格子有「内部像素」就只拿内部像素去平均，抗锯齿的那一圈就被甩掉了。
    var core = null;
    if (knockout && bgMask) {
      // 收 2 圈：抗锯齿的混色像素一般有 1~2 像素宽，收 1 圈还剩半圈。
      var ER = 2;
      var solid = new Uint8Array(w * h), core2 = new Uint8Array(w * h);
      var ei;
      for (ei = 0; ei < w * h; ei++) if (!bgMask[ei] && px[ei * 4 + 3] >= 128) solid[ei] = 1;
      // 横向：左右各 ER 个邻居都得是前景
      var horiz = new Uint8Array(w * h);
      for (var hy = 0; hy < h; hy++) {
        var hrow = hy * w;
        for (var hx = ER; hx < w - ER; hx++) {
          var ok = 1;
          for (var d = 1; d <= ER; d++) { if (!solid[hrow + hx - d] || !solid[hrow + hx + d]) { ok = 0; break; } }
          if (ok) horiz[hrow + hx] = 1;
        }
      }
      // 纵向同理
      for (var vx = 0; vx < w; vx++) {
        for (var vy = ER; vy < h - ER; vy++) {
          if (!horiz[vy * w + vx]) continue;
          var ok2 = 1;
          for (var d2 = 1; d2 <= ER; d2++) { if (!horiz[(vy - d2) * w + vx] || !horiz[(vy + d2) * w + vx]) { ok2 = 0; break; } }
          if (ok2) core2[vy * w + vx] = 1;
        }
      }
      core = core2;
    }
    var grid = new Int32Array(cols * rows).fill(-1);
    var cache = Object.create(null);
    var cellR = new Float64Array(cols * rows), cellG = new Float64Array(cols * rows), cellB = new Float64Array(cols * rows);
    var cellTot = new Int32Array(cols * rows), cellFg = new Int32Array(cols * rows), cellOk = new Uint8Array(cols * rows);
    var colX = new Int32Array(cols + 1), rowY = new Int32Array(rows + 1), k3;
    for (k3 = 0; k3 <= cols; k3++) colX[k3] = x0 + Math.round(k3 * bw / cols);
    for (k3 = 0; k3 <= rows; k3++) rowY[k3] = y0 + Math.round(k3 * bh / rows);

    // 形状干净（抠过底）的图取众数：格子内部几乎全是纯色，众数才是那个纯色；
    // 一平均就被边缘混血像素带偏，红圈边上会糊出一圈粉。
    var bktN = new Int32Array(4096), bktR = new Float64Array(4096), bktG = new Float64Array(4096), bktB = new Float64Array(4096);
    var bktStamp = new Int32Array(4096).fill(-1), bktList = new Int32Array(4096), epochC = 0;

    for (var cy = 0; cy < rows; cy++) {
      var sy = rowY[cy], ey = rowY[cy + 1]; if (ey <= sy) ey = sy + 1;
      for (var cxx = 0; cxx < cols; cxx++) {
        var sx = colX[cxx], ex = colX[cxx + 1]; if (ex <= sx) ex = sx + 1;
        var ci = cy * cols + cxx, tot = 0, fg = 0, cn = 0;
        var sr = 0, sg = 0, sb = 0;
        var bl = 0;
        if (core) epochC++;
        for (var py = sy; py < ey; py++) {
          var rowOff = py * w;
          for (var pxx = sx; pxx < ex; pxx++) {
            var idx = rowOff + pxx;
            tot++;
            if (px[idx * 4 + 3] < 128) continue;
            if (bgMask && bgMask[idx]) continue;
            var p4 = idx * 4;
            var rr = px[p4], gg = px[p4 + 1], bb = px[p4 + 2];
            sr += rr; sg += gg; sb += bb; fg++;
            if (core && core[idx]) {
              cn++;
              var bk2 = ((rr >> 4) << 8) | ((gg >> 4) << 4) | (bb >> 4);
              if (bktStamp[bk2] !== epochC) { bktStamp[bk2] = epochC; bktN[bk2] = 0; bktR[bk2] = 0; bktG[bk2] = 0; bktB[bk2] = 0; bktList[bl++] = bk2; }
              bktN[bk2]++; bktR[bk2] += rr; bktG[bk2] += gg; bktB[bk2] += bb;
            }
          }
        }
        cellTot[ci] = tot; cellFg[ci] = fg;
        if (!fg) continue;
        if (core) {
          if (!cn) continue;   // 整格都是边缘混血，留给下一步按邻居补
          var bestK = -1, bestN2 = -1;
          for (var bi = 0; bi < bl; bi++) {
            var kk2 = bktList[bi];
            if (bktN[kk2] > bestN2) { bestN2 = bktN[kk2]; bestK = kk2; }
          }
          if (bestK < 0) continue;
          cellR[ci] = bktR[bestK] / bktN[bestK];
          cellG[ci] = bktG[bestK] / bktN[bestK];
          cellB[ci] = bktB[bestK] / bktN[bestK];
          cellOk[ci] = 1;
        } else {
          cellR[ci] = sr / fg; cellG[ci] = sg / fg; cellB[ci] = sb / fg; cellOk[ci] = 1;
        }
      }
    }

    // 暗底图（海报、深色 UI 截图）有个通病：大部分格子都是底，白字只占一小块，
    // 平均下来整张图挤在很窄的一段灰里，出来就是一片糊。这里做一次格级的
    // 亮度拉伸——按 10% / 90% 分位把这段窄灰铺开到全黑全白。亮部够宽的图（照片）
    // 和已经抠过底图（logo）不动它。
    var gain = 1, lo = 0;
    if (!knockout) {
      var hist = new Uint32Array(256), lsum = 0, lcnt = 0, lu, ii2;
      for (ii2 = 0; ii2 < cols * rows; ii2++) {
        if (!cellFg[ii2]) continue;
        lu = Math.round(0.299 * cellR[ii2] + 0.587 * cellG[ii2] + 0.114 * cellB[ii2]);
        hist[Math.min(255, Math.max(0, lu))]++;
        lcnt++;
      }
      if (lcnt > 8) {
        var p10 = 0, p90 = 255, acc2 = 0, need = lcnt * 0.10;
        for (ii2 = 0; ii2 < 256; ii2++) { acc2 += hist[ii2]; if (acc2 >= need) { p10 = ii2; break; } }
        acc2 = 0; need = lcnt * 0.10;
        for (ii2 = 255; ii2 >= 0; ii2--) { acc2 += hist[ii2]; if (acc2 >= need) { p90 = ii2; break; } }
        var span = p90 - p10;
        if (span >= 8 && span < 70) { gain = Math.min(2.1, 210 / span); lo = p10; }
      }
    }
    if (gain !== 1) {
      for (var gi = 0; gi < cols * rows; gi++) {
        if (!cellFg[gi]) continue;
        var lr = 0.299 * cellR[gi] + 0.587 * cellG[gi] + 0.114 * cellB[gi];
        var nl = (lr - lo) * gain + lo;
        var f2 = nl / Math.max(1, lr);
        cellR[gi] = Math.min(255, cellR[gi] * f2);
        cellG[gi] = Math.min(255, cellG[gi] * f2);
        cellB[gi] = Math.min(255, cellB[gi] * f2);
      }
    }

    for (var cy2 = 0; cy2 < rows; cy2++) {
      for (var cx2 = 0; cx2 < cols; cx2++) {
        var i2 = cy2 * cols + cx2;
        if (!cellFg[i2] || !cellOk[i2]) continue;
        // 背景占了大半格 → 这一格就是空的（只在形状干净时才这么做）
        if (knockout && cellFg[i2] / Math.max(1, cellTot[i2]) < 0.25) continue;
        var cr = Math.round(cellR[i2]), cg = Math.round(cellG[i2]), cb = Math.round(cellB[i2]);
        var ck = ((cr >> 2) << 12) | ((cg >> 2) << 6) | (cb >> 2);
        grid[i2] = nearest(pal, rgb2lab(cr, cg, cb), cache, ck);
      }
    }

    // 只有边缘混血的格子（轮廓那一圈）：它们的颜色是「红和白混出来的粉」，
    // 既不是红也不是白，配到色板里就是凭空多出来的一档。让它们投靠周围已有定论
    // 的邻格——哪个色号在邻格里出现得多就跟着谁。跑几轮把一整圈都填掉。
    if (core) {
      for (var pass = 0; pass < 6; pass++) {
        var pending = [];
        for (var fy = 0; fy < rows; fy++) {
          for (var fx = 0; fx < cols; fx++) {
            var fi = fy * cols + fx;
            if (cellOk[fi] || !cellFg[fi]) continue;
            if (knockout && cellFg[fi] / Math.max(1, cellTot[fi]) < 0.25) continue;
            var votes = {}, bestV = -1, bestC = -1, kk;
            for (var dy = -1; dy <= 1; dy++) {
              var nyy = fy + dy; if (nyy < 0 || nyy >= rows) continue;
              for (var dx = -1; dx <= 1; dx++) {
                if (!dx && !dy) continue;
                var nxx = fx + dx; if (nxx < 0 || nxx >= cols) continue;
                var nj = nyy * cols + nxx;
                if (!cellOk[nj]) continue;
                kk = grid[nj]; if (kk < 0) continue;
                votes[kk] = (votes[kk] || 0) + 1;
              }
            }
            for (kk in votes) { if (votes[kk] > bestV) { bestV = votes[kk]; bestC = +kk; } }
            if (bestC >= 0) pending.push(fi, bestC);
          }
        }
        if (!pending.length) break;
        for (var pi2 = 0; pi2 < pending.length; pi2 += 2) { grid[pending[pi2]] = pending[pi2 + 1]; cellOk[pending[pi2]] = 1; }
      }
    }

    // 4. 合并太少见的颜色（不好买豆、也没必要）
    var minCount = S.minCount;
    for (var round = 0; round < 2 && minCount > 1; round++) {
      var hist = new Int32Array(pal.length), usedIdx = [], q;
      for (q = 0; q < grid.length; q++) if (grid[q] >= 0) hist[grid[q]]++;
      for (q = 0; q < hist.length; q++) if (hist[q] > 0) usedIdx.push(q);
      var small = [];
      for (q = 0; q < usedIdx.length; q++) {
        if (hist[usedIdx[q]] < minCount && usedIdx.length > 1) small.push(usedIdx[q]);
      }
      if (!small.length) break;
      var remap = {};
      for (q = 0; q < small.length; q++) {
        var from = small[q], bestJ = -1, bestD = 1e9;
        for (var u = 0; u < usedIdx.length; u++) {
          var to = usedIdx[u];
          if (to === from || small.indexOf(to) >= 0) continue;
          var dd = de00(pal[from].lab, pal[to].lab);
          if (dd < bestD) { bestD = dd; bestJ = to; }
        }
        if (bestJ >= 0) remap[from] = bestJ;
      }
      for (q = 0; q < grid.length; q++) {
        if (grid[q] >= 0 && remap[grid[q]] !== undefined) grid[q] = remap[grid[q]];
      }
    }

    // 5. 统计
    var hist2 = [], total = 0, cells = grid.length;
    var nn = new Int32Array(pal.length);
    for (var g2 = 0; g2 < grid.length; g2++) if (grid[g2] >= 0) { nn[grid[g2]]++; total++; }
    var colorsUsed = 0, iso = 0, edge = 0;
    for (var m = 0; m < nn.length; m++) if (nn[m] > 0) colorsUsed++;
    for (var y2 = 0; y2 < rows; y2++) {
      for (var x2 = 0; x2 < cols; x2++) {
        var cur = grid[y2 * cols + x2];
        if (cur < 0) continue;
        var same = 0;
        if (x2 > 0 && grid[y2 * cols + x2 - 1] === cur) same++;
        if (x2 < cols - 1 && grid[y2 * cols + x2 + 1] === cur) same++;
        if (y2 > 0 && grid[(y2 - 1) * cols + x2] === cur) same++;
        if (y2 < rows - 1 && grid[(y2 + 1) * cols + x2] === cur) same++;
        if (same === 0) iso++;
        if (same <= 1) edge++;
      }
    }

    var boardsX = Math.ceil(cols / board), boardsY = Math.ceil(rows / board);
    var list = [];
    for (var t = 0; t < nn.length; t++) if (nn[t] > 0) list.push({ p: pal[t], n: nn[t] });
    list.sort(function (a, b) { return b.n - a.n; });

    // 每一颗都往 90% 覆盖看：前多少个颜色
    var acc = 0, nine = list.length;
    for (var s2 = 0; s2 < list.length; s2++) { acc += list[s2].n; if (acc >= total * 0.9) { nine = s2 + 1; break; } }

    return {
      cols: cols, rows: rows, grid: grid, pal: pal, list: list, total: total,
      cells: cells, colors: colorsUsed, iso: iso, edge: edge,
      boardsX: boardsX, boardsY: boardsY,
      widthMm: cols * beadMm, heightMm: rows * beadMm,
      nine: nine,
      draw: draw, lineT: lineT,
      lineUsed: lineUsed,
      empty: cells - total,
      srcW: nw, srcH: nh
    };
  }

  /* ---------------- 预览 ---------------- */
  function previewCs(r) {
    var wrap = document.querySelector(".pd-canvas-wrap");
    var avail = ((wrap && wrap.clientWidth) || 720) - 24;
    return Math.max(3, Math.min(26, Math.floor(avail / Math.max(r.cols, r.rows))));
  }

  function render() {
    var cv = el["pd-canvas"];
    if (!cv) return;
    var r = S.res;
    if (!r) {
      cv.width = 10; cv.height = 10; cv.getContext("2d").clearRect(0, 0, 10, 10);
      if (el["pd-legend"]) el["pd-legend"].innerHTML = "";
      return;
    }
    var cs = previewCs(r);
    var W = r.cols * cs + 1, H = r.rows * cs + 1;
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = W * dpr; cv.height = H * dpr;
    cv.style.width = W + "px"; cv.style.height = H + "px";
    cv.style.maxWidth = "100%";
    S.view = { cs: cs, dpr: dpr, W: W };
    var g = cv.getContext("2d");
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = "#fff"; g.fillRect(0, 0, W, H);

    for (var y = 0; y < r.rows; y++) {
      for (var x = 0; x < r.cols; x++) {
        var pi = r.grid[y * r.cols + x];
        if (pi < 0) continue;
        g.fillStyle = r.pal[pi].hex;
        g.fillRect(x * cs + 0.5, y * cs + 0.5, cs, cs);
      }
    }
    // 格子线
    if (cs >= 4) {
      g.strokeStyle = "rgba(0,0,0,.14)"; g.lineWidth = 1;
      g.beginPath();
      for (var i = 0; i <= r.cols; i++) { g.moveTo(i * cs + 0.5, 0.5); g.lineTo(i * cs + 0.5, r.rows * cs + 0.5); }
      for (var j = 0; j <= r.rows; j++) { g.moveTo(0.5, j * cs + 0.5); g.lineTo(r.cols * cs + 0.5, j * cs + 0.5); }
      g.stroke();
    }
    // 板边界
    g.strokeStyle = "rgba(20,28,45,.55)"; g.lineWidth = 2;
    g.beginPath();
    for (var bx = 0; bx <= r.cols; bx += board) { g.moveTo(bx * cs + 0.5, 0.5); g.lineTo(bx * cs + 0.5, r.rows * cs + 0.5); }
    for (var by = 0; by <= r.rows; by += board) { g.moveTo(0.5, by * cs + 0.5); g.lineTo(r.cols * cs + 0.5, by * cs + 0.5); }
    g.stroke();
  }

  function updateStats() {
    var r = S.res;
    if (!r) return;
    function set(id, v) { if (el[id]) el[id].textContent = v; }
    set("pd-s-beads", r.total.toLocaleString());
    set("pd-s-colors", r.draw === "line" ? r.colors + (r.colors > 0 ? "（线稿）" : "") : r.colors);
    set("pd-s-size", (r.widthMm / 10).toFixed(1) + " × " + (r.heightMm / 10).toFixed(1) + " cm");
    set("pd-s-boards", r.boardsX + " × " + r.boardsY + " 块");
    set("pd-s-iso", r.iso + " 颗（" + (r.iso / Math.max(1, r.total) * 100).toFixed(1) + "%）");
    set("pd-s-time", Math.round(r.total * 1.7 / 60) + " 分钟");

    if (!el["pd-legend"]) return;
    var rows = r.list.map(function (it) {
      return '<tr><td><i style="background:' + it.p.hex + '"></i></td><td class="mono">' + it.p.code +
        '</td><td class="mono">' + it.p.hex + '</td><td class="num">' + it.n +
        '</td><td class="num">' + (it.n / r.total * 100).toFixed(1) + '%</td></tr>';
    }).join("");
    el["pd-legend"].innerHTML =
      '<table class="pd-table"><thead><tr><th></th><th>色号</th><th>HEX</th><th class="num">颗数</th><th class="num">占比</th></tr></thead><tbody>' +
      rows + "</tbody></table>";
    if (el["pd-out"]) {
      el["pd-out"].textContent = [
        "图纸：" + r.cols + " × " + r.rows + " 格（" + r.boardsX + " × " + r.boardsY + " 块 29×29 板）",
        "尺寸：" + (r.widthMm / 10).toFixed(1) + " × " + (r.heightMm / 10).toFixed(1) + " cm（5 mm 豆）",
        "用豆：" + r.total + " 颗，空位 " + r.empty + " 格",
        "颜色：" + r.colors + " 种（前 " + r.nine + " 种占 90% 豆量）",
        "孤立豆：" + r.iso + " 颗，边缘豆 " + r.edge + " 颗"
      ].join("\n");
    }
  }

  /* ---------------- PDF（自绘矢量，1:1 打印） ---------------- */
  var PT = 72 / 25.4;            // 1 mm = 2.8346 pt
  var PAGE_W = 210 * PT, PAGE_H = 297 * PT;
  var MARGIN = 10 * PT;
  var CELL = 5 * PT;
  var MAX_COLS = Math.floor((PAGE_W - 2 * MARGIN) / CELL);        // 38
  var MAX_ROWS = Math.floor((PAGE_H - 2 * MARGIN - 26 * PT) / CELL); // 52

  function pdfEsc(s) { return String(s).replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)"); }
  function n2(v) { return (Math.round(v * 100) / 100).toString(); }

  function buildPdf(r) {
    var pages = [];
    var px = Math.ceil(r.cols / MAX_COLS), py = Math.ceil(r.rows / MAX_ROWS);
    var totalGrid = px * py;
    // 均分，避免出现 38 + 2 这种一条窄边的页
    var colsPer = Math.ceil(r.cols / px), rowsPer = Math.ceil(r.rows / py);

    for (var gy = 0; gy < py; gy++) {
      for (var gx = 0; gx < px; gx++) {
        var c0 = gx * colsPer, c1 = Math.min(r.cols, c0 + colsPer);
        var r0 = gy * rowsPer, r1 = Math.min(r.rows, r0 + rowsPer);
        var s = [];
        var top = PAGE_H - MARGIN;
        // 页眉
        s.push("BT /F1 9 Tf 1 0 0 1 " + n2(MARGIN) + " " + n2(top - 11) + " Tm (" +
          pdfEsc("Pindou pattern  " + r.cols + " x " + r.rows + "  page " + (gy * px + gx + 1) + "/" + totalGrid +
            "  cols " + (c0 + 1) + "-" + c1 + "  rows " + (r0 + 1) + "-" + r1) + ") Tj ET");
        s.push("BT /F1 7 Tf 1 0 0 1 " + n2(MARGIN) + " " + n2(top - 20) + " Tm (" +
          pdfEsc("Print at 100% / actual size. Grid 5 mm. 29x29 board = 145 mm.") + ") Tj ET");

        var gridTop = top - 26;
        // 逐行画色块，同色横向合并成一段
        for (var y = r0; y < r1; y++) {
          var x = c0;
          while (x < c1) {
            var pi = r.grid[y * r.cols + x];
            var run = 1;
            while (x + run < c1 && r.grid[y * r.cols + x + run] === pi) run++;
            if (pi >= 0) {
              var c = r.pal[pi].rgb;
              s.push(n2(c[0] / 255) + " " + n2(c[1] / 255) + " " + n2(c[2] / 255) + " rg");
              s.push(n2(MARGIN + (x - c0) * CELL) + " " + n2(gridTop - (y - r0 + 1) * CELL) + " " +
                n2(run * CELL) + " " + n2(CELL) + " re f");
            }
            x += run;
          }
        }
        // 网格线
        var gw = (c1 - c0) * CELL, gh = (r1 - r0) * CELL;
        s.push("0 0 0 RG 0.25 w");
        s.push(n2(MARGIN) + " " + n2(gridTop - gh) + " " + n2(gw) + " " + n2(gh) + " re S");
        s.push("0.72 0.74 0.78 RG 0.2 w");
        s.push("[" + n2(1.2) + " " + n2(1.2) + "] 0 d");
        var i;
        for (i = 1; i < (c1 - c0); i++) {
          if ((c0 + i) % board === 0) continue;
          s.push(n2(MARGIN + i * CELL) + " " + n2(gridTop - gh) + " m " + n2(MARGIN + i * CELL) + " " + n2(gridTop) + " l S");
        }
        for (i = 1; i < (r1 - r0); i++) {
          if ((r0 + i) % board === 0) continue;
          s.push(n2(MARGIN) + " " + n2(gridTop - i * CELL) + " m " + n2(MARGIN + gw) + " " + n2(gridTop - i * CELL) + " l S");
        }
        s.push("[] 0 d");
        // 板边界加粗
        s.push("0.15 0.18 0.24 RG 0.8 w");
        for (i = 0; i <= (c1 - c0); i++) {
          if ((c0 + i) % board !== 0) continue;
          s.push(n2(MARGIN + i * CELL) + " " + n2(gridTop - gh) + " m " + n2(MARGIN + i * CELL) + " " + n2(gridTop) + " l S");
        }
        for (i = 0; i <= (r1 - r0); i++) {
          if ((r0 + i) % board !== 0) continue;
          s.push(n2(MARGIN) + " " + n2(gridTop - i * CELL) + " m " + n2(MARGIN + gw) + " " + n2(gridTop - i * CELL) + " l S");
        }

        // 50 mm 校准条
        var calY = MARGIN + 12 * PT, calX = MARGIN;
        s.push("0 0 0 RG 0.8 w");
        s.push(n2(calX) + " " + n2(calY) + " m " + n2(calX + 50 * PT) + " " + n2(calY) + " l S");
        s.push(n2(calX) + " " + n2(calY - 2 * PT) + " m " + n2(calX) + " " + n2(calY + 2 * PT) + " l S");
        s.push(n2(calX + 50 * PT) + " " + n2(calY - 2 * PT) + " m " + n2(calX + 50 * PT) + " " + n2(calY + 2 * PT) + " l S");
        s.push("BT /F1 8 Tf 1 0 0 1 " + n2(calX + 52 * PT) + " " + n2(calY - 3) + " Tm (calibration bar = 50 mm) Tj ET");
        pages.push(s.join("\n"));
      }
    }

    // 色号清单页
    var perCol = 4, rowsPerCol = Math.floor((PAGE_H - 2 * MARGIN - 24 * PT) / (7.5 * PT));
    var perPage = perCol * rowsPerCol;
    var perRow = Math.ceil(r.list.length / perPage);
    for (var lp = 0; lp < perRow; lp++) {
      var s2 = [];
      var t2 = PAGE_H - MARGIN;
      s2.push("BT /F1 9 Tf 1 0 0 1 " + n2(MARGIN) + " " + n2(t2 - 11) + " Tm (" +
        pdfEsc("Thread list " + (lp + 1) + "/" + perRow + "  total " + r.list.length + " colors") + ") Tj ET");
      var start = lp * perPage, end = Math.min(r.list.length, start + perPage);
      for (var e = start; e < end; e++) {
        var k = e - start;
        var col = Math.floor(k / rowsPerCol), row = k % rowsPerCol;
        var bx = MARGIN + col * 47 * PT, by = t2 - 20 * PT - row * 7.5 * PT;
        var it = r.list[e];
        s2.push(n2(it.p.rgb[0] / 255) + " " + n2(it.p.rgb[1] / 255) + " " + n2(it.p.rgb[2] / 255) + " rg");
        s2.push(n2(bx) + " " + n2(by) + " " + n2(5 * PT) + " " + n2(4 * PT) + " re f");
        s2.push("0.6 0.62 0.66 RG 0.2 w " + n2(bx) + " " + n2(by) + " " + n2(5 * PT) + " " + n2(4 * PT) + " re S");
        s2.push("BT /F1 7 Tf 1 0 0 1 " + n2(bx + 6.5 * PT) + " " + n2(by + 1) + " Tm (" +
          pdfEsc(it.p.code + "  " + it.p.hex + "  x" + it.n) + ") Tj ET");
      }
      s2.push("BT /F1 6 Tf 1 0 0 1 " + n2(MARGIN) + " " + n2(MARGIN - 4) + " Tm (" +
        pdfEsc("Color data: craft-color-codes by MakeBead (makebead.com), CC BY 4.0") + ") Tj ET");
      pages.push(s2.join("\n"));
    }

    return assemble(pages);
  }

  function assemble(streams) {
    var objs = [], i;
    objs.push("<< /Type /Catalog /Pages 2 0 R >>");
    var pageObjNums = [];
    var base = 3;
    for (i = 0; i < streams.length; i++) pageObjNums.push(base + i * 2);
    var kids = pageObjNums.map(function (n) { return n + " 0 R"; }).join(" ");
    objs.push("<< /Type /Pages /Kids [" + kids + "] /Count " + streams.length + " >>");
    var fontNum = base + streams.length * 2;
    for (i = 0; i < streams.length; i++) {
      var pageNum = base + i * 2, contentNum = pageNum + 1;
      objs[pageNum - 1] = "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 " + n2(PAGE_W) + " " + n2(PAGE_H) +
        "] /Resources << /Font << /F1 " + fontNum + " 0 R >> >> /Contents " + contentNum + " 0 R >>";
      objs[contentNum - 1] = "<< /Length " + streams[i].length + " >>\nstream\n" + streams[i] + "\nendstream";
    }
    objs[fontNum - 1] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>";

    var out = "%PDF-1.4\n", offsets = [];
    for (i = 0; i < objs.length; i++) {
      offsets.push(out.length);
      out += (i + 1) + " 0 obj\n" + objs[i] + "\nendobj\n";
    }
    var xref = out.length;
    out += "xref\n0 " + (objs.length + 1) + "\n0000000000 65535 f \n";
    for (i = 0; i < offsets.length; i++) {
      out += ("0000000000" + offsets[i]).slice(-10) + " 00000 n \n";
    }
    out += "trailer\n<< /Size " + (objs.length + 1) + " /Root 1 0 R >>\nstartxref\n" + xref + "\n%%EOF\n";

    var bytes = new Uint8Array(out.length);
    for (i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 0xff;
    return new Blob([bytes], { type: "application/pdf" });
  }

  /* ---------------- 导出 ---------------- */
  function download(blob, name) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 4000);
  }

  function exportPng(r) {
    var cs = Math.max(6, Math.min(28, Math.floor(2400 / Math.max(r.cols, r.rows))));
    var cv = document.createElement("canvas");
    cv.width = r.cols * cs + 1; cv.height = r.rows * cs + 1;
    var g = cv.getContext("2d");
    g.fillStyle = "#fff"; g.fillRect(0, 0, cv.width, cv.height);
    for (var y = 0; y < r.rows; y++) for (var x = 0; x < r.cols; x++) {
      var pi = r.grid[y * r.cols + x];
      if (pi < 0) continue;
      g.fillStyle = r.pal[pi].hex;
      g.fillRect(x * cs + 0.5, y * cs + 0.5, cs, cs);
    }
    g.strokeStyle = "rgba(0,0,0,.16)"; g.lineWidth = 1; g.beginPath();
    for (var i = 0; i <= r.cols; i++) { g.moveTo(i * cs + 0.5, 0.5); g.lineTo(i * cs + 0.5, r.rows * cs + 0.5); }
    for (var j = 0; j <= r.rows; j++) { g.moveTo(0.5, j * cs + 0.5); g.lineTo(r.cols * cs + 0.5, j * cs + 0.5); }
    g.stroke();
    g.strokeStyle = "rgba(20,28,45,.5)"; g.lineWidth = 2; g.beginPath();
    for (var bx = 0; bx <= r.cols; bx += board) { g.moveTo(bx * cs + 0.5, 0.5); g.lineTo(bx * cs + 0.5, r.rows * cs + 0.5); }
    for (var by = 0; by <= r.rows; by += board) { g.moveTo(0.5, by * cs + 0.5); g.lineTo(r.cols * cs + 0.5, by * cs + 0.5); }
    g.stroke();
    cv.toBlob(function (b) { if (b) download(b, "pindou-" + r.cols + "x" + r.rows + ".png"); });
  }

  function exportCsv(r) {
    var lines = ["色号,HEX,颗数,占比"];
    r.list.forEach(function (it) {
      lines.push([it.p.code, it.p.hex, it.n, (it.n / r.total * 100).toFixed(1) + "%"].join(","));
    });
    lines.push("");
    lines.push("合计," + r.total + " 颗," + r.colors + " 色");
    download(new Blob(["\ufeff" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" }), "pindou-list.csv");
  }

  /* ---------------- 交互 ---------------- */
  function init() {
    grab();
    if (!el["pd-run"]) return;

    // 色板下拉
    var sel = el["pd-pal"];
    var groups = [
      ["常见品牌色板", ["mard-221", "mard-291", "mard-185", "artkal-s", "perler-midi", "hama-midi", "nabbi", "pixel-art-256"]],
      ["按盒买的套装（手上只有这些色）", ["set-24", "set-48", "set-72", "set-96", "set-144", "set-216"]]
    ];
    var html = "";
    groups.forEach(function (g) {
      html += '<optgroup label="' + g[0] + '">';
      g[1].forEach(function (k) {
        var label;
        if (k.indexOf("set-") === 0) {
          var sz = k.split("-")[1];
          var ok = DATA.sets.some(function (s) { return s.size === +sz; });
          if (!ok) return;
          label = sz + " 色套装（MARD）";
        } else {
          label = DATA.labels[k] || k;
        }
        html += '<option value="' + k + '"' + (k === "mard-221" ? " selected" : "") + ">" + label + "</option>";
      });
      html += "</optgroup>";
    });
    sel.innerHTML = html;

    // 拖拽 / 选择
    var drop = el["pd-drop"];
    if (drop) {
      drop.addEventListener("click", function () { el["pd-file"].click(); });
      drop.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); el["pd-file"].click(); } });
      ["dragenter", "dragover"].forEach(function (ev) {
        drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add("hover"); });
      });
      ["dragleave", "drop"].forEach(function (ev) {
        drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.remove("hover"); });
      });
      drop.addEventListener("drop", function (e) {
        var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
        if (f) loadFile(f);
      });
    }
    if (el["pd-file"]) el["pd-file"].addEventListener("change", function () { loadFile(this.files[0]); });

    // 列数
    var colsEl = el["pd-cols"], colsVal = el["pd-cols-val"];
    function syncCols() {
      S.cols = +colsEl.value;
      colsVal.textContent = S.cols;
      document.querySelectorAll("[data-cols]").forEach(function (b) {
        b.classList.toggle("on", +b.getAttribute("data-cols") === S.cols);
      });
    }
    colsEl.addEventListener("input", syncCols);
    document.querySelectorAll("[data-cols]").forEach(function (b) {
      b.addEventListener("click", function () { colsEl.value = b.getAttribute("data-cols"); syncCols(); });
    });
    syncCols();

    el["pd-pal"].addEventListener("change", function () { S.palette = this.value; });
    el["pd-min"].addEventListener("change", function () { S.minCount = +this.value; });
    el["pd-trim"].addEventListener("change", function () { S.trim = this.checked; });

    // 出图方式：彩色 / 线稿
    // 线稿模式不走抠背景那条路，把「自动抠掉背景」隐掉，免得以为它有用
    var lineBox = document.getElementById("pd-line-box");
    var trimLabel = el["pd-trim"] ? el["pd-trim"].closest("label") : null;
    function syncDraw() {
      var isLine = S.draw === "line";
      document.querySelectorAll("[data-draw]").forEach(function (o) {
        o.classList.toggle("on", o.getAttribute("data-draw") === S.draw);
      });
      if (lineBox) lineBox.style.display = isLine ? "" : "none";
      if (trimLabel) trimLabel.style.display = isLine ? "none" : "";
      var minPair = [document.getElementById("pd-min-lbl"), el["pd-min"]];
      for (var mi = 0; mi < minPair.length; mi++) if (minPair[mi]) minPair[mi].style.display = isLine ? "none" : "";
    }
    document.querySelectorAll("[data-draw]").forEach(function (b) {
      b.addEventListener("click", function () { S.draw = b.getAttribute("data-draw"); syncDraw(); });
    });
    syncDraw();
    if (el["pd-linet"]) el["pd-linet"].addEventListener("change", function () { S.lineT = this.value; });

    el["pd-run"].addEventListener("click", function () {
      if (!S.img) { say("先选一张图片", "bad"); return; }
      say("正在算……");
      var btn = this; btn.disabled = true;
      setTimeout(function () {
        var t0 = performance.now();
        try {
          S.res = compute();
          if (S.res) {
            render(); updateStats();
            say("✅ 算完了：" + S.res.cols + "×" + S.res.rows + " 格 / " + S.res.total + " 颗 / " + S.res.colors +
              " 色，用时 " + Math.round(performance.now() - t0) + " ms", "ok");
          }
        } catch (err) {
          console.error(err);
          say("❌ 出错了：" + (err && err.message ? err.message : "未知错误"), "bad");
        }
        btn.disabled = false;
      }, 30);
    });

    if (el["pd-pdf"]) el["pd-pdf"].addEventListener("click", function () {
      if (!S.res) { say("先点「生成图纸」", "bad"); return; }
      var b = this; b.disabled = true; say("正在生成 PDF……");
      setTimeout(function () {
        try { download(buildPdf(S.res), "pindou-print.pdf"); say("✅ PDF 已下载，打印时务必选「实际大小 / 100%」", "ok"); }
        catch (e) { console.error(e); say("❌ PDF 生成失败：" + e.message, "bad"); }
        b.disabled = false;
      }, 30);
    });
    if (el["pd-png"]) el["pd-png"].addEventListener("click", function () {
      if (!S.res) { say("先点「生成图纸」", "bad"); return; }
      exportPng(S.res); say("✅ 图片已下载", "ok");
    });
    if (el["pd-csv"]) el["pd-csv"].addEventListener("click", function () {
      if (!S.res) { say("先点「生成图纸」", "bad"); return; }
      exportCsv(S.res); say("✅ 用量清单已下载（Excel 可直接打开）", "ok");
    });

    // 鼠标悬停看单格
    if (el["pd-canvas"]) el["pd-canvas"].addEventListener("mousemove", function (e) {
      if (!S.res) return;
      var rect = this.getBoundingClientRect();
      var view = S.view || { cs: 4, W: this.width };
      var k = view.W / rect.width;
      var x = Math.floor((e.clientX - rect.left) * k / view.cs);
      var y = Math.floor((e.clientY - rect.top) * k / view.cs);
      if (x < 0 || y < 0 || x >= S.res.cols || y >= S.res.rows) { el["pd-hover"].textContent = ""; return; }
      var pi = S.res.grid[y * S.res.cols + x];
      if (pi < 0) { el["pd-hover"].textContent = "第 " + (y + 1) + " 行 第 " + (x + 1) + " 列：空"; return; }
      var n = 0;
      for (var i = 0; i < S.res.grid.length; i++) if (S.res.grid[i] === pi) n++;
      el["pd-hover"].textContent = "第 " + (y + 1) + " 行 第 " + (x + 1) + " 列：" + S.res.pal[pi].code + " " + S.res.pal[pi].hex + "（全图 " + n + " 颗）";
    });

    say("图片不会上传，全部在你自己的浏览器里算。");

    // 窗口变化时重排预览（尺寸跟着容器走）
    var rt = null;
    window.addEventListener("resize", function () {
      clearTimeout(rt);
      rt = setTimeout(function () { if (S.res) render(); }, 180);
    });
  }

  function boot() {
    if (document.body && document.body.getAttribute("data-tool") === "pindou") { try { init(); } catch (e) { console.error(e); } }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
