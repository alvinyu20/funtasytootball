/*
  Newsletters are gone, Season stops calling an in-progress year "Final",
  Power Rankings' tables carry the sticky/playoff-line markup, and the nav and
  layout rules the pass depends on are still in the files.
*/
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const { loadSiteModules } = require("./helpers/site-env.js");

const ROOT = path.join(__dirname, "..");
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");
const pages = fs.readdirSync(ROOT).filter((f) => f.endsWith(".html"));

test("no page links to a newsletter page, and none of the newsletter files are left", () => {
  assert.ok(pages.length >= 10);
  for (const f of pages) {
    const html = read(f);
    assert.ok(!/newsletter/i.test(html), `${f} still mentions newsletters`);
  }
  for (const gone of ["newsletter.html", "newsletters.html", "js/newsletter.js", "js/newsletters.js", "data/newsletters.json", "data/newsletter.json"]) {
    assert.ok(!fs.existsSync(path.join(ROOT, gone)), `${gone} should be deleted`);
  }
  for (const f of fs.readdirSync(path.join(ROOT, "js")).filter((x) => x.endsWith(".js"))) {
    assert.ok(!/newsletter/i.test(read(path.join("js", f))), `js/${f} still mentions newsletters`);
  }
});

test("every page's nav has the same links in the same order", () => {
  const linksOf = (f) => [...read(f).matchAll(/<a class="nav-link[^"]*" href="([^"]+)"/g)].map((m) => m[1]);
  const reference = linksOf("index.html");
  assert.ok(reference.length >= 9);
  for (const f of pages) {
    const links = linksOf(f);
    if (!links.length) continue; // a standalone page with no site nav
    assert.deepStrictEqual(links, reference, `${f}'s nav differs from the home page's`);
  }
});

test("the links sit in the top bar from 1000px; below that a tab bar at the bottom opens them as a sheet", () => {
  const css = read("css/styles.css");
  assert.match(css, /@media \(min-width: 1000px\)\s*\{\s*\.nav-backdrop, \.tab-bar \{ display: none; \}/);
  assert.match(css, /@media \(max-width: 999\.98px\)\s*\{\s*:root \{ --tab-bar: 58px; \}/);
  assert.match(css, /body \{ padding-bottom: calc\(var\(--tab-bar\) \+ env\(safe-area-inset-bottom, 0px\)\); \}/, "the bar never covers the end of a page");
});

test("every page has the same tab bar (Home, Rankings, Season, League, Me) and marks where you are in both navs", () => {
  for (const f of pages) {
    const html = read(f);
    const bar = html.match(/<nav class="tab-bar"[\s\S]*?<\/nav>/)[0];
    assert.deepStrictEqual([...bar.matchAll(/<span>([^<]+)<\/span>/g)].map((m) => m[1]), ["Home", "Rankings", "Season", "League", "Me"], f);
    assert.strictEqual((bar.match(/tab-item[^"]* active/g) || []).length, 1, `${f}: one tab is lit`);
    const inTabs = bar.includes(`href="${f}"`);
    assert.ok(inTabs ? bar.includes(`active" href="${f}" aria-current="page"`) : /nav-toggle active/.test(bar), `${f}: its own tab, or League`);
    assert.ok(bar.includes('href="teams.html#me" data-me'), `${f}: Me goes to your own page`);
    const links = html.match(/<nav class="nav-drawer"[\s\S]*?<\/nav>/)[0];
    assert.strictEqual((links.match(/nav-link active/g) || []).length, 1, f);
    assert.ok(links.includes(`nav-link active" href="${f}" aria-current="page"`), f);
  }
});

test("every page in the menu has an icon and a line saying what it is for", () => {
  const { loadSiteModules, runInLoadedContext } = require("./helpers/site-env.js");
  const hints = JSON.parse(runInLoadedContext(loadSiteModules(["nav.js"]), "JSON.stringify(NAV_HINTS)"));
  assert.deepStrictEqual(Object.keys(hints).map((k) => `${k}.html`).sort(), pages.filter((f) => f !== "index.html").sort());
  Object.values(hints).forEach(([line, icon]) => assert.ok(line.length < 40 && icon.startsWith("<")));
});

test("the ten pages are grouped into five top-level items, two of them menus", () => {
  const links = read("index.html").match(/<nav class="nav-drawer"[\s\S]*?<\/nav>/)[0];
  assert.deepStrictEqual([...links.matchAll(/^        <li(?: class="([^"]*)")?>/gm)].map((m) => m[1] || "link"), ["link", "nav-group", "link", "link", "nav-group"]);
  assert.deepStrictEqual([...links.matchAll(/nav-group-btn"[^>]*>([^<]+)</g)].map((m) => m[1]), ["This Season", "League History"]);
  assert.strictEqual((links.match(/<a class="nav-link/g) || []).length, 10);
});

test("stacked panels get a gap, but panels inside a grid don't get extra margin on top of the grid gap", () => {
  const css = read("css/styles.css");
  assert.match(css, /\.panel \+ \.panel \{ margin-top: 24px; \}/);
  assert.match(css, /\.section-grid > \.panel,\s*\.player-boards > \.panel \{ margin-top: 0; \}/);
});

test("standingsLabel: an in-progress season is 'Standings · Through Week N', not 'Final Standings'", () => {
  const c = loadSiteModules(["config.js", "utils.js", "sleeper-api.js", "deep-history.js", "charts.js", "manual-history.js", "history-data.js", "season-data.js", "season.js"]);
  assert.strictEqual(c.standingsLabel({ season: 2026, status: "in_season", weeksPlayed: 5 }), "Standings · Through Week 5");
  assert.strictEqual(c.standingsLabel({ season: 2026, status: "in_season", weeksPlayed: 0 }), "Standings");
  assert.strictEqual(c.standingsLabel({ season: 2025, status: "complete", weeksPlayed: 14 }), "Final Standings");
  assert.strictEqual(c.standingsLabel({ season: "All-Time", status: "in_season", weeksPlayed: 3 }), "Final Standings");
  assert.strictEqual(c.standingsLabel({ season: 2026, status: "pre_draft", weeksPlayed: 0 }), "Standings");
});

test("featuredMatchupPair: the pair with the best combined record; the higher scorer is `a`; ties go to the first pair", () => {
  const c = loadSiteModules(["config.js", "utils.js"]);
  c.__RAW__ = [
    { roster_id: 1, matchup_id: 1, points: 80 },
    { roster_id: 2, matchup_id: 1, points: 100 },
    { roster_id: 3, matchup_id: 2, points: 90 },
    { roster_id: 4, matchup_id: 2, points: 70 },
    { roster_id: 5, matchup_id: null, points: 60 },
    { roster_id: 6, matchup_id: 3, points: 60 },
  ];
  c.__STAND__ = [
    { rosterId: 1, wins: 2 }, { rosterId: 2, wins: 1 },
    { rosterId: 3, wins: 4 }, { rosterId: 4, wins: 3 },
    { rosterId: 6, wins: 9 },
  ];
  const r = c.featuredMatchupPair(c.__RAW__, c.__STAND__);
  assert.deepStrictEqual([r.a.roster_id, r.b.roster_id], [3, 4]);
  assert.strictEqual(r.sa.wins, 4);
  const tied = c.featuredMatchupPair(c.__RAW__, [{ rosterId: 1, wins: 3 }, { rosterId: 2, wins: 3 }, { rosterId: 3, wins: 3 }, { rosterId: 4, wins: 3 }]);
  assert.deepStrictEqual([tied.a.roster_id, tied.b.roster_id], [2, 1], "first pair wins the tie, higher scorer first");
});

test("featuredMatchupPair: nothing posted (or only unpaired rows) is null; a team missing from the standings counts as 0 wins", () => {
  const c = loadSiteModules(["config.js", "utils.js"]);
  assert.strictEqual(c.featuredMatchupPair([], []), null);
  assert.strictEqual(c.featuredMatchupPair(null, null), null);
  assert.strictEqual(c.featuredMatchupPair([{ roster_id: 1, matchup_id: 1, points: 5 }], []), null, "one side only");
  const r = c.featuredMatchupPair([{ roster_id: 1, matchup_id: 1, points: 5 }, { roster_id: 2, matchup_id: 1, points: 6 }], []);
  assert.strictEqual(r.sa, null);
  assert.strictEqual(r.sb, null);
});

function fakeRow(overrides) {
  return {
    rosterId: 1, teamName: "T", username: "tee", wins: 5, losses: 4, ties: 0, record: "5-4", overallRecord: "40-32",
    avgPpg: 110, stdDev: 12, playoffPct: 60, byePct: 10, rosRank: 3, boom: 2, bust: 1, prScore: 4, powerRank: 1, luckRank: 2,
    finishDistribution: [40, 30, 20, 10], ...overrides,
  };
}

test("Power Rankings: Rank and Team lead the table, and the table and phone list are both on the page for CSS to choose between", () => {
  const c = loadSiteModules(["config.js", "utils.js", "power-rankings.js"]);
  const html = c.renderPowerTable({ rows: [fakeRow()] }, null);
  const heads = [...html.match(/<thead>[\s\S]*?<\/thead>/)[0].matchAll(/<th class="[^"]*">([^<]*)(?:<small>[^<]*<\/small>)?<\/th>/g)].map((m) => m[1]);
  assert.deepStrictEqual(heads.slice(0, 3), ["Rank", "Team", "PR Score"]);
  assert.ok(html.includes('class="pr-board"') && html.includes('class="pr-phone"'));
});

test("finish-probability grid: Team column stays pinned when the grid pans on a phone, and the grid sits in the scrolling wrapper", () => {
  const c = loadSiteModules(["config.js", "utils.js", "power-rankings.js"]);
  const rows = [fakeRow(), fakeRow({ rosterId: 2 }), fakeRow({ rosterId: 3 }), fakeRow({ rosterId: 4 })];
  const html = c.renderOddsTable({ rows, playoffTeams: 2, byeTeams: 0 });
  assert.ok(html.includes('class="heatmap-table-wrap stay-scrollable"') && html.includes('class="pr-odds"'));
  assert.ok(html.includes('class="pr-odds-team"'));
  const css = read("css/styles.css");
  assert.match(css, /table\.pr-odds th\.pr-odds-team,\s*table\.pr-odds td\.pr-odds-team \{ position: sticky; left: 0;/);
  const heads = [...html.matchAll(/<th class="rk">(\d+)<\/th>/g)].map((m) => m[1]);
  assert.deepStrictEqual(heads, ["1", "2", "3", "4"]);
  const firstRow = html.match(/<tbody><tr>([\s\S]*?)<\/tr>/)[1];
  assert.strictEqual((firstRow.match(/playoff-edge/g) || []).length, 1, "the cutoff line is drawn once per row");
  assert.ok(html.includes("pr-zone-row"));
});

test("Home's Standings: nine named columns for the wide table, a compact list for phones, and a button that swaps them", () => {
  const html = read("index.html");
  const head = html.match(/<table class="hs-table" id="home-standings">\s*<thead>([\s\S]*?)<\/thead>/)[1];
  const cols = [...head.matchAll(/<th class="(hs-[a-z]+)">([^<]+)<\/th>/g)].map((m) => [m[1], m[2]]);
  assert.deepStrictEqual(cols, [["hs-rank", "#"], ["hs-team", "Team"], ["hs-rec", "Record"], ["hs-form", "Form"], ["hs-pts", "Points · PF − PA"], ["hs-avg", "Avg/Wk"], ["hs-luck", "Luck"], ["hs-odds", "Playoffs"], ["hs-ros", "ROS"]]);
  assert.ok(!/SOS|All Play|All-Play/i.test(head), "no Strength of Schedule column, and 'Ovr' (not All Play) sits under the Record");
  assert.ok(html.includes('id="standings-list"') && html.includes('id="standings-more"'));
  const css = read("css/styles.css");
  assert.match(css, /\.hs-wrap \{ display: none; \}/, "phones start on the list");
  assert.match(css, /#standings-panel\.show-full \.hs-list \{ display: none; \}/);
  assert.match(css, /@media \(min-width: 1100px\) \{\s*\.hs-list \{ display: none; \}\s*\.hs-wrap \{ display: block; \}\s*#standings-more \{ display: none; \}/, "from 1100px the table is always shown and the button goes away");
});

test("Home layout: one column on a phone; from 1100px the Hot & Cold + Power Rankings pair and the games rise to match the desktop mock-up's order", () => {
  const css = read("css/styles.css");
  assert.match(css, /--max-width: 1200px;/, "every page shares one width");
  assert.match(css, /@media \(min-width: 1100px\) \{\s*\.home-pair \{ order: 1; \}\s*\.home-games \{ order: 2; \}\s*\.home-records \{ order: 3; \}\s*\.home-activity \{ order: 4; \}/);
  assert.match(css, /\.mu-card\[open\] \.mu-glance \{ display: none; \}/, "an opened phone card swaps its one-line series for the full comparison");
  const html = read("index.html");
  assert.match(html, /<main id="main">[\s\S]*<div class="home">/);
  ["home-top", "home-standings-block", "home-games", "home-pair", "home-records", "home-activity"].forEach((cls) => assert.ok(html.includes(cls), cls));
});

test("Home's matchup comparison bars only style their own bars, so the form dots beside them stay dots", () => {
  const css = read("css/styles.css");
  assert.match(css, /\.cmp-bar > i \{ display: block;/);
  assert.ok(!/\.cmp-bar i[ ,{.]/.test(css), "a descendant selector would squash the form dots into bars");
});

test("Home's CSS no longer carries the old matchup, ticker and Standings-toggle rules", () => {
  const css = read("css/styles.css");
  [/\.featured-matchup/, /\.matchup-list/, /\.matchup \.side/, /\.matchup-h2h/, /\.home-stack/, /\.last-week-panel/, /pulse-grid/, /\.table-more-btn/, /playoff-cutoff/, /compact-mobile\.home-standings/, /\.col-more/].forEach((re) =>
    assert.ok(!re.test(css), `leftover ${re}`)
  );
});

test("Home no longer has the From The Archives strip: no markup, no renderer, no styles (the season-awards data still feeds the Season and Teams pages)", () => {
  assert.ok(!/history-callout|history-strip|From The Archives/i.test(read("index.html")));
  const dashboard = read("js/dashboard.js");
  assert.ok(!/renderHistoryCallout|history-callout/.test(dashboard));
  assert.ok(!/SEASON_AWARDS_FILE/.test(dashboard), "Home no longer downloads season-awards.json for it");
  assert.ok(!/history-callout|history-strip/.test(read("css/styles.css")));
  assert.ok(/SEASON_AWARDS_FILE/.test(read("js/season.js")) && /SEASON_AWARDS_FILE/.test(read("js/teams.js")), "other pages still use the awards file");
});

test("a page has one name: its browser tab says what its HTML and its link preview say", () => {
  const { runInLoadedContext } = require("./helpers/site-env.js");
  const root = path.join(__dirname, "..");
  const js = { draft: "draft", history: "history", player: "player", "power-rankings": "power-rankings", records: "records", rivalries: "rivalries", teams: "teams", trades: "trades" };
  for (const [page, script] of Object.entries(js)) {
    const name = fs.readFileSync(path.join(root, `${page}.html`), "utf8").match(/<title>(.*) · Funtasy Tootball<\/title>/)[1];
    assert.ok(fs.readFileSync(path.join(root, "js", `${script}.js`), "utf8").includes(`document.title = tabTitle("${name}")`), page);
  }
  assert.strictEqual(runInLoadedContext(loadSiteModules(["config.js", "utils.js"]), 'tabTitle("Draft")'), "Draft · Funtasy Tootball");
});
