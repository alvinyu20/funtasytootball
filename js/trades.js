let ALL_TRADES = [];
const TRADES_PAGE = 20;
const TRADE_VIEW = { sort: "new", manager: "", season: "", trade: "", shown: TRADES_PAGE };

// The view lives in the address, so any of them can be sent to somebody:
//   #manager=artmane&year=2025&sort=big    #trade=<id> (one trade, open)
function tradeViewFromHash(hash) {
  const q = new URLSearchParams(String(hash || "").replace(/^#/, ""));
  const sort = q.get("sort");
  return { sort: ["big", "close"].includes(sort) ? sort : "new", manager: q.get("manager") || "", season: q.get("year") || "", trade: q.get("trade") || "" };
}

function tradeHash(view) {
  const q = new URLSearchParams();
  if (view.trade) q.set("trade", view.trade);
  else {
    if (view.manager) q.set("manager", view.manager);
    if (view.season) q.set("year", view.season);
    if (view.sort !== "new") q.set("sort", view.sort);
  }
  return String(q) ? `#${q}` : "";
}

async function renderTradesPage() {
  const errorBox = document.getElementById("trades-error");
  const progressBox = document.getElementById("progress-status");
  const filterBox = document.getElementById("trade-filter");
  const listBox = document.getElementById("trades-list");

  try {
    const [seasonChain, playerDirectory, injuriesData] = await Promise.all([
      SleeperAPI.getSeasonChain(LEAGUE_ID),
      SleeperAPI.getPlayerDirectory(),
      fetchJsonSafe(INJURIES_FILE, { players: {} }),
    ]);
    if (seasonChain.length === 0) {
      throw new Error("Couldn't load the league's seasons from Sleeper. Give it a minute and refresh the page.");
    }

    const latest = seasonChain[seasonChain.length - 1].league;
    document.title = (SITE_TITLE || latest.name || "League") + " — Trade History";

    progressBox.style.display = "block";
    const deepSeasons = await DeepHistory.buildAll(seasonChain, (season, status) => {
      progressBox.textContent = status === "cached" ? `${season} loaded from cache…` : status === "archived" ? `${season} loaded from backup…` : `Fetching ${season}…`;
    });
    progressBox.style.display = "none";

    ALL_TRADES = DeepHistory.buildTradeLog(seasonChain, deepSeasons, playerDirectory);
    attachTradeVerdicts(ALL_TRADES, Metrics.analyze(seasonChain, deepSeasons, playerDirectory, injuriesData));

    document.getElementById("sb-title").textContent = `${ALL_TRADES.length} Trade${ALL_TRADES.length === 1 ? "" : "s"}`;
    document.getElementById("sb-sub").textContent = ALL_TRADES.length
      ? "W is what a trade was worth in wins. Tap one for the players and points."
      : "No trades yet";

    if (ALL_TRADES.length) {
      filterBox.style.display = "";
      showTradeView(tradeViewFromHash(location.hash));
    } else {
      listBox.innerHTML = `<div class="empty-state">No trades recorded yet — check back once your league starts wheeling and dealing.</div>`;
    }
  } catch (err) {
    console.error(err);
    progressBox.style.display = "none";
    errorBox.textContent = "Couldn't load trade history — " + err.message;
    errorBox.style.display = "block";
  }
}

const tradeName = (team) => team.info.username || team.info.teamName;

// Who came out ahead: { state: "pending" | "even" | "won" | "none", label, gap, order }.
// gap is the winner's lead in wins; order is the sides, best first.
function tradeResult(trade) {
  const order = [...trade.teams];
  if (!trade.verdict || trade.teams.some((t) => !t.verdict)) return { state: "none", label: "", gap: null, order };
  if (trade.verdict.pending) return { state: "pending", label: "Pending", gap: null, order };
  order.sort((a, b) => b.verdict.wins - a.verdict.wins);
  const gap = order[0].verdict.wins - (order[1] ? order[1].verdict.wins : 0);
  if (gap < 0.1) return { state: "even", label: "Even", gap, order };
  return { state: "won", label: `${tradeName(order[0])} won${gap >= 1 ? " big" : ""}`, gap, order };
}

// The trades the controls ask for. Trades without a verdict go last when sorting by one.
function filterTrades(trades, view) {
  if (view.trade) return trades.filter((t) => String(t.transactionId) === view.trade);
  const list = trades.filter(
    (t) => (!view.season || String(t.season) === String(view.season)) && (!view.manager || t.teams.some((x) => tradeName(x).toLowerCase() === view.manager.toLowerCase()))
  );
  if (view.sort === "new") return list;
  const gap = new Map(list.map((t) => [t, tradeResult(t).gap]));
  const sign = view.sort === "big" ? -1 : 1;
  return list.sort((a, b) => (gap.get(a) == null) - (gap.get(b) == null) || (gap.get(a) == null ? 0 : sign * (gap.get(a) - gap.get(b))));
}

function tradeControlsHtml(trades) {
  const seasons = [...new Set(trades.map((t) => String(t.season)))].sort((a, b) => Number(b) - Number(a));
  const managers = [...new Set(trades.flatMap((t) => t.teams.map(tradeName)))].sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()));
  const option = (value, text, on) => `<option value="${escapeHtml(value)}"${on ? " selected" : ""}>${escapeHtml(text)}</option>`;
  const select = (id, label, all, values, current) =>
    `<select class="tr-select" id="${id}" aria-label="${label}">${option("", all, !current)}${values.map((v) => option(v, v, v.toLowerCase() === String(current).toLowerCase())).join("")}</select>`;
  if (TRADE_VIEW.trade) return `<button type="button" class="pill" data-all-trades>← All trades</button>`;
  return `
    <div class="tr-sorts" role="group" aria-label="Sort trades">${[["new", "Newest"], ["big", "Biggest wins"], ["close", "Closest"]]
      .map(([key, label]) => `<button type="button" class="pill${TRADE_VIEW.sort === key ? " on" : ""}" data-sort="${key}" aria-pressed="${TRADE_VIEW.sort === key}">${label}</button>`)
      .join("")}${justMePillHtml(managers)}</div>
    <div class="tr-selects">${select("trade-manager", "Manager", "All managers", managers, TRADE_VIEW.manager)}${select("trade-season", "Season", "All years", seasons, TRADE_VIEW.season)}</div>`;
}

