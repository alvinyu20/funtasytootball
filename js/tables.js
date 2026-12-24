/*
  Long and wide lists, made easier to read. Pages only mark them up; this file does the rest,
  whenever a page draws something new.

    Wide tables   <table data-fold="-2,-1"> on a phone each row shows its name and those columns
                  (counted like Array.at, 0 is the first), and a tap opens the others under it,
                  each with its column's name. data-fold-lead="2" when the name is the second cell.
                  A button in the row does the same for the Tab key and for screen readers.
    Wide charts   scroll inside their panel, from the newest week, by hand or with the arrow keys.
    Just me       a switch on any list of eight or more managers that has you in it.
                  It hides everybody else's row in that list.
*/
const SiteTables = (function () {
  const LONG = 8;

  // ---- wide tables ----------------------------------------------------------------------
  // Which cells stay in view: "-2,-1" of 12 -> [10, 11]
  function keptCells(spec, count) {
    return String(spec || "")
      .split(",")
      .map((n) => Number(n))
      .map((n) => (n < 0 ? count + n : n))
      .filter((n) => Number.isInteger(n) && n >= 0 && n < count);
  }

  function fold(table) {
    const names = [...table.querySelectorAll("thead tr:last-child > *")].map((th) => {
      const short = th.querySelector(".short-label");
      return th.getAttribute("data-name") || (short || th).textContent.trim();
    });
    const lead = Number(table.getAttribute("data-fold-lead")) || 1;
    const keep = keptCells(table.getAttribute("data-fold"), names.length);
    table.classList.add("fold");
    table.classList.toggle("fold-few", names.length - lead - keep.length <= 4);
    table.querySelectorAll("tbody > tr, tfoot > tr").forEach((row) => {
      if (row.hasAttribute("data-fold-row")) return;
      row.setAttribute("data-fold-row", "");
      [...row.children].forEach((cell, i) => {
        if (i < lead) return cell.classList.add("fold-lead");
        if (names[i]) cell.setAttribute("data-h", names[i]);
        if (!cell.textContent.trim() && row.parentElement.tagName === "TFOOT") cell.classList.add("fold-none"); // no average of an average
        if (keep.includes(i)) cell.classList.add("fold-keep");
        else if (!names[i] && !cell.textContent.trim()) cell.classList.add("fold-never");
      });
    });
  }

  // ---- a row that opens, without a mouse ----------------------------------------------------
  // The row itself takes the tap; this unseen button is what the Tab key lands on.
  const OPENS = "tr[data-fold-row], tr[data-sn-toggle]";
  const isOpen = (row) => row.classList.contains("open") || row.classList.contains("sn-open");

  function addOpener(row) {
    if (row.querySelector(".row-open")) return;
    const cell = row.querySelector(".sn-c-team") || [...row.querySelectorAll(".fold-lead")].pop() || row.cells[0];
    const words = cell.cloneNode(true);
    words.querySelectorAll("[aria-hidden=true]").forEach((el) => el.remove());
    const button = document.createElement("button");
    button.type = "button";
    button.className = `row-open visually-hidden${row.classList.contains("sn-z-row") ? "" : " phone-only"}`;
    button.setAttribute("aria-expanded", String(isOpen(row)));
    button.setAttribute("aria-label", `More about ${words.textContent.trim().replace(/\s+/g, " ")}`);
    cell.appendChild(button);
  }

  const syncOpeners = () => document.querySelectorAll("main .row-open").forEach((b) => b.setAttribute("aria-expanded", String(isOpen(b.closest("tr")))));

  // ---- just me --------------------------------------------------------------------------------
  const ROWS = "tr, .pr-phone-item, .sos-row, .strip-row, .cr-row, .sn-li, .sn-li-item, .sn-inj-row, .sn-inj-item";
  const NOT_ROWS = ".sn-st-more, .sn-inj-head, .sos-axis, .strip-axis";
  const rowsOf = (list) => [...list.children].filter((el) => el.matches(ROWS) && !el.matches(NOT_ROWS));
  const isMine = (row) => row.classList.contains("mine") || !!row.querySelector(":scope > .mine");

  function filter(list, on) {
    list.classList.toggle("only-me", on);
    rowsOf(list).forEach((row) => {
      const hide = on && !isMine(row);
      row.classList.toggle("not-me", hide);
      const more = row.nextElementSibling; // the hidden row a tap opens
      if (more && more.matches(".sn-st-more")) more.classList.toggle("not-me", hide);
    });
  }

  const lists = (button) => [...document.querySelectorAll("main .only-me, main tbody, main ol, main div")].filter((l) => l.justMe === button);

  function mount(list) {
    const table = list.closest("table");
    const panel = list.closest(".panel");
    // In the panel's heading; without one, in the line over the section it opens.
    const section = panel && panel.closest(".sn-section");
    const head = panel && (panel.querySelector(":scope > .panel-head, :scope > .sn-panel-head") || (section && section.querySelector(".panel") === panel && section.querySelector(".yard-divider")));
    // The same list drawn twice (a table, and cards for phones) shares one switch.
    list.justMe = head && head.querySelector("[data-just]");
    if (list.justMe) return;
    const block = table ? table.closest(".sn-table-wrap, .stay-scrollable, .riv-map-scroll, .heatmap-table-wrap") || table : list;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "just-me";
    button.setAttribute("data-just", "");
    button.setAttribute("aria-pressed", "false");
    button.textContent = "Just me";
    if (head) head.appendChild(button);
    else {
      const line = document.createElement("div");
      line.className = "just-line";
      line.appendChild(button);
      block.before(line);
    }
    button.addEventListener("click", () => {
      const on = button.getAttribute("aria-pressed") !== "true";
      button.setAttribute("aria-pressed", String(on));
      lists(button).forEach((l) => {
        filter(l, on);
        const row = on && l.querySelector(":scope > tr.mine[data-fold-row]");
        if (row) row.classList.add("open");
      });
    });
    list.justMe = button;
  }

  // Called after My Team has marked the page (js/my-team.js), and when the team changes.
  function markMine() {
    const main = document.querySelector("main:not(:has(> .home), .teams)");
    if (!main) return;
    const found = new Set();
    main.querySelectorAll(".mine").forEach((mine) => {
      const row = mine.matches("summary") ? mine.parentElement : mine;
      if (row.closest(".dr-table")) return; // it has "My picks"
      if (row.matches(ROWS) && rowsOf(row.parentElement).length >= LONG) found.add(row.parentElement);
    });
    main.querySelectorAll("[data-just]").forEach((button) => {
      const mine = [...found].filter((l) => l.justMe === button);
      const on = button.getAttribute("aria-pressed") === "true";
      if (mine.length) return mine.forEach((l) => filter(l, on));
      lists(button).forEach((l) => filter(l, false));
      const line = button.closest(".just-line");
      (line || button).remove();
    });
    found.forEach((list) => (!list.justMe || !list.justMe.isConnected) && mount(list));
  }

  // ---- start ---------------------------------------------------------------------------------
  function init() {
    const main = document.querySelector("main") || document.body;
    // A chart wider than its panel starts at the newest week, where the names are.
    const chartsToEnd = () => {
      main.querySelectorAll(".sn-bump-wrap, .line-chart-wrap, .career-arc-scroll").forEach((wrap) => {
        if (!wrap.clientWidth || wrap.scrollWidth <= wrap.clientWidth + 1) return;
        wrap.tabIndex = 0; // the arrow keys scroll it
        const name = wrap.closest(".panel, .sn-panel, section") && wrap.closest(".panel, .sn-panel, section").querySelector("h2, h3, [role=heading]");
        wrap.setAttribute("role", "region");
        wrap.setAttribute("aria-label", `${name ? `${name.textContent.trim()}, chart` : "Chart"} that scrolls sideways`);
        if (wrap.dataset.atEnd || wrap.matches(".career-arc-scroll")) return;
        wrap.dataset.atEnd = "1";
        wrap.scrollLeft = wrap.scrollWidth;
      });
    };
    const foldAll = () => {
      main.querySelectorAll("table[data-fold]").forEach(fold);
      main.querySelectorAll(OPENS).forEach(addOpener);
      chartsToEnd();
    };
    foldAll();
    let waiting = false;
    new MutationObserver((changes) => {
      if (waiting || !changes.some((c) => c.addedNodes.length)) return;
      waiting = true;
      requestAnimationFrame(() => ((waiting = false), foldAll()));
    }).observe(main, { childList: true, subtree: true });
    document.addEventListener("click", (e) => {
      requestAnimationFrame(() => (chartsToEnd(), syncOpeners())); // a chart in a tab that was closed until now
      const row = e.target.closest && e.target.closest("tr[data-fold-row]");
      if (!row || e.target.closest("a, button:not(.row-open), summary, input, [data-to]") || !window.matchMedia("(max-width: 720px)").matches) return;
      row.classList.toggle("open");
    });
  }

  if (typeof document !== "undefined" && document.addEventListener && document.body && typeof MutationObserver !== "undefined") init();

  return { keptCells, markMine };
})();
