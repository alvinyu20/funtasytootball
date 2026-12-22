/*
  Shared page polish, loaded on every page. Pages never call it: they print plain
  markup (see avatarHtml, skeletonHtml and championBannerHtml in utils.js) and this
  file watches the page and does the rest.

    Avatars       every .av[data-av="username"] starts as a letter and becomes that
                  manager's Sleeper picture once the league's users are known.
    Placeholders  the gray shapes on a loading page go away when the real content
                  arrives, or when the page reports an error.
    Motion        bars grow and headline numbers count up, once, the first time a
                  panel is on screen. A panel that is redrawn with fuller data
                  doesn't replay it. Nothing moves for prefers-reduced-motion.
    Champion      the confetti on a title won this season, once per visit.
*/
const SiteUI = (function () {
  const AVATAR_KEY = "funtasy.avatars";
  const BARS =
    ".pr-bar, .pr-ppg-track > i, .pr-title-bar > i, .hs-fill, .cmp-bar > i:not(.fd), .bar > .fill, .tb-row-track > i, .tb-seg, .tm-cbar > .fill, .tm-bar:not(.none)";
  const COUNTS = ".mt-stat-value, .hist-tile .value, .tm-tile b, .riv-tile b, .mvp-pts, .pr-title-pct";
  const PLAIN_NUMBER = /^[+$]?\d[\d,]*(\.\d+)?%?$/; // "143.7", "2,553", "31.9%"; never "9-5", "#4" or "4th"

  // ---- avatars ---------------------------------------------------------------
  const avatars = new Map();
  const keyOf = (name) => String(name == null ? "" : name).trim().toLowerCase();

  function registerUsers(users) {
    let added = false;
    (users || []).forEach((u) => {
      const key = keyOf(u && u.display_name);
      const url = key && SleeperAPI.teamAvatarUrl(u);
      if (!url || avatars.has(key)) return;
      avatars.set(key, url);
      added = true;
    });
    if (!added) return;
    paintAvatars();
    try {
      sessionStorage.setItem(AVATAR_KEY, JSON.stringify([...avatars]));
    } catch (err) {
      // storage blocked: the next page just asks Sleeper again
    }
  }

  function paintAvatars() {
    if (!avatars.size) return;
    document.querySelectorAll(".av[data-av]:not(.has-pic)").forEach((el) => {
      const url = avatars.get(keyOf(el.getAttribute("data-av")));
      if (!url) return;
      el.classList.add("has-pic");
      const img = document.createElement("img");
      img.alt = "";
      img.decoding = "async";
      img.onerror = () => img.remove(); // back to the letter
      img.src = url;
      el.appendChild(img);
    });
  }

  async function loadAvatars() {
    try {
      JSON.parse(sessionStorage.getItem(AVATAR_KEY) || "[]").forEach(([k, v]) => avatars.set(k, v));
    } catch (err) {
      // nothing saved, or storage blocked
    }
    paintAvatars();
    await SleeperAPI.getUsers(LEAGUE_ID).then(registerUsers).catch(() => {});
  }

  // ---- placeholders --------------------------------------------------------------
  const shown = (el) => !!el && el.style.display !== "none" && !el.hidden;

  function settlePlaceholders() {
    document.querySelectorAll(".page-skel").forEach((skel) => {
      const targets = Array.from(document.querySelectorAll(skel.getAttribute("data-skel-for")));
      if (targets.some((t) => shown(t) && t.children.length)) skel.remove();
    });
    const failed = Array.from(document.querySelectorAll(".error-state")).some((el) => shown(el) && el.textContent.trim());
    if (failed) {
      document.querySelectorAll(".page-skel").forEach((el) => el.remove());
      document.querySelectorAll(".skel").forEach((el) => {
        const note = document.createElement("div");
        note.className = "empty-state";
        note.textContent = "Not available right now.";
        const grid = el.closest(".tm-grid, .trophy-grid");
        if (grid) grid.replaceWith(note);
        else el.replaceWith(note);
      });
      document.querySelectorAll(".skel-text").forEach((el) => {
        const isTitle = !!el.closest("h1");
        el.replaceWith(isTitle ? document.title : "");
      });
    }
    document.body.classList.toggle("is-loading", !!document.querySelector(".page-skel, main .skel"));
  }

  // ---- motion ----------------------------------------------------------------------
  const calm = () => !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  let watcher = null;

  function panelOf(el) {
    return el.closest(".panel, .tm-card, .hist-tiles, .tm-tiles-big, .tm-tiles-small, .riv-hero, .cr-table, main");
  }

  function countUp(el) {
    if (el.children.length || el.hasAttribute("data-count-up") || !PLAIN_NUMBER.test(el.textContent.trim())) return;
    if (typeof animateCountUp === "function") animateCountUp(el);
  }

  function play(panel) {
    if (panel.hasAttribute("data-played")) return;
    const mine = (el) => panelOf(el) === panel;
    const bars = Array.from(panel.querySelectorAll(BARS)).filter(mine);
    const numbers = Array.from(panel.querySelectorAll(COUNTS)).filter(mine);
    if (!bars.length && !numbers.length) return;
    panel.setAttribute("data-played", "");
    panel.classList.add("bars-in");
    setTimeout(() => panel.classList.remove("bars-in"), 1100);
    numbers.forEach(countUp);
  }

  function watchPanels() {
    if (!watcher) return;
    new Set(Array.from(document.querySelectorAll(`${BARS}, ${COUNTS}`), panelOf)).forEach((panel) => {
      if (!panel || panel.hasAttribute("data-played")) return;
      // Checked here as well as by the watcher: this runs before the new content is first
      // painted, so a panel already on screen never flashes full bars before growing them.
      const box = panel.getBoundingClientRect();
      if (box.top < window.innerHeight - 40 && box.bottom > 0) play(panel);
      else watcher.observe(panel);
    });
  }

  // ---- champion ----------------------------------------------------------------------
  function celebrate() {
    const banner = document.querySelector(".champ-banner[data-fresh]:not([data-done])");
    if (!banner) return;
    banner.setAttribute("data-done", "");
    if (calm()) return;
    const key = `funtasy.confetti.${banner.getAttribute("data-fresh")}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch (err) {
      // storage blocked: it may play again, which is fine
    }
    const box = document.createElement("span");
    box.className = "champ-confetti";
    box.setAttribute("aria-hidden", "true");
    for (let i = 0; i < 36; i++) {
      const bit = document.createElement("i");
      bit.style.left = `${Math.random() * 100}%`;
      bit.style.animationDelay = `${(Math.random() * 1.2).toFixed(2)}s`;
      bit.style.setProperty("--spin", `${Math.round(Math.random() * 900 - 450)}deg`);
      box.appendChild(bit);
    }
    banner.appendChild(box);
    setTimeout(() => box.remove(), 5000);
  }

  // ---- year pills on a phone: a sideways strip that keeps the picked year in view ----
  function centerPickedPill() {
    document.querySelectorAll(".season-pills, .dr-years").forEach((strip) => {
      const picked = strip.querySelector(".active, .on, [aria-current], [aria-pressed='true']");
      if (!picked || strip.scrollWidth <= strip.clientWidth || strip._picked === picked) return;
      strip._picked = picked;
      strip.scrollLeft = picked.offsetLeft - strip.offsetLeft - (strip.clientWidth - picked.offsetWidth) / 2;
    });
  }

  // ---- wiring --------------------------------------------------------------------------
  function refresh() {
    paintAvatars();
    settlePlaceholders();
    watchPanels();
    centerPickedPill();
    celebrate();
  }

  function init() {
    if (!calm() && "IntersectionObserver" in window) {
      watcher = new IntersectionObserver(
        (entries) =>
          entries.forEach((e) => {
            if (!e.isIntersecting) return;
            play(e.target);
            if (e.target.hasAttribute("data-played")) watcher.unobserve(e.target);
          }),
        { rootMargin: "0px 0px -40px 0px" }
      );
    }
    let queued = false;
    new MutationObserver(() => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => {
        queued = false;
        refresh();
      });
    }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["style", "hidden"] });
    refresh();
    loadAvatars();
  }

  if (typeof document !== "undefined" && document.addEventListener && document.querySelectorAll) {
    document.addEventListener("DOMContentLoaded", init);
  }

  return { registerUsers };
})();
