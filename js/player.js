let PLAYER_INDEX = null;

async function renderPlayers() {
  const errorBox = document.getElementById("player-error");
  const progressBox = document.getElementById("progress-status");

  try {
    progressBox.style.display = "block";
    progressBox.textContent = "Loading player index…";
    const data = await fetchJsonSafe(PLAYER_INDEX_FILE, { players: {} });
    progressBox.style.display = "none";

    PLAYER_INDEX = data.players || {};
    const playerCount = Object.keys(PLAYER_INDEX).length;
    document.title = (SITE_TITLE || "League") + " — NFL Players";
    document.getElementById("sb-sub").textContent = playerCount
      ? `${playerCount} player${playerCount === 1 ? "" : "s"} who've started for a team, Sleeper era`
      : "Player data is still being built — check back after the next weekly update.";

    initPlayerSearch();
    initRandomPlayerButton();
    renderPlayerBoards();
    renderFromHash();
    window.addEventListener("hashchange", renderFromHash);
  } catch (err) {
    console.error(err);
    progressBox.style.display = "none";
    errorBox.textContent = "Couldn't load player data — " + err.message;
    errorBox.style.display = "block";
  }
}

// ---------------------------------------------------------------
// What the page shows before anybody has searched: three leaderboards
// built from the same index the search reads. Click a name to open
// that player.
// ---------------------------------------------------------------
const BOARD_SIZE = 8;
const TRENDING_WEEKS = 3;

// The newest weeks that were actually played: a week counts once somebody
// scored in it (rows for weeks still to come carry zeros).
function recentPlayedWeeks(index, count) {
  const played = new Set();
  Object.values(index || {}).forEach((p) =>
    (p.weekly || []).forEach((w) => {
      if ((w.points || 0) !== 0) played.add(`${w.season}|${w.week}`);
    })
  );
  return [...played]
    .map((k) => {
      const [season, week] = k.split("|");
      return { season, week: Number(week) };
    })
    .sort((a, b) => Number(a.season) - Number(b.season) || a.week - b.week)
    .slice(-count);
}

function playerLeaderboards(index, size) {
  const limit = size || BOARD_SIZE;
  const rows = Object.entries(index || {}).map(([id, p]) => ({ id, p }));
  // `tiebreak` matters for Most Rostered: every week of league history is a
  // possible game on a roster, so a pile of players sit on that maximum
  // together. Ranking those by alphabet would just crown whoever's name
  // sorts first, so ties fall to games actually started, then owners.
  const top = (list, valueOf, tiebreak) =>
    list
      .map((r) => ({ ...r, value: valueOf(r.p) }))
      .filter((r) => r.value > 0)
      .sort(
        (a, b) =>
          b.value - a.value ||
          (tiebreak ? tiebreak(b.p) - tiebreak(a.p) : 0) ||
          String(a.p.name).localeCompare(String(b.p.name))
      )
      .slice(0, limit);

  const startsOf = (p) => ((p.totals && p.totals.gamesStarted) || 0) * 1000 + ((p.totals && p.totals.owners) || 0);
  const rostered = top(rows, (p) => (p.totals && p.totals.gamesOwned) || 0, startsOf).map((r) => ({
    id: r.id,
    name: r.p.name,
    position: r.p.position,
    valueText: `${r.value} games`,
    sub: `${r.p.totals.owners} owner${r.p.totals.owners === 1 ? "" : "s"} · ${r.p.totals.gamesStarted || 0} starts`,
  }));

  const career = top(rows, (p) => (p.totals && p.totals.totalPoints) || 0).map((r) => ({
    id: r.id,
    name: r.p.name,
    position: r.p.position,
    valueText: `${Math.round(r.value).toLocaleString("en-US")} pts`,
    sub: `${r.p.totals.ppg != null ? r.p.totals.ppg.toFixed(1) : "—"} ppg · ${r.p.totals.gamesPlayed} games played`,
  }));

  const weeks = recentPlayedWeeks(index, TRENDING_WEEKS);
  const inWindow = new Set(weeks.map((w) => `${w.season}|${w.week}`));
  const newest = weeks[weeks.length - 1];
  const trending = top(rows, (p) =>
    (p.weekly || []).filter((w) => inWindow.has(`${w.season}|${w.week}`)).reduce((sum, w) => sum + (w.points || 0), 0)
  ).map((r) => {
    const latest = (r.p.weekly || []).find((w) => newest && w.season === newest.season && w.week === newest.week);
    const lastSpan = (r.p.spans || [])[(r.p.spans || []).length - 1];
    const owner = latest && latest.owned && lastSpan ? lastSpan.ownerName : null;
    return {
      id: r.id,
      name: r.p.name,
      position: r.p.position,
      valueText: `${r.value.toFixed(1)} pts`,
      sub: owner ? `on ${owner}'s roster` : "free agent",
    };
  });

  return { rostered, career, trending, weeks };
}

