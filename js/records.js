/*
  ============================================================
  RECORDS PAGE
  ============================================================
  The Record Book: a landing page with six categories, a category page
  listing every record in it (holder + value, click a row for the top 10),
  and a season filter — All seasons, Last 3 seasons, or any single season.

  All the math lives in record-book.js / record-defs.js. This file is the
  view: pure HTML builders (rb*Html, rbParseRoute — unit-tested without a
  browser) plus renderRecords(), the controller that loads the league's
  data, then draws whichever view the URL hash asks for:

    #                      landing (the six categories, each with its top marks)
    #yours                 the records the picked team holds
    #by/artmane            the records a manager holds
    #careers               Careers, all seasons
    #careers/last3         Careers, last three seasons
    #careers/2024          Careers, 2024 only

  The landing page needs nothing but the static record definitions, so it
  draws immediately while the league data loads behind it.
*/

const RB_ICONS = {
  crown: '<path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5L3 8z"/>',
  medal: '<circle cx="12" cy="9" r="5"/><path d="M8.5 13.5L7 21l5-3 5 3-1.5-7.5"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/>',
  flame: '<path d="M12 3c1 3.5 5 5.5 5 10a5 5 0 01-10 0c0-2 1-3 2-4 .3 1.5 1 2 2 2-.5-3 0-6 1-8z"/>',
  gauge: '<path d="M4 17a8 8 0 1116 0"/><path d="M12 17l4-5"/><circle cx="12" cy="17" r="1"/>',
};

function rbIcon(name) {
  return `<svg class="rb-icon" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${RB_ICONS[name] || ""}</svg>`;
}

