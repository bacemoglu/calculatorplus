/* The calculator of the app: same keys, same order of operations, same number format. */
function Calculator(locale, words) {
  "use strict";
  var MINUS = "\u2212";
  var FUNCTIONS = {
    sin: "sin(", cos: "cos(", tan: "tan(", asin: "sin\u207B\u00B9(", acos: "cos\u207B\u00B9(", atan: "tan\u207B\u00B9(",
    ln: "ln(", log: "log(", log2: "log\u2082(", sqrt: "\u221A(", cbrt: "\u221B(", exp: "e^(", pow10: "10^("
  };
  var CONSTANTS = { "\u03C0": Math.PI, e: Math.E };
  var tokens = [], result = null, finished = [], error = "", history = [];
  var self = { second: false, radians: false };

  // Tokens: n number, c constant, b operator, p postfix, f function, ( and )
  function T(t, v) { return { t: t, v: v }; }
  function last() { return tokens[tokens.length - 1]; }
  function ends(k) { return !!k && (k.t === "n" || k.t === "c" || k.t === ")" || k.t === "p"); }
  function starts(k) { return !!k && (k.t === "n" || k.t === "c" || k.t === "(" || k.t === "f"); }
  function opens(k) { return k.t === "(" || k.t === "f"; }
  function isOp(k, v) { return !!k && k.t === "b" && (v === undefined || k.v === v); }

  // Numbers

  var parts = new Intl.NumberFormat(locale).formatToParts(1234567.8);
  function separator(type, fallback) { for (var i = 0; i < parts.length; i++) if (parts[i].type === type) return parts[i].value; return fallback; }
  var POINT = separator("decimal", "."), GROUP = separator("group", ",");

  function group(digits) { return digits.replace(/\B(?=(\d{3})+$)/g, GROUP); }

  /** Like %.15g: how a result is kept, and used again. */
  function machine(value) {
    if (value === 0) return "0";
    var s = value.toExponential(14).split("e"), e = +s[1];
    if (e < -4 || e >= 15) {
      return (s[0].indexOf(".") < 0 ? s[0] : s[0].replace(/\.?0+$/, "")) + "e" + (e < 0 ? "-" : "+") + (Math.abs(e) < 10 ? "0" : "") + Math.abs(e);
    }
    var t = value.toFixed(14 - e);
    return t.indexOf(".") < 0 ? t : t.replace(/\.?0+$/, "");
  }
  function plain(digits) {
    var s = digits.split(".");
    return group(s[0]) + (s[1] ? POINT + s[1] : "");
  }
  function format(value) {
    if (value === 0) return "0";
    var sign = value < 0 ? MINUS : "", size = Math.abs(value);
    if (size >= 1e15 || size < 1e-9) {
      var s = size.toExponential(9).split("e"), e = +s[1];
      return sign + s[0].replace(/\.?0+$/, "").replace(".", POINT) + "e" + (e < 0 ? MINUS + -e : e);
    }
    var t = size.toExponential(14).split("e"), digits = t[0].replace(".", ""), at = +t[1] + 1;
    var whole = at > 0 ? digits.slice(0, at) : "0", rest = at > 0 ? digits.slice(at) : new Array(1 - at).join("0") + digits;
    return sign + plain(whole + "." + rest.replace(/0+$/, ""));
  }
  function typed(raw) {
    if (raw.indexOf("e") >= 0) return format(+raw);
    var sign = raw[0] === "-" ? MINUS : "", s = raw.replace("-", "").split(".");
    return sign + group(s[0]) + (s.length > 1 ? POINT + s[1] : "");
  }

  // Reading an expression

  function unary(i, list) { return i === 0 || list[i - 1].t === "b" || opens(list[i - 1]); }
  function text(list) {
    return list.map(function (k, i) {
      if (k.t === "n") return typed(k.v);
      if (k.t === "b") return k.v === "^" ? "^" : (k.v === MINUS || k.v === "+") && unary(i, list) ? k.v : " " + k.v + " ";
      if (k.t === "f") return FUNCTIONS[k.v];
      return k.t === "(" || k.t === ")" ? k.t : k.v;
    }).join("").trim();
  }
  function trimmed(list) {
    var n = list.length;
    while (n && (list[n - 1].t === "b" || opens(list[n - 1]))) n--;
    return list.slice(0, n);
  }
  function depth(list) { return list.reduce(function (n, k) { return n + (opens(k) ? 1 : k.t === ")" ? -1 : 0); }, 0); }
  function closed(list) {
    var out = list.slice();
    for (var n = depth(list); n > 0; n--) out.push(T(")"));
    return out;
  }

  // Calculating

  function snap(x) { return Math.abs(x) < 1e-14 ? 0 : x; }
  function gamma(x) {
    // Lanczos
    var g = 607 / 128, c = [0.99999999999999709182, 57.156235665862923517, -59.597960355475491248, 14.136097974741747174, -0.49191381609762019978, 0.33994649984811888699e-4, 0.46523628927048575665e-4, -0.98374475304879564677e-4, 0.15808870322491248884e-3, -0.21026444172410488319e-3, 0.21743961811521264320e-3, -0.16431810653676389022e-3, 0.84418223983852743293e-4, -0.26190838401581408670e-4, 0.36899182659531622704e-5];
    if (x < 0.5) return Math.PI / (Math.sin(Math.PI * x) * gamma(1 - x));
    x -= 1;
    var a = c[0];
    for (var i = 1; i < 15; i++) a += c[i] / (x + i);
    var t = x + g + 0.5, p = Math.pow(t, (x + 0.5) / 2);
    return Math.sqrt(2 * Math.PI) * p * Math.exp(-t) * p * a;
  }
  function factorial(x) {
    if (x < 0) throw "domain";
    if (x === Math.round(x)) {
      if (x > 170) throw "overflow";
      var r = 1;
      for (var i = 2; i <= x; i++) r *= i;
      return r;
    }
    var v = gamma(x + 1);
    if (!isFinite(v)) throw "overflow";
    return v;
  }
  function apply(name, x) {
    var unit = self.radians ? 1 : Math.PI / 180;
    switch (name) {
      case "sin": return snap(Math.sin(x * unit));
      case "cos": return snap(Math.cos(x * unit));
      case "tan": if (!self.radians && Math.abs(x % 180) === 90) throw "domain"; return snap(Math.tan(x * unit));
      case "asin": case "acos": if (!(x >= -1 && x <= 1)) throw "domain"; return Math[name](x) / unit;
      case "atan": return Math.atan(x) / unit;
      case "ln": case "log": case "log2": if (!(x > 0)) throw "domain"; return name === "ln" ? Math.log(x) : name === "log" ? Math.log10(x) : Math.log2(x);
      case "sqrt": if (!(x >= 0)) throw "domain"; return Math.sqrt(x);
      case "cbrt": var y = Math.cbrt(x); return y ? y - (y * y * y - x) / (3 * y * y) : 0;
      case "exp": return Math.exp(x);
      default: return Math.pow(10, x);
    }
  }
  /** a + 10% means a plus 10 percent of a, as on a pocket calculator. */
  function evaluate(input) {
    var list = closed(input), i = 0;
    function sum() {
      var v = term().v;
      while (isOp(list[i], "+") || isOp(list[i], MINUS)) {
        var plus = list[i++].v === "+", t = term(), r = t.percent ? v * t.v : t.v;
        v = plus ? v + r : v - r;
      }
      return v;
    }
    function term() {
      var first = signed(), v = first.v, n = 1;
      for (;;) {
        if (isOp(list[i], "\u00D7") || isOp(list[i], "\u00F7")) {
          var divide = list[i++].v === "\u00F7", r = signed().v;
          if (divide && r === 0) throw "zero";
          v = divide ? v / r : v * r;
        } else if (starts(list[i])) v *= signed().v;
        else break;
        n++;
      }
      return { v: v, percent: n === 1 && first.percent };
    }
    function signed() {
      if (isOp(list[i], MINUS) || isOp(list[i], "+")) {
        var minus = list[i++].v === MINUS, r = signed();
        return { v: minus ? -r.v : r.v, percent: r.percent };
      }
      var base = postfix();
      if (isOp(list[i], "^")) { i++; return { v: Math.pow(base.v, signed().v), percent: false }; }
      return base;
    }
    function postfix() {
      var v = primary(), percent = false;
      while (list[i] && list[i].t === "p") {
        var op = list[i++].v;
        percent = op === "%";
        if (op === "%") v /= 100;
        else if (op === "!") v = factorial(v);
        else if (op === "\u00B2") v *= v;
        else if (op === "\u00B3") v = v * v * v;
        else { if (v === 0) throw "zero"; v = 1 / v; }
      }
      return { v: v, percent: percent };
    }
    function primary() {
      var k = list[i++];
      if (!k) throw "syntax";
      if (k.t === "n") return +k.v;
      if (k.t === "c") return CONSTANTS[k.v];
      if (!opens(k)) throw "syntax";
      var v = sum();
      if (!list[i] || list[i++].t !== ")") throw "syntax";
      return k.t === "f" ? apply(k.v, v) : v;
    }
    if (!list.length) throw "syntax";
    var value = sum();
    if (i !== list.length) throw "syntax";
    if (isNaN(value)) throw "domain";
    if (!isFinite(value)) throw "overflow";
    return value === 0 ? 0 : +value.toPrecision(15);
  }
  function attempt(list) { try { return evaluate(list); } catch (e) { return null; } }

  // Typing

  function begin(operand) {
    if (error) { error = ""; if (operand) tokens = []; }
    if (result !== null) { result = null; if (operand) tokens = []; }
  }
  function operand(k) { if (ends(last())) tokens.push(T("b", "\u00D7")); tokens.push(k); }
  function digit(d) {
    begin(true);
    var k = last();
    if (!k || k.t !== "n") return operand(T("n", d));
    if (k.v.indexOf("e") >= 0 || k.v.replace(/\D/g, "").length >= 15) return;
    tokens[tokens.length - 1] = T("n", k.v === "0" ? d : k.v === "-0" ? "-" + d : k.v + d);
  }
  function point() {
    begin(true);
    var k = last();
    if (!k || k.t !== "n") return operand(T("n", "0."));
    if (!/[.e]/.test(k.v)) tokens[tokens.length - 1] = T("n", k.v + ".");
  }
  function operator(op) {
    begin(false);
    var k = last();
    if (op === MINUS && k && k.t === "b" && k.v !== "+" && k.v !== MINUS) { tokens.push(T("b", MINUS)); return; }
    while (isOp(last())) tokens.pop();
    k = last();
    if (!k) tokens = op === MINUS ? [T("b", MINUS)] : [T("n", "0"), T("b", op)];
    else if (ends(k) || op === MINUS) tokens.push(T("b", op));
  }
  function postfix(op) { begin(false); if (ends(last())) tokens.push(T("p", op)); }
  function fn(name) {
    if (result !== null && !error) { result = null; tokens = [T("f", name)].concat(tokens, T(")")); return; }
    begin(true);
    operand(T("f", name));
  }
  function number(value) {
    begin(true);
    if (last() && last().t === "n") tokens.pop();
    operand(T("n", machine(value)));
  }
  function sign() {
    begin(false);
    var n = tokens.length - 1, k = last();
    if (!k || isOp(k) && !(k.v === MINUS && unary(n, tokens)) || opens(k)) tokens.push(T("b", MINUS));
    else if (isOp(k)) tokens.pop();
    else if (k.t === "n") {
      if (n > 0 && isOp(tokens[n - 1], MINUS) && unary(n - 1, tokens)) tokens.splice(n - 1, 1);
      else tokens[n] = T("n", k.v[0] === "-" ? k.v.slice(1) : "-" + k.v);
    } else tokens = [T("b", MINUS), T("(")].concat(tokens, T(")"));
  }
  function clear() { tokens = []; result = null; finished = []; error = ""; }
  function back() {
    if (error) { error = ""; return; }
    if (result !== null) return clear();
    var k = last();
    if (!k) return;
    if (k.t === "n" && k.v.length > 1 && k.v.slice(0, -1) !== "-") tokens[tokens.length - 1] = T("n", k.v.slice(0, -1));
    else tokens.pop();
  }
  function equals() {
    if (error || result !== null) return false;
    var list = closed(trimmed(tokens));
    if (!list.length || list.length === 1 && list[0].t === "n") return false;
    try {
      result = evaluate(list);
      finished = list;
      tokens = [T("n", machine(result))];
      history.unshift({ text: text(list) + " = " + format(result), value: result });
      history.length = Math.min(history.length, 20);
      return true;
    } catch (e) { error = e; return false; }
  }

  self.press = function (key) {
    var second = self.second;
    switch (key) {
      case ".": point(); break;
      case "ac": clear(); break;
      case "del": back(); break;
      case "sign": sign(); break;
      case "+": case "\u00D7": case "\u00F7": case MINUS: case "^": operator(key); break;
      case "=": return equals();
      case "2nd": self.second = !second; break;
      case "(": begin(true); operand(T("(")); break;
      case ")": begin(false); if (depth(tokens) > 0 && ends(last())) tokens.push(T(")")); break;
      case "deg": self.radians = !self.radians; break;
      case "rand": number(Math.round(Math.random() * 1e9) / 1e9); break;
      case "%": case "!": case "\u00B2": case "\u00B3": case "\u207B\u00B9": postfix(key); break;
      case "exp": fn(second ? "pow10" : "exp"); break;
      case "ln": fn(second ? "log2" : "ln"); break;
      case "sin": case "cos": case "tan": fn(second ? "a" + key : key); break;
      case "log": case "sqrt": case "cbrt": fn(key); break;
      case "\u03C0": case "e": begin(true); operand(T("c", key)); break;
      default: digit(key);
    }
    return false;
  };
  self.use = function (value) { number(value); };
  self.history = history;
  /** The operator that waits for its second number. */
  self.pending = function () { return !error && result === null && isOp(last()) ? last().v : ""; };
  /** Small line, large line, small line, as in the app. */
  self.display = function () {
    if (error) return { above: text(tokens), main: words[error], below: "", error: true };
    if (result !== null) return { above: text(finished) + " =", main: format(result), below: "", result: true };
    if (!tokens.length) return { above: "", main: "0", below: "" };
    var list = trimmed(tokens), worth = list.some(function (k, i) { return k.t === "p" || k.t === "f" || k.t === "c" || k.t === "b" && !unary(i, list); });
    var value = worth ? attempt(list) : null;
    return { above: "", main: text(tokens), below: value === null ? "" : "= " + format(value) };
  };
  return self;
}