function leaderboardHtml(title, note, rows) {
  const list = rows.length
    ? rows
        .map(
          (r, i) => `
      <a class="rank-list-row player-board-row" href="#${encodeURIComponent(r.id)}">
        <span class="rank-num">${i + 1}</span>
        ${playerPhotoHtml(r.id, r.name, "player-photo-md")}
        <span class="desc">${escapeHtml(r.name)}${r.position ? ` <span class="muted-inline">${escapeHtml(r.position)}</span>` : ""}<span class="sub">${escapeHtml(r.sub)}</span></span>
        <span class="val">${escapeHtml(r.valueText)}</span>
      </a>`
        )
        .join("")
    : `<div class="empty-state">Nothing to rank yet.</div>`;
  return `
    <div class="panel player-board">
      <h2>${escapeHtml(title)}</h2>
      <p class="heatmap-note" style="margin: -6px 0 10px;">${escapeHtml(note)}</p>
      <div class="rank-list">${list}</div>
    </div>`;
}

function renderPlayerBoards() {
  const el = document.getElementById("player-empty-view");
  if (!el) return;
  const boards = playerLeaderboards(PLAYER_INDEX);
  if (!boards.rostered.length && !boards.career.length) return; // keep the plain "search above" message
  const w = boards.weeks;
  const span = w.length ? (w.length === 1 ? `Week ${w[0].week}` : `Weeks ${w[0].week}\u2013${w[w.length - 1].week}`) : "";
  el.classList.remove("panel");
  el.innerHTML = `
    <p class="heatmap-note" style="margin: 0 0 14px;">Search above, or start with the players this league leans on most.</p>
    <div class="player-boards">
      ${leaderboardHtml("Most Rostered", "Games on a roster in this league's Sleeper-era history", boards.rostered)}
      ${leaderboardHtml("Best Career", "Total fantasy points while playing", boards.career)}
      ${leaderboardHtml("Trending", span ? `Points over the last ${w.length} finished week${w.length === 1 ? "" : "s"} (${w[w.length - 1].season} ${span})` : "Points over the latest finished weeks", boards.trending)}
    </div>`;
}

