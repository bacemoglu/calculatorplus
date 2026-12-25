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
    all(".watches,.wrist").forEach(function (e) { e.dataset.look = ON_WATCH[id] || id; });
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

  // The slowly moving colours of the first screen: nine colours whose points drift, as in the app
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

  // The first screen: while it is in view, the iPhone shows a few calculations and rests on the last one.
  // Every step is recorded: key, small line, large line, small line, the two calculations before, waiting operator.
  var film = $("#film"), hand = $(".hand");
  if (!film || !hand || !window.IntersectionObserver) return;
  var steps = JSON.parse(film.textContent), next = 0, timer = 0, keys = {}, tape = all(".hand .tape");
  var above = $(".above", hand), main = $(".main", hand), below = $(".below", hand);
  all(".hand [data-k]").forEach(function (k) { keys[k.dataset.k] = k; });
  function put(line, text) { // a long line gets smaller, as on the display of the app
    line.textContent = text;
    line.style.fontSize = "";
    var wide = line.getComputedTextLength(), room = 350;
    if (wide > room) line.style.fontSize = line.getAttribute("font-size") * room / wide + "px";
  }
  function show(step) {
    put(above, step[1]); put(main, step[2]); put(below, step[3]);
    tape[0].textContent = step[4]; tape[1].textContent = step[5];
    for (var k in keys) keys[k].classList.toggle("wait", k === step[6]);
  }
  function play() {
    if (document.hidden || still.matches) { timer = setTimeout(play, 1000); return; }
    var step = steps[next++], key = keys[step[0]], result = step[0] === "=";
    key.classList.add("hit");
    setTimeout(function () { key.classList.remove("hit"); }, 170);
    show(step);
    main.classList.remove("pop");
    if (result) { main.getBoundingClientRect(); main.classList.add("pop"); }
    if (next < steps.length) timer = setTimeout(play, result ? 2800 : step[0] === "ac" ? 560 : 360);
    else next = timer = 0; // plays again when the visitor comes back to it
  }
  new IntersectionObserver(function (e) {
    clearTimeout(timer);
    if (e[e.length - 1].isIntersecting) timer = setTimeout(play, 2200);
  }, { threshold: .5 }).observe(hand);
})();