// "Just me": the manager filter set to the picked team, in one tap.
function justMePillHtml(managers) {
  const me = typeof MyTeam === "undefined" ? null : MyTeam.get();
  const name = me && managers.find((m) => m.toLowerCase() === me.toLowerCase());
  if (!name) return "";
  const on = String(TRADE_VIEW.manager).toLowerCase() === name.toLowerCase();
  return `<button type="button" class="pill${on ? " on" : ""}" data-only="${on ? "" : escapeHtml(name)}" aria-pressed="${on}">Just me</button>`;
}

// Each trade gets its verdict from Metrics: what the trade did to each roster's
// best possible lineup from the trade on (the roster as it was against the roster
// without the players it received and with the ones it sent), plus FAAB at the
// league's own dollars-to-points rate. A trade is "Pending" until its season's
// regular season is over (the verdict only counts regular-season weeks).
function attachTradeVerdicts(trades, analysis) {
  const byId = new Map();
  analysis.contexts.forEach((ctx) => analysis.trades(ctx.season).forEach((t) => byId.set(String(t.transactionId), t)));
  trades.forEach((trade) => {
    const verdict = byId.get(String(trade.transactionId));
    if (!verdict) return;
    trade.verdict = verdict;
    trade.teams.forEach((team) => {
      team.verdict = verdict.sides.find((x) => x.rosterId === team.rosterId) || null;
    });
  });
}

function tradePlayerLine(p, verdict) {
  const detail = verdict ? verdict.receivedDetail.find((d) => d.playerId === p.playerId) : null;
  const tail = detail
    ? ` <span class="muted-inline">· ${detail.par >= 0 ? "+" : ""}${detail.par.toFixed(0)} pts above replacement</span>`
    : p.vbd != null
      ? ` <span class="muted-inline">· ${p.vbd >= 0 ? "+" : ""}${p.vbd.toFixed(1)} VBD</span>`
      : "";
  return `<li>${playerLinkHtml(p.playerId, playerPhotoHtml(p.playerId, p.name, "player-photo-xs"))}<span>${playerLinkHtml(p.playerId, escapeHtml(p.name))}${
    p.position ? ` <span class="muted-inline">(${escapeHtml(p.position)})</span>` : ""
  }${tail}</span></li>`;
}

// The verdict line for one side of a trade: net wins, and what it is made of.
function tradeVerdictHtml(team, trade) {
  const v = team.verdict;
  if (!v) return "";
  if (trade.verdict.pending) return `<div class="trade-verdict pending">Graded when the regular season ends</div>`;
  const sign = (n, d) => `${n >= 0 ? "+" : "−"}${Math.abs(n).toFixed(d)}`;
  const cls = v.wins > 0.005 ? "up" : v.wins < -0.005 ? "down" : "flat";
  const parts = [`lineup ${sign(v.lineupPoints, 1)} pts`];
  if (v.faabNet) parts.push(`FAAB ${v.faabNet > 0 ? "+" : "−"}$${Math.abs(v.faabNet)} (${sign(v.faabPoints, 1)} pts)`);
  return `<div class="trade-verdict ${cls}"><span class="trade-net">${winsText(v.wins)}</span><span class="muted-inline">${parts.join(" · ")}${v.startedWeeks ? ` · started ${v.startedWeeks} wk` : ""}</span></div>`;
}

const winsText = (n) => `${n >= 0 ? "+" : "−"}${Math.abs(n).toFixed(2)} W`;

// "Got Bijan Robinson, Puka Nacua +2 more"
function tradeGotText(team) {
  const items = [...team.received.players.map((p) => p.name), ...team.received.picks.map((p) => `${p} pick`), ...(team.received.faab ? [`$${team.received.faab} FAAB`] : [])];
  if (!items.length) return "Got nothing back";
  return `Got ${items.slice(0, 2).join(", ")}${items.length > 2 ? ` +${items.length - 2} more` : ""}`;
}

