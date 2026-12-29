(function () {
  "use strict";
  var SITE = window.SITE;
  var storeOK = true;
  try { localStorage.setItem("__t", "1"); localStorage.removeItem("__t"); } catch (e) { storeOK = false; }

  function load(key, fallback) {
    if (!storeOK) return fallback;
    try { var v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch (e) { return fallback; }
  }
  function save(key, val) {
    if (!storeOK) return;
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) {}
  }

  var FAV_KEY = "fx_fav_" + SITE.key;
  var PROG_KEY = "fx_prog_" + SITE.key;
  var favorites = new Set(load(FAV_KEY, []));
  var progress = load(PROG_KEY, {});
  var state = { series: "all", query: "", favOnly: false };

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  /* ---------- Toast ---------- */
  var toastTimer;
  function toast(msg) {
    var el = $("#toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove("show"); }, 1800);
  }

  /* ---------- Reveal on scroll ---------- */
  function initReveal() {
    var els = $$(".reveal");
    if (!("IntersectionObserver" in window)) { els.forEach(function (e) { e.classList.add("in"); }); return; }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); }
      });
    }, { threshold: 0.1, rootMargin: "0px 0px -40px 0px" });
    els.forEach(function (e) { io.observe(e); });
  }

  /* ---------- Header & back to top ---------- */
  function initChrome() {
    var bar = $("#topbar"), top = $("#toTop");
    function onScroll() {
      var y = window.scrollY || document.documentElement.scrollTop;
      if (bar) bar.classList.toggle("scrolled", y > 20);
      if (top) top.classList.toggle("show", y > 520);
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    if (top) top.addEventListener("click", function () { window.scrollTo({ top: 0, behavior: "smooth" }); });

    var menuBtn = $("#menuBtn"), nav = $("#mainNav");
    if (menuBtn && nav) {
      menuBtn.addEventListener("click", function () { nav.classList.toggle("open"); });
      nav.addEventListener("click", function (e) { if (e.target.tagName === "A") nav.classList.remove("open"); });
    }
  }

  function seriesMeta(key) {
    for (var i = 0; i < SITE.series.length; i++) if (SITE.series[i].key === key) return SITE.series[i];
    return { name: key, seal: "食" };
  }

  /* ---------- Filters & grid ---------- */
  function initFilters() {
    var pills = $("#seriesPills");
    if (pills) {
      var html = '<button class="pill active" data-series="all">全部<span class="pill-count">' + SITE.recipes.length + '</span></button>';
      SITE.series.forEach(function (s) {
        var n = SITE.recipes.filter(function (r) { return r.series === s.key; }).length;
        html += '<button class="pill" data-series="' + s.key + '">' + esc(s.name) + '<span class="pill-count">' + n + '</span></button>';
      });
      pills.innerHTML = html;
      pills.addEventListener("click", function (e) {
        var btn = e.target.closest(".pill");
        if (!btn) return;
        state.series = btn.getAttribute("data-series");
        $$(".pill", pills).forEach(function (p) { p.classList.toggle("active", p === btn); });
        renderGrid();
      });
    }
    var search = $("#searchInput");
    if (search) {
      search.addEventListener("input", function () { state.query = search.value.trim().toLowerCase(); renderGrid(); });
    }
    var favToggle = $("#favOnlyBtn");
    var navFav = $("#navFav");
    function toggleFavOnly() {
      state.favOnly = !state.favOnly;
      if (favToggle) favToggle.classList.toggle("active", state.favOnly);
      if (navFav) navFav.classList.toggle("active", state.favOnly);
      renderGrid();
      var target = $("#recipes");
      if (state.favOnly && target) target.scrollIntoView({ behavior: "smooth" });
    }
    if (favToggle) favToggle.addEventListener("click", toggleFavOnly);
    if (navFav) navFav.addEventListener("click", function (e) {
      e.preventDefault();
      if (!state.favOnly) toggleFavOnly(); else { $("#recipes").scrollIntoView({ behavior: "smooth" }); }
    });
  }

  function filtered() {
    return SITE.recipes.filter(function (r) {
      if (state.series !== "all" && r.series !== state.series) return false;
      if (state.favOnly && !favorites.has(r.id)) return false;
      if (state.query) {
        var hay = (r.name + " " + r.tagline + " " + r.method + " " + (r.ingredients || []).map(function (i) { return i.n; }).join(" ")).toLowerCase();
        if (hay.indexOf(state.query) === -1) return false;
      }
      return true;
    });
  }

  function cardHTML(r) {
    var fav = favorites.has(r.id);
    var sm = seriesMeta(r.series);
    return '' +
      '<article class="card reveal" data-id="' + r.id + '" tabindex="0" role="button" aria-label="查看' + esc(r.name) + '做法">' +
        '<div class="card-media">' +
          '<img src="' + r.img + '" alt="' + esc(r.name) + '" loading="lazy" width="520" height="390">' +
          '<span class="card-num">' + esc(r.num) + '</span>' +
          '<span class="card-series"><i>' + esc(sm.seal) + '</i>' + esc(sm.name) + '</span>' +
          '<button class="heart' + (fav ? " on" : "") + '" data-fav="' + r.id + '" aria-label="收藏' + esc(r.name) + '" title="收藏">' +
            '<svg viewBox="0 0 24 24" width="18" height="18"><path d="M12 21s-7.4-4.6-9.7-9.1C.7 8.3 2.9 4.5 6.6 4.5c2 0 3.9 1.1 5.4 2.9 1.5-1.8 3.4-2.9 5.4-2.9 3.7 0 5.9 3.8 4.3 7.4C19.4 16.4 12 21 12 21z"/></svg>' +
          '</button>' +
        '</div>' +
        '<div class="card-body">' +
          '<div class="card-top">' +
            '<h3>' + esc(r.name) + '</h3>' +
            '<span class="method-tag">' + esc(r.method) + '</span>' +
          '</div>' +
          '<p class="card-tag">' + esc(r.tagline) + '</p>' +
          '<div class="card-foot">' +
            '<span class="time"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>' + esc(r.time || "") + '</span>' +
            '<span class="more">查看做法 <b>→</b></span>' +
          '</div>' +
        '</div>' +
      '</article>';
  }

  function renderGrid() {
    var grid = $("#grid");
    if (!grid) return;
    var list = filtered();
    if (!list.length) {
      grid.innerHTML = '<div class="empty"><div class="empty-seal">' + (state.favOnly ? "♡" : "?") + '</div>' +
        '<p>' + (state.favOnly ? "还没有收藏任何食谱，点卡片上的爱心收藏喜欢的吧。" : "没有找到匹配的食谱，换个关键词试试。") + '</p>' +
        '<button class="btn ghost" id="resetFilter">查看全部食谱</button></div>';
      var rf = $("#resetFilter");
      if (rf) rf.addEventListener("click", function () {
        state.query = ""; state.favOnly = false; state.series = "all";
        var s = $("#searchInput"); if (s) s.value = "";
        if ($("#favOnlyBtn")) $("#favOnlyBtn").classList.remove("active");
        if ($("#navFav")) $("#navFav").classList.remove("active");
        $$(".pill").forEach(function (p, i) { p.classList.toggle("active", i === 0); });
        renderGrid();
      });
      return;
    }
    grid.innerHTML = list.map(cardHTML).join("");
    $$(".card", grid).forEach(function (c, i) {
      c.style.transitionDelay = Math.min(i, 8) * 40 + "ms";
      requestAnimationFrame(function () { c.classList.add("in"); });
      c.addEventListener("click", function (e) {
        if (e.target.closest("[data-fav]")) return;
        openModal(+c.getAttribute("data-id"));
      });
      c.addEventListener("keydown", function (e) {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openModal(+c.getAttribute("data-id")); }
      });
    });
    $$("[data-fav]", grid).forEach(function (b) {
      b.addEventListener("click", function (e) { e.stopPropagation(); toggleFav(+b.getAttribute("data-fav")); });
    });
    var stat = $("#resultCount");
    if (stat) stat.textContent = list.length;
  }

  function syncFavUI() {
    var count = favorites.size;
    var fc = $("#favCount"); if (fc) fc.textContent = count;
    $$("[data-fav]").forEach(function (b) {
      var on = favorites.has(+b.getAttribute("data-fav"));
      b.classList.toggle("on", on);
    });
    var mf = $("#modalFav");
    if (mf) {
      var id = +mf.getAttribute("data-id");
      mf.classList.toggle("on", favorites.has(id));
      mf.querySelector("span").textContent = favorites.has(id) ? "已收藏" : "收藏这道";
    }
  }

  function toggleFav(id) {
    if (favorites.has(id)) { favorites.delete(id); toast("已取消收藏"); }
    else { favorites.add(id); toast("已收藏，可在「我的收藏」里找到"); }
    save(FAV_KEY, Array.from(favorites));
    syncFavUI();
    if (state.favOnly) renderGrid();
  }

  /* ---------- Modal ---------- */
  var activeTimer = null;
  var activeId = null;

  function getProg(id) {
    if (!progress[id]) progress[id] = { ing: [], steps: [] };
    return progress[id];
  }

  function openModal(id) {
    var r = SITE.recipes.filter(function (x) { return x.id === id; })[0];
    if (!r) return;
    activeId = id;
    var sm = seriesMeta(r.series);
    var pg = getProg(id);
    var modal = $("#modal");
    var doneSteps = pg.steps.filter(Boolean).length;
    var pct = r.steps.length ? Math.round(doneSteps / r.steps.length * 100) : 0;

    var html = '' +
      '<div class="modal-card" role="dialog" aria-modal="true" aria-label="' + esc(r.name) + '">' +
        '<button class="modal-close" id="modalClose" aria-label="关闭">✕</button>' +
        '<div class="m-hero">' +
          '<div class="m-photo"><img src="' + r.img + '" alt="' + esc(r.name) + '"></div>' +
          '<div class="m-head">' +
            '<div class="m-badges"><span class="m-num">' + esc(r.num) + '</span><span class="m-series">' + esc(sm.seal) + ' · ' + esc(sm.name) + '</span></div>' +
            '<h2>' + esc(r.name) + '</h2>' +
            '<p class="m-tag">' + esc(r.tagline) + '</p>' +
            '<div class="m-meta">' +
              '<span>' + esc(r.method) + '</span>' +
              '<span>' + esc(r.time || "") + '</span>' +
              (r.servings ? '<span>' + esc(r.servings) + '</span>' : '') +
            '</div>' +
          '</div>' +
        '</div>' +
        (r.stages && r.stages.length ? '<div class="m-stages">' + r.stages.map(function (s, i) {
          return '<div class="stage"><div class="stage-idx">' + (i + 1) + '</div><div><b>' + esc(s.temp) + ' · ' + esc(s.time) + '</b><span>' + esc(s.label) + '</span></div></div>' +
          (i < r.stages.length - 1 ? '<div class="stage-arrow">→</div>' : '');
        }).join("") + '</div>' : '') +
        (r.simmerMin ? '<div class="m-timer" id="mTimer">' +
          '<div class="timer-info"><span class="timer-label">慢炖计时</span><span class="timer-sub">' + esc(r.pot || "砂锅") + '小火 · 参考 ' + r.simmerMin + ' 分钟' + (r.timerNote ? '（' + esc(r.timerNote) + '）' : '') + '</span></div>' +
          '<div class="timer-clock" id="timerClock">' + fmtTime(r.simmerMin * 60) + '</div>' +
          '<div class="timer-btns"><button class="btn small solid" id="timerToggle">开始计时</button><button class="btn small ghost" id="timerReset">重置</button></div>' +
        '</div>' : '') +
        '<div class="m-grid">' +
          '<div class="m-col">' +
            '<h4 class="m-h"><span>食材清单</span>' + (r.note ? '<small>' + esc(r.note) + '</small>' : '') + '</h4>' +
            '<ul class="ing-list">' + r.ingredients.map(function (ing, i) {
              var on = pg.ing[i] ? " checked" : "";
              return '<li class="ing' + on + '" data-ing="' + i + '"><span class="box"><svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12.5l5.2 5.2L20 6.5"/></svg></span><span class="ing-n">' + esc(ing.n) + '</span><span class="ing-q">' + esc(ing.q) + '</span></li>';
            }).join("") + '</ul>' +
            '<div class="m-progress"><div class="mp-head"><span>制作进度</span><b id="mPct">' + pct + '%</b></div><div class="mp-bar"><i id="mBar" style="width:' + pct + '%"></i></div></div>' +
          '</div>' +
          '<div class="m-col">' +
            '<h4 class="m-h"><span>制作步骤</span><small>共 ' + r.steps.length + ' 步 · 点击可打勾</small></h4>' +
            '<ol class="step-list">' + r.steps.map(function (st, i) {
              var on = pg.steps[i] ? " done" : "";
              return '<li class="step' + on + '" data-step="' + i + '"><span class="step-no">' + (i + 1) + '</span><div><b>' + esc(st.t) + '</b><p>' + esc(st.d) + '</p></div></li>';
            }).join("") + '</ol>' +
            (r.tip ? '<div class="m-tip"><span class="tip-seal">贴</span><div><b>小贴士</b><p>' + esc(r.tip) + '</p></div></div>' : '') +
            (r.key ? '<div class="m-tip"><span class="tip-seal">键</span><div><b>好喝关键</b><p>' + esc(r.key) + '</p></div></div>' : '') +
          '</div>' +
        '</div>' +
        '<div class="m-foot">' +
          '<button class="btn ghost" id="viewPage"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 15l5-5 4 4 3-3 6 6"/></svg>查看原版食谱图</button>' +
          '<button class="btn ghost heart-btn' + (favorites.has(id) ? " on" : "") + '" id="modalFav" data-id="' + id + '"><svg viewBox="0 0 24 24" width="16" height="16"><path d="M12 21s-7.4-4.6-9.7-9.1C.7 8.3 2.9 4.5 6.6 4.5c2 0 3.9 1.1 5.4 2.9 1.5-1.8 3.4-2.9 5.4-2.9 3.7 0 5.9 3.8 4.3 7.4C19.4 16.4 12 21 12 21z"/></svg><span>' + (favorites.has(id) ? "已收藏" : "收藏这道") + '</span></button>' +
        '</div>' +
      '</div>';

    modal.innerHTML = html;
    if (history.replaceState) history.replaceState(null, "", "#r" + id);
    modal.classList.add("open");
    modal.setAttribute("aria-hidden", "false");
    document.body.classList.add("lock");

    $("#modalClose", modal).addEventListener("click", closeModal);
    modal.onclick = function (e) { if (e.target === modal) closeModal(); };
    $("#viewPage", modal).addEventListener("click", function () { openLightbox(r.page, r.pageLabel, r.name); });

    var mf = $("#modalFav", modal);
    mf.addEventListener("click", function () { toggleFav(id); });
    syncFavUI();

    $$(".ing", modal).forEach(function (li) {
      li.addEventListener("click", function () {
        var i = +li.getAttribute("data-ing");
        pg.ing[i] = !pg.ing[i];
        li.classList.toggle("checked", !!pg.ing[i]);
        save(PROG_KEY, progress);
      });
    });
    $$(".step", modal).forEach(function (li) {
      li.addEventListener("click", function () {
        var i = +li.getAttribute("data-step");
        pg.steps[i] = !pg.steps[i];
        li.classList.toggle("done", !!pg.steps[i]);
        save(PROG_KEY, progress);
        var done = pg.steps.filter(Boolean).length;
        var p = Math.round(done / r.steps.length * 100);
        $("#mPct", modal).textContent = p + "%";
        $("#mBar", modal).style.width = p + "%";
        if (p === 100) toast("全部步骤完成，开吃吧！");
      });
    });

    if (r.simmerMin) initTimer(r.simmerMin * 60);
    var card = $(".modal-card", modal);
    if (card) card.scrollTop = 0;
    modal.scrollTop = 0;
  }

  function fmtTime(sec) {
    sec = Math.max(0, Math.round(sec));
    var m = Math.floor(sec / 60), s = sec % 60;
    return (m < 10 ? "0" : "") + m + ":" + (s < 10 ? "0" : "") + s;
  }

  function initTimer(total) {
    stopTimer();
    var left = total, running = false, endAt = 0, tick = null;
    var clock = $("#timerClock"), btn = $("#timerToggle"), reset = $("#timerReset");
    if (!clock || !btn) return;
    function paint() {
      clock.textContent = fmtTime(left);
      clock.classList.toggle("low", left <= 60 && left > 0);
      clock.classList.toggle("done", left <= 0);
    }
    function step() {
      left = Math.max(0, (endAt - Date.now()) / 1000);
      paint();
      if (left <= 0) {
        running = false;
        clearInterval(tick);
        btn.textContent = "重新计时";
        toast("时间到！汤应该炖好啦");
      }
    }
    btn.addEventListener("click", function () {
      if (left <= 0) { left = total; paint(); }
      if (running) {
        running = false; clearInterval(tick); btn.textContent = "继续计时";
      } else {
        running = true; endAt = Date.now() + left * 1000;
        tick = setInterval(step, 250);
        btn.textContent = "暂停";
        clock.classList.add("running");
      }
    });
    reset.addEventListener("click", function () {
      running = false; clearInterval(tick); left = total;
      btn.textContent = "开始计时";
      clock.classList.remove("running");
      paint();
    });
    activeTimer = function () { clearInterval(tick); };
    paint();
  }
  function stopTimer() { if (activeTimer) { activeTimer(); activeTimer = null; } }

  function closeModal() {
    var modal = $("#modal");
    modal.classList.remove("open");
    modal.setAttribute("aria-hidden", "true");
    document.body.classList.remove("lock");
    stopTimer();
    $("#modal").innerHTML = "";
    activeId = null;
    if (history.replaceState) history.replaceState(null, "", location.pathname + location.search);
  }

  /* ---------- Lightbox ---------- */
  function openLightbox(src, label, name) {
    var lb = $("#lightbox");
    if (!lb) return;
    lb.innerHTML = '<div class="lb-inner"><button class="lb-close" aria-label="关闭">✕</button>' +
      '<img src="' + src + '" alt="' + esc(name) + ' 原版食谱图">' +
      '<div class="lb-cap"><b>' + esc(name) + '</b><span>原版食谱图 · ' + esc(label || "") + '</span></div></div>';
    lb.classList.add("open");
    lb.onclick = function (e) { if (e.target === lb || e.target.classList.contains("lb-close")) lb.classList.remove("open"); };
  }

  /* ---------- Random picker ("help me choose") ---------- */
  function initRandom() {
    var btns = $$("[data-random]");
    if (!btns.length) return;
    btns.forEach(function (btn) {
      btn.addEventListener("click", function () {
        var pool = filtered();
        if (!pool.length) pool = SITE.recipes.slice();
        var target = pool[Math.floor(Math.random() * pool.length)];
        var box = $("#roulette");
        if (!box) { openModal(target.id); return; }
        var names = SITE.recipes.map(function (r) { return r.name; });
        box.querySelector(".roulette-name").textContent = names[0];
        box.classList.add("open");
        var i = 0, ticks = 0;
        var iv = setInterval(function () {
          ticks++;
          var n = ticks < 14 ? names[Math.floor(Math.random() * names.length)] : target.name;
          box.querySelector(".roulette-name").textContent = n;
          if (ticks >= 14) {
            clearInterval(iv);
            setTimeout(function () { box.classList.remove("open"); openModal(target.id); }, 480);
          }
        }, 75);
      });
    });
  }

  /* ---------- FAQ accordion ---------- */
  function initFaq() {
    $$(".faq-item").forEach(function (item) {
      var q = $(".faq-q", item);
      if (!q) return;
      q.addEventListener("click", function () {
        var open = item.classList.contains("open");
        var group = item.parentElement;
        $$(".faq-item", group).forEach(function (x) { x.classList.remove("open"); });
        item.classList.toggle("open", !open);
      });
    });
  }

  /* ---------- Keyboard ---------- */
  function initKeys() {
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") {
        var lb = $("#lightbox");
        if (lb && lb.classList.contains("open")) { lb.classList.remove("open"); return; }
        var modal = $("#modal");
        if (modal && modal.classList.contains("open")) closeModal();
      }
    });
  }

  function renderStaticTips() {
    var tech = $("#techGrid");
    if (tech && SITE.techniques) {
      tech.innerHTML = SITE.techniques.map(function (t, i) {
        return '<div class="tech-card reveal" style="transition-delay:' + (i * 60) + 'ms">' +
          '<span class="tech-no">0' + (i + 1) + '</span>' +
          '<span class="tech-seal">' + esc(t.seal) + '</span>' +
          '<h3>' + esc(t.t) + '</h3><p>' + esc(t.d) + '</p></div>';
      }).join("");
    }
    var pairing = $("#pairingList");
    if (pairing && SITE.pairings) {
      pairing.innerHTML = SITE.pairings.map(function (p) {
        return '<li><div class="pair-names"><b>' + esc(p.a) + '</b><i>+</i><b>' + esc(p.b) + '</b></div><span>' + esc(p.d) + '</span></li>';
      }).join("");
    }
    var faq = $("#faqList");
    if (faq && SITE.faqs) {
      faq.innerHTML = SITE.faqs.map(function (f, i) {
        return '<div class="faq-item' + (i === 0 ? " open" : "") + '"><button class="faq-q"><span>Q</span>' + esc(f.q) + '<i>+</i></button><div class="faq-a"><p>' + esc(f.a) + '</p></div></div>';
      }).join("");
    }
    var storage = $("#storageList");
    if (storage && SITE.storage) {
      storage.innerHTML = SITE.storage.map(function (s) {
        return '<div class="storage-card"><span class="st-time">' + esc(s.tag) + '</span><h3>' + esc(s.t) + '</h3><p>' + esc(s.d) + '</p></div>';
      }).join("");
    }
    var notice = $("#noticeText");
    if (notice && SITE.notice) notice.textContent = SITE.notice;
  }

  document.addEventListener("DOMContentLoaded", function () {
    initChrome();
    renderStaticTips();
    initFilters();
    renderGrid();
    initRandom();
    initFaq();
    initKeys();
    initReveal();
    syncFavUI();
    var fc = $("#favCount"); if (fc) fc.textContent = favorites.size;
    var m = /^#r(\d+)$/.exec(location.hash);
    if (m) setTimeout(function () { openModal(+m[1]); }, 250);
  });
})();
