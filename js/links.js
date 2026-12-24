/*
  How the pages lead to each other, the same on all of them:

    Names          a manager's name anywhere opens a quick card: this season, all-time,
                   your record against them, and links to their page, trades and records.
                   It is a real link to their page, so a long press or a new tab works too.
    Where to next  the links at the foot of the page, chosen from what the page is showing.
    The year       on Seasons, Draft and Trades the menus lead to the same year.

  The names, records and head-to-heads come from data/search-index.json, rebuilt weekly.
  The choices (nextLinks, yearInView, cardFacts) have no page in them and are tested.
*/
const SiteLinks = (function () {
  const FIRST_DRAFT_YEAR = 2020; // Sleeper's first season: earlier ones have no draft or trades on record
  const FIRST_YEAR = 2015;
  const same = (a, b) => String(a || "").trim().toLowerCase() === String(b || "").trim().toLowerCase();

  // ---- the people --------------------------------------------------------------------
  // One row of the index's `people`, by name or by id.
  function personFrom(row) {
    if (!row) return null;
    const [id, name, team, former, seasons, record, titles, trades] = row;
    return { id, name, team, former: !!former, seasons, record, titles: titles || [], trades: trades || 0 };
  }
  const byName = (index, name) => personFrom(((index && index.people) || []).find((p) => same(p[1], name)));
  const byId = (index, id) => personFrom(((index && index.people) || []).find((p) => p[0] === id));

  // [wins, losses, ties] of a against b, or null when they never met.
  function against(index, a, b) {
    const h2h = (index && index.h2h) || {};
    if (h2h[`${a}|${b}`]) return h2h[`${a}|${b}`];
    const n = h2h[`${b}|${a}`];
    return n ? [n[1], n[0], n[2]] : null;
  }
  const scoreText = ([w, l, t]) => `${w}-${l}${t ? `-${t}` : ""}`;

  const pageOf = (person) => `teams.html#${encodeURIComponent(person.id)}`;
  const tradesOf = (name) => `trades.html#manager=${encodeURIComponent(name)}`;
  const recordsOf = (name) => `records.html#by/${encodeURIComponent(name)}`;
  const rivalryOf = (a, b) => `rivalries.html#${encodeURIComponent(a.id)}-vs-${encodeURIComponent(b.id)}`;

  // ---- the year ----------------------------------------------------------------------
  // The year a page is showing because somebody picked it, or null.
  function yearInView(page, hash) {
    const raw = String(hash || "").replace(/^#/, "");
    const year = page === "trades" ? new URLSearchParams(raw).get("year") : page === "season" || page === "draft" ? raw.split("/")[0] : null;
    return /^\d{4}$/.test(year || "") ? Number(year) : null;
  }

  function yearHref(page, year) {
    if (!year || (page !== "season" && year < FIRST_DRAFT_YEAR)) return `${page}.html`;
    return page === "trades" ? `trades.html#year=${year}` : `${page}.html#${year}`;
  }

  // ---- where to next -------------------------------------------------------------------
  const go = (title, note, href) => ({ title, note, href });
  const PLACES = {
    rankings: go("Power Rankings", "Every team ranked, with the odds", "power-rankings.html"),
    season: go("Season Stats", "Standings, bracket and weekly scores", "season.html"),
    draft: go("Draft", "Every pick, graded", "draft.html"),
    teams: go("Teams", "Every manager's history", "teams.html"),
    players: go("Players", "Who has owned any NFL player", "player.html"),
    trophies: go("Trophy Case", "Champions and every finish", "history.html"),
    records: go("Record Book", "The bests, the worsts and who holds them", "records.html"),
    playerRecords: go("Player records", "The biggest games and seasons", "records.html#players"),
    rivalries: go("Rivalries", "Any two managers, head to head", "rivalries.html"),
  };

  // Up to three links for a page. now: { page, hash, me (the picked username), index }.
  function nextLinks({ page, hash, me, index }) {
    const latest = Number((index && index.asOf && index.asOf.season) || 0) || null;
    const raw = decodeURIComponent(String(hash || "").replace(/^#/, ""));
    const mine = byName(index, me);
    const seasonLink = (y) => go(`${y} Season`, "Standings, bracket and weekly scores", yearHref("season", y));
    const draftLink = (y) => go(`${y} Draft`, "Every pick, graded", yearHref("draft", y));
    const tradesLink = (y) => go(`${y} Trades`, "Who won each one", yearHref("trades", y));
    const personLinks = (p) => {
      const you = mine && mine.id === p.id;
      const met = mine && !you ? against(index, mine.id, p.id) : null;
      return [
        ...(met ? [go(`You vs ${p.name}`, `You are ${scoreText(met)} all-time`, rivalryOf(mine, p))] : []),
        ...(p.trades ? [go(you ? "Your trades" : `${p.name}'s trades`, `${p.trades} so far`, tradesOf(p.name))] : []),
        go(you ? "Your records" : `${p.name}'s records`, "Every league record held", recordsOf(p.name)),
      ];
    };
    const pagePlace = (p) => go(mine && mine.id === p.id ? "Your page" : `${p.name}'s page`, `${p.record} all-time`, pageOf(p));
    const { rankings, season, draft, teams, players, trophies, records, playerRecords, rivalries } = PLACES;
    const year = yearInView(page, hash);
    let links;
    if (page === "index") links = [mine ? pagePlace(mine) : teams, rankings, records];
    else if (page === "power-rankings") links = latest ? [seasonLink(latest), draftLink(latest), tradesLink(latest)] : [season, draft, teams];
    else if (page === "season") {
      const y = year || (raw.split("/")[0] === "total" ? null : latest);
      if (!y) links = [trophies, records, rivalries];
      else if (y < FIRST_DRAFT_YEAR) links = [seasonLink(y + 1), trophies, records];
      else links = [draftLink(y), tradesLink(y), y > FIRST_YEAR ? seasonLink(y - 1) : trophies];
    } else if (page === "draft") {
      const y = year || latest;
      links = y ? [seasonLink(y), tradesLink(y), players] : [season, players, teams];
    } else if (page === "trades") {
      const who = byName(index, new URLSearchParams(raw).get("manager"));
      links = [...(who ? [pagePlace(who), personLinks(who).pop()] : []), ...(year ? [seasonLink(year), draftLink(year)] : [season, draft, teams])];
    } else if (page === "teams") {
      const who = raw === "me" ? mine : byId(index, raw);
      links = who ? [...personLinks(who), rivalries] : [rankings, rivalries, trophies];
    } else if (page === "player") links = [playerRecords, draft, latest ? tradesLink(latest) : teams];
    else if (page === "history") links = [records, rivalries, latest ? seasonLink(latest) : season];
    else if (page === "records") {
      const who = raw.startsWith("by/") ? byName(index, raw.slice(3)) : raw === "yours" ? mine : null;
      links = who ? [pagePlace(who), ...personLinks(who).slice(0, -1), trophies] : [trophies, rivalries, players];
    } else if (page === "rivalries") {
      const pair = raw.split("-vs-").map((id) => byId(index, id)).filter(Boolean);
      links = [...pair.map(pagePlace), records, trophies, teams];
    } else links = [teams, records, rivalries];
    return links.slice(0, 3);
  }

  // ---- the quick card --------------------------------------------------------------------
  // What it says about somebody. row: their line in this week's Power Rankings, or null.
  function cardFacts(person, { index, me, row, season }) {
    const mine = byName(index, me);
    const you = !!mine && mine.id === person.id;
    const met = mine && !you ? against(index, mine.id, person.id) : null;
    const held = ((index && index.records) || []).filter(([, , , holder]) => same(holder, person.name)).length;
    const stats = [];
    if (row) stats.push([`${season} season`, row.record], ["Power rank", `#${row.powerRank}`]);
    stats.push(["All-time", person.record], ["Titles", String(person.titles.length)]);
    let line = "";
    if (met) line = met[0] === met[1] ? `You are even, ${scoreText(met)} all-time.` : met[0] > met[1] ? `You lead ${scoreText(met)} all-time.` : `They lead you ${scoreText([met[1], met[0], met[2]])} all-time.`;
    else if (mine && !you) line = "You two have never played.";
    const links = [];
    if (met) links.push(["Your rivalry", rivalryOf(mine, person)]);
    if (person.trades) links.push([`Trades (${person.trades})`, tradesOf(person.name)]);
    if (held) links.push([`Records (${held})`, recordsOf(person.name)]);
    const about = [person.team && !same(person.team, person.name) ? person.team : "", person.former ? "Former manager" : "", person.titles.length ? `Won ${person.titles.join(", ")}` : ""].filter(Boolean);
    return { you, stats, line, links, about, main: [you ? "Your page" : "Open page", pageOf(person)] };
  }

  function cardHtml(person, facts) {
    return `
      <div class="qc-top">${avatarHtml(person.name, "av-lg")}<div><h2 tabindex="-1" autofocus>${escapeHtml(person.name)}</h2><p>${facts.about.map(escapeHtml).join(" · ")}</p></div><button type="button" class="qc-close" aria-label="Close">✕</button></div>
      <dl class="qc-stats">${facts.stats.map(([k, v]) => `<div><dt>${escapeHtml(k)}</dt><dd>${escapeHtml(v)}</dd></div>`).join("")}</dl>
      ${facts.line ? `<p class="qc-line">${escapeHtml(facts.line)}</p>` : ""}
      <div class="qc-links"><a class="qc-main" href="${escapeHtml(facts.main[1])}">${facts.main[0]}</a>${facts.links.map(([t, href]) => `<a href="${escapeHtml(href)}">${escapeHtml(t)}</a>`).join("")}</div>`;
  }

  async function openCard(name, from) {
    const [index, snapshot] = await Promise.all([loadSiteIndex(), fetchJsonSafe(POWER_RANKINGS_SNAPSHOT_FILE, null)]);
    const person = byName(index, name);
    if (!person) return;
    let box = document.getElementById("quick-card");
    if (!box) {
      box = document.createElement("dialog");
      box.id = "quick-card";
      box.className = "qc";
      document.body.appendChild(box);
      box.addEventListener("click", (e) => (e.target === box || e.target.closest(".qc-close, a")) && box.close());
    }
    const row = ((snapshot && snapshot.rows) || []).find((r) => r.userId === person.id);
    box.setAttribute("aria-label", person.name);
    box.innerHTML = cardHtml(person, cardFacts(person, { index, me: myName(), row, season: snapshot && snapshot.season }));
    if (box.open) return;
    box.showModal();
    // Beside the name on a wide screen; on a phone the stylesheet puts it at the bottom.
    box.style.left = box.style.top = "";
    if (from && window.matchMedia("(min-width: 721px)").matches) {
      const at = from.getBoundingClientRect();
      const [w, h] = [box.offsetWidth, box.offsetHeight];
      box.style.left = `${Math.max(12, Math.min(at.left, window.innerWidth - w - 12))}px`;
      box.style.top = `${at.bottom + 8 + h < window.innerHeight ? at.bottom + 8 : Math.max(12, at.top - h - 8)}px`;
    }
  }

  // ---- on the page -------------------------------------------------------------------------
  const myName = () => (typeof MyTeam === "undefined" ? null : MyTeam.get());
  const pageName = () => (location.pathname.split("/").pop() || "index.html").replace(/\.html$/, "") || "index";
  let INDEX = null;

  const NOT_HERE = "a, [data-to], button, select, option, label, svg, dialog, header.site-nav, .tab-bar, .site-footer, .myteam-overlay, .tm-hero, .next, h1, script, style, .chart-tooltip";

  // Turns every text that is exactly a manager's name into a link to their page.
  function linkNames(root) {
    if (!INDEX || !root) return;
    const people = new Map((INDEX.people || []).map((p) => [p[1].toLowerCase(), p]));
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const found = [];
    let node;
    while ((node = walker.nextNode())) {
      const text = node.nodeValue;
      if (text.length > 60) continue;
      const person = people.get(text.trim().toLowerCase());
      if (person && node.parentElement && !node.parentElement.closest(NOT_HERE)) found.push([node, person]);
    }
    found.forEach(([text, person]) => {
      const link = document.createElement("a");
      link.className = "who";
      link.href = `teams.html#${encodeURIComponent(person[0])}`;
      text.replaceWith(link);
      link.appendChild(text);
    });
    root.querySelectorAll("summary a[href]").forEach(outOfSummary);
  }

  // A row that opens is one button, and a button can't hold links: a screen reader loses them.
  // So a name in it stays tappable but steps out of the Tab order, and the same link waits
  // at the end of what the row opens, showing up when the Tab key gets there.
  function outOfSummary(link) {
    const details = link.closest("details");
    const name = link.textContent.trim();
    const href = link.getAttribute("href");
    const plain = document.createElement("span");
    [...link.attributes].forEach((a) => !["href", "tabindex", "aria-hidden"].includes(a.name) && plain.setAttribute(a.name, a.value));
    plain.setAttribute("data-to", href);
    plain.append(...link.childNodes);
    link.replaceWith(plain);
    if (!details || !name || link.hasAttribute("aria-hidden")) return;
    let list = details.querySelector(":scope > .row-links");
    if (!list) {
      list = document.createElement("p");
      list.className = "row-links";
      details.append(list);
    }
    if ([...list.children].some((a) => a.getAttribute("href") === href)) return;
    const copy = document.createElement("a");
    copy.href = href;
    copy.textContent = `${name}'s page`;
    list.append(copy);
  }

  function onNameInRow(e) {
    const to = e.target.closest && e.target.closest("[data-to]");
    if (!to) return;
    e.preventDefault(); // the row stays as it is
    e.stopPropagation();
    const href = to.getAttribute("data-to");
    const name = to.textContent.trim();
    if (e.metaKey || e.ctrlKey || e.shiftKey) window.open(href, "_blank");
    else if (href.startsWith("teams.html#") && byName(INDEX, name)) openCard(name, to);
    else location.href = href;
  }

  function drawNext() {
    // Not every page has a footer; there it goes under the content.
    const footer = document.querySelector(".site-footer");
    const main = document.querySelector("main");
    if (!INDEX || !(footer || main)) return;
    let box = document.querySelector(".next");
    if (!box) {
      box = document.createElement("nav");
      box.className = "wrap next";
      box.setAttribute("aria-label", "Where to next");
      if (footer) footer.before(box);
      else main.after(box);
    }
    const links = nextLinks({ page: pageName(), hash: location.hash, me: myName(), index: INDEX });
    box.innerHTML = `
      <h2>Where to next</h2>
      <div class="next-cards">${links.map((l) => `<a href="${escapeHtml(l.href)}"><b>${escapeHtml(l.title)}</b><span>${escapeHtml(l.note)}</span></a>`).join("")}</div>
      <button type="button" class="pill" data-copy-link>Copy link to this page</button>`;
  }

  // The menus keep the year, and a page that is yours lights the Me tab.
  function drawMenus() {
    const page = pageName();
    const year = yearInView(page, location.hash);
    document.querySelectorAll(".site-nav .nav-link, .tab-bar a").forEach((a) => {
      const to = /^(season|draft|trades)\.html/.exec(a.getAttribute("href") || "");
      if (to && to[1] !== page) a.setAttribute("href", yearHref(to[1], year));
    });
    if (page !== "teams") return;
    const mine = byName(INDEX, myName());
    const on = !!mine && (location.hash === "#me" || location.hash === `#${mine.id}`);
    document.querySelectorAll(".tab-item").forEach((tab) => tab.classList.toggle("active", tab.hasAttribute("data-me") ? on : !on && tab.classList.contains("nav-toggle")));
  }

  // A page calls this after changing its own address without a hashchange.
  function refresh() {
    drawMenus();
    drawNext();
  }

  async function init() {
    INDEX = await loadSiteIndex();
    refresh();
    linkNames(document.body);
    let waiting = false;
    new MutationObserver((changes) => {
      if (waiting || !changes.some((c) => c.addedNodes.length)) return;
      waiting = true;
      requestAnimationFrame(() => {
        waiting = false;
        linkNames(document.body);
      });
    }).observe(document.body, { childList: true, subtree: true });
    window.addEventListener("hashchange", refresh);
    document.addEventListener("myteam:change", refresh);
  }

  function onClick(e) {
    if (!e.target.closest) return;
    const copy = e.target.closest("[data-copy-link]");
    if (copy) {
      e.preventDefault();
      return copyLink(new URL(copy.getAttribute("data-copy-link") || location.href, location.href).href, copy);
    }
    if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    // Our own links, and any older link to a team whose text is just the name.
    const link = e.target.closest('a.who, a[href^="teams.html#"]');
    const face = link ? null : e.target.closest(".av[data-av]");
    if (face && face.closest("a, button, summary, dialog, .tm-hero")) return;
    const name = link ? link.textContent.trim() : face && face.getAttribute("data-av");
    if (!name || !byName(INDEX, name) || (link && link.closest("dialog, .next, header.site-nav"))) return;
    e.preventDefault();
    openCard(name, link || face);
  }

  if (typeof document !== "undefined" && document.addEventListener && document.body && typeof MutationObserver !== "undefined") {
    document.addEventListener("click", onNameInRow, true);
    document.addEventListener("click", onClick);
    init();
  }

  return { nextLinks, yearInView, yearHref, cardFacts, against, scoreText, byName, byId, pageOf, tradesOf, recordsOf, rivalryOf, refresh };
})();
