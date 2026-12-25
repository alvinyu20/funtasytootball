/*
  Things every page offers on top of its own content, loaded last on all of them:

    Section menu   on long pages, a bar of the page's sections that stays at the top
                   of the screen and marks the one being read.
    Search         players, managers, rivalries, records and pages, from the magnifier in the top
                   bar or the "/" key. Reads data/search-index.json when first opened.
    Meanings       a stat's name (Luck, Ovr, PR Score...) opens a line saying what it is.

  The rules (what matches a search, which words have a meaning) have no page in them
  and are tested; the rest is checked in the season rehearsal.
*/
const SiteTools = (function () {
  const PAGES = [
    ["Home", "index.html"],
    ["Power Rankings", "power-rankings.html"],
    ["Season Stats", "season.html"],
    ["Draft", "draft.html"],
    ["Trades", "trades.html"],
    ["Teams", "teams.html"],
    ["Players", "player.html"],
    ["Trophy Case", "history.html"],
    ["Record Book", "records.html"],
    ["Rivalries", "rivalries.html"],
  ];

  // ---- meanings ---------------------------------------------------------------------
  const ALL_PLAY = "Your record if you had played every team, every week.";
  const PAR = "Points scored above what an easily replaced player at the same position would have scored.";
  const MEANINGS = {
    "pr score": "A blend of record, Ovr record, points per game, playoff odds and ROS rank. Lower is better.",
    "power rank": "Place in the Power Rankings, by PR Score.",
    luck: "Actual win % minus Ovr win %. Plus means more wins than the scores deserved.",
    ovr: ALL_PLAY,
    "all-play": ALL_PLAY,
    "exp. w": "Wins you would expect from the Ovr record. Compare it with the real wins to see luck.",
    ros: "Rest of season: how FantasyPros experts rank the roster from here on.",
    "ros rank": "Rest of season: how FantasyPros experts rank the roster from here on.",
    "std dev": "How much the weekly score moves around. Lower means steadier.",
    "avg ppg": "Average points per game.",
    ppg: "Points per game.",
    "avg/wk": "Average points per week.",
    "avg / wk": "Average points per week.",
    "points \u00b7 pf \u2212 pa": "Points for minus points against. PF is what you scored, PA is what opponents scored on you.",
    pf: "Points for: what the team scored.",
    pa: "Points against: what opponents scored on the team.",
    form: "The last seven games, newest on the right.",
    schedule: "Average points opponents scored against this team. Higher means a harder schedule.",
    "title odds": "Chance to win the championship, from simulating the rest of the season thousands of times.",
    title: "Chance to win the championship, from simulating the rest of the season thousands of times.",
    playoffs: "Chance to make the playoffs, from simulating the rest of the season.",
    bye: "Chance to finish high enough to skip the first playoff round.",
    "exp.": "Expected finish: the average final rank across all the simulated seasons.",
    "pts above repl.": PAR,
    "wins added": "Points above a replacement player, turned into wins.",
    faab: "Free agent budget: the dollars used to bid on waiver players.",
  };

  const meaningOf = (text) => MEANINGS[String(text || "").trim().toLowerCase().replace(/\s+/g, " ")] || "";

  const TERM_SELECTOR = "thead th, .mt-stat-label, .cmp-label, .pr-detail-grid dt, .pr-mini-head span";

  function markTerms(root) {
    root.querySelectorAll(TERM_SELECTOR).forEach((el) => {
      if (el.hasAttribute("data-term") || el.classList.contains("sortable") || el.closest("button, a, summary") || el.querySelector("button, a")) return;
      const note = el.querySelector("small"); // "lower is better" under the label stays as it is
      const label = (note ? el.textContent.replace(note.textContent, "") : el.textContent).trim();
      const meaning = meaningOf(label);
      if (!meaning) return;
      const word = document.createElement("button");
      word.type = "button";
      word.className = "term";
      word.textContent = label;
      word.setAttribute("data-meaning", meaning);
      el.setAttribute("data-term", "");
      el.replaceChildren(...(note ? [word, note] : [word]));
    });
  }

  let popover = null;
  function closeMeaning() {
    if (!popover) return;
    popover.of.setAttribute("aria-expanded", "false");
    popover.el.remove();
    popover = null;
  }

  function openMeaning(word) {
    const again = popover && popover.of === word;
    closeMeaning();
    if (again) return;
    const el = document.createElement("div");
    el.className = "term-pop";
    el.setAttribute("role", "status");
    el.innerHTML = `<b>${escapeHtml(word.textContent)}</b>${escapeHtml(word.getAttribute("data-meaning"))}`;
    document.body.appendChild(el);
    const at = word.getBoundingClientRect();
    const width = document.documentElement.clientWidth;
    el.style.left = `${Math.max(12, Math.min(at.left, width - el.offsetWidth - 12)) + window.scrollX}px`;
    el.style.top = `${at.bottom + 8 + window.scrollY}px`;
    word.setAttribute("aria-expanded", "true");
    popover = { el, of: word };
  }

  // ---- section menu ------------------------------------------------------------------
  // Trophy Case, Teams and Rivalries print their own bar; Seasons and Power Rankings are
  // drawn from data, so theirs is made from the yard-line label over each section.
  function buildSectionBar() {
    const host = document.querySelector("#season-content, #pr-content");
    if (!host) return;
    const labels = [...host.querySelectorAll(".yard-divider > .label")];
    const old = host.querySelector(":scope > .sec-made");
    if (old || labels.length < 3 || host.querySelector(".sn-tabs")) return; // Seasons has tabs instead
    const links = labels.map((label, i) => {
      const target = label.closest(".sn-section") || label.parentElement;
      if (!target.id) target.id = `sec-${i + 1}`;
      return `<button type="button" data-jump="${target.id}">${escapeHtml(label.textContent)}</button>`;
    });
    const bar = document.createElement("div");
    bar.className = "wrap sec-made";
    bar.innerHTML = `<nav class="hist-jump" aria-label="Jump to a section">${links.join("")}</nav>`;
    // Power Rankings opens with the table itself; the bar waits under it.
    const first = labels[0].closest(".sn-section") || labels[0].parentElement;
    host.insertBefore(bar, host.id === "pr-content" ? first : host.firstElementChild);
  }

  function targetOf(link) {
    const id = link.getAttribute("data-jump") || String(link.getAttribute("href") || "").replace(/^#/, "");
    return document.getElementById(id) || document.getElementById(`tm-${id}`) || document.getElementById(`tm-${id}-wrap`);
  }

  // Marks the section being read, and hides links to sections this season doesn't have.
  function spy() {
    const bar = document.querySelector(".hist-jump:not(.sn-tabs)");
    if (!bar || !bar.offsetParent) return;
    const line = bar.getBoundingClientRect().bottom + 24;
    let current = null;
    bar.querySelectorAll("a, button").forEach((link) => {
      const target = targetOf(link);
      const there = !!target && target.getClientRects().length > 0;
      link.hidden = !there;
      if (there && target.getBoundingClientRect().top <= line) current = link;
    });
    if (bar.current === current) return;
    if (bar.current) bar.current.removeAttribute("aria-current");
    bar.current = current;
    if (!current) return;
    current.setAttribute("aria-current", "true");
    bar.scrollTo({ left: current.offsetLeft - (bar.clientWidth - current.offsetWidth) / 2 });
  }

  // season.html?go=sn-bracket#2026 opens a season at one of its sections.
  let followed = false;
  function followLink() {
    const id = new URLSearchParams(location.search).get("go");
    const target = !followed && id && document.getElementById(id);
    if (!target) return;
    followed = true;
    requestAnimationFrame(() => target.scrollIntoView({ behavior: "instant" }));
  }

  // ---- search ------------------------------------------------------------------------
  const plain = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f'’.]/g, "");

  // How well a name fits what was typed: 0 starts with it, 1 a word starts with it,
  // 2 contains it, 3 has every word typed; null not at all.
  function fit(name, typed) {
    const [n, q] = [plain(name), plain(typed).trim()];
    if (!q || !n) return null;
    if (n.startsWith(q)) return 0;
    if (n.includes(` ${q}`)) return 1;
    if (n.includes(q)) return 2;
    return q.split(/\s+/).every((w) => n.includes(w)) ? 3 : null;
  }

  // index: data/search-index.json -> [{ kind, title, note, href }], best first within each kind.
  function find(index, typed, me) {
    const pick = (rows, most) =>
      rows
        .map((r, i) => ({ ...r, i, score: Math.min(...r.names.map((n) => fit(n, typed) ?? 9)) }))
        .filter((r) => r.score < 9)
        .sort((a, b) => a.score - b.score || a.i - b.i)
        .slice(0, most)
        .map(({ kind, title, note, href, user, player }) => ({ kind, title, note, href, user, player }));
    const { people = [], players = [], records = [] } = index || {};
    const pairs = findPairs(index, typed, me);
    if (pairs.length) return pairs;
    return [
      ...pick(people.map(([id, name, team, former]) => ({ kind: "Managers", names: [name, team], title: name, note: former ? "Former manager" : team === name ? "" : team, href: `teams.html#${id}`, user: name })), 4),
      ...pick(PAGES.map(([name, href]) => ({ kind: "Pages", names: [name], title: name, note: "", href })), 3),
      ...pick(players.map(([id, name, position]) => ({ kind: "Players", names: [name], title: name, note: position, href: `player.html#${id}`, player: id })), 8),
      ...pick(records.map(([id, category, title, holder, value]) => ({ kind: "Records", names: [title], title, note: `${holder} · ${value}`, href: `records.html#${category}/all/${id}` })), 6),
    ];
  }

  // "hmart vs artmane", "me v joe", "hmart vs": the pairs that fits, best first.
  function findPairs(index, typed, me) {
    const m = /^\s*(.+?)\s+(?:vs?\.?|versus|against)(?:\s+(.*))?$/i.exec(typed);
    if (!m) return [];
    const people = ((index && index.people) || []).map(([id, name, team]) => ({ id, name, team }));
    const who = (text) => {
      if (/^(me|my|i)$/i.test(text.trim())) return people.filter((p) => plain(p.name) === plain(me));
      return people
        .map((p, i) => ({ ...p, i, score: Math.min(fit(p.name, text) ?? 9, fit(p.team, text) ?? 9) }))
        .filter((p) => p.score < 9)
        .sort((a, b) => a.score - b.score || a.i - b.i);
    };
    const left = who(m[1]).slice(0, 2);
    const right = m[2] && m[2].trim() ? who(m[2]).slice(0, 3) : people;
    return left
      .flatMap((a) => right.filter((b) => b.id !== a.id).map((b) => ({ a, b, met: SiteLinks.against(index, a.id, b.id) })))
      .filter((p) => p.met)
      .slice(0, 6)
      .map(({ a, b, met }) => ({ kind: "Rivalries", title: `${a.name} vs ${b.name}`, note: SiteLinks.scoreText(met), href: SiteLinks.rivalryOf(a, b), user: a.name }));
  }

  // Before anything is typed: the last results opened here, then a few good places to start.
  function startList(index, me, recent) {
    const mine = SiteLinks.byName(index, me);
    const start = [];
    if (mine) {
      start.push({ title: "Your page", note: `${mine.record} all-time`, href: SiteLinks.pageOf(mine), user: mine.name });
      // Your closest rivalry: the most even of the ones with at least eight games.
      const even = ((index && index.people) || [])
        .map((p) => ({ p: SiteLinks.byId(index, p[0]), met: SiteLinks.against(index, mine.id, p[0]) }))
        .filter(({ p, met }) => met && p.id !== mine.id && met[0] + met[1] + met[2] >= 8)
        .sort((a, b) => Math.abs(a.met[0] - a.met[1]) - Math.abs(b.met[0] - b.met[1]))[0];
      if (even) start.push({ title: `You vs ${even.p.name}`, note: `${SiteLinks.scoreText(even.met)}`, href: SiteLinks.rivalryOf(mine, even.p), user: even.p.name });
    }
    ((index && index.players) || []).slice(0, 3).forEach(([id, name, position]) => start.push({ title: name, note: `${position} · most rostered`, href: `player.html#${id}`, player: id }));
    const seen = new Set(recent.map((r) => r.href));
    return [...recent.map((r) => ({ ...r, kind: "Recent" })), ...start.filter((r) => !seen.has(r.href)).map((r) => ({ ...r, kind: "Start here" })), ...PAGES.map(([title, href]) => ({ kind: "Pages", title, href, note: "" }))];
  }

  const RECENT_KEY = "funtasy.recent";
  const RECENT_MOST = 5;
  function readRecent() {
    try {
      const list = JSON.parse(localStorage.getItem(RECENT_KEY) || "[]");
      return Array.isArray(list) ? list.filter((r) => r && r.href && r.title).slice(0, RECENT_MOST) : [];
    } catch (err) {
      return [];
    }
  }

  function remember(result) {
    if (!result || result.kind === "Pages") return;
    const { title, note, href, user, player } = result;
    try {
      localStorage.setItem(RECENT_KEY, JSON.stringify([{ title, note, href, user, player }, ...readRecent().filter((r) => r.href !== href)].slice(0, RECENT_MOST)));
    } catch (err) {
      // storage blocked: no recents
    }
  }

  function resultsHtml(results, typed) {
    if (!results.length) return typed.trim() ? `<p class="find-none">Nothing found for “${escapeHtml(typed.trim())}”.</p>` : "";
    let kind = null;
    return results
      .map((r) => {
        const head = r.kind === kind ? "" : `<h3>${r.kind}</h3>`;
        kind = r.kind;
        return `${head}<a class="find-row" href="${escapeHtml(r.href)}">${r.user ? avatarHtml(r.user) : r.player ? playerPhotoHtml(r.player, r.title, "player-photo-find") : ""}<span class="find-title">${escapeHtml(r.title)}</span><span class="find-note">${escapeHtml(r.note)}</span></a>`;
      })
      .join("");
  }

  function openSearch() {
    let box = document.getElementById("site-find");
    if (!box) {
      box = document.createElement("dialog");
      box.id = "site-find";
      box.className = "find";
      box.setAttribute("aria-label", "Search");
      box.innerHTML = `
        <div class="find-top"><input type="search" class="find-input" placeholder="Player, manager, or A vs B" aria-label="Search players, managers and records" autocomplete="off" autocapitalize="off" spellcheck="false" /><button type="button" class="find-close">Close</button></div>
        <div class="find-results" aria-live="polite"></div>`;
      document.body.appendChild(box);
      const input = box.querySelector("input");
      const out = box.querySelector(".find-results");
      const draw = async () => {
        const index = await loadSiteIndex();
        const me = typeof MyTeam === "undefined" ? null : MyTeam.get();
        box.results = input.value.trim() ? find(index, input.value, me) : startList(index, me, readRecent());
        out.innerHTML = resultsHtml(box.results, input.value);
        out.scrollTop = 0;
      };
      box.draw = draw;
      input.addEventListener("input", draw);
      box.addEventListener("keydown", (e) => {
        const rows = [...out.querySelectorAll("a")];
        const at = rows.indexOf(document.activeElement);
        if (e.key === "Enter" && e.target === input && rows[0]) rows[0].click();
        else if (e.key === "ArrowDown" && rows.length) rows[Math.min(at + 1, rows.length - 1)].focus();
        else if (e.key === "ArrowUp") (at > 0 ? rows[at - 1] : input).focus();
        else return;
        e.preventDefault();
      });
      // A result on the page you are already on only changes the hash, so close by hand.
      box.addEventListener("click", (e) => {
        const row = e.target.closest("a");
        if (row) remember(box.results[[...out.querySelectorAll("a")].indexOf(row)]);
        if (row || e.target === box || e.target.closest(".find-close")) box.close();
      });
    }
    box.showModal();
    box.querySelector("input").select();
    box.draw();
  }

  function mountSearch() {
    const nav = document.querySelector(".site-nav");
    if (!nav || nav.querySelector(".find-btn")) return;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "find-btn";
    button.setAttribute("aria-label", "Search");
    button.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg><span>Search</span>`;
    button.addEventListener("click", openSearch);
    nav.insertBefore(button, nav.querySelector(".myteam-btn"));
  }

  // ---- start -------------------------------------------------------------------------
  function init() {
    mountSearch();
    let waiting = false;
    const refresh = () => {
      waiting = false;
      buildSectionBar();
      followLink();
      markTerms(document.body);
      spy();
    };
    const soon = () => {
      if (waiting) return;
      waiting = true;
      requestAnimationFrame(refresh);
    };
    soon();
    new MutationObserver((changes) => changes.some((c) => c.addedNodes.length) && soon()).observe(document.querySelector("main") || document.body, { childList: true, subtree: true });
    window.addEventListener("scroll", () => (closeMeaning(), requestAnimationFrame(spy)), { passive: true });
    window.addEventListener("resize", spy);

    document.addEventListener("click", (e) => {
      const word = e.target.closest(".term");
      if (word) return openMeaning(word);
      closeMeaning();
      const jump = e.target.closest(".sec-made [data-jump]");
      if (jump) targetOf(jump).scrollIntoView();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") closeMeaning();
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement && document.activeElement.tagName);
      if (e.key === "/" && !typing && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        openSearch();
      }
    });
  }

  if (typeof document !== "undefined" && document.addEventListener && document.body && typeof MutationObserver !== "undefined") init();

  return { find, findPairs, startList, fit, meaningOf, MEANINGS };
})();