// ---------------------------------------------------------------
// Routing — "#category" or "#category/era"
// ---------------------------------------------------------------
function rbParseRoute(hash) {
  const raw = String(hash || "").replace(/^#/, "");
  const [category, era, record] = raw.split("/");
  const known = RecordBook.CATEGORIES.some((c) => c.id === category);
  // A third part names one record to open and scroll to (the Home page's
  // "Latest Records" links use it): #players/all/most-playoff-starts
  return { category: known ? category : null, era: era || "all", record: known && record ? record : null };
}

function rbRouteHash(category, era) {
  if (!category) return "#";
  return `#${category}${era && era !== "all" ? "/" + era : ""}`;
}

function rbPlural(n, word) {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

// ---------------------------------------------------------------
// Landing
// ---------------------------------------------------------------
// The marks each category card opens with. The rest are a tap away.
const RB_HEADLINES = {
  careers: ["career-wins", "championships"],
  seasons: ["most-points-season", "most-wins-season"],
  matchups: ["highest-team-score", "biggest-blowout"],
  players: ["best-player-game", "best-player-season"],
  streaks: ["longest-win-streak", "longest-losing-skid"],
  "front-office": ["greatest-draft-pick", "biggest-trade-heist"],
};

// Every record with its holder, as [id, category, title, holder, value]: the page's own numbers
// once the league has loaded, the weekly file until then (null when there is neither yet).
function rbMarks() {
  if (!RB_STATE.facts) return RB_STATE.saved;
  if (!RB_STATE.marks) {
    RB_STATE.marks = RecordBook.CATEGORIES.flatMap((c) =>
      rbCategoryData(c.id, "all", !c.history).flatMap((s) =>
        s.records
          .filter((r) => r.result.status === "ok")
          .map(({ def, result }) => {
            const lead = result.headline || result.entries[0];
            return [def.id, c.id, def.title, lead.name, lead.valueText];
          })
      )
    );
  }
  return RB_STATE.marks;
}

function rbMarkHtml([, , title, holder, value]) {
  return `<span class="rb-mark"><span class="rb-mark-title">${escapeHtml(title)}</span><b class="rb-mark-value">${escapeHtml(value)}</b><span class="rb-mark-who">${escapeHtml(holder)}</span></span>`;
}

// "All" or the picked manager's own records.
function rbTabsHtml(mine, other) {
  const tab = (href, label, on) => `<a class="pill${on ? " on" : ""}" href="${href}"${on ? ' aria-current="true"' : ""}>${label}</a>`;
  return `<div class="rb-tabs" role="group" aria-label="Which records">${tab("#", "All records", !mine && !other)}${tab("#yours", "Yours", mine)}${other ? tab(`#by/${encodeURIComponent(other)}`, escapeHtml(other), true) : ""}</div>`;
}

function rbLandingHtml(counts, era, marks) {
  const byId = new Map((marks || []).map((m) => [m[0], m]));
  return `
    ${rbTabsHtml(false)}
    <div class="rb-landing">
      ${RecordBook.CATEGORIES.map((c) => {
        const top = (RB_HEADLINES[c.id] || []).map((id) => byId.get(id)).filter(Boolean);
        return `
      <a class="rb-cat" href="${rbRouteHash(c.id, era)}">
        <span class="rb-cat-icon">${rbIcon(c.icon)}</span>
        <span class="rb-cat-title">${escapeHtml(c.title)}</span>
        <span class="rb-cat-count">${rbPlural(counts[c.id] || 0, "record")} <span class="rb-cat-arrow" aria-hidden="true">→</span></span>
        <span class="rb-cat-marks">${top.length ? top.map(rbMarkHtml).join("") : `<span class="rb-cat-blurb">${escapeHtml(c.blurb)}</span>`}</span>
      </a>`;
      }).join("")}
    </div>`;
}

// The records one manager holds, shared ones ("A vs B") included.
function rbHeldBy(marks, name) {
  const key = String(name || "").trim().toLowerCase();
  return !key ? [] : (marks || []).filter(([, , , holder]) => String(holder || "").toLowerCase().split(/ vs | & | over |, /).some((h) => h.trim() === key));
}

function rbYoursHtml(marks, name) {
  if (!name) return `${rbTabsHtml(true)}<div class="empty-state">Pick your team to see the records you hold. <button type="button" class="pill" data-myteam-open>Pick your team</button></div>`;
  return rbHeldHtml(marks, name, true);
}

// "#by/artmane" -> "artmane"
function rbByName(hash) {
  const m = /^#by\/(.+)$/.exec(String(hash || ""));
  return m ? decodeURIComponent(m[1]) : null;
}

function rbHeldHtml(marks, name, mine) {
  const tabs = rbTabsHtml(mine, mine ? null : name);
  if (!marks) return `${tabs}${skeletonHtml(6)}`;
  const held = rbHeldBy(marks, name);
  const groups = RecordBook.CATEGORIES.map((c) => {
    const rows = held.filter((m) => m[1] === c.id);
    return rows.length
      ? `<section class="panel rb-yours"><div class="panel-head"><h2>${escapeHtml(c.title)}</h2><span class="panel-note">${rows.length}</span></div>${rows
          .map((m) => `<a class="rb-yours-row" href="#${c.id}/all/${m[0]}"><span>${escapeHtml(m[2])}${m[3] === name ? "" : `<small>${escapeHtml(m[3])}</small>`}</span><b>${escapeHtml(m[4])}</b></a>`)
          .join("")}</section>`
      : "";
  }).join("");
  return `
    ${tabs}
    <p class="rb-yours-count"><b>${held.length}</b> of ${marks.length} records belong to ${escapeHtml(name)}</p>
    <div class="rb-yours-grid">${groups}</div>`;
}

// ---------------------------------------------------------------
// Category page
// ---------------------------------------------------------------
function rbEraPillsHtml(categoryId, eras, activeEra) {
  return `
    <div class="season-pills rb-eras" role="group" aria-label="Season filter">
      ${eras
        .map(
          (e) =>
            `<a class="season-pill${e.id === activeEra ? " active" : ""}" href="${rbRouteHash(categoryId, e.id)}"${e.id === activeEra ? ' aria-current="true"' : ""}>${escapeHtml(e.label)}</a>`
        )
        .join("")}
    </div>`;
}

function rbHolderHtml(entry, result) {
  const name = playerLinkHtml(entry.playerId, escapeHtml(entry.name));
  const tied = result.tied > 0 ? ` <span class="rb-tied">+${result.tied} tied</span>` : "";
  return `<span class="rb-holder-name">${name}${tied}</span>${entry.detail ? `<span class="rb-holder-detail">${escapeHtml(entry.detail)}</span>` : ""}`;
}

function rbTopListHtml(result) {
  // Entries that share a rank show it as "T2" so a tie is never mistaken
  // for a gap in the ordering.
  const shared = new Map();
  result.entries.forEach((e) => shared.set(e.rank, (shared.get(e.rank) || 0) + 1));
  return `
    <ol class="rb-top">
      ${result.entries
        .map(
          (e) => `
      <li>
        <span class="rb-top-rank">${shared.get(e.rank) > 1 ? "T" : ""}${e.rank}</span>
        <span class="rb-top-who">
          <span class="rb-top-name">${playerLinkHtml(e.playerId, escapeHtml(e.name))}</span>
          ${e.detail ? `<span class="rb-top-detail">${escapeHtml(e.detail)}</span>` : ""}
        </span>
        <span class="rb-top-value">${escapeHtml(e.valueText)}</span>
      </li>`
        )
        .join("")}
    </ol>`;
}

// ---------------------------------------------------------------
// History extras (data/records-history.json): when a record's current
// holder got there, and who held it before. Only offered on the "All
// seasons" view, since the file is a snapshot of the all-time books.
// ---------------------------------------------------------------

// "Set 2024 Wk 14" for a single performance, "Leading since 2024 Wk 3" for a
// running total that has no single moment, "Set in 2024" for season-long
// records and "Set in the 2024 draft" for draft picks. A total that was
// already ahead before the weekly history begins reads "Leading since before 2020".
function rbSetLabel(cur) {
  if (cur.scope === "season") return `Set in ${cur.season}`;
  if (cur.scope === "draft") return `Set in the ${cur.season} draft`;
  if (cur.before) return `Leading since before ${cur.season}`;
  const where = `${cur.season} Wk ${cur.week}`;
  return cur.scope === "since" ? `Leading since ${where}` : `Set ${where}`;
}

// Date of one past holder in a record's timeline, worded like its scope.
function rbEventWhen(e) {
  if (e.before) return `Before ${e.season}`;
  if (e.scope === "season") return String(e.season);
  if (e.scope === "draft") return `${e.season} draft`;
  return `${e.season} Wk ${e.week}`;
}

// "2026 record dates · Through Week 5 · updates Tuesdays": the Set-on dates and NEW
// badges come from the weekly history file, so say which week they run through.
function rbShowHistoryFreshness(history) {
  const el = document.getElementById("records-fresh");
  if (!el) return;
  const asOf = history && history.asOf;
  el.innerHTML = asOf && asOf.week != null
    ? freshnessChipHtml({ label: `${asOf.season} record dates`, through: asOf.week, note: "updates Tuesdays", title: "The records themselves are worked out live; the Set dates and NEW badges are rebuilt every Tuesday" })
    : "";
}

// The history for a record, but only if it still describes the holder the
// page is showing: the file is rebuilt weekly, so after a fresh week of play
// the live numbers can run ahead of it, and a stale date is worse than none.
function rbHistoryFor(history, def, result, era) {
  if (era !== "all" || !history || !history.records || result.status !== "ok" || result.headline || !result.entries.length) return null;
  const h = history.records[def.id];
  const lead = result.entries[0];
  if (!h || !h.current || h.current.holder !== lead.name) return null;
  if (lead.when != null && h.current.when != null && lead.when !== h.current.when) return null;
  return h;
}

function rbSetHtml(h) {
  return `<span class="rb-set">${h.current.isNew ? '<span class="rb-new">NEW</span>' : ""}${escapeHtml(rbSetLabel(h.current))}</span>`;
}

const RB_TIMELINE_SHOWN = 6;
function rbTimelineHtml(h) {
  const events = Array.isArray(h.events) ? h.events : [];
  if (!events.length) return "";
  const shown = events.slice(0, RB_TIMELINE_SHOWN);
  const earlier = events.length - shown.length + (h.more || 0);
  return `
        <div class="rb-history">
          <h3 class="rb-history-title">Record history</h3>
          <ol class="rb-hist">
            ${shown
              .map(
                (e) => `
            <li>
              <span class="rb-hist-when">${escapeHtml(rbEventWhen(e))}</span>
              <span class="rb-hist-body">
                <span class="rb-hist-who">${escapeHtml(e.holder)}<span class="rb-hist-value">${escapeHtml(e.value)}</span></span>
                <span class="rb-hist-note">${escapeHtml(recordChangeNote(e))}</span>
              </span>
            </li>`
              )
              .join("")}
          </ol>
          ${earlier > 0 ? `<p class="rb-note">…and ${earlier} earlier ${earlier === 1 ? "change" : "changes"}.</p>` : ""}
        </div>`;
}

// `locked` is the text to show when the record has nothing yet because the
// season it needs is still running — or just `true` for the regular-season wording.
// `history` is this record's entry from records-history.json when it applies (see rbHistoryFor).
function rbRowHtml(def, result, locked, history) {
  const low = def.tone === "low" ? " rb-low" : "";
  const record = `
    <span class="rb-cell rb-record">
      <span class="rb-title">${escapeHtml(def.title)}</span>
      <span class="rb-desc">${escapeHtml(def.desc || "")}</span>
    </span>`;

  if (result.status !== "ok") {
    const lockText = typeof locked === "string" ? locked : locked ? "Unlocks after the regular season" : "";
    const label = result.status === "pending" ? "Awaiting data" : lockText || "No qualifying entries";
    return `
    <div class="rb-row rb-static${low}" data-record="${escapeHtml(def.id)}">
      <div class="rb-summary">
        ${record}
        <span class="rb-cell rb-holder rb-muted">${label}</span>
        <span class="rb-cell rb-value rb-muted">—</span>
        <span class="rb-chev" aria-hidden="true"></span>
      </div>
    </div>`;
  }

  const lead = result.headline
    ? { name: result.headline.name, playerId: null, detail: result.headline.detail || "", valueText: result.headline.valueText }
    : result.entries[0];
  const holderResult = result.headline ? { tied: 0 } : result;
  return `
    <details class="rb-row${low}" data-record="${escapeHtml(def.id)}">
      <summary class="rb-summary">
        ${record}
        <span class="rb-cell rb-holder">${rbHolderHtml(lead, holderResult)}${history ? rbSetHtml(history) : ""}</span>
        <span class="rb-cell rb-value">${escapeHtml(lead.valueText)}</span>
        <span class="rb-chev" aria-hidden="true"></span>
      </summary>
      <div class="rb-expand">
        ${rbTopListHtml(result)}
        ${history ? rbTimelineHtml(history) : ""}
        ${result.note ? `<p class="rb-note">${escapeHtml(result.note)}</p>` : ""}
      </div>
    </details>`;
}

function rbEraSummary(seasons) {
  if (!seasons.length) return "";
  return seasons.length === 1 ? seasons[0] : `${seasons[0]}–${seasons[seasons.length - 1]}`;
}

// Which of the selected seasons are still being played, as the page needs it.
// "Regular season over" unlocks single-season records; "season over" (champion
// crowned) is what the Draft records wait for.
function rbSeasonFlags(facts, ctx) {
  const picked = facts.seasons.filter((s) => ctx.seasonSet.has(s.season));
  return {
    hasPartialSeason: picked.some((s) => !s.regularComplete),
    noCompleteSeason: picked.every((s) => !s.regularComplete),
    hasUnfinishedSeason: picked.some((s) => !s.complete),
    noFinishedSeason: picked.every((s) => !s.complete),
  };
}

function rbCategoryHtml(opts) {
  const { category, sections, eras, era, seasons, hasPartialSeason, rawPending, noCompleteSeason, hasUnfinishedSeason, noFinishedSeason } = opts;
  const history = opts.history || null; // records-history.json, when it loaded
  const preSleeper = opts.preSleeper || [];
  const total = sections.reduce((n, s) => n + s.records.length, 0);

  const notices = [];
  if (hasPartialSeason) {
    notices.push("The current season is still in progress. It counts toward career totals, streaks and weekly records, but single-season records unlock once its regular season ends.");
  }
  // Records flagged needsFinishedSeason wait for the champion to be crowned, and
  // Draft records (needsRegularSeason) for the regular season to end; each
  // section that has some says why in its own words.
  const waitingSections = new Set();
  sections.forEach((sec) => sec.records.forEach((r) => (r.def.needsFinishedSeason || r.def.needsRegularSeason) && waitingSections.add(r.def.section)));
  if (hasPartialSeason && waitingSections.has("Draft")) {
    notices.push("Draft records leave out the current season’s draft until its regular season is over — a pick can’t be judged before its player has played the whole year.");
  }
  if (hasPartialSeason && waitingSections.has("Trades")) {
    notices.push("Trade value records leave out the current season’s trades until its regular season is over, the same trades the Trades page marks Pending.");
  }
  if (hasUnfinishedSeason) {
    if (waitingSections.has("Playoff Picture")) {
      notices.push("Playoff Picture records leave out the current season until it is over — who makes the playoffs and who wins them isn’t settled before then.");
    }
  }
  if (preSleeper.length) {
    notices.push(
      `Pre-Sleeper seasons (${rbEraSummary(preSleeper)}) count wherever season totals are enough: wins, points, playoffs, titles and Overall Record where it was kept (2017 on). Records built on weekly scores, such as high-score weeks and schedule strength, cover the Sleeper era only.`
    );
  }
  if (rawPending) {
    notices.push("The Team Raw Stats records (passing yards, receptions, touchdowns and more) are still being compiled — they fill in after the next weekly update.");
  }

  return `
    <div class="rb-category">
      <header class="rb-cat-head">
        <a class="rb-back" href="#">← Record Book</a>
        <span class="rb-cat-icon rb-cat-icon-lg">${rbIcon(category.icon)}</span>
        <div>
          <h1 class="rb-cat-heading">${escapeHtml(category.title)}</h1>
        </div>
        <span class="rb-cat-count">${rbPlural(total, "record")}</span>
      </header>
      ${rbEraPillsHtml(category.id, eras, era)}
      <p class="rb-era-line">Showing <strong>${escapeHtml(rbEraSummary(seasons))}</strong> · tap a record for its top 10</p>
      <div class="rb-colhead" aria-hidden="true">
        <span>Record</span><span>Record Holder</span><span>Record Value</span><span></span>
      </div>
      ${sections
        .map(
          (s) => `
      <section class="rb-section">
        <h2 class="rb-section-head"><span>${escapeHtml(s.title)}</span><span class="rb-section-count">${rbPlural(s.records.length, "record")}</span></h2>
        <div class="rb-rows">
          ${s.records
            .map((r) => rbRowHtml(r.def, r.result, r.def.needsFinishedSeason ? noFinishedSeason && "Unlocks after the season ends" : noCompleteSeason, rbHistoryFor(history, r.def, r.result, era)))
            .join("")}
        </div>
      </section>`
        )
        .join("")}
      ${notices.length ? `<section class="rb-counts"><h2>What counts</h2>${notices.map((n) => `<p>${escapeHtml(n)}</p>`).join("")}</section>` : ""}
    </div>`;
}

// ---------------------------------------------------------------
// Controller
// ---------------------------------------------------------------
const RB_STATE = {
  facts: null,
  history: null, // data/records-history.json (optional)
  saved: null, // the records in data/search-index.json, to open with while the league loads
  marks: null, // the same list from the league's own numbers (rbMarks)
  loadError: null,
  contexts: new Map(),
  categories: new Map(),
  shownCategory: undefined,
};

// Careers and Seasons include the pre-Sleeper seasons (they only need season
// totals); every other category needs weekly detail, so it is Sleeper-only.
function rbContext(eraId, sleeperOnly) {
  const key = `${eraId}|${sleeperOnly ? "s" : "h"}`;
  if (!RB_STATE.contexts.has(key)) RB_STATE.contexts.set(key, RecordBook.context(RB_STATE.facts, eraId, sleeperOnly));
  return RB_STATE.contexts.get(key);
}

function rbCategoryData(categoryId, eraId, sleeperOnly) {
  const key = `${categoryId}|${eraId}`;
  if (!RB_STATE.categories.has(key)) {
    RB_STATE.categories.set(key, RecordBook.computeCategory(categoryId, rbContext(eraId, sleeperOnly)));
  }
  return RB_STATE.categories.get(key);
}

function rbRenderView() {
  const root = document.getElementById("records-root");
  if (!root) return;
  const route = rbParseRoute(location.hash);
  const counts = RecordBook.countByCategory();
  // Inside a category its own heading is enough: the records start on the first screen.
  if (document.body && document.body.classList) document.body.classList.toggle("rb-inside", !!route.category);

  if (!route.category) {
    const me = typeof MyTeam === "undefined" ? null : MyTeam.get();
    const by = rbByName(location.hash);
    const mine = /^#yours$/.test(location.hash) || (by && me && by.toLowerCase() === me.toLowerCase());
    root.innerHTML = by && !mine ? rbHeldHtml(rbMarks(), by, false) : mine ? rbYoursHtml(rbMarks(), me) : rbLandingHtml(counts, "all", rbMarks());
    RB_STATE.shownCategory = null;
    return;
  }

  if (RB_STATE.loadError) {
    root.innerHTML = `<div class="error-state">Couldn't load league records — ${escapeHtml(RB_STATE.loadError)}</div>`;
    return;
  }
  if (!RB_STATE.facts) {
    root.innerHTML = skeletonHtml(8);
    return;
  }

  const facts = RB_STATE.facts;
  const category = RecordBook.CATEGORIES.find((c) => c.id === route.category);
  const sleeperOnly = !category.history;
  const eras = RecordBook.eras(facts, sleeperOnly);
  const era = eras.some((e) => e.id === route.era) ? route.era : "all";
  const sections = rbCategoryData(category.id, era, sleeperOnly);
  const ctx = rbContext(era, sleeperOnly);
  const preSleeper = facts.seasons.filter((s) => s.source === "espn" && ctx.seasonSet.has(s.season)).map((s) => s.season);
  const rawPending = sections.some((s) => s.records.some((r) => r.result.status === "pending"));

  root.innerHTML = rbCategoryHtml({ category, sections, eras, era, seasons: ctx.seasons, rawPending, preSleeper, history: RB_STATE.history, ...rbSeasonFlags(facts, ctx) });
  initAnimatedDropdowns();

  // Opening a different category starts at the top; switching the season
  // filter inside one keeps the visitor's place.
  if (RB_STATE.shownCategory !== category.id && typeof window !== "undefined" && window && window.scrollTo) {
    window.scrollTo(0, 0);
  }
  RB_STATE.shownCategory = category.id;

  // A link to one record (#players/all/most-playoff-starts) opens that row
  // and brings it into view.
  if (route.record && /^[a-z0-9-]+$/.test(route.record) && typeof root.querySelector === "function") {
    const row = root.querySelector(`[data-record="${route.record}"]`);
    if (row) {
      if (row.tagName === "DETAILS") row.open = true;
      if (typeof row.scrollIntoView === "function") row.scrollIntoView({ block: "center" });
      if (row.classList) row.classList.add("rb-flash");
    }
  }
}

async function renderRecords() {
  const errorBox = document.getElementById("records-error");
  const progressBox = document.getElementById("progress-status");

  // The landing page only needs the static record definitions, so it is
  // on screen straight away while the league data loads.
  rbRenderView();
  if (typeof window !== "undefined" && window && window.addEventListener) {
    window.addEventListener("hashchange", rbRenderView);
  }

  loadSiteIndex().then((index) => {
    if (!index || !Array.isArray(index.records) || RB_STATE.facts) return;
    RB_STATE.saved = index.records;
    if (!rbParseRoute(location.hash).category) rbRenderView();
  });

  try {
    const [seasonChain, playerDirectory, rawStats, manual, powerRanks, history, injuriesData] = await Promise.all([
      SleeperAPI.getSeasonChain(LEAGUE_ID),
      SleeperAPI.getPlayerDirectory(),
      fetchJsonSafe(TEAM_RAW_STATS_FILE, null),
      fetchJsonSafe(MANUAL_HISTORY_FILE, null),
      fetchJsonSafe(POWER_RANK_CSV_HISTORY_FILE, null),
      fetchJsonSafe(RECORDS_HISTORY_FILE, null),
      fetchJsonSafe(INJURIES_FILE, { players: {} }),
    ]);
    RB_STATE.history = history && history.records ? history : null;
    rbShowHistoryFreshness(RB_STATE.history);

    if (seasonChain.length === 0) {
      throw new Error("Couldn't load the league's seasons from Sleeper. Give it a minute and refresh the page.");
    }

    const latest = seasonChain[seasonChain.length - 1].league;
    document.title = (SITE_TITLE || latest.name || "League") + " — Records";

    progressBox.style.display = "block";
    const deepSeasons = await DeepHistory.buildAll(seasonChain, (season, status) => {
      progressBox.textContent = status === "cached" ? `${season} loaded from cache…` : status === "archived" ? `${season} loaded from backup…` : `Fetching ${season}…`;
    });
    progressBox.style.display = "none";

    const stats = DeepHistory.computeStats(seasonChain, deepSeasons, playerDirectory);
    // Draft records use the Draft page's own grading, so the same pick has the same value on both pages.
    // Trade records use the Trades page's own verdicts, for the same reason.
    let tradeVerdicts = null;
    if (typeof Metrics !== "undefined") {
      const analysis = Metrics.analyze(seasonChain, deepSeasons, playerDirectory, injuriesData);
      Metrics.applyDraftGrades(stats.managers, analysis);
      tradeVerdicts = analysis.contexts.flatMap((c) => analysis.trades(c.season));
    }
    // The Sleeper era has weekly scores, lineups, transactions and drafts;
    // the pre-Sleeper (ESPN) seasons in manual-history.json only have season
    // totals, so only Careers and Seasons use them (see rbContext).
    RB_STATE.facts = RecordBook.buildFacts({ seasonChain, deepSeasons, playerDirectory, stats, rawStats, manual, powerRanks, tradeVerdicts });

    const seasons = RB_STATE.facts.seasons.map((s) => s.season);
    const total = RecordBook.DEFS.length;
    document.getElementById("sb-sub").textContent = seasons.length
      ? `${rbPlural(total, "record")} · ${rbEraSummary(seasons)} · ${rbPlural(seasons.length, "season")} of league history`
      : "No scored weeks yet";
    rbRenderView();
  } catch (err) {
    console.error(err);
    progressBox.style.display = "none";
    RB_STATE.loadError = err.message;
    errorBox.textContent = "Couldn't load league records — " + err.message;
    errorBox.style.display = "block";
    rbRenderView();
  }
}

if (typeof document !== "undefined" && document.addEventListener) {
  document.addEventListener("DOMContentLoaded", renderRecords);
  document.addEventListener("myteam:change", () => /^#yours$/.test(location.hash) && rbRenderView());
}
