/* =========================================================
   КАТКА — 3D-полигон в hero (Three.js, desktop only)
   Слово «КАТКА» пинится, вокруг летают объекты.
   Модели — CC0 (3dmodelscc0 «Guns & Explosives» + Poly Haven,
   полигон 3dvalley.com). Прокрутка скраб-скраб: полёт привязан
   к прогрессу пина.
   ========================================================= */
(function () {
  "use strict";

  var THREE = window.THREE;
  var stage = document.querySelector(".hero__stage");
  var canvas = document.getElementById("gl");
  if (!THREE || !stage || !canvas) return;

  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var isDesktop = window.matchMedia("(min-width: 901px) and (pointer: fine)").matches;

  // ?p=0.42 — фиксируем прогресс для отладки/скриншотов
  var qs = new URLSearchParams(window.location.search);
  var forcedP = qs.has("p") ? parseFloat(qs.get("p")) : null;

  if (reduce || !isDesktop || !THREE.GLTFLoader) {
    canvas.style.display = "none";
    document.documentElement.classList.add("no-gl");
    return;
  }

  /* ---------- Рендерер / сцена / камера ---------- */
  var renderer = new THREE.WebGLRenderer({
    canvas: canvas, antialias: true, alpha: true, powerPreference: "high-performance"
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.94;
  if ("outputEncoding" in renderer && THREE.sRGBEncoding) renderer.outputEncoding = THREE.sRGBEncoding;
  else if ("outputColorSpace" in renderer && THREE.SRGBColorSpace) renderer.outputColorSpace = THREE.SRGBColorSpace;

  var scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x0c0c0d, 0.045);

  var camera = new THREE.PerspectiveCamera(38, 1, 0.1, 160);
  camera.position.set(0, 0, 10.2);

  scene.environment = makeEnv();

  /* ---------- Свет ---------- */
  scene.add(new THREE.HemisphereLight(0xbfc6d2, 0x1a1c20, 0.55));
  var key = new THREE.DirectionalLight(0xffe2cf, 1.5); key.position.set(6, 8, 7); scene.add(key);
  var rim = new THREE.DirectionalLight(0xe4653a, 2.2); rim.position.set(-8, 2, -5); scene.add(rim);
  var fill = new THREE.DirectionalLight(0x7d8ba0, 0.6); fill.position.set(-5, -4, 6); scene.add(fill);

  var world = new THREE.Group();
  scene.add(world);

  /* ---------- Окружение для отражений металла ---------- */
  function makeEnv() {
    var c = document.createElement("canvas"); c.width = 128; c.height = 64;
    var ctx = c.getContext("2d");
    var g = ctx.createLinearGradient(0, 0, 0, 64);
    g.addColorStop(0.0, "#2c3038");
    g.addColorStop(0.45, "#121316");
    g.addColorStop(1.0, "#08080a");
    ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 64);
    var rg = ctx.createRadialGradient(98, 14, 2, 98, 14, 48);
    rg.addColorStop(0, "#ff8a58"); rg.addColorStop(1, "rgba(228,101,58,0)");
    ctx.fillStyle = rg; ctx.fillRect(0, 0, 128, 64);
    var rg2 = ctx.createRadialGradient(22, 46, 2, 22, 46, 42);
    rg2.addColorStop(0, "#93a1b6"); rg2.addColorStop(1, "rgba(125,136,153,0)");
    ctx.fillStyle = rg2; ctx.fillRect(0, 0, 128, 64);
    var tex = new THREE.CanvasTexture(c);
    tex.mapping = THREE.EquirectangularReflectionMapping;
    var pmrem = new THREE.PMREMGenerator(renderer);
    var rt = pmrem.fromEquirectangular(tex);
    pmrem.dispose(); tex.dispose();
    return rt.texture;
  }

  /* =========================================================
     Загрузка моделей
     ========================================================= */
  var loader = new THREE.GLTFLoader();

  function tuneMaterials(obj) {
    obj.traverse(function (o) {
      if (!o.isMesh) return;
      var mats = Array.isArray(o.material) ? o.material : [o.material];
      for (var i = 0; i < mats.length; i++) {
        var m = mats[i];
        if (!m) continue;
        if ("envMapIntensity" in m) m.envMapIntensity = 1.05;
        m.side = THREE.FrontSide;
        if (m.map && "colorSpace" in m.map && THREE.SRGBColorSpace) m.map.colorSpace = THREE.SRGBColorSpace;
        else if (m.map && "encoding" in m.map && THREE.sRGBEncoding) m.map.encoding = THREE.sRGBEncoding;
        // лёгкая десатурация — под графитовую палитру клуба
        if (m.color) {
          var hsl = {}; m.color.getHSL(hsl);
          m.color.setHSL(hsl.h, hsl.s * 0.78, hsl.l * 0.9);
        }
      }
    });
  }

  // Упаковываем модель: центрируем по bbox и масштабируем до targetLen
  function prepare(src, targetLen) {
    var box = new THREE.Box3().setFromObject(src);
    var size = box.getSize(new THREE.Vector3());
    var center = box.getCenter(new THREE.Vector3());
    var maxDim = Math.max(size.x, size.y, size.z) || 1;

    var inner = new THREE.Group();
    inner.add(src);
    src.position.set(-center.x, -center.y, -center.z);
    inner.scale.setScalar(targetLen / maxDim);

    // размеры после нормировки (для дочерних оверлеев)
    var nbox = new THREE.Box3().setFromObject(inner);
    var nsize = nbox.getSize(new THREE.Vector3());

    tuneMaterials(src);
    return { group: inner, size: nsize };
  }

  /* ---------- Конфиг объектов и их полётов ---------- */
  // win: [t0,t1] — окно активности в прогрессе скролла
  var MODELS = [
    { name: "ak47", url: "models/ak47.glb", len: 2.75, rot: { x: 0.05, y: Math.PI / 2, z: 0.1 },
      win: [0.05, 0.46], from: { x: -7.4, y: 0.0, z: 0.7 }, via: { x: -1.4, y: 1.2, z: 1.5 }, to: { x: 7.4, y: -0.6, z: -0.7 },
      spinT: { x: 0.25, y: 0.55, z: 0.22 }, spinP: { x: 2.4, y: 3.2, z: 1.5 }, bob: 0.12, bobSpd: 1.1, phase: 0.0 },

    { name: "sniper", url: "models/sniper.glb", len: 3.2, rot: { x: 0.03, y: Math.PI / 2, z: 0.05 },
      win: [0.27, 0.68], from: { x: 7.6, y: 1.5, z: -3.6 }, via: { x: 1.0, y: 1.0, z: -4.6 }, to: { x: -7.6, y: 0.4, z: -3.6 },
      spinT: { x: 0.1, y: -0.2, z: 0.09 }, spinP: { x: 0.8, y: -1.5, z: 1.0 }, bob: 0.14, bobSpd: 0.8, phase: 1.2 },

    { name: "c4", url: "models/c4.glb", len: 1.12, rot: { x: 0.0, y: -0.6, z: 0.12 },
      win: [0.15, 0.62], from: { x: 1.9, y: -4.2, z: 0.3 }, via: { x: 2.6, y: 0.2, z: 1.0 }, to: { x: 4.9, y: 1.5, z: -1.4 },
      spinT: { x: 0.12, y: 0.5, z: 0.1 }, spinP: { x: 0.5, y: 1.7, z: 0.6 }, bob: 0.1, bobSpd: 1.0, phase: 2.0, isC4: true },

    { name: "frag", url: "models/frag.glb", len: 1.0, rot: { x: 0, y: 0, z: 0 },
      win: [0.25, 0.74], from: { x: -5.9, y: -2.6, z: 1.1 }, via: { x: -3.5, y: 0.3, z: 1.9 }, to: { x: -2.5, y: 3.6, z: 0.2 },
      spinT: { x: 0.3, y: 1.1, z: 0.2 }, spinP: { x: 2.0, y: 3.4, z: 1.6 }, bob: 0.16, bobSpd: 1.3, phase: 0.6 },

    { name: "knife", url: "models/m9_knife.glb", len: 1.7, rot: { x: 0, y: 0, z: 0.2 },
      win: [0.40, 0.86], from: { x: 5.8, y: -2.9, z: 1.5 }, via: { x: 0.8, y: -0.3, z: 2.3 }, to: { x: -4.0, y: 3.3, z: 1.0 },
      spinT: { x: 0.6, y: 2.2, z: 0.9 }, spinP: { x: 4.0, y: 5.5, z: 2.0 }, bob: 0.14, bobSpd: 1.5, phase: 3.1 },

    { name: "smoke", url: "models/smoke.glb", len: 1.35, rot: { x: 0, y: 0, z: 0 },
      win: [0.53, 0.97], from: { x: -4.4, y: -3.9, z: 0.9 }, via: { x: -1.3, y: -0.3, z: 1.5 }, to: { x: 2.0, y: 3.6, z: 0.0 },
      spinT: { x: 0.2, y: 0.9, z: 0.15 }, spinP: { x: 1.4, y: 2.6, z: 1.2 }, bob: 0.15, bobSpd: 1.2, phase: 4.0 }
  ];

  var objs = [];

  MODELS.forEach(function (cfg) {
    var holder = new THREE.Group();
    holder.visible = false;
    world.add(holder);
    var rec = { cfg: cfg, holder: holder, ready: false, size: null, disp: null, led: null };
    objs.push(rec);

    loader.load(cfg.url, function (gltf) {
      var prep = prepare(gltf.scene, cfg.len);
      holder.add(prep.group);
      rec.size = prep.size;
      rec.ready = true;

      if (cfg.isC4) buildC4Overlay(rec, holder, prep.size);
    }, undefined, function (e) {
      if (window.console) console.warn("model failed:", cfg.name, e);
    });
  });

  /* ---------- C4: табло с отсчётом + мигающий светодиод ---------- */
  var cdCtx = null, cdTex = null, lastSec = -1;
  function buildC4Overlay(rec, host, size) {
    var c = document.createElement("canvas"); c.width = 256; c.height = 96;
    cdCtx = c.getContext("2d");
    cdTex = new THREE.CanvasTexture(c);
    drawCd("00:35");
    var disp = new THREE.Mesh(new THREE.PlaneGeometry(size.x * 0.78, size.z * 0.5),
      new THREE.MeshBasicMaterial({ map: cdTex, transparent: true, depthWrite: false }));
    disp.rotation.x = -Math.PI / 2;
    disp.position.set(0, size.y / 2 + 0.004, -size.z * 0.05);
    host.add(disp);
    rec.disp = disp;

    var led = new THREE.Mesh(new THREE.SphereGeometry(size.y * 0.05, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0x1a0805, emissive: 0xe4653a, emissiveIntensity: 2.2, roughness: 0.4 }));
    led.position.set(size.x * 0.3, size.y / 2 + 0.012, size.z * 0.32);
    host.add(led);
    rec.led = led;

    var pl = new THREE.PointLight(0xe4653a, 2.0, 6, 2);
    pl.position.set(0, size.y * 0.9, 0.2);
    host.add(pl);
    rec.plight = pl;
  }
  function drawCd(txt) {
    if (!cdCtx) return;
    cdCtx.clearRect(0, 0, 256, 96);
    cdCtx.fillStyle = "#0a0b0c"; cdCtx.fillRect(0, 0, 256, 96);
    cdCtx.fillStyle = "#8b8780";
    cdCtx.font = "15px 'JetBrains Mono', monospace"; cdCtx.textAlign = "center";
    cdCtx.fillText("C4  ·  ARMED", 128, 20);
    cdCtx.fillStyle = "#f0744a";
    cdCtx.font = "bold 52px 'JetBrains Mono', monospace"; cdCtx.textBaseline = "middle";
    cdCtx.fillText(txt, 128, 60);
    if (cdTex) cdTex.needsUpdate = true;
  }

  /* ---------- Патрон + трассер (процедурный) ---------- */
  function makeBullet() {
    var g = new THREE.Group();
    var brass = new THREE.MeshStandardMaterial({ color: 0x9a7830, metalness: 0.98, roughness: 0.24 });
    var copper = new THREE.MeshStandardMaterial({ color: 0x8f5228, metalness: 0.92, roughness: 0.32 });
    var body = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 1.5, 20), brass);
    body.rotation.z = -Math.PI / 2; body.position.x = -0.35; g.add(body);
    var rim = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.14, 20), brass);
    rim.rotation.z = -Math.PI / 2; rim.position.x = -1.05; g.add(rim);
    var neck = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.4, 0.3, 20), brass);
    neck.rotation.z = -Math.PI / 2; neck.position.x = 0.5; g.add(neck);
    var pts = [new THREE.Vector2(0, 0), new THREE.Vector2(0.28, 0), new THREE.Vector2(0.28, 0.16),
      new THREE.Vector2(0.25, 0.4), new THREE.Vector2(0.16, 0.6), new THREE.Vector2(0, 0.72)];
    var nose = new THREE.Mesh(new THREE.LatheGeometry(pts, 20), copper);
    nose.rotation.z = -Math.PI / 2; nose.position.x = 0.65; g.add(nose);
    var trac = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.16, 2.0, 10, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xffb066, transparent: true, opacity: 0.38, blending: THREE.AdditiveBlending, depthWrite: false }));
    trac.rotation.z = Math.PI / 2; trac.position.x = -1.5; g.add(trac);
    var glow = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10),
      new THREE.MeshBasicMaterial({ color: 0xffd9a8, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }));
    glow.position.x = 1.1; g.add(glow);
    return g;
  }
  var bullets = [makeBullet(), makeBullet()];
  bullets.forEach(function (b) { b.scale.setScalar(0.5); world.add(b); });

  /* ---------- Пылинки в воздухе ---------- */
  function makeDust() {
    var n = 240, pos = new Float32Array(n * 3);
    for (var i = 0; i < n; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 34;
      pos[i * 3 + 1] = (Math.random() - 0.5) * 18;
      pos[i * 3 + 2] = -8 + Math.random() * 12;
    }
    var geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    return new THREE.Points(geo, new THREE.PointsMaterial({
      color: 0xede9e1, size: 0.03, transparent: true, opacity: 0.4,
      depthWrite: false, blending: THREE.AdditiveBlending
    }));
  }
  var dust = makeDust(); world.add(dust);

  /* ---------- Прогресс прокрутки ---------- */
  var target = 0, prog = 0;
  function readScroll() {
    if (forcedP !== null) return;
    var rect = stage.getBoundingClientRect();
    var total = Math.max(1, stage.offsetHeight - window.innerHeight);
    target = Math.min(1, Math.max(0, -rect.top / total));
  }

  /* ---------- Параллакс от курсора ---------- */
  var mx = 0, my = 0, px = 0, py = 0;
  window.addEventListener("pointermove", function (e) {
    mx = e.clientX / window.innerWidth - 0.5;
    my = e.clientY / window.innerHeight - 0.5;
  }, { passive: true });

  /* ---------- Хелперы ---------- */
  function seg(p, a, b) { return Math.min(1, Math.max(0, (p - a) / (b - a))); }
  function lerp(a, b, k) { return a + (b - a) * k; }
  function clamp01(v) { return Math.min(1, Math.max(0, v)); }
  function smooth(a, b, k) { var t = clamp01((k - a) / (b - a)); return t * t * (3 - 2 * t); }
  function qbez(a, c, b, k) {
    var m = 1 - k;
    return {
      x: m * m * a.x + 2 * m * k * c.x + k * k * b.x,
      y: m * m * a.y + 2 * m * k * c.y + k * k * b.y,
      z: m * m * a.z + 2 * m * k * c.z + k * k * b.z
    };
  }

  /* ---------- Слово: разъезжается на скролле ---------- */
  var letters = document.querySelectorAll(".hero__word .w");
  function updateWord(p) {
    var spread = Math.sin(Math.PI * clamp01((p - 0.04) / 0.9));
    var n = letters.length;
    for (var i = 0; i < n; i++) {
      var c = i - (n - 1) / 2;
      letters[i].style.transform =
        "translate3d(" + (c * 30 * spread).toFixed(2) + "px," + (Math.abs(c) * 5 * spread).toFixed(2) + "px,0)" +
        " rotate(" + (c * 3.4 * spread).toFixed(2) + "deg)";
    }
  }

  /* ---------- Обновление кадра ---------- */
  function update(t, p, mxo, myo) {
    world.rotation.y = lerp(-0.10, 0.13, p);
    camera.position.z = lerp(10.4, 8.9, smooth(0, 1, p));
    camera.position.x = mxo * 1.1;
    camera.position.y = -myo * 0.8;
    camera.lookAt(mxo * 0.55, -myo * 0.35, 0);

    for (var i = 0; i < objs.length; i++) {
      var o = objs[i], cfg = o.cfg;
      if (!o.ready) continue;
      var k = seg(p, cfg.win[0], cfg.win[1]);
      var on = k > 0 && k < 1;
      o.holder.visible = on;
      if (!on) continue;

      var pos = qbez(cfg.from, cfg.via, cfg.to, k);
      var bobY = Math.sin(t * cfg.bobSpd + cfg.phase) * cfg.bob;
      var sway = Math.cos(t * cfg.bobSpd * 0.7 + cfg.phase) * cfg.bob * 0.6;
      o.holder.position.set(pos.x + sway, pos.y + bobY, pos.z);

      var f = smooth(0, 0.07, k) * smooth(0, 0.07, 1 - k);
      o.holder.scale.setScalar(0.86 + 0.14 * f);

      o.holder.rotation.set(
        cfg.rot.x + t * cfg.spinT.x + k * cfg.spinP.x,
        cfg.rot.y + t * cfg.spinT.y + k * cfg.spinP.y,
        cfg.rot.z + t * cfg.spinT.z + k * cfg.spinP.z
      );

      if (cfg.isC4) {
        var sec = Math.max(0, Math.round(35 - p * 34));
        if (sec !== lastSec) { lastSec = sec; drawCd("00:" + (sec < 10 ? "0" + sec : sec)); }
        var blink = 0.5 + 0.5 * Math.sin(t * 6);
        if (o.led) o.led.material.emissiveIntensity = 0.6 + blink * 2.2;
        if (o.plight) o.plight.intensity = 1.2 + blink * 1.6;
      }
    }

    // Патроны: быстрые пролёты, живут во времени
    var b1 = (t * 0.34) % 1;
    bullets[0].position.set(lerp(-10, 10, b1), 2.35 + Math.sin(b1 * Math.PI) * 0.5, 0.4);
    bullets[0].rotation.set(t * 5.5, 0, lerp(-0.22, 0.16, b1));
    var b2 = (t * 0.27 + 0.55) % 1;
    bullets[1].position.set(lerp(10, -10, b2), -2.0 - Math.sin(b2 * Math.PI) * 0.45, 0.25);
    bullets[1].rotation.set(t * 6.0, Math.PI, lerp(0.22, -0.16, b2));

    dust.rotation.y = t * 0.02;
    dust.position.y = Math.sin(t * 0.3) * 0.25;

    updateWord(p);

    var fade = Math.min(1, p / 0.06) * Math.min(1, (1 - p) / 0.08);
    canvas.style.opacity = fade.toFixed(3);
  }

  /* ---------- Размер и видимость ---------- */
  function resize() {
    var w = canvas.clientWidth || window.innerWidth;
    var h = canvas.clientHeight || window.innerHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  window.addEventListener("resize", resize);
  if (window.ResizeObserver) new ResizeObserver(resize).observe(canvas);

  var visible = true;
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(function (en) { visible = en[0].isIntersecting; }, { threshold: 0 }).observe(stage);
  }

  /* ---------- Цикл ---------- */
  var clock = new THREE.Clock();
  function frame() {
    requestAnimationFrame(frame);
    if (!visible) return;
    var t = clock.getElapsedTime();
    prog += (target - prog) * 0.09;
    if (forcedP !== null) prog = forcedP;
    px += (mx - px) * 0.05;
    py += (my - py) * 0.05;
    update(t, prog, px, py);
    renderer.render(scene, camera);
  }

  readScroll();
  if (forcedP !== null) { target = forcedP; prog = forcedP; }
  window.addEventListener("scroll", readScroll, { passive: true });
  resize();
  requestAnimationFrame(frame);
})();
