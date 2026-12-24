/*
  Site navigation. One list of links per page, drawn two ways:
    - from 1000px up it sits in the top bar, with This Season and League
      History as drop-downs;
    - below that the same list is a sheet that slides up from the tab bar's
      League button.
  Kept as its own small, dependency-free file since every page needs it.
*/

const NAV_WIDE_QUERY = "(min-width: 1000px)";

// What each page is for: an icon and a line, shown on the menu's tiles and in the drop-downs.
const NAV_HINTS = {
  "power-rankings": ["Every team ranked, with the odds", '<path d="M5 20v-6M12 20V4M19 20v-9"/>'],
  season: ["Standings, bracket, weekly scores", '<rect x="4" y="5.5" width="16" height="14.5" rx="2"/><path d="M4 10.5h16M8.5 3v4M15.5 3v4"/>'],
  draft: ["Every pick, graded", '<path d="M9 6h11M9 12h11M9 18h11M4 6h.5M4 12h.5M4 18h.5"/>'],
  trades: ["Who won each one", '<path d="M4 8.5h15l-4-4M20 15.5H5l4 4"/>'],
  teams: ["Every manager's history", '<circle cx="9" cy="8.5" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6M15.5 5.3a3.5 3.5 0 0 1 0 6.4M17.5 14.5c2.4.7 4 2.7 4 5.5"/>'],
  player: ["Who has owned any NFL player", '<ellipse cx="12" cy="12" rx="9.5" ry="6" transform="rotate(-35 12 12)"/><path d="M9 14.5l6-5M10.5 11l1.8 2.2M12.6 9.4l1.8 2.2"/>'],
  history: ["Champions and every finish", '<path d="M7 4h10v5a5 5 0 0 1-10 0zM7 6H3.5c0 3 1.3 4.8 3.9 5M17 6h3.5c0 3-1.3 4.8-3.9 5M12 14v3.5M8 20.5h8"/>'],
  records: ["The bests, the worsts, who holds them", '<path d="M5 4.5h11a3 3 0 0 1 3 3v12H8a3 3 0 0 1-3-3zM5 16.5a3 3 0 0 1 3-3h11M9 8.5h6"/>'],
  rivalries: ["Any two managers, head to head", '<path d="M5 4l12 12M19 4L7 16M14 19l5-5M5 14l5 5"/>'],
};

function addNavHints(drawer) {
  drawer.querySelectorAll(".nav-link").forEach((link) => {
    const hint = NAV_HINTS[String(link.getAttribute("href")).replace(".html", "")];
    if (!hint) return;
    link.innerHTML = `<svg class="nav-ic" viewBox="0 0 24 24" aria-hidden="true">${hint[1]}</svg><span class="nav-name">${link.textContent}</span><small class="nav-hint">${hint[0]}</small>`;
  });
}

function initNavDrawer() {
  const toggle = document.querySelector(".nav-toggle");
  const drawer = document.getElementById("nav-drawer");
  const backdrop = document.querySelector(".nav-backdrop");
  if (!toggle || !drawer) return;
  addNavHints(drawer);

  function setDrawer(open) {
    drawer.classList.toggle("open", open);
    if (backdrop) backdrop.classList.toggle("open", open);
    toggle.setAttribute("aria-expanded", open ? "true" : "false");
  }

  toggle.addEventListener("click", () => {
    const open = !drawer.classList.contains("open");
    setDrawer(open);
    const first = open && [...drawer.querySelectorAll(".nav-link")].find((link) => link.offsetParent);
    if (first) first.focus({ preventScroll: true });
  });
  // Tabbing out of the open sheet closes it, so the Tab key never lands on something behind it.
  drawer.addEventListener("focusout", (e) => {
    if (e.relatedTarget && e.relatedTarget !== toggle && !drawer.contains(e.relatedTarget)) setDrawer(false);
  });
  if (backdrop) backdrop.addEventListener("click", () => setDrawer(false));

  // Closing on link click matters even for a normal full-page
  // navigation (the sheet would otherwise still show "open" for an
  // instant during the page transition), and matters even more for
  // pages like season.html/draft.html where switching seasons via the
  // URL hash doesn't reload the page at all.
  drawer.querySelectorAll(".nav-link").forEach((link) => link.addEventListener("click", () => setDrawer(false)));

  // ---- the two drop-downs in the wide bar ----
  const wide = window.matchMedia ? window.matchMedia(NAV_WIDE_QUERY) : null;
  const groups = Array.from(drawer.querySelectorAll(".nav-group"));
  const buttonOf = (group) => group.querySelector(".nav-group-btn");
  const setGroup = (group, open) => {
    group.classList.toggle("open", open);
    buttonOf(group).setAttribute("aria-expanded", open ? "true" : "false");
  };
  const closeGroups = (except) => groups.forEach((g) => g !== except && setGroup(g, false));

  groups.forEach((group) => {
    buttonOf(group).addEventListener("click", () => {
      if (wide && !wide.matches) return; // in the sheet it is only a heading
      const open = !group.classList.contains("open");
      closeGroups(group);
      setGroup(group, open);
    });
    group.addEventListener("focusout", (e) => {
      if (!group.contains(e.relatedTarget)) setGroup(group, false);
    });
  });
  document.addEventListener("click", (e) => {
    if (!e.target.closest || !e.target.closest(".nav-group")) closeGroups();
  });

  // In the sheet the group buttons are plain headings, so the Tab key skips them.
  const syncHeadings = () => groups.forEach((g) => (buttonOf(g).tabIndex = wide && !wide.matches ? -1 : 0));
  syncHeadings();
  if (wide && wide.addEventListener) {
    wide.addEventListener("change", () => {
      setDrawer(false);
      closeGroups();
      syncHeadings();
    });
  }

  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    // Focus goes back to the button that opened it, not to the top of the page.
    const inside = document.activeElement && drawer.contains(document.activeElement);
    const group = groups.find((g) => g.classList.contains("open"));
    if (inside && drawer.classList.contains("open")) toggle.focus();
    else if (inside && group) buttonOf(group).focus();
    setDrawer(false);
    closeGroups();
  });
}

// "Skip to content" moves focus past the menus. Not a real #main link: several pages read the address.
function initSkipLink() {
  const link = document.querySelector("[data-skip]");
  if (!link) return;
  link.addEventListener("click", (e) => {
    e.preventDefault();
    const start = document.getElementById("main");
    if (!start) return;
    start.setAttribute("tabindex", "-1");
    start.focus();
  });
}

document.addEventListener("DOMContentLoaded", initNavDrawer);
document.addEventListener("DOMContentLoaded", initSkipLink);