function initRandomPlayerButton() {
  const btn = document.getElementById("player-random-btn");
  btn.addEventListener("click", () => {
    const currentId = decodeURIComponent(location.hash.replace(/^#/, ""));
    const randomId = pickRandomPlayerId(PLAYER_INDEX, currentId);
    if (!randomId) return; // no data loaded yet (or none on record) -- nothing to jump to
    if (`#${encodeURIComponent(randomId)}` === location.hash) {
      // Only reachable when there's exactly one player total (the only
      // case pickRandomPlayerId can't avoid repeating) -- hashchange
      // wouldn't fire for setting the hash to what it already is.
      renderFromHash();
    } else {
      location.hash = encodeURIComponent(randomId);
    }
  });
}

// Picks a random player id from the index. When there's more than one
// player on record, deliberately never returns currentId — landing on
// the SAME player you're already viewing would make a repeat click
// feel like the button silently did nothing.
function pickRandomPlayerId(index, currentId) {
  const ids = Object.keys(index || {});
  if (!ids.length) return null;
  if (ids.length === 1) return ids[0];
  let randomId = currentId;
  while (randomId === currentId) {
    randomId = ids[Math.floor(Math.random() * ids.length)];
  }
  return randomId;
}

// How well a player's name matches a search query, low number = best
// match. 0: the full name starts with the query (e.g. "Christian" for
// "chr"). 1: some OTHER word in the name starts with it (e.g. "Amari
// Cooper" for "coo" — the last name, not the first, starts the match).
// 2: the query shows up anywhere else in the name (e.g. "Kelce" for
// "c" — matches, but only mid-word). null: no match at all. Without
// this, a plain substring search ranks "Travis Kelce" above every
// player whose actual first or last name starts with "C", since
// "Kelce" happens to contain a "c" — technically a match, just not the
// one anyone typing "c" is looking for.
function nameMatchRank(name, q) {
  const lower = name.toLowerCase();
  if (lower.startsWith(q)) return 0;
  if (lower.split(/[\s'-]+/).some((word) => word.startsWith(q))) return 1;
  if (lower.includes(q)) return 2;
  return null;
}

// Matches ranked by nameMatchRank first (closest match wins), then by
// how much of their career they've actually been rostered for as a
// tiebreaker within the same rank — a simple, good-enough popularity
// signal since the search universe here is only ever players who've
// started at least once, not the full NFL.
function searchPlayers(query) {
  const q = query.trim().toLowerCase();
  if (!q || !PLAYER_INDEX) return [];
  return Object.entries(PLAYER_INDEX)
    .map(([id, p]) => [id, p, nameMatchRank(p.name, q)])
    .filter(([, , rank]) => rank != null)
    .sort((a, b) => a[2] - b[2] || b[1].totals.gamesOwned - a[1].totals.gamesOwned)
    .slice(0, 8)
    .map(([id, p]) => [id, p]);
}

function initPlayerSearch() {
  const input = document.getElementById("player-search");
  const results = document.getElementById("player-search-results");

  const count = document.getElementById("player-search-count");
  function renderResults(matches) {
    if (count) count.textContent = input.value.trim() ? (matches.length ? `${matches.length} player${matches.length === 1 ? "" : "s"} found` : "No players found") : "";
    if (!matches.length) {
      results.style.display = "none";
      results.innerHTML = "";
      return;
    }
    results.innerHTML = matches
      .map(
        ([id, p]) => `
      <a class="player-search-result" href="#${encodeURIComponent(id)}">
        <span class="player-search-result-name">${escapeHtml(p.name)}</span>
        <span class="player-search-result-meta">${escapeHtml(p.position || "")} · ${p.totals.gamesOwned} games</span>
      </a>`
      )
      .join("");
    results.style.display = "block";
  }

  input.addEventListener("input", () => renderResults(searchPlayers(input.value)));
  input.addEventListener("focus", () => {
    if (input.value.trim()) renderResults(searchPlayers(input.value));
  });
  document.addEventListener("click", (e) => {
    if (!e.target.closest(".player-search-wrap")) {
      results.style.display = "none";
    }
  });
  results.addEventListener("click", () => {
    results.style.display = "none";
    input.value = "";
  });
}

function renderFromHash() {
  const playerId = decodeURIComponent(location.hash.replace(/^#/, ""));
  const emptyView = document.getElementById("player-empty-view");
  const detailView = document.getElementById("player-detail-view");
  const player = playerId && PLAYER_INDEX ? PLAYER_INDEX[playerId] : null;

  if (player) {
    emptyView.style.display = "none";
    detailView.style.display = "";
    detailView.innerHTML = renderPlayerDetail(playerId, player);
    initScrollAnimations();
    initChartTabs();
  } else {
    detailView.style.display = "none";
    emptyView.style.display = "";
  }
}

function formatSpanRange(s) {
  const start = `${s.startSeason} Wk${s.startWeek}`;
  const end = `${s.endSeason} Wk${s.endWeek}`;
  return start === end ? start : `${start} – ${end}`;
}

function renderPlayerDetail(playerId, player) {
  const t = player.totals;
  const high = player.careerHigh;

  return `
    <div class="player-header">
      ${playerPhotoHtml(playerId, player.name, "player-photo-lg player-photo-page")}
      <div>
        <div class="player-header-name">${escapeHtml(player.name)}</div>
        ${player.position ? `<div class="player-header-position">${escapeHtml(player.position.toUpperCase())}</div>` : ""}
      </div>
    </div>

    <div class="player-stat-strip">
      <div class="player-stat-card"><div class="player-stat-value gold">${t.owners}</div><div class="player-stat-label">owner${t.owners === 1 ? "" : "s"}</div></div>
      <div class="player-stat-card"><div class="player-stat-value">${t.gamesOwned}</div><div class="player-stat-label">games rostered</div></div>
      <div class="player-stat-card player-stat-card-split">
        <div class="player-stat-split-row"><span class="player-stat-split-value">${t.gamesStarted}</span><span class="player-stat-split-label">Started</span></div>
        <div class="player-stat-split-row"><span class="player-stat-split-value">${t.gamesBenched}</span><span class="player-stat-split-label">Benched</span></div>
        <div class="player-stat-split-row"><span class="player-stat-split-value">${t.gamesFA || 0}</span><span class="player-stat-split-label">FA</span></div>
      </div>
      <div class="player-stat-card"><div class="player-stat-value">${t.totalPoints.toFixed(1)}</div><div class="player-stat-label">total points</div></div>
      <div class="player-stat-card"><div class="player-stat-value">${t.ppg.toFixed(1)}</div><div class="player-stat-label">career ppg</div></div>
    </div>

    ${
      high
        ? `
    <div class="player-high-callout">
      <div>
        <div class="player-high-eyebrow">Career high</div>
        <div class="player-high-detail">${escapeHtml(String(high.season))} Wk ${high.week} · ${high.owned !== false ? `owned by ${escapeHtml(high.ownerName)} · ${high.started ? "started" : "benched"}` : "free agent"}</div>
      </div>
      <div class="player-high-value">${high.points.toFixed(1)}</div>
    </div>`
        : ""
    }

    <div class="yard-divider">
      <span class="tick"></span><div class="line"></div>
      <span class="label">Career Arc</span>
      <div class="line"></div>
    </div>
    <div class="wrap"><div class="panel">
      ${renderCareerArc(player)}
    </div></div>

    <div class="yard-divider">
      <span class="tick"></span><div class="line"></div>
      <span class="label">Ownership History</span>
      <div class="line"></div>
    </div>
    <div class="wrap"><div class="panel">
      ${renderOwnershipHistory(player)}
    </div></div>`;
}

// Aggregates a player's ownership spans by owner — the same manager's
// multiple non-contiguous spans (see buildPlayerIndex's span-splitting
// logic) collapse into one row with combined totals, rather than
// showing their career with this player broken up into pieces. PPG is
// re-derived from the summed totals rather than averaging each span's
// own PPG, so a long low-scoring span and a short high-scoring span
// combine correctly instead of being weighted as if they were equal
// samples.
function cumulativeOwnershipRows(spans) {
  const byOwner = new Map();
  spans.forEach((s) => {
    if (!byOwner.has(s.ownerId)) {
      byOwner.set(s.ownerId, { ownerName: s.ownerName, gamesOwned: 0, gamesStarted: 0, gamesPlayed: 0, totalPoints: 0 });
    }
    const agg = byOwner.get(s.ownerId);
    agg.gamesOwned += s.gamesOwned;
    agg.gamesStarted += s.gamesStarted;
    agg.gamesPlayed += s.gamesPlayed || 0;
    agg.totalPoints += s.totalPoints;
  });
  return [...byOwner.values()]
    .map((agg) => ({ ...agg, ppg: agg.gamesPlayed > 0 ? agg.totalPoints / agg.gamesPlayed : 0 }))
    .sort((a, b) => b.gamesOwned - a.gamesOwned);
}

function renderOwnershipHistory(player) {
  const spanPpgs = player.spans.map((s) => s.ppg);
  const spanPpgMin = Math.min(...spanPpgs);
  const spanPpgMax = Math.max(...spanPpgs);
  const spanRows = player.spans
    .map(
      (s) => `
    <tr>
      <td class="team-cell" data-label="Owner">${escapeHtml(s.ownerName)}</td>
      <td data-label="Span">${escapeHtml(formatSpanRange(s))}</td>
      <td data-label="Games Owned">${s.gamesOwned}</td>
      <td data-label="Games Started">${s.gamesStarted}</td>
      <td class="heat-cell" data-label="PPG" style="background:${heatColor(s.ppg, spanPpgMin, spanPpgMax)}">${s.ppg.toFixed(1)}</td>
    </tr>`
    )
    .join("");

  const cumulative = cumulativeOwnershipRows(player.spans);
  const cumulativePpgs = cumulative.map((agg) => agg.ppg);
  const cumulativePpgMin = Math.min(...cumulativePpgs);
  const cumulativePpgMax = Math.max(...cumulativePpgs);
  const cumulativeRows = cumulative
    .map(
      (agg) => `
    <tr>
      <td class="team-cell" data-label="Owner">${escapeHtml(agg.ownerName)}</td>
      <td data-label="Games Owned">${agg.gamesOwned}</td>
      <td data-label="Games Started">${agg.gamesStarted}</td>
      <td class="heat-cell" data-label="PPG" style="background:${heatColor(agg.ppg, cumulativePpgMin, cumulativePpgMax)}">${agg.ppg.toFixed(1)}</td>
    </tr>`
    )
    .join("");

  return `
    <div class="chart-tabs">
      <button type="button" class="chart-tab active" data-chart-tab="by-span">By Span</button>
      <button type="button" class="chart-tab" data-chart-tab="cumulative">Cumulative</button>
    </div>
    <div class="chart-tab-panel" data-chart-panel="by-span">
      <div class="heatmap-table-wrap stay-scrollable">
        <table class="stat-table compact-mobile ownership-table" data-fold="-3,-1">
          <thead><tr><th>Owner</th><th>Span</th><th><span class="full-label">Games Owned</span><span class="short-label">Owned</span></th><th><span class="full-label">Games Started</span><span class="short-label">Started</span></th><th>PPG</th></tr></thead>
          <tbody>${spanRows}</tbody>
        </table>
      </div>
      <p class="heatmap-note">Sorted oldest to newest. The same manager can appear more than once if they owned, lost, and later re-acquired this player. PPG is colored relative to this player's own spans — yellow is their best, blue is their worst.</p>
    </div>
    <div class="chart-tab-panel" data-chart-panel="cumulative" style="display:none;">
      <div class="heatmap-table-wrap stay-scrollable">
        <table class="stat-table compact-mobile ownership-table">
          <thead><tr><th>Owner</th><th><span class="full-label">Games Owned</span><span class="short-label">Owned</span></th><th><span class="full-label">Games Started</span><span class="short-label">Started</span></th><th>PPG</th></tr></thead>
          <tbody>${cumulativeRows}</tbody>
        </table>
      </div>
      <p class="heatmap-note">Every span for the same manager combined into one line, sorted by games owned. PPG is colored relative to this player's own owners — yellow is their best, blue is their worst.</p>
    </div>`;
}

// "2021:05" (zero-padded week) so plain string comparison sorts
// chronologically, including across a season boundary.
function seasonWeekKey(season, week) {
  return `${season}:${String(week).padStart(2, "0")}`;
}

// Finds which ownership span a given (season, week) falls inside.
// Spans count in the single digits to low dozens even for a long
// career, so a linear scan per lookup is effectively free — no need
// for anything cleverer.
function buildSpanLookup(spans) {
  return function (season, week) {
    const key = seasonWeekKey(season, week);
    return spans.find((s) => seasonWeekKey(s.startSeason, s.startWeek) <= key && key <= seasonWeekKey(s.endSeason, s.endWeek)) || null;
  };
}

function renderCareerArc(player) {
  const t = player.totals;
  const gamesFA = t.gamesFA || 0;
  return `
    <div class="chart-tabs">
      <button type="button" class="chart-tab" data-chart-tab="owned">Owned (${t.gamesOwned})</button>
      <button type="button" class="chart-tab active" data-chart-tab="all">All (${t.gamesOwned + gamesFA})</button>
      <button type="button" class="chart-tab" data-chart-tab="starts">Starts (${t.gamesStarted})</button>
    </div>
    <div class="chart-tab-panel" data-chart-panel="owned" style="display:none;">
      ${careerArcSvg(player, "owned")}
    </div>
    <div class="chart-tab-panel" data-chart-panel="all">
      ${careerArcSvg(player, "all")}
    </div>
    <div class="chart-tab-panel" data-chart-panel="starts" style="display:none;">
      ${careerArcSvg(player, "starts")}
    </div>
    <div class="career-arc-legend">
      <span><span class="career-arc-legend-dot filled"></span>Started</span>
      <span><span class="career-arc-legend-dot hollow"></span>Benched</span>
      <span><span class="career-arc-legend-dot ring"></span>Career high</span>
      <span><span class="career-arc-legend-swatch"></span>Owner span</span>
      <span><span class="career-arc-legend-swatch fa"></span>Free agent (All view only)</span>
    </div>`;
}

/*
  The Career Arc chart: one point per game (not literal calendar time),
  colored background bands for each ownership span, filled dots for
  starts and hollow-ring dots for benched weeks, one larger ringed dot
  for the single career-high game, and a season-labeled x-axis. The
  y-axis is always a clean multiple-of-5 scale from 0 up — standardized
  across every player rather than auto-fit to each one's own range, so
  a glance at the axis alone tells you roughly how good a week was
  without needing to check the scale first. It only expands past 0-35
  when a player's own career high actually clears 35.

  Deliberately its own function rather than an extension of
  Charts.multiLineChart — this chart mixes variable-width labeled
  bands, per-point dot styling, and a single highlighted point in ways
  that don't fit the shared multi-series line chart's model.
*/
/*
  Approximates the actual rendered width available to the Career Arc
  chart, from the viewport alone — this runs before the chart's own
  markup exists in the DOM, so there's nothing to directly measure yet.
  Subtracts the site's own known chrome (the .wrap max-width cap and
  padding, plus the .panel's own padding) at whichever breakpoint
  applies, matching the values in styles.css. Not pixel-perfect for
  every edge case (a mid-resize this doesn't re-run for, an unusually
  narrow custom zoom level), but close enough that the chart fits its
  panel without scrolling in the common case, which is the goal.
*/
/*
  Approximates the actual rendered width available to the Career Arc
  chart. Where possible this measures the real DOM directly rather than
  guessing from CSS constants: #player-detail-view is already laid out
  (visible, at its final width) by the time this runs — see
  renderFromHash, which sets its display before building this chart's
  markup — so its clientWidth reliably reflects the page's own <main
  class="wrap"> padding without this function needing to know or guess
  that value itself. The only thing still hand-subtracted is the chrome
  this function's OWN caller adds around the chart (renderCareerArc
  wraps it in a second, nested <div class="wrap"><div class="panel">),
  since that markup doesn't exist in the DOM yet at measurement time.
  Falls back to a viewport-based estimate (including BOTH wrap layers)
  when there's no live DOM to measure — the test harness, or if this
  ever runs before #player-detail-view exists.
*/
function estimateChartContainerWidth(isMobileViewport) {
  const MAX_CONTENT_W = 1080; // matches --max-width in styles.css
  // This function's own <div class="wrap"><div class="panel"> around
  // the chart (see renderCareerArc) — padding + 1px border, both sides.
  const ownWrapChrome = isMobileViewport ? 10 * 2 + 14 * 2 + 1 * 2 : 20 * 2 + 22 * 2 + 1 * 2;

  const detailView = typeof document !== "undefined" && document.getElementById && document.getElementById("player-detail-view");
  if (detailView && detailView.clientWidth) {
    return Math.max(200, detailView.clientWidth - ownWrapChrome);
  }

  // Fallback: no live DOM to measure, so approximate from the viewport
  // instead, including the outer page wrap's own padding too (normally
  // covered for free by measuring #player-detail-view above).
  const outerWrapChrome = isMobileViewport ? 10 * 2 : 20 * 2;
  const viewportW = (typeof window !== "undefined" && window.innerWidth) || MAX_CONTENT_W;
  return Math.max(200, Math.min(MAX_CONTENT_W, viewportW) - outerWrapChrome - ownWrapChrome);
}

function careerArcSvg(player, mode) {
  const weekly = player.weekly || [];
  if (!weekly.length) return `<div class="empty-state">No weekly data on record.</div>`;

  const findSpan = buildSpanLookup(player.spans);
  const ownerColors = new Map();
  player.spans.forEach((s) => {
    if (!ownerColors.has(s.ownerId)) ownerColors.set(s.ownerId, MULTI_LINE_COLORS[ownerColors.size % MULTI_LINE_COLORS.length]);
  });

  const visible = weekly
    .map((w, i) => ({ ...w, i, span: findSpan(w.season, w.week) }))
    .filter((w) => {
      if (mode === "starts") return !!w.started;
      // "owned" excludes FA weeks; "owned: undefined" (older cached
      // data from before the FA feature existed) is treated as owned,
      // matching what it always implicitly meant back then.
      if (mode === "owned") return w.owned !== 0;
      return true; // "all" -- owned and FA weeks both
    });
  if (!visible.length) {
    const emptyMessage = mode === "starts" ? "No starts on record yet." : mode === "all" ? "No games on record yet." : "No owned games on record yet.";
    return `<div class="empty-state">${emptyMessage}</div>`;
  }

  const dataMax = Math.max(...weekly.map((w) => w.points));
  const yMax = Math.max(35, Math.ceil(dataMax / 5) * 5);
  const padL = 44,
    padR = 20,
    padT = 34,
    padB = 26,
    H = 316;
  // The chart's width now targets "the whole career visible at once,
  // no scrolling" over the previous approach of giving every point a
  // fixed 32px regardless of how many there were — on a 100+ game
  // career that meant a chart several screens wide. estimateChartWidth()
  // below approximates the actual rendered width of this panel from the
  // viewport, so the available space is used fully rather than picking
  // an arbitrary constant.
  // Desktop gets no minimum spacing floor at all: even the longest
  // career on record should compress down to fit rather than scroll.
  // Mobile keeps a small legibility floor (dots start touching below
  // this) — on the rare career long enough to hit it, that's the only
  // remaining case that still scrolls, and only by however much the
  // floor demands, not by the old fixed-32px-per-point amount.
  const isMobileViewport = typeof window !== "undefined" && window.innerWidth <= 720; // matches the site's own mobile breakpoint
  const containerW = estimateChartContainerWidth(isMobileViewport);
  const minStep = isMobileViewport ? 11 : 0;
  const targetInnerW = containerW - padL - padR;
  const naiveStep = visible.length > 1 ? targetInnerW / (visible.length - 1) : targetInnerW;
  const step = Math.max(minStep, naiveStep);
  const innerW = step * Math.max(1, visible.length - 1);
  const W = innerW + padL + padR;
  const innerH = H - padT - padB;
  const x = (i) => padL + i * step;
  const y = (v) => padT + innerH - (v / yMax) * innerH;
  // Only worth telling someone to scroll when this chart actually ended
  // up wider than its container (i.e. the mobile floor above kicked in
  // and won) — with the container-fit sizing above, that's now a rare
  // case (a very long career on a narrow phone) rather than the default.
  const isPannable = W > containerW + 1;

  // Bands are computed against the currently-VISIBLE (filtered)
  // sequence, so switching to "Starts" naturally narrows — or, for a
  // span where the player was only ever benched, fully removes — that
  // span's band, rather than showing a band with no points in it.
  //
  // The half-step extension on each side (so a band visually surrounds
  // its points rather than edge-aligning to them) would push the very
  // first and very last band past the chart's actual plot area — off
  // the left/right edge of the SVG canvas entirely for the first/last
  // point — clipping the owner-name label. Clamp both edges to the
  // plot area's own bounds (padL / W-padR) rather than the raw
  // half-step math.
  let bandsHtml = "";
  let cursor = 0;
  let crampedCount = 0;
  while (cursor < visible.length) {
    const span = visible[cursor].span;
    let end = cursor;
    while (end + 1 < visible.length && visible[end + 1].span === span) end++;
    const x0 = Math.max(padL, x(cursor) - step / 2);
    const x1 = Math.min(W - padR, x(end) + step / 2);
    const bandW = x1 - x0;
    const color = span ? ownerColors.get(span.ownerId) : "#55605C";
    bandsHtml += `<rect x="${x0.toFixed(1)}" y="${padT}" width="${bandW.toFixed(1)}" height="${innerH}" fill="${color}" opacity="0.12"></rect>`;
    // A free-agent stretch keeps the neutral gray band but gets no text
    // label at all -- the legend already explains what an unlabeled
    // gray band means, and a career with several such stretches would
    // otherwise print "UNOWNED" repeatedly, adding noise rather than
    // information.
    if (span) {
      const label = span.ownerName;
      // Character count stands in for rendered width: 10px semibold Inter runs a
      // little under 6.4px a character for these usernames, so this errs on the
      // roomy side. When a band's too narrow for its own label, alternate that
      // label's vertical position among the other cramped ones, so two short
      // consecutive spans (a player bouncing between rosters) don't print their
      // names directly on top of each other.
      const isCramped = label.length * 6.4 + 12 > bandW;
      const labelY = isCramped && crampedCount % 2 === 1 ? padT + 27 : padT + 15;
      if (isCramped) crampedCount++;
      bandsHtml += `<text x="${(x0 + 6).toFixed(1)}" y="${labelY}" font-family="Inter, sans-serif" font-size="10" font-weight="600" fill="${color}">${escapeHtml(
        label
      )}</text>`;
    }
    cursor = end + 1;
  }

  let gridHtml = "";
  for (let v = 0; v <= yMax; v += 5) {
    gridHtml += `<line x1="${padL}" y1="${y(v).toFixed(1)}" x2="${W - padR}" y2="${y(v).toFixed(1)}" stroke="#262D2B" stroke-width="1" opacity="${v === 0 ? 0.85 : 0.5}"></line>`;
    gridHtml += `<text x="${padL - 8}" y="${(y(v) + 3).toFixed(1)}" text-anchor="end" font-family="Inter, sans-serif" font-size="10" fill="#949E9A">${v}</text>`;
  }

  // Same "computed against the visible sequence" reasoning as the
  // bands above — a season the player never started in simply
  // shouldn't get an x-axis label on the Starts view.
  let xAxisHtml = "";
  let sCursor = 0;
  while (sCursor < visible.length) {
    const season = visible[sCursor].season;
    let end = sCursor;
    while (end + 1 < visible.length && visible[end + 1].season === season) end++;
    if (sCursor > 0) {
      xAxisHtml += `<line x1="${x(sCursor).toFixed(1)}" y1="${padT}" x2="${x(sCursor).toFixed(1)}" y2="${(padT + innerH).toFixed(1)}" stroke="#F3F2ED" stroke-width="1" stroke-dasharray="3,3" opacity="0.25"></line>`;
    }
    xAxisHtml += `<text x="${x(sCursor).toFixed(1)}" y="${padT + innerH + 18}" font-family="Inter, sans-serif" font-size="10" fill="#949E9A">${escapeHtml(String(season))}</text>`;
    sCursor = end + 1;
  }

  const highKey = player.careerHigh ? seasonWeekKey(player.careerHigh.season, player.careerHigh.week) : null;
  const linePath = visible.map((w, idx) => `${idx === 0 ? "M" : "L"}${x(idx).toFixed(1)},${y(w.points).toFixed(1)}`).join(" ");

  let dotsHtml = "";
  visible.forEach((w, idx) => {
    const color = w.span ? ownerColors.get(w.span.ownerId) : "#55605C";
    const isHigh = highKey && seasonWeekKey(w.season, w.week) === highKey;
    const cx = x(idx).toFixed(1);
    const cy = y(w.points).toFixed(1);
    if (isHigh) {
      dotsHtml += `<circle cx="${cx}" cy="${cy}" r="10" fill="none" stroke="#F3F2ED" stroke-width="2" opacity="0.85"></circle>`;
    }
    dotsHtml += `<circle cx="${cx}" cy="${cy}" r="${isHigh ? 5.5 : 4}" fill="${w.started ? color : "#0B0E0D"}" stroke="${color}" stroke-width="1.5"><title>${escapeHtml(
      String(w.season)
    )} Wk ${w.week}: ${w.points.toFixed(1)} pts (${w.started ? "started" : "benched"})</title></circle>`;
  });

  return `
    <div class="career-arc-scroll">
      <div class="career-arc-wrap" style="min-width:${W}px;">
        <svg viewBox="0 0 ${W} ${H}" width="100%" height="${H}" preserveAspectRatio="xMinYMin meet" role="img">
          <title>${escapeHtml(player.name)}'s career scoring arc</title>
          ${bandsHtml}
          ${gridHtml}
          ${xAxisHtml}
          <path fill="none" stroke="#F3F2ED" stroke-width="1.5" opacity="0.6" d="${linePath}"></path>
          ${dotsHtml}
        </svg>
      </div>
    </div>
    ${isPannable ? `<div class="scroll-hint-caption">← Swipe to explore the full career →</div>` : ""}`;
}

document.addEventListener("DOMContentLoaded", renderPlayers);
