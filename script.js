/* КАТКА — интерактив: reveal, sticky-хедер, меню, курсор-превью афиши */
(function () {
  "use strict";

  /* ---- Интро при первом заходе за сессию ---- */
  var intro = document.getElementById("intro");
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var seen = false;
  try { seen = window.sessionStorage.getItem("katka-intro") === "1"; } catch (e) {}
  if (!seen && !reduce) document.documentElement.classList.add("first-visit");

  function enterClub() {
    document.body.classList.remove("intro-lock");
    document.body.classList.add("loaded");
    // Глитч на первом заходе — запускаем после того, как интро ушло
    if (document.documentElement.classList.contains("first-visit")) {
      var delay = (intro && !reduce && !seen) ? 620 : 120;
      window.setTimeout(function () {
        document.documentElement.classList.add("glitch-play");
      }, delay);
    }
    try { window.sessionStorage.setItem("katka-intro", "1"); } catch (e) {}
  }

  if (!intro || reduce || seen) {
    if (intro && intro.parentNode) intro.parentNode.removeChild(intro);
    enterClub();
  } else {
    document.body.classList.add("intro-lock");
    var num = intro.querySelector(".intro__num");
    var fill = intro.querySelector(".intro__bar i");
    var word = intro.querySelector(".intro__word");
    var DUR = 1150, t0 = null, done = false;
    var chars = "АБВГДЕЖЗИКЛМНОПРСТУФХЦЧШЭЮЯ0123456789#%*+";
    var targetWord = (word && (word.getAttribute("data-text") || word.textContent.trim())) || "КАТКА";
    var scrambleStart = null;
    var scrambleDur = 900;

    var finish = function () {
      if (done) return;
      done = true;
      intro.classList.add("gone");
      enterClub();
      window.setTimeout(function () {
        if (intro.parentNode) intro.parentNode.removeChild(intro);
      }, 1000);
    };

    var step = function (t) {
      if (t0 === null) t0 = t;
      var p = Math.min(1, (t - t0) / DUR);
      var e = 1 - Math.pow(1 - p, 3); // easeOutCubic

      // decode/scramble слова "КАТКА" (вариант 4)
      if (word) {
        if (!scrambleStart) scrambleStart = t;
        var sp = Math.min(1, (t - scrambleStart) / scrambleDur);
        var out = "";
        for (var i = 0; i < targetWord.length; i++) {
          var reveal = sp * targetWord.length - i;
          if (reveal > 0.8) out += targetWord.charAt(i);
          else out += chars.charAt(Math.floor(Math.random() * chars.length));
        }
        word.textContent = (sp >= 1) ? targetWord : out;
        if (sp >= 1 && !word.classList.contains("is-hit")) word.classList.add("is-hit");
      }

      if (num) num.textContent = ("00" + Math.round(e * 100)).slice(-3);
      if (fill) fill.style.width = (e * 100) + "%";
      if (p < 1) window.requestAnimationFrame(step); else { if (word) word.textContent = targetWord; finish(); }
    };

    window.requestAnimationFrame(step);
    window.setTimeout(finish, DUR + 1400); // страховка
  }

  /* Sticky-хедер */
  var bar = document.querySelector(".topbar");
  var onScroll = function () {
    if (!bar) return;
    bar.classList.toggle("is-stuck", window.scrollY > 24);
  };
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  /* Reveal по скроллу */
  var io = new IntersectionObserver(
    function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) {
          e.target.classList.add("in");
          io.unobserve(e.target);
        }
      });
    },
    { threshold: 0.12, rootMargin: "0px 0px -6% 0px" }
  );
  document.querySelectorAll(".reveal").forEach(function (el, i) {
    el.style.transitionDelay = Math.min(i % 6, 5) * 45 + "ms";
    io.observe(el);
  });

  /* Мобильное меню «Разделы» */
  var menu = document.getElementById("menu");
  var openBtn = document.getElementById("menuOpen");
  var closeBtn = document.getElementById("menuClose");

  function setMenu(on) {
    if (!menu) return;
    menu.classList.toggle("on", on);
    menu.setAttribute("aria-hidden", on ? "false" : "true");
    document.body.classList.toggle("menu-open", on);
    if (openBtn) openBtn.setAttribute("aria-expanded", on ? "true" : "false");
  }

  if (openBtn) openBtn.addEventListener("click", function () { setMenu(true); });
  if (closeBtn) closeBtn.addEventListener("click", function () { setMenu(false); });
  if (menu) {
    menu.querySelectorAll("a").forEach(function (a) {
      a.addEventListener("click", function () { setMenu(false); });
    });
  }
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") setMenu(false);
  });

  /* Превью-картинка афиши, следящая за курсором (только точные указатели) */
  var preview = document.getElementById("preview");
  var fine = window.matchMedia("(pointer: fine)").matches;
  if (preview && fine) {
    var pImg = preview.querySelector("img");
    var rows = document.querySelectorAll(".event[data-preview]");
    var raf = null, mx = 0, my = 0;
    var place = function () {
      preview.style.left = mx + "px";
      preview.style.top = my + "px";
      raf = null;
    };
    rows.forEach(function (row) {
      row.addEventListener("mouseenter", function () {
        pImg.src = row.getAttribute("data-preview");
        preview.classList.add("on");
      });
      row.addEventListener("mouseleave", function () { preview.classList.remove("on"); });
    });
    window.addEventListener("mousemove", function (e) {
      mx = e.clientX + 24;
      my = e.clientY;
      if (!raf) raf = requestAnimationFrame(place);
    });
  }

  /* Год в футере */
  var y = document.querySelector("[data-year]");
  if (y) y.textContent = new Date().getFullYear();

  /* Статус работы: клуб открыт ежедневно 10:00–02:00 */
  var live = document.getElementById("live");
  if (live) {
    var now = new Date();
    var mins = now.getHours() * 60 + now.getMinutes();
    var isOpen = mins >= 600 || mins < 120; // 10:00 – 02:00
    live.classList.toggle("is-closed", !isOpen);
    var txt = live.querySelector("[data-live]");
    if (txt) txt.textContent = isOpen ? "Открыто до 02:00" : "Откроемся в 10:00";
  }
})();