// Where a trade leads: the two managers' rivalry, its season, and its own address.
function tradeLinksHtml(trade, order) {
  const ids = order.map((t) => t.info.userId);
  const pair = order.length === 2 && ids[0] && ids[1] ? `<a href="rivalries.html#${ids[0]}-vs-${ids[1]}">${escapeHtml(tradeName(order[0]))} vs ${escapeHtml(tradeName(order[1]))}</a>` : "";
  const own = trade.transactionId ? `<button type="button" data-copy-link="#trade=${escapeHtml(String(trade.transactionId))}">Copy link</button>` : "";
  return `${pair}<a href="season.html#${escapeHtml(String(trade.season))}">${escapeHtml(String(trade.season))} season</a>${own}`;
}

// One line per side, winner first; everything else waits for a tap.
function renderTradeCard(trade) {
  const result = tradeResult(trade);
  const graded = result.state === "even" || result.state === "won";
  const lines = result.order
    .map((t, i) => {
      const name = tradeName(t);
      const tone = result.state === "won" ? (i === 0 ? " won" : " lost") : "";
      return `<span class="tr-line${tone}">${avatarHtml(name)}<span class="tr-who"><span class="tr-name" data-username="${escapeHtml(name)}">${escapeHtml(name)}</span><span class="tr-got">${escapeHtml(tradeGotText(t))}</span></span>${graded ? `<b class="tr-w">${winsText(t.verdict.wins)}</b>` : ""}</span>`;
    })
    .join("");
  const sides = result.order
    .map((t) => {
      const items = [
        ...t.received.players.map((p) => tradePlayerLine(p, t.verdict)),
        ...t.received.picks.map((p) => `<li>${escapeHtml(p)} pick</li>`),
        ...(t.received.faab ? [`<li>$${t.received.faab} FAAB</li>`] : []),
      ].join("");
      return `
      <div class="trade-side">
        <div class="trade-received-label">${escapeHtml(tradeName(t))} received</div>
        <ul class="trade-item-list">${items || "<li>—</li>"}</ul>
        ${tradeVerdictHtml(t, trade)}
      </div>`;
    })
    .join("");

  return `
    <details class="trade-card"${TRADE_VIEW.trade ? " open" : ""}>
      <summary>
        <span class="tr-top"><span class="tr-when">${escapeHtml(String(trade.season))} · Week ${trade.week}</span>${result.label ? `<span class="tr-result ${result.state}">${escapeHtml(result.label)}</span>` : ""}</span>
        ${lines}
      </summary>
      <div class="trade-sides">${sides}</div>
      <div class="tr-next">${tradeLinksHtml(trade, result.order)}</div>
    </details>`;
}

function renderList() {
  const list = filterTrades(ALL_TRADES, TRADE_VIEW);
  const left = list.length - TRADE_VIEW.shown;
  document.getElementById("sb-title").textContent = `${list.length} Trade${list.length === 1 ? "" : "s"}`;
  document.getElementById("trades-list").innerHTML = list.length
    ? `<div class="tr-list">${list.slice(0, TRADE_VIEW.shown).map(renderTradeCard).join("")}</div>${left > 0 ? `<button type="button" class="pill tr-more">Show ${Math.min(left, TRADES_PAGE)} more of ${left}</button>` : ""}`
    : `<div class="empty-state">No trades match.</div>`;
}

function showTradeView(change) {
  // After Back, as many as were showing.
  const before = typeof SitePlace === "undefined" ? 0 : SitePlace.kept("trades");
  Object.assign(TRADE_VIEW, { shown: before || TRADES_PAGE }, change);
  document.getElementById("trade-filter").innerHTML = tradeControlsHtml(ALL_TRADES);
  renderList();
}

function changeTradeView(change) {
  showTradeView(change);
  history.replaceState(history.state, "", tradeHash(TRADE_VIEW) || location.pathname);
  if (typeof SiteLinks !== "undefined") SiteLinks.refresh();
}

function bindTradeControls() {
  window.addEventListener("hashchange", () => ALL_TRADES.length && showTradeView(tradeViewFromHash(location.hash)));
  document.getElementById("trade-filter").addEventListener("click", (e) => {
    const pill = e.target.closest("[data-sort]");
    if (pill) changeTradeView({ sort: pill.dataset.sort });
    const only = e.target.closest("[data-only]");
    if (only) changeTradeView({ manager: only.dataset.only });
    if (e.target.closest("[data-all-trades]")) changeTradeView({ trade: "" });
  });
  document.getElementById("trade-filter").addEventListener("change", (e) => {
    if (e.target.id === "trade-manager") changeTradeView({ manager: e.target.value });
    if (e.target.id === "trade-season") changeTradeView({ season: e.target.value });
  });
  document.getElementById("trades-list").addEventListener("click", (e) => {
    if (!e.target.closest(".tr-more")) return;
    TRADE_VIEW.shown += TRADES_PAGE;
    if (typeof SitePlace !== "undefined") SitePlace.keep("trades", TRADE_VIEW.shown);
    renderList();
  });
}

document.addEventListener("DOMContentLoaded", () => {
  bindTradeControls();
  renderTradesPage();
});