(function () {
  "use strict";
  var root = document.documentElement, $ = function (s, e) { return (e || document).querySelector(s); }, all = function (s) { return Array.from(document.querySelectorAll(s)); };
  var still = matchMedia("(prefers-reduced-motion: reduce)");

  // Theme: the page wears the one that is picked. It travels in the address of the links; nothing is stored.
  // The two light themes give way to the closest dark ones on the watch, as in the app.
  var ON_WATCH = { paper: "graphite", sorbet: "rose" };
  function theme() { return root.dataset.look || "sunset"; }
  function wear(id) {
    root.dataset.look = id;
    var icon = function (name) { return (root.dataset.base || "") + "img/icon-" + name + ".webp"; };
    all("img[data-icon]").forEach(function (e) { e.src = icon(id); });
    all("image[data-icon]").forEach(function (e) { e.setAttribute("href", icon(id)); });
    all(".watches").forEach(function (e) { e.dataset.look = ON_WATCH[id] || id; });
    all("a[data-keep]").forEach(function (a) { a.hash = id === "sunset" ? "" : id; });
    var tick = $(".icons input[value=" + id + "]");
    if (tick) tick.checked = true;
    if (mesh) mesh.wear();
  }
  all(".icons input").forEach(function (input) {
    input.addEventListener("change", function () {
      var id = input.value;
      if (!document.startViewTransition || still.matches) return wear(id);
      // The new colours flood the page from the icon.
      var r = input.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
      var far = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
      document.startViewTransition(function () { wear(id); }).ready.then(function () {
        root.animate({ clipPath: ["circle(0 at " + x + "px " + y + "px)", "circle(" + far + "px at " + x + "px " + y + "px)"] },
          { duration: 620, easing: "cubic-bezier(.4,0,.15,1)", pseudoElement: "::view-transition-new(root)" });
      }).catch(function () {});
    });
  });

  // The slowly moving colours behind the calculator: nine colours whose points drift, as in the app
  var mesh = (function () {
    var canvas = $(".mesh"), ctx = canvas && canvas.getContext && canvas.getContext("2d");
    if (!ctx) return null;
    var N = 72, picture = ctx.createImageData(N, N), colors = [], shown = true, timer = 0, start = performance.now() - 9000;
    canvas.width = canvas.height = N;
    function hex(c) { c = c.trim().replace("#", ""); if (c.length === 3) c = c.replace(/./g, "$&$&"); return [0, 2, 4].map(function (i) { return parseInt(c.substr(i, 2), 16); }); }
    function read() {
      var s = getComputedStyle(root);
      colors = [];
      for (var i = 1; i < 10; i++) colors.push(hex(s.getPropertyValue("--w" + i)));
    }
    function through(a, m, b, t) { // a curve through the three points of a line of the mesh
      return a * (1 - t) * (1 - 2 * t) + 4 * m * t * (1 - t) + b * t * (2 * t - 1);
    }
    function clear(c) { return c < 0 ? 0 : c > 255 ? 255 : c; }
    function draw(time) {
      var drift = function (speed, phase, size) { return .5 + Math.sin(time * speed + phase) * size; };
      var top = drift(.23, 0, .16), left = drift(.19, 1.3, .16), cx = drift(.27, 2.1, .18), cy = drift(.21, .7, .18), right = drift(.25, 3.4, .16), bottom = drift(.17, 4.2, .16);
      var d = picture.data, o = 0;
      for (var j = 0; j < N; j++) for (var i = 0; i < N; i++) {
        // Where the point lies in the resting mesh, then a curve through its nine colours
        var x = i / (N - 1), y = j / (N - 1), xm = through(top, cx, bottom, y), ym = through(left, cy, right, x);
        var u = x + (.5 - xm) / (xm * (1 - xm)) * x * (1 - x), v = y + (.5 - ym) / (ym * (1 - ym)) * y * (1 - y);
        var a = (1 - u) * (1 - 2 * u), b = 4 * u * (1 - u), c = u * (2 * u - 1);
        for (var k = 0; k < 3; k++) d[o++] = clear(through(
          a * colors[0][k] + b * colors[1][k] + c * colors[2][k], a * colors[3][k] + b * colors[4][k] + c * colors[5][k],
          a * colors[6][k] + b * colors[7][k] + c * colors[8][k], v)) + .5;
        d[o++] = 255;
      }
      ctx.putImageData(picture, 0, 0);
    }
    function frame() { draw(still.matches ? 0 : (performance.now() - start) / 1000); }
    function run() {
      clearInterval(timer); timer = 0;
      if (shown && !document.hidden && !still.matches) timer = setInterval(frame, 50);
    }
    read(); frame(); run();
    if (window.IntersectionObserver) new IntersectionObserver(function (e) { shown = e[e.length - 1].isIntersecting; run(); }).observe(canvas);
    document.addEventListener("visibilitychange", run);
    if (still.addEventListener) still.addEventListener("change", function () { frame(); run(); });
    return { wear: function () { read(); frame(); } };
  })();

  if (theme() !== "sunset") wear(theme());
  addEventListener("hashchange", function () { var id = location.hash.slice(1); if (/^[a-z]+$/.test(id) && getComputedStyle(root).getPropertyValue("--m1")) wear(id); });

  // Language menu
  var menu = $(".lang");
  document.addEventListener("click", function (e) { if (menu && menu.open && !menu.contains(e.target)) menu.open = false; });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && menu && menu.open) { menu.open = false; $("summary", menu).focus(); } });

  // "This page is also available in …"
  var offers = $("#offers");
  if (offers) {
    var list = JSON.parse(offers.textContent), mine = root.lang, wanted = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || ""];
    for (var i = 0; i < wanted.length; i++) {
      var code = String(wanted[i]).toLowerCase().split("-")[0].replace("iw", "he");
      if (code === mine) break;
      if (!list[code]) continue;
      var p = document.createElement("p"), a = document.createElement("a");
      p.className = "offer"; p.lang = code; p.dir = code === "he" ? "rtl" : "ltr";
      a.href = list[code][2]; a.hreflang = code; a.dataset.keep = ""; a.textContent = list[code][1];
      if (theme() !== "sunset") a.hash = theme();
      p.append(list[code][0] + " ", a);
      document.body.prepend(p);
      root.classList.add("offers");
      break;
    }
  }

  // The calculator
  var screen = $(".screen");
  if (!screen) return;
  var words = JSON.parse($("#words").textContent), calc = Calculator(words.locale, words);
  var above = $(".above", screen), big = $(".big", screen), below = $(".below", screen), tape = $(".tape", screen), spoken = $("#spoken"), stage = $(".stage"), fx = $(".fx");
  var keys = {};
  all(".key[data-key]").forEach(function (k) { keys[k.dataset.key] = k; });

  function fit(box, least) {
    var s = box.firstChild;
    s.style.fontSize = "";
    var room = box.clientWidth * (box === big ? .955 : 1), wide = s.offsetWidth; // the large line grows a little when the result appears
    if (wide > room) s.style.fontSize = Math.max(least, Math.floor(room / wide * 1000) / 1000) + "em";
  }
  function put(box, text, least) { box.firstChild.textContent = text; fit(box, least); }
  function fitAll() { fit(big, .2); fit(above, .6); fit(below, .6); }
  var SECOND = { exp: ["e\u02E3", "10\u02E3"], ln: ["ln", "log\u2082"], sin: ["sin", "sin\u207B\u00B9"], cos: ["cos", "cos\u207B\u00B9"], tan: ["tan", "tan\u207B\u00B9"] };
  function show(popped) {
    var d = calc.display();
    put(above, d.above, .6); put(big, d.main, .2); put(below, d.below, .6);
    ["+", "\u2212", "\u00D7", "\u00F7", "^"].forEach(function (k) { keys[k].classList.toggle("wait", calc.pending() === k); });
    keys["2nd"].setAttribute("aria-pressed", calc.second);
    keys.deg.textContent = calc.radians ? "Rad" : "Deg";
    for (var k in SECOND) keys[k].textContent = SECOND[k][calc.second ? 1 : 0];
    tape.replaceChildren.apply(tape, calc.history.slice(d.result ? 1 : 0, d.result ? 3 : 2).reverse().map(function (h) {
      var b = document.createElement("button");
      b.type = "button"; b.textContent = h.text;
      b.addEventListener("click", function () { calc.use(h.value); show(); });
      return b;
    }));
    if (popped || d.error) spoken.textContent = d.error ? d.main : d.above + " " + d.main;
    if (popped && big.animate && !still.matches) { big.classList.remove("pop"); void big.offsetWidth; big.classList.add("pop"); }
  }
  function press(key) { show(calc.press(key)); }

  // While nobody touches it, the calculator types a first calculation: the result follows.
  var typing = 0, untouched = true;
  function light(key, ms) { var k = keys[key]; k.classList.add("down"); setTimeout(function () { k.classList.remove("down"); }, ms); }
  function hands() { if (!untouched) return; untouched = false; clearTimeout(typing); all(".key.down").forEach(function (k) { k.classList.remove("down"); }); if (demo) { calc.press("ac"); } demo = false; }
  var demo = true, example = words.example.split(" ");
  function type() {
    if (!example.length) { demo = false; return; }
    var key = example.shift();
    light(key, 190); press(key);
    typing = setTimeout(type, 370);
  }
  if (still.matches) { example.forEach(function (k) { calc.press(k); }); demo = false; }
  else typing = setTimeout(type, 900);
  show();

  all(".key[data-key]").forEach(function (k) {
    var hold = 0, held = false, key = k.dataset.key;
    k.addEventListener("click", function () { if (held) { held = false; return; } hands(); press(key); });
    if (key !== "del") return;
    // As in the app: holding this key clears everything.
    k.addEventListener("pointerdown", function () { held = false; clearTimeout(hold); hold = setTimeout(function () { held = true; hands(); press("ac"); }, 500); });
    ["pointerup", "pointerleave", "pointercancel"].forEach(function (t) { k.addEventListener(t, function () { clearTimeout(hold); }); });
    k.addEventListener("contextmenu", function (e) { e.preventDefault(); });
  });
  if (fx) fx.addEventListener("click", function () { fx.setAttribute("aria-pressed", stage.classList.toggle("science")); fitAll(); });

  // Safari on iPhone only shows a pressed key when somebody listens for touches.
  stage.addEventListener("touchstart", function () {}, { passive: true });

  // A swipe on the display deletes the last digit.
  var from = null;
  screen.addEventListener("pointerdown", function (e) { from = e.target.closest("button") ? null : [e.clientX, e.clientY]; });
  addEventListener("pointerup", function (e) {
    if (from && Math.abs(e.clientX - from[0]) > 40 && Math.abs(e.clientY - from[1]) < 60) { hands(); press("del"); }
    from = null;
  });
  addEventListener("pointercancel", function () { from = null; });

  var TYPED = { "*": "\u00D7", x: "\u00D7", "/": "\u00F7", ":": "\u00F7", "-": "\u2212", ",": ".", Enter: "=", "=": "=", Backspace: "del", Delete: "del", Escape: "ac" };
  document.addEventListener("keydown", function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
    var at = document.activeElement, on = at && at !== document.body;
    if (on && !at.closest(".pad,.screen")) return;
    if (e.key === "Enter" && on) return; // presses the key that has the focus
    var key = TYPED[e.key] || (/^[0-9.+()%^!]$/.test(e.key) ? e.key : "");
    if (!key || key === "ac" && !calc.display().above && calc.display().main === "0") return;
    e.preventDefault(); hands(); light(key, 130); press(key);
  });
  addEventListener("resize", fitAll);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitAll);
})();
