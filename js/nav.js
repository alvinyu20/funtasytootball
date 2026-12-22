/*
  Site navigation. One list of links per page, drawn two ways:
    - from 1000px up it sits in the top bar, with This Season and League
      History as drop-downs;
    - below that the same list is a sheet that slides up from the tab bar's
      More button.
  Kept as its own small, dependency-free file since every page needs it.
*/

const NAV_WIDE_QUERY = "(min-width: 1000px)";

function initNavDrawer() {
  const toggle = document.querySelector(".nav-toggle");
  const drawer = document.getElementById("nav-drawer");
  const backdrop = document.querySelector(".nav-backdrop");
  if (!toggle || !drawer) return;

  function setDrawer(open) {
    drawer.classList.toggle("open", open);
    if (backdrop) backdrop.classList.toggle("open", open);
    toggle.setAttribute("aria-expanded", open ? "true" : "false");
  }

  toggle.addEventListener("click", () => setDrawer(!drawer.classList.contains("open")));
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
    setDrawer(false);
    closeGroups();
  });
}

document.addEventListener("DOMContentLoaded", initNavDrawer);
