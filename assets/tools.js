/* ===========================================================
   顺手工具箱 — 工具逻辑（原生 JS，零依赖）
   每个工具在 <body data-tool="slug"> 时按需初始化
   =========================================================== */
(function () {
  "use strict";

  var $ = function (id) { return document.getElementById(id); };
  var on = function (el, ev, fn) { if (el) el.addEventListener(ev, fn); };
  function msg(el, text, kind) {
    if (!el) return;
    el.textContent = text || "";
    el.className = kind === "bad" ? "err" : kind === "ok" ? "ok" : "hint";
  }
  function out(el, text) { if (el) el.textContent = text; }
  function copyBtn(btn, getText) {
    on(btn, "click", function () {
      var t = typeof getText === "function" ? getText() : getText;
      if (!t) { alert("还没有内容可复制"); return; }
      (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject())
        .then(function () { flash(btn, "已复制"); })
        .catch(function () {
          var ta = document.createElement("textarea");
          ta.value = t; document.body.appendChild(ta); ta.select();
          try { document.execCommand("copy"); flash(btn, "已复制"); } catch (e) { flash(btn, "复制失败"); }
          document.body.removeChild(ta);
        });
    });
  }
  function flash(btn, t) {
    var old = btn.textContent;
    btn.textContent = t;
    setTimeout(function () { btn.textContent = old; }, 1200);
  }

  var TOOLS = {};

  /* ---------------- 1. JSON 格式化 ---------------- */
  TOOLS.json = function () {
    var input = $("json-in"), outEl = $("json-out"), m = $("json-msg");
    function run(mode) {
      var t = input.value.trim();
      if (!t) { out(outEl, ""); msg(m, "", "hint"); return; }
      try {
        var v = JSON.parse(t);
        var s = mode === "min" ? JSON.stringify(v)
              : mode === "sort" ? JSON.stringify(sortKeys(v), null, 2)
              : JSON.stringify(v, null, 2);
        out(outEl, s);
        var kb = (new Blob([s]).size / 1024).toFixed(1);
        msg(m, "✅ 合法 JSON ｜ " + countNodes(v) + " 个节点 ｜ 输出 " + kb + " KB", "ok");
      } catch (e) {
        out(outEl, "");
        var pos = /position (\d+)/.exec(e.message);
        var extra = "";
        if (pos) {
          var idx = +pos[1], before = t.slice(0, idx);
          var line = before.split("\n").length, col = idx - before.lastIndexOf("\n");
          extra = "（第 " + line + " 行第 " + col + " 列）";
        }
        msg(m, "❌ " + e.message.replace(/^JSON\.parse: /, "") + extra, "bad");
      }
    }
    function sortKeys(v) {
      if (Array.isArray(v)) return v.map(sortKeys);
      if (v && typeof v === "object") {
        var o = {};
        Object.keys(v).sort().forEach(function (k) { o[k] = sortKeys(v[k]); });
        return o;
      }
      return v;
    }
    function countNodes(v) {
      if (v && typeof v === "object") {
        return 1 + Object.keys(v).reduce(function (a, k) { return a + countNodes(v[k]); }, 0);
      }
      return 1;
    }
    on($("json-fmt"), "click", function () { run("pretty"); });
    on($("json-min"), "click", function () { run("min"); });
    on($("json-sort"), "click", function () { run("sort"); });
    on($("json-check"), "click", function () { run("pretty"); });
    copyBtn($("json-copy"), function () { return outEl.textContent; });
    on(input, "keydown", function (e) {
      if (e.key === "Tab") { e.preventDefault(); var s = this.selectionStart; this.value = this.value.slice(0, s) + "  " + this.value.slice(this.selectionEnd); this.selectionStart = this.selectionEnd = s + 2; }
    });
  };

  /* ---------------- 2. 时间戳转换 ---------------- */
  TOOLS.timestamp = function () {
    var input = $("ts-in"), unit = $("ts-unit"), res = $("ts-out"), m = $("ts-msg"), nowEl = $("ts-now");
    function pad(n) { return n < 10 ? "0" + n : "" + n; }
    function fmt(d) {
      var off = -d.getTimezoneOffset() / 60;
      return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + " " +
        pad(d.getHours()) + ":" + pad(d.getMinutes()) + ":" + pad(d.getSeconds()) +
        " (UTC" + (off >= 0 ? "+" : "") + off + " " + (Intl.DateTimeFormat().resolvedOptions().timeZone || "本地") + ")";
    }
    function tick() {
      var ms = Date.now();
      if (nowEl) nowEl.textContent = Math.floor(ms / 1000) + " / " + ms;
    }
    tick(); setInterval(tick, 1000);

    function run() {
      var raw = input.value.trim();
      if (!raw) { out(res, ""); msg(m, "输入一个时间戳或日期时间", "hint"); return; }
      var d = null, note = "";
      if (/^\d{9,13}$/.test(raw)) {
        var n = +raw;
        var isMs = unit.value === "ms" || raw.length === 13;
        d = new Date(isMs ? n : n * 1000);
        note = isMs ? "按毫秒解析" : "按秒解析";
      } else {
        var s = raw.replace(/\//g, "-").replace("T", " ");
        d = new Date(s);
        note = "按日期字符串解析";
      }
      if (!d || isNaN(d.getTime())) { out(res, ""); msg(m, "❌ 无法识别，支持：1712345678 / 1712345678000 / 2026-11-07 15:30:00", "bad"); return; }
      var sec = Math.floor(d.getTime() / 1000);
      out(res, [
        "本地时间：" + fmt(d),
        "ISO 8601：" + d.toISOString(),
        "秒级时间戳：" + sec,
        "毫秒时间戳：" + d.getTime(),
        "UTC 时间：" + d.toUTCString(),
        "距现在：" + humanize(sec * 1000 - Date.now())
      ].join("\n"));
      msg(m, "✅ " + note, "ok");
    }
    function humanize(diff) {
      var abs = Math.abs(diff), unit2 = diff < 0 ? "前" : "后";
      var d1 = Math.floor(abs / 86400000), h = Math.floor(abs % 86400000 / 3600000), mi = Math.floor(abs % 3600000 / 60000);
      if (d1 > 0) return d1 + " 天" + h + " 小时" + unit2;
      if (h > 0) return h + " 小时" + mi + " 分钟" + unit2;
      return mi + " 分钟" + unit2;
    }
    on($("ts-run"), "click", run);
    on($("ts-nowfill"), "click", function () { input.value = Math.floor(Date.now() / 1000) + ""; unit.value = "s"; run(); });
    copyBtn($("ts-copy"), function () { return res.textContent; });
    on(input, "keydown", function (e) { if (e.key === "Enter") run(); });
  };

  /* ---------------- 3. Base64 / URL 编解码 ---------------- */
  TOOLS.base64 = function () {
    var input = $("b64-in"), mode = $("b64-mode"), res = $("b64-out"), m = $("b64-msg");
    function run() {
      var t = input.value;
      if (!t) { out(res, ""); msg(m, "", "hint"); return; }
      try {
        var r;
        switch (mode.value) {
          case "enc":
            r = btoa(String.fromCharCode.apply(null, new TextEncoder().encode(t)));
            msg(m, "✅ UTF-8 → Base64（含中文安全）", "ok"); break;
          case "dec":
            var bin = atob(t.replace(/\s+/g, ""));
            var bytes = new Uint8Array(bin.length);
            for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
            r = new TextDecoder().decode(bytes);
            msg(m, "✅ Base64 → UTF-8", "ok"); break;
          case "url":
            r = encodeURIComponent(t); msg(m, "✅ URL 编码完成", "ok"); break;
          default:
            r = decodeURIComponent(t); msg(m, "✅ URL 解码完成", "ok");
        }
        out(res, r);
      } catch (e) {
        out(res, "");
        msg(m, "❌ 解码失败：" + (mode.value === "dec" ? "不是合法的 Base64（检查是否缺字符或掺了非 Base64 字符）" : "URL 编码串不完整，例如出现孤立的 %"), "bad");
      }
    }
    on($("b64-run"), "click", run);
    on($("b64-swap"), "click", function () { input.value = res.textContent; mode.value = mode.value === "enc" ? "dec" : mode.value === "dec" ? "enc" : mode.value === "url" ? "urldec" : "url"; run(); });
    copyBtn($("b64-copy"), function () { return res.textContent; });
    on(mode, "change", function () { if (input.value) run(); });
  };

  /* ---------------- 4. 命名/大小写转换 ---------------- */
  TOOLS.case = function () {
    var input = $("case-in"), mode = $("case-mode"), res = $("case-out"), m = $("case-msg");
    function words(s) {
      return s
        .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
        .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
        .split(/[\s_\-\.\/]+/)
        .filter(Boolean);
    }
    function run() {
      var t = input.value;
      if (!t.trim()) { out(res, ""); msg(m, "", "hint"); return; }
      var w = words(t), r;
      switch (mode.value) {
        case "camel": r = w.map(function (x, i) { return i ? cap(x) : x.toLowerCase(); }).join(""); break;
        case "pascal": r = w.map(cap).join(""); break;
        case "snake": r = w.map(function (x) { return x.toLowerCase(); }).join("_"); break;
        case "kebab": r = w.map(function (x) { return x.toLowerCase(); }).join("-"); break;
        case "const": r = w.map(function (x) { return x.toUpperCase(); }).join("_"); break;
        case "upper": r = t.toUpperCase(); break;
        case "lower": r = t.toLowerCase(); break;
        case "title": r = w.map(cap).join(" "); break;
        case "sentence": r = t.toLowerCase().replace(/(^\s*\w|[\.\!\?]\s*\w)/g, function (c) { return c.toUpperCase(); }); break;
        default: r = t;
      }
      out(res, r);
      msg(m, "✅ 识别到 " + w.length + " 个词", "ok");
    }
    function cap(x) { return x.charAt(0).toUpperCase() + x.slice(1).toLowerCase(); }
    on($("case-run"), "click", run);
    on(mode, "change", function () { if (input.value) run(); });
    on(input, "input", run);
    copyBtn($("case-copy"), function () { return res.textContent; });
  };

  /* ---------------- 5. 颜色转换 ---------------- */
  TOOLS.color = function () {
    var input = $("color-in"), picker = $("color-pick"), res = $("color-out"), prev = $("color-preview"), m = $("color-msg");
    function parse(s) {
      s = s.trim().toLowerCase();
      var m1;
      if ((m1 = /^#?([0-9a-f]{3})$/.exec(s))) {
        return [0, 1, 2].map(function (i) { return parseInt(m1[1][i] + m1[1][i], 16); });
      }
      if ((m1 = /^#?([0-9a-f]{6})$/.exec(s))) {
        return [0, 2, 4].map(function (i) { return parseInt(m1[1].substr(i, 2), 16); });
      }
      if ((m1 = /^rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/.exec(s))) {
        return [+m1[1], +m1[2], +m1[3]];
      }
      if ((m1 = /^hsl\(\s*([\d.]+)[,\s]+([\d.]+)%[,\s]+([\d.]+)%/.exec(s))) {
        return hsl2rgb(+m1[1], +m1[2] / 100, +m1[3] / 100);
      }
      return null;
    }
    function hsl2rgb(h, s, l) {
      h = ((h % 360) + 360) % 360 / 360;
      var r, g, b;
      if (s === 0) { r = g = b = l; }
      else {
        var q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
        r = hue2rgb(p, q, h + 1 / 3); g = hue2rgb(p, q, h); b = hue2rgb(p, q, h - 1 / 3);
      }
      return [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)];
    }
    function hue2rgb(p, q, t) {
      if (t < 0) t += 1; if (t > 1) t -= 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    }
    function rgb2hsl(r, g, b) {
      r /= 255; g /= 255; b /= 255;
      var max = Math.max(r, g, b), min = Math.min(r, g, b), h = 0, s = 0, l = (max + min) / 2;
      var d = max - min;
      if (d) {
        s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
        if (max === r) h = ((g - b) / d + (g < b ? 6 : 0));
        else if (max === g) h = (b - r) / d + 2;
        else h = (r - g) / d + 4;
        h *= 60;
      }
      return [Math.round(h), Math.round(s * 100), Math.round(l * 100)];
    }
    function hex(rgb) {
      return "#" + rgb.map(function (x) { var s = x.toString(16); return s.length === 1 ? "0" + s : s; }).join("");
    }
    function luminance(rgb) {
      var a = rgb.map(function (v) {
        v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
      });
      return 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2];
    }
    function contrast(rgb) {
      var l = luminance(rgb);
      var white = 1.05 / (l + 0.05), black = (l + 0.05) / 0.05;
      return { onWhite: white, onBlack: black };
    }
    function run(fromPicker) {
      var s = fromPicker ? picker.value : input.value;
      var rgb = parse(s);
      if (!rgb) { out(res, ""); msg(m, "❌ 无法识别，支持 #1a6ef5 / 1a6ef5 / rgb(26,110,245) / hsl(220,90%,53%)", "bad"); return; }
      input.value = hex(rgb);
      picker.value = hex(rgb);
      var hsl = rgb2hsl.apply(null, rgb), c = contrast(rgb);
      out(res, [
        "HEX：" + hex(rgb),
        "HEX（短）：" + (function (h) { return /^#(.)\1(.)\2(.)\3$/.test(h) ? "#" + h[1] + h[3] + h[5] : "不可缩短"; })(hex(rgb)),
        "RGB：rgb(" + rgb.join(", ") + ")",
        "RGBA：rgba(" + rgb.join(", ") + ", 1)",
        "HSL：hsl(" + hsl[0] + ", " + hsl[1] + "%, " + hsl[2] + "%)",
        "",
        "对白色文字对比度：" + c.onWhite.toFixed(2) + " : 1 " + grade(c.onWhite),
        "对黑色文字对比度：" + c.onBlack.toFixed(2) + " : 1 " + grade(c.onBlack),
        "",
        "建议：" + (c.onWhite >= 4.5 ? "这个底色上直接放白字即可（达到 WCAG AA）"
                  : c.onBlack >= 4.5 ? "这个底色上放白字对比不足，改用深色文字"
                  : "和黑白文字都达不到 AA，建议加深或提亮底色")
      ].join("\n"));
      prev.style.background = hex(rgb);
      prev.querySelector("span").style.color = c.onWhite >= c.onBlack ? "#fff" : "#111";
      msg(m, "✅ 已解析", "ok");
    }
    function grade(v) { return v >= 7 ? "（AAA）" : v >= 4.5 ? "（AA）" : v >= 3 ? "（AA 大字）" : "（不达标）"; }
    on($("color-run"), "click", function () { run(false); });
    on(picker, "input", function () { run(true); });
    on(input, "keydown", function (e) { if (e.key === "Enter") run(false); });
    copyBtn($("color-copy"), function () { return res.textContent; });
  };

  /* ---------------- 6. CSV ↔ JSON ---------------- */
  TOOLS.csvjson = function () {
    var input = $("csv-in"), mode = $("csv-mode"), res = $("csv-out"), m = $("csv-msg");
    function parseCsv(text) {
      var rows = [], row = [], cur = "", q = false, i = 0, delim = (text.indexOf("\t") > -1 && text.indexOf(",") === -1) ? "\t" : ",";
      while (i < text.length) {
        var ch = text[i];
        if (q) {
          if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i += 2; continue; } q = false; i++; continue; }
          cur += ch; i++; continue;
        }
        if (ch === '"') { q = true; i++; continue; }
        if (ch === delim) { row.push(cur); cur = ""; i++; continue; }
        if (ch === "\n") { row.push(cur); rows.push(row); row = []; cur = ""; i++; continue; }
        if (ch === "\r") { i++; continue; }
        cur += ch; i++;
      }
      if (cur !== "" || row.length) { row.push(cur); rows.push(row); }
      return rows.filter(function (r) { return !(r.length === 1 && r[0].trim() === ""); });
    }
    function toJson() {
      var rows = parseCsv(input.value.replace(/^\uFEFF/, ""));
      if (!rows.length) throw new Error("没有解析到任何行");
      var head = rows[0].map(function (h) { return h.trim(); });
      var data = rows.slice(1).map(function (r) {
        var o = {};
        head.forEach(function (h, i) { o[h] = (r[i] || "").trim(); });
        return o;
      });
      return "共 " + data.length + " 行\n" + JSON.stringify(data, null, 2);
    }
    function toCsv() {
      var v = JSON.parse(input.value);
      if (!Array.isArray(v) || !v.length) throw new Error("需要非空的 JSON 数组，例如 [{&quot;a&quot;:1}]");
      var keys = [];
      v.forEach(function (o) { Object.keys(o).forEach(function (k) { if (keys.indexOf(k) < 0) keys.push(k); }); });
      var esc = function (x) {
        var s = x == null ? "" : String(x);
        return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
      };
      var lines = [keys.join(",")].concat(v.map(function (o) { return keys.map(function (k) { return esc(o[k]); }).join(","); }));
      return "共 " + v.length + " 行\n" + lines.join("\n");
    }
    function run() {
      if (!input.value.trim()) { out(res, ""); msg(m, "", "hint"); return; }
      try {
        var r = mode.value === "c2j" ? toJson() : toCsv();
        out(res, r);
        msg(m, "✅ 转换成功", "ok");
      } catch (e) {
        out(res, "");
        msg(m, "❌ " + e.message, "bad");
      }
    }
    on($("csv-run"), "click", run);
    on(mode, "change", run);
    copyBtn($("csv-copy"), function () { return res.textContent; });
  };

  /* ---------------- 7. 正则测试 ---------------- */
  TOOLS.regex = function () {
    var pat = $("re-pattern"), flags = $("re-flags"), text = $("re-text"), res = $("re-out"), m = $("re-msg"), hi = $("re-highlight");
    function esc(s) { return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
    function run() {
      var p = pat.value, f = flags.value.replace(/[^gimsuy]/g, "");
      if (!p) { out(res, ""); if (hi) hi.textContent = ""; msg(m, "", "hint"); return; }
      var re;
      try { re = new RegExp(p, f); }
      catch (e) { out(res, ""); msg(m, "❌ 正则语法错误：" + e.message, "bad"); return; }
      var t = text.value;
      var all = [];
      if (re.global) {
        var mm; var guard = 0;
        while ((mm = re.exec(t)) !== null && guard++ < 5000) {
          all.push(mm);
          if (mm[0] === "") re.lastIndex++;
        }
      } else {
        var one = re.exec(t);
        if (one) all.push(one);
      }
      var lines = ["匹配数：" + all.length];
      all.slice(0, 50).forEach(function (mmx, i) {
        lines.push("");
        lines.push("#" + (i + 1) + " 位置 " + mmx.index + "：「" + mmx[0] + "」");
        if (mmx.length > 1) {
          mmx.slice(1).forEach(function (g, gi) { lines.push("    分组 $" + (gi + 1) + " = " + (g === undefined ? "(未参与)" : g)); });
        }
        if (mmx.groups) {
          Object.keys(mmx.groups).forEach(function (k) { lines.push("    命名组 " + k + " = " + mmx.groups[k]); });
        }
      });
      if (all.length > 50) lines.push("\n（只显示前 50 条）");
      out(res, lines.join("\n"));
      msg(m, all.length ? "✅ 语法合法，共 " + all.length + " 处匹配" : "✅ 语法合法，但没有匹配", all.length ? "ok" : "hint");

      if (hi) {
        var html = "", last = 0;
        all.slice(0, 500).forEach(function (mmx) {
          if (mmx.index < last) return;
          html += esc(t.slice(last, mmx.index)) + '<mark style="background:#ffe08a">' + esc(mmx[0] || "​") + "</mark>";
          last = mmx.index + mmx[0].length;
        });
        html += esc(t.slice(last));
        hi.innerHTML = html;
      }
    }
    on($("re-run"), "click", run);
    on(pat, "input", run); on(flags, "change", run); on(text, "input", run);
    [["re-t1", "\\d{4}-\\d{2}-\\d{2}"], ["re-t2", "^[\\w.+-]+@[\\w-]+\\.[\\w.]+$"], ["re-t3", "(?<user>[a-z0-9_]+)@(?<host>[a-z0-9.]+)"]].forEach(function (p2) {
      on($(p2[0]), "click", function () { pat.value = p2[1]; flags.value = "g"; run(); });
    });
  };

  /* ---------------- 8. 文本统计 ---------------- */
  TOOLS.textcount = function () {
    var input = $("tc-in");
    function run() {
      var t = input.value;
      var cjk = (t.match(/[\u4e00-\u9fa5]/g) || []).length;
      var en = (t.match(/[A-Za-z]+(?:['-][A-Za-z]+)*/g) || []).length;
      var num = (t.match(/\d+(?:\.\d+)?/g) || []).length;
      var chars = t.length;
      var noSpace = t.replace(/\s/g, "").length;
      var lines = t ? t.split(/\n/).length : 0;
      var paras = t.split(/\n\s*\n/).filter(function (p) { return p.trim(); }).length;
      var words = cjk + en;
      var minutes = Math.max(1, Math.round(words / 400));
      $("tc-words").textContent = words;
      $("tc-chars").textContent = chars;
      $("tc-nochars").textContent = noSpace;
      $("tc-cjk").textContent = cjk;
      $("tc-en").textContent = en;
      $("tc-num").textContent = num;
      $("tc-lines").textContent = lines;
      $("tc-paras").textContent = paras;
      $("tc-time").textContent = words ? "约 " + minutes + " 分钟" : "—";
    }
    on(input, "input", run);
    run();
  };

  /* ---------------- 9. 密码生成 ---------------- */
  TOOLS.password = function () {
    var len = $("pw-len"), res = $("pw-out"), m = $("pw-strength");
    var sets = { upper: "ABCDEFGHIJKLMNOPQRSTUVWXYZ", lower: "abcdefghijklmnopqrstuvwxyz", digit: "0123456789", sym: "!@#$%^&*()-_=+[]{};:,.?/~" };
    function generate() {
      var pool = "", must = [];
      Object.keys(sets).forEach(function (k) {
        var cb = $("pw-" + k);
        if (cb && cb.checked) { pool += sets[k]; must.push(sets[k]); }
      });
      if (!pool) { out(res, ""); m.textContent = "至少选一类字符"; return; }
      var n = Math.max(6, Math.min(64, +len.value || 16));
      var chars = must.map(function (s) { return s[Math.floor(Math.random() * s.length)]; });
      var arr = new Uint32Array(n);
      (window.crypto || {}).getRandomValues ? crypto.getRandomValues(arr) : arr.forEach(function (_, i) { arr[i] = Math.random() * 1e9; });
      for (var i = chars.length; i < n; i++) chars.push(pool[arr[i] % pool.length]);
      for (var j = chars.length - 1; j > 0; j--) {
        var k = arr[j] % (j + 1), tmp = chars[j]; chars[j] = chars[k]; chars[k] = tmp;
      }
      var pw = chars.join("");
      out(res, pw);
      var entropy = Math.round(n * Math.log2(pool.length));
      m.textContent = "熵 ≈ " + entropy + " bit" + (entropy >= 80 ? "（很强）" : entropy >= 60 ? "（够用）" : "（偏弱，建议加长）");
      m.className = entropy >= 80 ? "ok" : entropy >= 60 ? "hint" : "err";
      $("pw-lenval").textContent = n;
    }
    on($("pw-gen"), "click", generate);
    on(len, "input", function () { $("pw-lenval").textContent = len.value; });
    copyBtn($("pw-copy"), function () { return res.textContent; });
    generate();
  };

  /* ---------------- 10. 图片压缩 ---------------- */
  TOOLS.image = function () {
    var file = $("img-file"), quality = $("img-q"), fmt = $("img-fmt"), res = $("img-out"), m = $("img-msg"), prev = $("img-preview"), dl = $("img-dl");
    var img = null, lastBlob = null, lastName = "";
    function human(b) { return b < 1024 ? b + " B" : b < 1048576 ? (b / 1024).toFixed(1) + " KB" : (b / 1048576).toFixed(2) + " MB"; }
    on(file, "change", function () {
      var f = this.files && this.files[0];
      if (!f) return;
      if (!/^image\//.test(f.type)) { msg(m, "❌ 请选择图片文件", "bad"); return; }
      var url = URL.createObjectURL(f);
      var im = new Image();
      im.onload = function () {
        img = im;
        prev.src = url; prev.style.display = "block";
        msg(m, "✅ 已载入：" + im.naturalWidth + "×" + im.naturalHeight + "，原始 " + human(f.size), "ok");
      };
      im.onerror = function () { msg(m, "❌ 图片无法解码（可能是 HEIC 或损坏文件）", "bad"); };
      im.src = url;
    });
    on($("img-run"), "click", function () {
      if (!img) { msg(m, "先选一张图片", "bad"); return; }
      var type = fmt.value === "auto" ? (img.src.indexOf("data:") === 0 ? "image/jpeg" : "image/jpeg") : fmt.value;
      var canvas = document.createElement("canvas");
      canvas.width = img.naturalWidth; canvas.height = img.naturalHeight;
      var ctx = canvas.getContext("2d");
      if (type === "image/jpeg") { ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, canvas.width, canvas.height); }
      ctx.drawImage(img, 0, 0);
      var q = (+quality.value || 80) / 100;
      canvas.toBlob(function (blob) {
        if (!blob) { msg(m, "❌ 浏览器不支持该格式导出", "bad"); return; }
        lastBlob = blob;
        var ext = type === "image/png" ? "png" : type === "image/webp" ? "webp" : "jpg";
        lastName = "compressed." + ext;
        prev.src = URL.createObjectURL(blob);
        dl.href = URL.createObjectURL(blob); dl.download = lastName; dl.style.display = "inline-block";
        out(res, [
          "输出格式：" + type,
          "质量参数：" + (type === "image/png" ? "不适用（PNG 无损，靠减少尺寸）" : Math.round(q * 100) + "%"),
          "输出大小：" + human(blob.size),
          "尺寸：" + canvas.width + " × " + canvas.height
        ].join("\n"));
        msg(m, "✅ 处理完成，点「下载」保存", "ok");
      }, type, q);
    });
  };

  /* ---------------- 11. 哈希计算 ---------------- */
  TOOLS.hash = function () {
    var input = $("hash-in"), algo = $("hash-algo"), res = $("hash-out"), m = $("hash-msg"), file = $("hash-file");
    function toHex(buf) { return [].map.call(new Uint8Array(buf), function (b) { return b.toString(16).padStart(2, "0"); }).join(""); }
    function digest(buf) {
      if (!(window.crypto && crypto.subtle)) { msg(m, "❌ 当前环境不支持 WebCrypto（需要 https 或 localhost）", "bad"); return; }
      crypto.subtle.digest(algo.value, buf).then(function (d) { out(res, toHex(d)); msg(m, "✅ 算法：" + algo.value, "ok"); })
        .catch(function (e) { msg(m, "❌ " + e.message, "bad"); });
    }
    on($("hash-run"), "click", function () { digest(new TextEncoder().encode(input.value).buffer); });
    on(algo, "change", function () { if (input.value) digest(new TextEncoder().encode(input.value).buffer); });
    on(input, "input", function () { if (input.value) digest(new TextEncoder().encode(input.value).buffer); });
    on(file, "change", function () {
      var f = this.files && this.files[0];
      if (!f) return;
      var r = new FileReader();
      r.onload = function () { digest(r.result); msg(m, "文件：" + f.name + "（" + (f.size / 1024).toFixed(1) + " KB），算法 " + algo.value, "ok"); };
      r.readAsArrayBuffer(f);
    });
    copyBtn($("hash-copy"), function () { return res.textContent; });
  };

  /* ---------------- 12. PDF订书机 ---------------- */
  TOOLS.pdf = function () {
    var pdfjs = window.pdfjsLib;
    var lib = window.PDFLib;
    var fileInput = $("pdf-file"), drop = $("pdf-drop"), listEl = $("pdf-list"),
        sumEl = $("pdf-sum"), outEl = $("pdf-out"), m = $("pdf-msg"),
        nameInput = $("pdf-name"), mergeBtn = $("pdf-merge"), clearBtn = $("pdf-clear"), dl = $("pdf-dl"),
        heroEl = $("pdf-hero"), workEl = $("pdf-work");
    var pvEl = $("pdf-preview"), pvBody = $("pdf-pv-body"), pvCanvas = $("pdf-pv-canvas"),
        pvTitle = $("pdf-pv-title"), pvMeta = $("pdf-pv-meta"), pvTear = $("pdf-pv-tear"),
        pvBack = $("pdf-pv-back"), pvFwd = $("pdf-pv-fwd"),
        pvMove = $("pdf-pv-move"), pvPrev = $("pdf-pv-prev"), pvNext = $("pdf-pv-next"),
        pvClose = $("pdf-pv-close"), pvScrim = $("pdf-pv-scrim");

    var items = [];             // [{id,name,size,bytes,doc,rendered,pages:[PageRef],thumbsEl,gridEl}]
    var seq = 0;                // 文件 id 序号
    var pseq = 0;               // 页面 id 序号
    var dragging = null;        // 正在拖的东西 {kind:"file"|"page", ...}
    var pv = null;              // 预览状态 {item,index,renderTask}
    var merging = false;
    var touchDrag = null;        // 手指长按后拖动的页面
    var touchEndAt = 0;          // 刚松手那一下不算点按

    function coarse() {
      try { return window.matchMedia("(pointer: coarse)").matches; } catch (e) { return false; }
    }

    if (pdfjs && pdfjs.GlobalWorkerOptions && !pdfjs.GlobalWorkerOptions.workerSrc) {
      pdfjs.GlobalWorkerOptions.workerSrc = "/assets/vendor/pdfjs/pdf.worker.min.js";
    }

    function human(b) {
      return b < 1024 ? b + " B" : b < 1048576 ? (b / 1024).toFixed(1) + " KB" : (b / 1048576).toFixed(2) + " MB";
    }
    function keptCount(it) {
      var n = 0;
      for (var i = 0; i < it.pages.length; i++) if (it.pages[i].on) n++;
      return n;
    }
    function pageInfo(it) {
      var k = keptCount(it), all = it.pages.length;
      var s = "共 " + all + " 页";
      if (k !== all) s += "，保留 " + k + " 页";
      return s + "　·　" + human(it.size);
    }
    function pageTitle(it, ref, slot) {
      var from = ref.file || it;
      var s = "第 " + (slot + 1) + " 张";
      if (from !== it) s += "　·　来自「" + from.name + "」原第 " + (ref.src + 1) + " 页";
      return s + "　·　点一下看大图";
    }
    function findItem(id) {
      for (var i = 0; i < items.length; i++) if (items[i].id === id) return items[i];
      return null;
    }
    function updateSummary() {
      var has = items.length > 0;
      if (workEl) workEl.style.display = has ? "block" : "none";
      if (heroEl) heroEl.classList.toggle("has-files", has);
      if (!has) { if (sumEl) sumEl.textContent = ""; return; }
      var pages = 0, keep = 0, size = 0;
      items.forEach(function (it) { pages += it.pages.length; keep += keptCount(it); size += it.size; });
      if (sumEl) sumEl.textContent = items.length + " 个文件　·　共 " + pages + " 页　·　保留 " + keep + " 页　·　" + human(size);
    }
    function updateRowInfo(it) {
      var row = listEl.querySelector('.pdf-card[data-id="' + it.id + '"]');
      if (row) {
        var span = row.querySelector(".pdf-meta span");
        if (span) span.textContent = pageInfo(it);
      }
      if (pv && pv.item === it) updatePvMeta();
      updateSummary();
    }

    /* ---------- 读入文件 ---------- */
    function addFiles(files) {
      var arr = [].slice.call(files || []);
      if (!arr.length) return;
      if (!pdfjs) { msg(m, "❌ 预览组件没加载出来，刷新页面再试", "bad"); return; }
      var chain = Promise.resolve();
      arr.forEach(function (f) { chain = chain.then(function () { return addOne(f); }); });
      chain.then(updateSummary);
    }

    function addOne(f) {
      return new Promise(function (resolve) {
        if (!/\.pdf$/i.test(f.name) && f.type !== "application/pdf") {
          msg(m, "⚠️ 「" + f.name + "」不是 PDF，跳过了", "bad");
          resolve(); return;
        }
        var fr = new FileReader();
        fr.onload = function () {
          var bytes = new Uint8Array(fr.result);
          // pdf.js 会接管传进去的 buffer，所以预览用复印件，原件留给装订
          pdfjs.getDocument({ data: bytes.slice(0) }).promise.then(function (doc) {
            var pages = [];
            var item = { id: ++seq, name: f.name, size: f.size, bytes: bytes, doc: doc, pages: pages,
                         rendered: false, thumbsEl: null, gridEl: null };
            for (var i = 0; i < doc.numPages; i++) pages.push({ id: ++pseq, src: i, on: true, file: item });
            items.push(item);
            render(); updateSummary();
            msg(m, "✅ 加入「" + f.name + "」，共 " + doc.numPages + " 页", "ok");
            resolve();
          }).catch(function (e) {
            var name = String((e && e.name) || e || "");
            if (/Password/i.test(name)) msg(m, "❌ 「" + f.name + "」设了打开密码，先解除密码再加进来", "bad");
            else msg(m, "❌ 「" + f.name + "」读不出来（可能是损坏或非标准 PDF）", "bad");
            resolve();
          });
        };
        fr.onerror = function () { msg(m, "❌ 读取「" + f.name + "」失败", "bad"); resolve(); };
        fr.readAsArrayBuffer(f);
      });
    }

    /* ---------- 文件卡 + 缩略图 ---------- */
    function render() {
      listEl.innerHTML = "";
      if (!items.length) return;
      items.forEach(function (it, i) {
        var card = document.createElement("div");
        card.className = "pdf-card";
        card.setAttribute("data-id", it.id);

        var head = document.createElement("div");
        head.className = "pdf-card-head";
        head.draggable = !coarse();

        var grip = document.createElement("span");
        grip.className = "pdf-grip";
        grip.title = "按住拖动可以调整文件顺序";
        grip.textContent = "⠿";

        var idx = document.createElement("span");
        idx.className = "pdf-idx";
        idx.textContent = i + 1;

        var meta = document.createElement("div");
        meta.className = "pdf-meta";
        var b = document.createElement("b"); b.textContent = it.name; b.title = it.name;
        var sp = document.createElement("span"); sp.textContent = pageInfo(it);
        meta.appendChild(b); meta.appendChild(sp);

        var acts = document.createElement("div");
        acts.className = "pdf-acts";
        acts.appendChild(pdfBtn("▦", "pages", it.thumbsEl && it.thumbsEl.parentNode ? "收起页面" : "展开页面", it.id));
        acts.appendChild(pdfBtn("↑", "up", "上移这个文件", it.id));
        acts.appendChild(pdfBtn("↓", "down", "下移这个文件", it.id));
        acts.appendChild(pdfBtn("✕", "del", "移除这个文件", it.id));

        head.appendChild(grip); head.appendChild(idx); head.appendChild(meta); head.appendChild(acts);
        card.appendChild(head);

        head.addEventListener("dragstart", function (e) {
          if (dragging && dragging.kind === "page") return;
          dragging = { kind: "file", item: it };
          card.classList.add("dragging");
          try { e.dataTransfer.setData("text/plain", "file:" + it.id); e.dataTransfer.effectAllowed = "move"; } catch (err) {}
        });
        head.addEventListener("dragend", function () {
          card.classList.remove("dragging");
          dragging = null;
          clearDropMarks();
        });
        card.addEventListener("dragover", function (e) {
          if (!dragging || dragging.item === it) return;
          e.preventDefault();
          card.classList.add("over");
        });
        card.addEventListener("dragleave", function () { card.classList.remove("over"); });
        card.addEventListener("drop", function (e) {
          card.classList.remove("over");
          if (!dragging || dragging.item === it) return;
          e.preventDefault(); e.stopPropagation();
          if (dragging.kind === "page") {
            movePageTo(dragging.ref, it, -1, dragging.item);
            return;
          }
          var from = items.indexOf(dragging.item), to = items.indexOf(it);
          if (from < 0 || to < 0) return;
          items.splice(from, 1);
          items.splice(to, 0, dragging.item);
          render(); updateSummary();
        });

        if (it.thumbsEl && it.thumbsEl.parentNode) card.appendChild(it.thumbsEl);
        listEl.appendChild(card);
      });
    }

    function pdfBtn(text, act, title, id) {
      var btn = document.createElement("button");
      btn.className = act === "del" ? "icon-btn danger" : "icon-btn";
      btn.type = "button";
      btn.textContent = text;
      if (title) btn.title = title;
      btn.setAttribute("data-act", act);
      btn.addEventListener("click", function () {
        var it = findItem(id);
        if (!it) return;
        if (act === "pages") togglePages(it);
        else if (act === "del") removeItem(it);
        else moveItem(it, act === "up" ? -1 : 1);
      });
      return btn;
    }

    function moveItem(it, dir) {
      var i = items.indexOf(it), j = i + dir;
      if (i < 0 || j < 0 || j >= items.length) return;
      items.splice(i, 1);
      items.splice(j, 0, it);
      render(); updateSummary();
    }

    function removeItem(it) {
      var i = items.indexOf(it);
      if (i >= 0) items.splice(i, 1);
      if (pv && pv.item === it) closePv();
      // 它的页可能已经被拖到别的文件里，那种情况文档还得留着
      var used = false;
      items.forEach(function (o) {
        o.pages.forEach(function (r) { if (r.file === it) used = true; });
      });
      if (!used) { try { if (it.doc) it.doc.destroy(); } catch (e) {} }
      render(); updateSummary();
      msg(m, "已移除「" + it.name + "」", "hint");
    }

    function togglePages(it) {
      var card = listEl.querySelector('.pdf-card[data-id="' + it.id + '"]');
      var btn = card ? card.querySelector('[data-act="pages"]') : null;
      if (it.thumbsEl && it.thumbsEl.parentNode) {
        it.thumbsEl.parentNode.removeChild(it.thumbsEl);
        if (btn) btn.title = "展开页面";
        return;
      }
      if (!it.thumbsEl) it.thumbsEl = buildThumbs(it);
      if (card) card.appendChild(it.thumbsEl);
      if (btn) btn.title = "收起页面";
      if (!it.rendered) { it.rendered = true; paintThumbs(it); }
    }

    function buildThumbs(it) {
      var box = document.createElement("div");
      box.className = "pdf-thumbs";
      box.setAttribute("data-owner", it.id);
      it.gridEl = box;

      // 缩略图区也是投放区：把别处的页面拖进来，就并到这个文件里
      box.addEventListener("dragover", function (e) {
        if (!dragging || dragging.kind !== "page") return;
        e.preventDefault(); e.stopPropagation();
        box.classList.add("over");
      });
      box.addEventListener("dragleave", function () { box.classList.remove("over"); });
      box.addEventListener("drop", function (e) {
        box.classList.remove("over");
        if (!dragging || dragging.kind !== "page") return;
        e.preventDefault(); e.stopPropagation();
        var ref = dragging.ref;
        if (ref.item === it) return;
        movePageTo(ref, it, -1, null);
      });
      return box;
    }

    function paintThumbs(it) {
      var box = it.gridEl;
      if (!box) return;
      var n = 0;
      function next() {
        if (!box || !box.parentNode) return;
        if (n >= it.pages.length) return;
        var slot = n++;
        var ref = it.pages[slot];
        (ref.file || it).doc.getPage(ref.src + 1).then(function (page) {
          var base = page.getViewport({ scale: 1 });
          var vp = page.getViewport({ scale: 168 / base.width });
          var thumb = document.createElement("button");
          thumb.type = "button";
          thumb.className = "pdf-thumb";
          thumb.draggable = !coarse();
          thumb.title = pageTitle(it, ref, slot);
          thumb.setAttribute("data-page", ref.id);
          var cv = document.createElement("canvas");
          cv.width = Math.max(1, Math.floor(vp.width));
          cv.height = Math.max(1, Math.floor(vp.height));
          var tag = document.createElement("i");
          tag.textContent = slot + 1;
          thumb.appendChild(cv);
          thumb.appendChild(tag);

          thumb.addEventListener("click", function () {
            if (thumb.classList.contains("dragging") || touchDrag) return;
            if (Date.now() - touchEndAt < 320) return;
            openPv(it, slot);
          });
          bindThumbDrag(thumb, it, ref);
          bindPageDrop(thumb, it, ref);
          box.appendChild(thumb);
          if (!ref.on) thumb.classList.add("off");
          page.render({ canvasContext: cv.getContext("2d"), viewport: vp }).promise
            .then(function () { page.cleanup(); next(); })
            .catch(function () { next(); });
        }).catch(function () { next(); });
      }
      next();
    }

    /* ---------- 缩略图拖动：换位置、跨文件并页 ---------- */
    function bindThumbDrag(thumb, it, ref) {
      bindTouchHold(thumb, it, ref);
      thumb.addEventListener("dragstart", function (e) {
        if (touchDrag || coarse()) { e.preventDefault(); return; }
        dragging = { kind: "page", item: it, ref: ref };
        thumb.classList.add("dragging");
        try { e.dataTransfer.setData("text/plain", "page:" + ref.id); e.dataTransfer.effectAllowed = "move"; } catch (err) {}
      });
      thumb.addEventListener("dragend", function () {
        thumb.classList.remove("dragging");
        dragging = null;
        clearDropMarks();
      });
    }

    function bindPageDrop(thumb, it, ref) {
      thumb.addEventListener("dragover", function (e) {
        if (!dragging || dragging.kind !== "page" || dragging.ref === ref) return;
        e.preventDefault(); e.stopPropagation();
        thumb.classList.add("over");
      });
      thumb.addEventListener("dragleave", function () { thumb.classList.remove("over"); });
      thumb.addEventListener("drop", function (e) {
        thumb.classList.remove("over");
        if (!dragging || dragging.kind !== "page" || dragging.ref === ref) return;
        e.preventDefault(); e.stopPropagation();
        var src = dragging.ref, srcItem = dragging.item;
        if (srcItem === it) {
          var from = it.pages.indexOf(src), to = it.pages.indexOf(ref);
          if (from < 0 || to < 0) return;
          it.pages.splice(from, 1);
          it.pages.splice(to, 0, src);
          repaintThumbs(it);
        } else {
          movePageTo(src, it, it.pages.indexOf(ref), srcItem);
        }
        updateRowInfo(it);
      });
    }

    /* ---------- 手指拖动：长按缩略图，拖到别的位置或别的文件 ---------- */
    function thumbRefFromEl(el) {
      var id = +el.getAttribute("data-page");
      for (var i = 0; i < items.length; i++) {
        for (var j = 0; j < items[i].pages.length; j++) {
          if (items[i].pages[j].id === id) return { item: items[i], ref: items[i].pages[j], index: j };
        }
      }
      return null;
    }

    function clearTouchMarks() {
      var els = listEl.querySelectorAll(".over");
      for (var i = 0; i < els.length; i++) els[i].classList.remove("over");
    }

    function beginTouchDrag(thumb, it, ref, x, y, pointerId) {
      var rect = thumb.getBoundingClientRect();
      var ghost = document.createElement("div");
      ghost.className = "pdf-thumb";
      ghost.style.cssText = "position:fixed;pointer-events:none;z-index:200;opacity:.92;border-radius:8px;" +
        "left:" + rect.left + "px;top:" + rect.top + "px;width:" + rect.width + "px;" +
        "box-shadow:0 12px 26px rgba(16,20,30,.3);transform:scale(1.06);background:#fff;overflow:hidden";
      var cv = thumb.querySelector("canvas");
      if (cv) {
        var c2 = document.createElement("canvas");
        c2.width = cv.width; c2.height = cv.height;
        c2.style.cssText = "width:100%;height:auto;display:block";
        try { c2.getContext("2d").drawImage(cv, 0, 0); } catch (e) {}
        ghost.appendChild(c2);
      }
      document.body.appendChild(ghost);
      thumb.classList.add("touch-drag");
      touchDrag = { item: it, ref: ref, thumb: thumb, ghost: ghost, ox: x - rect.left, oy: y - rect.top, target: null };
      try { thumb.setPointerCapture(pointerId); } catch (e) {}
      try { if (navigator.vibrate) navigator.vibrate(8); } catch (e) {}
    }

    function moveTouchDrag(e) {
      if (!touchDrag) return;
      touchDrag.ghost.style.left = (e.clientX - touchDrag.ox) + "px";
      touchDrag.ghost.style.top = (e.clientY - touchDrag.oy) + "px";
      clearTouchMarks();
      var el = document.elementFromPoint(e.clientX, e.clientY), n = el, tgt = null;
      while (n && n !== document.body) {
        if (n.classList && n.classList.contains("pdf-thumb") && n !== touchDrag.thumb) { tgt = n; break; }
        if (n.classList && (n.classList.contains("pdf-thumbs") || n.classList.contains("pdf-card"))) { tgt = n; break; }
        n = n.parentNode;
      }
      if (tgt) tgt.classList.add("over");
      touchDrag.target = tgt;
      var box = el && el.closest ? el.closest(".pdf-thumbs") : null;
      if (box) {
        var br = box.getBoundingClientRect();
        if (e.clientX < br.left + 46) box.scrollLeft -= 12;
        else if (e.clientX > br.right - 46) box.scrollLeft += 12;
      }
    }

    function endTouchDrag() {
      if (!touchDrag) return;
      var d = touchDrag, el = d.target;
      touchDrag = null;
      touchEndAt = Date.now();
      if (d.ghost.parentNode) d.ghost.parentNode.removeChild(d.ghost);
      d.thumb.classList.remove("touch-drag");
      clearTouchMarks();
      if (!el) return;
      if (el.classList.contains("pdf-thumb")) {
        var t = thumbRefFromEl(el);
        if (!t) return;
        if (t.item === d.item) {
          var from = t.item.pages.indexOf(d.ref);
          if (from < 0 || from === t.index) return;
          t.item.pages.splice(from, 1);
          t.item.pages.splice(t.index, 0, d.ref);
          repaintThumbs(t.item);
          updateRowInfo(t.item);
        } else {
          movePageTo(d.ref, t.item, t.index, d.item);
        }
      } else if (el.classList.contains("pdf-thumbs")) {
        var owner = findItem(+el.getAttribute("data-owner"));
        if (owner && owner !== d.item) movePageTo(d.ref, owner, -1, d.item);
      } else if (el.classList.contains("pdf-card")) {
        var o2 = findItem(+el.getAttribute("data-id"));
        if (o2 && o2 !== d.item) movePageTo(d.ref, o2, -1, d.item);
      }
    }

    function cancelTouchDrag() {
      if (!touchDrag) return;
      var d = touchDrag;
      touchDrag = null;
      if (d.ghost.parentNode) d.ghost.parentNode.removeChild(d.ghost);
      d.thumb.classList.remove("touch-drag");
      clearTouchMarks();
    }

    function bindTouchHold(thumb, it, ref) {
      var timer = null, sx = 0, sy = 0;
      function stop() { if (timer) { clearTimeout(timer); timer = null; } }
      thumb.addEventListener("pointerdown", function (e) {
        if (e.pointerType === "mouse") return;
        stop();
        sx = e.clientX; sy = e.clientY;
        timer = setTimeout(function () {
          timer = null;
          beginTouchDrag(thumb, it, ref, sx, sy, e.pointerId);
        }, 220);
      });
      thumb.addEventListener("pointermove", function (e) {
        if (!timer) return;
        if (Math.abs(e.clientX - sx) > 8 || Math.abs(e.clientY - sy) > 8) stop();
      });
      ["pointerup", "pointercancel", "pointerout"].forEach(function (ev) { thumb.addEventListener(ev, stop); });
    }

    document.addEventListener("pointermove", function (e) { if (touchDrag) moveTouchDrag(e); }, { passive: true });
    document.addEventListener("touchmove", function (e) { if (touchDrag) e.preventDefault(); }, { passive: false });
    document.addEventListener("pointerup", function () { if (touchDrag) endTouchDrag(); });
    document.addEventListener("pointercancel", function () { if (touchDrag) cancelTouchDrag(); });

    function movePageTo(ref, toItem, atIndex, fromItem) {
      var owner = fromItem || findItemByPage(ref);
      if (!owner || owner === toItem) return;
      var i = owner.pages.indexOf(ref);
      if (i < 0) return;
      owner.pages.splice(i, 1);
      if (atIndex == null || atIndex < 0) toItem.pages.push(ref);
      else toItem.pages.splice(atIndex, 0, ref);
      if (pv && pv.item === toItem) updatePvMeta();
      repaintThumbs(toItem);
      if (owner.pages.length === 0) removeItem(owner); else repaintThumbs(owner);
      updateRowInfo(owner);
      updateRowInfo(toItem);
      msg(m, "已把 1 页移到「" + toItem.name + "」", "ok");
    }

    function findItemByPage(ref) {
      for (var i = 0; i < items.length; i++) {
        if (items[i].pages.indexOf(ref) >= 0) return items[i];
      }
      return null;
    }

    function repaintThumbs(it) {
      if (!it.thumbsEl) return;
      it.thumbsEl.innerHTML = "";
      var box = it.thumbsEl;
      if (!box.parentNode) return;
      var n = 0;
      function next() {
        if (!box.parentNode) return;
        if (n >= it.pages.length) return;
        var slot = n++;
        var ref = it.pages[slot];
        (ref.file || it).doc.getPage(ref.src + 1).then(function (page) {
          var base = page.getViewport({ scale: 1 });
          var vp = page.getViewport({ scale: 168 / base.width });
          var thumb = document.createElement("button");
          thumb.type = "button";
          thumb.className = "pdf-thumb";
          thumb.draggable = !coarse();
          thumb.title = "第 " + (ref.src + 1) + " 页　·　点一下看大图";
          thumb.setAttribute("data-page", ref.id);
          var cv = document.createElement("canvas");
          cv.width = Math.max(1, Math.floor(vp.width));
          cv.height = Math.max(1, Math.floor(vp.height));
          var tag = document.createElement("i");
          tag.textContent = ref.src + 1;
          thumb.appendChild(cv); thumb.appendChild(tag);
          if (!ref.on) thumb.classList.add("off");
          thumb.addEventListener("click", function () {
            if (touchDrag || Date.now() - touchEndAt < 320) return;
            openPv(it, slot);
          });
          bindThumbDrag(thumb, it, ref);
          bindPageDrop(thumb, it, ref);
          box.appendChild(thumb);
          page.render({ canvasContext: cv.getContext("2d"), viewport: vp }).promise
            .then(function () { page.cleanup(); next(); })
            .catch(function () { next(); });
        }).catch(function () { next(); });
      }
      next();
    }

    function clearDropMarks() {
      var els = listEl.querySelectorAll(".over,.dragging");
      for (var i = 0; i < els.length; i++) els[i].classList.remove("over", "dragging");
    }

    /* ---------- 侧边大窗预览 ---------- */
    /* 手机浏览器地址栏会吃掉视口高度，按可见区域给面板定高，底部那排按钮才不会被挤出屏幕 */
    function fitPvHeight() {
      if (!pvEl) return;
      var vv = window.visualViewport;
      var h = (vv && vv.height) ? vv.height : window.innerHeight;
      var top = (vv && vv.offsetTop) ? vv.offsetTop : 0;
      pvEl.style.height = Math.round(h) + "px";
      pvEl.style.top = Math.round(top) + "px";
    }

    function openPv(it, index) {
      if (!pvEl) return;
      pv = { item: it, index: index, task: null };
      fitPvHeight();
      pvEl.classList.add("on");
      pvEl.setAttribute("aria-hidden", "false");
      document.body.classList.add("pv-open");
      refreshPvMove();
      drawPv();
    }

    function closePv() {
      if (pv && pv.task) { try { pv.task.cancel(); } catch (e) {} }
      pv = null;
      if (pvEl) { pvEl.classList.remove("on"); pvEl.setAttribute("aria-hidden", "true"); pvEl.style.height = ""; pvEl.style.top = ""; }
      document.body.classList.remove("pv-open");
    }

    function stepPv(d) {
      if (!pv) return;
      var n = pv.item.pages.length;
      if (!n) return;
      var next = pv.index + d;
      if (next < 0 || next >= n) return;
      pv.index = next;
      drawPv();
    }

    function updatePvMeta() {
      if (!pv) return;
      var it = pv.item, ref = it.pages[pv.index];
      if (!ref) { closePv(); return; }
      var on = ref.on === true;
      var from = ref.file || it;
      pvTitle.textContent = from === it ? it.name : (from.name + "（这一页在「" + it.name + "」里）");
      pvTitle.title = pvTitle.textContent;
      pvMeta.textContent = "第 " + (pv.index + 1) + " / " + it.pages.length + " 页" + (on ? "" : "　·　已撕掉");
      setTearLabel(on);
      pvPrev.disabled = pv.index <= 0;
      pvNext.disabled = pv.index >= it.pages.length - 1;
      if (pvBack) pvBack.disabled = pv.index <= 0;
      if (pvFwd) pvFwd.disabled = pv.index >= it.pages.length - 1;
    }

    function refreshPvMove() {
      if (!pvMove) return;
      pvMove.innerHTML = '<option value="">移到其他文件…</option>';
      if (!pv) return;
      var any = false;
      items.forEach(function (it) {
        if (it === pv.item) return;
        any = true;
        var o = document.createElement("option");
        o.value = String(it.id);
        o.textContent = it.name;
        pvMove.appendChild(o);
      });
      pvMove.style.display = any ? "" : "none";
      pvMove.value = "";
    }

    function drawPv() {
      if (!pv || !pvCanvas) return;
      updatePvMeta();
      refreshPvMoveIfNeeded();
      var it = pv.item, ref = it.pages[pv.index];
      if (!ref) return;
      if (pv.task) { try { pv.task.cancel(); } catch (e) {} pv.task = null; }
      pvBody.classList.add("loading");
      (ref.file || it).doc.getPage(ref.src + 1).then(function (page) {
        if (!pv || pv.item !== it) { page.cleanup(); return; }
        var avail = pvBody.clientWidth - 2;
        var availH = Math.max(320, window.innerHeight * 0.72);
        var base = page.getViewport({ scale: 1 });
        var scale = Math.min(avail / base.width, availH / base.height);
        var vp = page.getViewport({ scale: scale });
        var dpr = Math.min(2, window.devicePixelRatio || 1);
        pvCanvas.width = Math.floor(vp.width * dpr);
        pvCanvas.height = Math.floor(vp.height * dpr);
        pvCanvas.style.width = "auto";
        pvCanvas.style.height = "auto";
        pvCanvas.style.border = "1px solid #d8dde8";
        pvCanvas.style.borderRadius = "6px";
        pvCanvas.style.background = "#fff";
        var ctx = pvCanvas.getContext("2d");
        var task = page.render({ canvasContext: ctx, viewport: vp, transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : null });
        pv.task = task;
        task.promise.then(function () {
          pvBody.classList.remove("loading");
          if (ref.on) pvCanvas.classList.remove("off"); else pvCanvas.classList.add("off");
          page.cleanup();
        }).catch(function () { pvBody.classList.remove("loading"); page.cleanup(); });
      }).catch(function () { pvBody.classList.remove("loading"); });
    }

    function refreshPvMoveIfNeeded() {
      // 只在文件数量变化后刷新下拉，避免每次翻页都重建
      var count = items.length;
      if (refreshPvMoveIfNeeded._n !== count) {
        refreshPvMoveIfNeeded._n = count;
        refreshPvMove();
      }
    }

    function syncPageVisual(ref, it) {
      var card = listEl.querySelector('.pdf-card[data-id="' + it.id + '"]');
      if (card) {
        var th = card.querySelector('.pdf-thumb[data-page="' + ref.id + '"]');
        if (th) th.classList.toggle("off", !ref.on);
      }
      if (pvCanvas) pvCanvas.classList.toggle("off", !ref.on);
      setTearLabel(ref.on);
      updateRowInfo(it);
    }

    function setTearLabel(on) {
      if (!pvTear) return;
      pvTear.textContent = on ? "撕掉这一页" : "恢复这一页";
      pvTear.classList.toggle("restore", !on);
      pvTear.classList.toggle("primary", on);
    }

    /* 同一文件里把这一页往前/往后挪一位 */
    function movePvPage(d) {
      if (!pv) return;
      var it = pv.item, i = pv.index, j = i + d;
      if (i < 0 || j < 0 || j >= it.pages.length) return;
      var tmp = it.pages[i]; it.pages[i] = it.pages[j]; it.pages[j] = tmp;
      pv.index = j;
      repaintThumbs(it);
      updateRowInfo(it);
      drawPv();
    }

    function togglePvKeep() {
      if (!pv) return;
      var ref = pv.item.pages[pv.index];
      if (!ref) return;
      ref.on = !ref.on;
      syncPageVisual(ref, pv.item);
      updatePvMeta();
    }

    /* ---------- 装订 ---------- */
    function merge() {
      if (merging) return;
      if (!items.length) { msg(m, "先加几个 PDF 进来", "bad"); return; }
      if (!lib) { msg(m, "❌ 装订组件没加载出来，刷新页面再试", "bad"); return; }
      // 按文件顺序收集保留下来的页；页面可能被拖到别的文件里，所以要按它自己的源文件取
      var order = [];
      items.forEach(function (it) {
        it.pages.forEach(function (ref) { if (ref.on) order.push(ref); });
      });
      if (!order.length) { msg(m, "每一页都被撕掉了，没有可以装订的内容", "bad"); return; }

      var groups = [], byId = {};
      order.forEach(function (ref) {
        var file = ref.file || items[0];
        var g = byId[file.id];
        if (!g) { g = byId[file.id] = { file: file, srcs: [], pages: null, at: 0 }; groups.push(g); }
        g.srcs.push(ref.src);
      });

      merging = true;
      mergeBtn.disabled = true;
      msg(m, "正在装订……", "hint");
      var merged = null;
      var chain = lib.PDFDocument.create().then(function (doc) { merged = doc; });
      var done = 0;
      groups.forEach(function (g) {
        chain = chain.then(function () {
          return lib.PDFDocument.load(g.file.bytes.slice(0)).then(function (src) {
            return merged.copyPages(src, g.srcs).then(function (pages) {
              g.pages = pages;
              done++;
              msg(m, "正在读第 " + done + "/" + groups.length + " 个文件", "hint");
            });
          });
        });
      });
      chain = chain.then(function () {
        order.forEach(function (ref) {
          var g = byId[(ref.file || items[0]).id];
          if (!g || !g.pages) return;
          var pg = g.pages[g.at++];
          if (pg) merged.addPage(pg);
        });
      });
      chain.then(function () { return merged.save(); }).then(function (bytes) {
        var name = (nameInput && nameInput.value || "顺手工具箱-合并.pdf").trim() || "顺手工具箱-合并.pdf";
        if (!/\.pdf$/i.test(name)) name += ".pdf";
        var blob = new Blob([bytes], { type: "application/pdf" });
        var url = URL.createObjectURL(blob);
        dl.href = url; dl.download = name; dl.style.display = "inline-block";
        outEl.style.display = "block";
        outEl.textContent = [
          "装订完成：" + name,
          "来源：" + groups.length + " 个文件",
          "页数：" + merged.getPageCount() + " 页",
          "大小：" + human(blob.size)
        ].join("\n");
        msg(m, "✅ 装订好了，浏览器一般会自动下载；没反应就点旁边的「下载结果」", "ok");
        merging = false; mergeBtn.disabled = false;
        try {
          var a = document.createElement("a");
          a.href = url; a.download = name;
          document.body.appendChild(a); a.click(); document.body.removeChild(a);
        } catch (e) {}
      }).catch(function (e) {
        var s = String((e && e.message) || e || "");
        if (/encrypt/i.test(s)) msg(m, "❌ 有 PDF 加了密码或权限限制，pdf-lib 打不开。先用阅读器另存一份无密码版本", "bad");
        else msg(m, "❌ 装订失败：" + s, "bad");
        merging = false; mergeBtn.disabled = false;
      });
    }

    /* ---------- 事件绑定 ---------- */
    if (drop) {
      drop.addEventListener("click", function () { if (fileInput) fileInput.click(); });
      drop.addEventListener("keydown", function (e) {
        if (e.key === "Enter" || e.key === " " || e.key === "Spacebar") {
          e.preventDefault();
          if (fileInput) fileInput.click();
        }
      });
      ["dragenter", "dragover"].forEach(function (ev) {
        drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add("hover"); });
      });
      drop.addEventListener("dragleave", function () { drop.classList.remove("hover"); });
      drop.addEventListener("drop", function (e) {
        e.preventDefault();
        drop.classList.remove("hover");
        addFiles(e.dataTransfer && e.dataTransfer.files);
      });
    }
    if (fileInput) {
      fileInput.addEventListener("change", function () {
        addFiles(this.files);
        this.value = "";
      });
    }
    if (mergeBtn) mergeBtn.addEventListener("click", merge);
    if (clearBtn) clearBtn.addEventListener("click", function () {
      closePv();
      items.forEach(function (it) { try { it.doc.destroy(); } catch (e) {} });
      items = [];
      if (dl) { dl.style.display = "none"; dl.removeAttribute("href"); }
      if (outEl) outEl.style.display = "none";
      render(); updateSummary();
      msg(m, "清空了，全部在浏览器的内存里，关掉页面就没了", "hint");
    });

    if (pvClose) pvClose.addEventListener("click", closePv);
    if (pvScrim) pvScrim.addEventListener("click", closePv);
    if (pvPrev) pvPrev.addEventListener("click", function () { stepPv(-1); });
    if (pvNext) pvNext.addEventListener("click", function () { stepPv(1); });
    if (pvTear) pvTear.addEventListener("click", function () { togglePvKeep(); });
    if (pvBack) pvBack.addEventListener("click", function () { movePvPage(-1); });
    if (pvFwd) pvFwd.addEventListener("click", function () { movePvPage(1); });
    if (pvMove) pvMove.addEventListener("change", function () {
      if (!pv || !pvMove.value) return;
      var target = findItem(+pvMove.value);
      var ref = pv.item.pages[pv.index];
      if (!target || !ref) { pvMove.value = ""; return; }
      var owner = pv.item, idx = pv.index;
      movePageTo(ref, target, -1, owner);
      pv = { item: target, index: Math.max(0, target.pages.length - 1), task: null };
      refreshPvMove();
      drawPv();
      pvMove.value = "";
      if (idx >= 0 && owner.pages.length === 0) closePv();
    });

    document.addEventListener("keydown", function (e) {
      if (!pv) return;
      if (e.key === "Escape") { e.preventDefault(); closePv(); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); stepPv(-1); }
      else if (e.key === "ArrowRight") { e.preventDefault(); stepPv(1); }
      else if (e.key === " " || e.key === "Spacebar") { e.preventDefault(); togglePvKeep(); }
    });

    var rt = null;
    window.addEventListener("resize", function () {
      if (!pv) return;
      clearTimeout(rt);
      rt = setTimeout(function () { fitPvHeight(); drawPv(); }, 160);
    });
    if (window.visualViewport) {
      window.visualViewport.addEventListener("resize", function () { if (pv) { fitPvHeight(); drawPv(); } });
    }

    render();
    updateSummary();
  };

  /* ---------------- 引导 ---------------- */
  document.addEventListener("DOMContentLoaded", function () {
    var slug = document.body.getAttribute("data-tool");
    if (slug && TOOLS[slug]) { try { TOOLS[slug](); } catch (e) { console.error(e); } }
    var y = document.getElementById("year");
    if (y) y.textContent = new Date().getFullYear();
    (function () {
      var fab = document.getElementById("docfab");
      var drawer = document.getElementById("docdrawer");
      if (!fab || !drawer) return;
      var closeBtn = drawer.querySelector(".docdrawer-close");
      var body = drawer.querySelector(".docdrawer-body");
      var lastFocus = null;
      function open() {
        lastFocus = document.activeElement;
        drawer.hidden = false;
        fab.setAttribute("aria-expanded", "true");
        document.body.classList.add("doc-open");
        if (body) body.scrollTop = 0;
        if (closeBtn) closeBtn.focus();
      }
      function close() {
        drawer.hidden = true;
        fab.setAttribute("aria-expanded", "false");
        document.body.classList.remove("doc-open");
        if (lastFocus && lastFocus.focus) lastFocus.focus();
      }
      on(fab, "click", open);
      Array.prototype.forEach.call(drawer.querySelectorAll("[data-docclose]"), function (b) { on(b, "click", close); });
      document.addEventListener("keydown", function (e) {
        if (e.key === "Escape" && !drawer.hidden) { e.preventDefault(); close(); }
      });
      // 抽屉内锚点跳转时，把正文滚到顶部再定位
      Array.prototype.forEach.call(drawer.querySelectorAll("a[href^='#']"), function (a) {
        on(a, "click", function (e) {
          var id = a.getAttribute("href").slice(1);
          var t = drawer.querySelector("#" + id);
          if (!t) return;
          e.preventDefault();
          t.scrollIntoView({ block: "start" });
        });
      });
    })();
    copyBtn(document.getElementById("ts-nowcopy"), function () {
      var el = document.getElementById("ts-now");
      return el ? el.textContent.split(" / ")[0] : "";
    });
  });
})();
