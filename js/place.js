/*
  Keeping your place, on every page.

    Back        returns to the spot you left, with the same rows and cards open. The pages are
                drawn from data after they load, so the browser alone can't do this: it scrolls
                before there is anything to scroll to. Each entry in the browser's history gets
                an id, and what was on screen is kept under it for as long as the tab is open.
    The tab     you are on, tapped again, goes to the top of the page.

  A page with something else to remember (how many trades are showing) uses keep() and kept().
*/
const SitePlace = (function () {
  const STORE = "funtasy.place";
  const MOST = 40; // history entries remembered
  const QUIET_MS = 700; // the page has settled when nothing has been drawn for this long
  const GIVE_UP_MS = 15000;
  // Things a tap opens: closed ones are tapped again on the way back.
  const TOGGLES = "main [data-sn-toggle], main tr[data-fold-row], main [data-just]";

  // ---- the store (pure) ----------------------------------------------------------------
  // Adds or updates one entry, newest last, and drops the oldest past `most`.
  function remember(places, id, change, most = MOST) {
    const old = places.find((p) => p.id === id);
    return [...places.filter((p) => p.id !== id), { ...(old || { id }), ...change }].slice(-most);
  }

  function read() {
    try {
      return JSON.parse(sessionStorage.getItem(STORE)) || [];
    } catch (err) {
      return [];
    }
  }

  function write(change) {
    try {
      sessionStorage.setItem(STORE, JSON.stringify(remember(read(), current, change)));
    } catch (err) {
      // storage blocked or full: Back starts at the top, as it would without this file
    }
  }

  // ---- this entry ------------------------------------------------------------------------
  let current = null;
  let returning = null; // what to go back to, while going back
  let restore = 0;

  const isOpen = (el) => el.classList.contains("sn-open") || el.classList.contains("open") || el.getAttribute("aria-pressed") === "true";

  function enter() {
    const state = history.state || {};
    current = state.place || null;
    returning = current ? read().find((p) => p.id === current) || null : null;
    if (!current) {
      current = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
      history.replaceState({ ...state, place: current }, "");
    }
    if (returning) goBack(returning);
  }

  function save() {
    if (returning) return;
    const details = [...document.querySelectorAll("main details")];
    const toggles = [...document.querySelectorAll(TOGGLES)];
    write({
      y: Math.round(window.scrollY),
      details: [details.length, details.flatMap((d, i) => (d.open ? [i] : []))],
      toggles: [toggles.length, toggles.flatMap((t, i) => (isOpen(t) ? [i] : []))],
    });
  }

  // Opens what was open, once the page has drawn as many of them as it had.
  function reopen(selector, saved, apply) {
    const [count, open] = saved || [0, []];
    const all = [...document.querySelectorAll(selector)];
    if (all.length === count) all.forEach((el, i) => apply(el, open.includes(i)));
  }

  function goBack(place) {
    const run = ++restore;
    const began = Date.now();
    let drawn = began;
    const watcher = new MutationObserver(() => (drawn = Date.now()));
    watcher.observe(document.body, { childList: true, subtree: true });
    const hands = ["wheel", "touchstart", "pointerdown", "keydown"];
    const stop = () => {
      if (run === restore) returning = null;
      watcher.disconnect();
      clearInterval(timer);
      hands.forEach((type) => window.removeEventListener(type, stop));
    };
    const step = () => {
      if (run !== restore) return stop();
      // Every time round: a page may draw a list again when more data arrives.
      reopen("main details", place.details, (el, open) => el.open !== open && (el.open = open));
      reopen(TOGGLES, place.toggles, (el, open) => isOpen(el) !== open && el.click());
      if (Math.abs(window.scrollY - place.y) > 2) window.scrollTo({ top: place.y, behavior: "instant" });
      const now = Date.now();
      const there = Math.abs(window.scrollY - place.y) <= 2;
      if ((there && now - drawn > QUIET_MS && now - began > QUIET_MS) || now - began > GIVE_UP_MS) stop();
    };
    const timer = setInterval(step, 60);
    hands.forEach((type) => window.addEventListener(type, stop, { passive: true })); // you moved: it's yours
    step();
  }

  // ---- for the pages ------------------------------------------------------------------------
  const keep = (name, value) => current && write({ [`kept:${name}`]: value });
  const kept = (name) => (returning ? returning[`kept:${name}`] : undefined);

  // ---- start ------------------------------------------------------------------------------
  function toTop(e) {
    const tab = e.target.closest && e.target.closest(".tab-bar a.active");
    if (!tab || window.scrollY < 40 || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: calm ? "instant" : "smooth" });
  }

  function init() {
    history.scrollRestoration = "manual";
    enter();
    let waiting = 0;
    window.addEventListener("scroll", () => (waiting = waiting || setTimeout(() => ((waiting = 0), save()), 200)), { passive: true });
    document.addEventListener("click", save, true); // before a link inside the page changes the address
    window.addEventListener("pagehide", save);
    window.addEventListener("popstate", enter);
    document.addEventListener("click", toTop);
  }

  if (typeof document !== "undefined" && document.addEventListener && document.body && typeof history !== "undefined" && typeof MutationObserver !== "undefined") init();

  return { remember, keep, kept };
})();
