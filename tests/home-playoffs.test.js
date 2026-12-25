/*
  Home in the playoffs (added 2026-12-08). In a playoff week Sleeper pairs every
  team, the consolation games included; the winners bracket names the real ones.
  Checked against the league's real 2025 bracket (6-team, byes for seeds 1 and 2,
  playoffs from Week 15): Week 15 quarterfinals 8 v 7 and 4 v 9; Week 16
  semifinals 1 v 7 and 10 v 4 plus the 5th-place game 8 v 9; Week 17 the
  championship 1 v 10 and the 3rd-place game 7 v 4.
*/
const test = require("node:test");
const assert = require("node:assert");
const path = require("node:path");
const { loadSiteModules, runInLoadedContext } = require("./helpers/site-env.js");

const ARCHIVE = require(path.join(__dirname, "..", "data", "sleeper-archive", "2025.json"));
const ctx = () => loadSiteModules(["config.js", "utils.js", "my-team.js", "sleeper-api.js", "deep-history.js", "dashboard.js"]);
const run = (c, code) => runInLoadedContext(c, code);
const json = (c, code) => JSON.parse(runInLoadedContext(c, `JSON.stringify(${code})`));
const storageStub = (initial) => {
  const data = new Map(initial ? [["funtasy.myTeam", initial]] : []);
  return { getItem: (k) => (data.has(k) ? data.get(k) : null), setItem: (k, v) => data.set(k, String(v)), removeItem: (k) => data.delete(k) };
};
const weekRows = (week) => ARCHIVE.weeks.find((w) => w.week === week).matchups.map((m) => ({ roster_id: m.roster_id, matchup_id: m.matchup_id, points: m.points }));
const labelsOf = (c, week) => json(c, `[...playoffGameLabels(__b, 15, ${week}, 0).entries()].map(([k, v]) => [k, v.label, v.kind])`);

function playoffHome(c, week, me) {
  c.localStorage = storageStub(me);
  c.__b = ARCHIVE.bracket;
  c.__league = { ...ARCHIVE.league, status: "in_season" };
  c.__rosters = ARCHIVE.rosters;
  c.__users = ARCHIVE.users;
  run(
    c,
    `HOME.league = __league; HOME.week = ${week}; HOME.completed = ${week - 1}; HOME.playoffStart = 15; HOME.bracket = __b;
     HOME.standings = SleeperAPI.buildStandings(__rosters, __users);`
  );
}

test("playoffGameLabels: every game of the real 2025 bracket is named after its round, in the week it was played", () => {
  const c = ctx();
  c.__b = ARCHIVE.bracket;
  assert.deepStrictEqual(labelsOf(c, 14), [], "Week 14 is the regular season");
  assert.deepStrictEqual(labelsOf(c, 15).sort(), [["4-9", "Quarterfinal", "title"], ["7-8", "Quarterfinal", "title"]]);
  assert.deepStrictEqual(labelsOf(c, 16).sort(), [["1-7", "Semifinal", "title"], ["4-10", "Semifinal", "title"], ["8-9", "5th place game", "place"]]);
  assert.deepStrictEqual(labelsOf(c, 17).sort(), [["1-10", "Championship", "title"], ["4-7", "3rd place game", "place"]]);
});

test("playoffGameLabels: the championship sorts before the 3rd-place game, semifinals before the 5th-place game", () => {
  const c = ctx();
  c.__b = ARCHIVE.bracket;
  const order = (week, key) => run(c, `playoffGameLabels(__b, 15, ${week}, 0).get("${key}").order`);
  assert.ok(order(17, "1-10") < order(17, "4-7"));
  assert.ok(order(16, "1-7") === order(16, "4-10") && order(16, "4-10") < order(16, "8-9"));
});

test("playoffGameLabels: an 8-team bracket's games that only lead to 5th place are consolation games", () => {
  const c = ctx();
  // QF 1-4 (week 15), SF 5-6, consolation 7-8 (losers of the QFs, week 16), final 9, 3rd 10, 5th 11 (week 17).
  c.__b = [
    { m: 1, r: 1, t1: 1, t2: 8, w: 1, l: 8 }, { m: 2, r: 1, t1: 4, t2: 5, w: 4, l: 5 }, { m: 3, r: 1, t1: 2, t2: 7, w: 2, l: 7 }, { m: 4, r: 1, t1: 3, t2: 6, w: 3, l: 6 },
    { m: 5, r: 2, t1_from: { w: 1 }, t2_from: { w: 2 }, w: 1, l: 4 }, { m: 6, r: 2, t1_from: { w: 3 }, t2_from: { w: 4 }, w: 2, l: 3 },
    { m: 7, r: 2, t1_from: { l: 1 }, t2_from: { l: 2 }, w: 5, l: 8 }, { m: 8, r: 2, t1_from: { l: 3 }, t2_from: { l: 4 }, w: 6, l: 7 },
    { m: 9, r: 3, p: 1, t1_from: { w: 5 }, t2_from: { w: 6 } }, { m: 10, r: 3, p: 3, t1_from: { l: 5 }, t2_from: { l: 6 } }, { m: 11, r: 3, p: 5, t1_from: { w: 7 }, t2_from: { w: 8 } },
  ];
  assert.deepStrictEqual(labelsOf(c, 15).map((x) => x[1]), ["Quarterfinal", "Quarterfinal", "Quarterfinal", "Quarterfinal"]);
  assert.deepStrictEqual(labelsOf(c, 16).sort(), [["1-4", "Semifinal", "title"], ["2-3", "Semifinal", "title"], ["5-8", "Consolation", "consolation"], ["6-7", "Consolation", "consolation"]]);
  assert.deepStrictEqual(labelsOf(c, 17).sort(), [["1-2", "Championship", "title"], ["3-4", "3rd place game", "place"], ["5-6", "5th place game", "place"]]);
});

test("playoffLabelFor: a pairing the winners bracket doesn't hold is a consolation game; the regular season has no label", () => {
  const c = ctx();
  c.__b = ARCHIVE.bracket;
  run(c, `__l = playoffGameLabels(__b, 15, 16, 0)`);
  assert.strictEqual(run(c, `playoffLabelFor(__l, 16, 15, { roster_id: 7 }, { roster_id: 1 }).label`), "Semifinal", "either order of the two rows");
  const cons = json(c, `playoffLabelFor(__l, 16, 15, { roster_id: 2 }, { roster_id: 6 })`);
  assert.strictEqual(cons.label, "Consolation");
  assert.strictEqual(cons.kind, "consolation");
  assert.ok(cons.order > run(c, `__l.get("8-9").order`), "consolation games sort last");
  assert.strictEqual(run(c, `playoffLabelFor(__l, 14, 15, { roster_id: 2 }, { roster_id: 6 })`), null);
  assert.strictEqual(run(c, `playoffLabelFor(new Map(), 16, null, { roster_id: 2 }, { roster_id: 6 })`), null, "no playoff start known");
});

test("bracketRoundWeeks: one week a round, a two-week final, or two weeks a round", () => {
  const c = ctx();
  assert.deepStrictEqual(json(c, `[1, 2, 3].map((r) => bracketRoundWeeks(r, 3, 15, 0))`), [[15], [16], [17]]);
  assert.deepStrictEqual(json(c, `[1, 2].map((r) => bracketRoundWeeks(r, 2, 15, 1))`), [[15], [16, 17]]);
  assert.deepStrictEqual(json(c, `[1, 2].map((r) => bracketRoundWeeks(r, 2, 14, 2))`), [[14, 15], [16, 17]]);
});

test("regularSeasonWeeks: playoff weeks are left out; a league with no playoff start keeps everything", () => {
  const c = ctx();
  const weeks = JSON.stringify([14, 15, 16].map((week) => ({ week })));
  assert.deepStrictEqual(json(c, `regularSeasonWeeks(${weeks}, 15).map((w) => w.week)`), [14]);
  assert.deepStrictEqual(json(c, `regularSeasonWeeks(${weeks}, null).map((w) => w.week)`), [14, 15, 16]);
});

test("This Week in a playoff week: games carry their round, bracket games come first, consolation games last, and no playoff/bye odds rows", () => {
  const c = ctx();
  playoffHome(c, 16);
  run(c, `HOME.powerByRoster = new Map(HOME.standings.map((t, i) => [t.rosterId, { rosterId: t.rosterId, powerRank: i + 1, playoffPct: 50, byePct: 20 }]))`);
  c.__m = weekRows(14);
  run(c, `HOME.week = 14; renderMatchupsAndFeatured(__m, HOME.standings, 14)`);
  assert.ok(/cmp-label">Playoffs</.test(c.document.getElementById("matchups-list").innerHTML), "the regular season still shows the odds rows");
  c.__m = weekRows(16);
  run(c, `HOME.week = 16; renderMatchupsAndFeatured(__m, HOME.standings, 16)`);
  const list = c.document.getElementById("matchups-list").innerHTML;
  const at = (s) => list.indexOf(s);
  assert.ok(at(">Semifinal<") >= 0 && at(">5th place game<") > at(">Semifinal<") && at(">Consolation<") > at(">5th place game<"));
  assert.strictEqual((list.match(/>Semifinal</g) || []).length, 2);
  assert.strictEqual((list.match(/>Consolation</g) || []).length, 2, "the other four teams play two consolation games");
  assert.ok(list.includes("playoff-title") && list.includes("playoff-consolation"));
  assert.ok(!/cmp-label">Playoffs</.test(list) && !/cmp-label">Bye</.test(list));
  assert.ok(!/cmp-label">Playoffs</.test(c.document.getElementById("featured-matchup-panel").innerHTML), "nor on the Featured Matchup");
});

test("Featured Matchup in the playoffs: a semifinal in Week 16, the championship in Week 17, never a consolation game", () => {
  const c = ctx();
  playoffHome(c, 16);
  // Give the consolation pair (2 v 6) and the 3rd-place pair (4 v 7) the best records
  // in the league, so "best combined record" alone would feature them.
  run(c, `HOME.standings.forEach((t) => { if ([2, 6, 4, 7].includes(t.rosterId)) t.wins = 14; })`);
  c.__m = weekRows(16);
  run(c, `renderMatchupsAndFeatured(__m, HOME.standings, 16)`);
  const feat = c.document.getElementById("featured-matchup-panel").innerHTML;
  const users = /data-users="([^"]*)"/.exec(feat)[1].split("|");
  const ids = users.map((u) => ARCHIVE.rosters.find((r) => ARCHIVE.users.find((x) => x.user_id === r.owner_id).display_name.toLowerCase() === u).roster_id).sort((a, b) => a - b);
  assert.ok(["1-7", "4-10"].includes(ids.join("-")), `featured ${ids.join("-")} is a semifinal`);
  assert.ok(c.document.getElementById("featured-note").innerHTML.includes("Semifinal · Best combined record"));

  playoffHome(c, 17);
  run(c, `HOME.standings.forEach((t) => { if ([4, 7].includes(t.rosterId)) t.wins = 14; })`);
  c.__m = weekRows(17);
  run(c, `renderMatchupsAndFeatured(__m, HOME.standings, 17)`);
  assert.ok(c.document.getElementById("featured-note").innerHTML.includes("Championship"));
  const champ = c.document.getElementById("featured-matchup-panel").innerHTML;
  const names = [1, 10].map((id) => ARCHIVE.users.find((u) => u.user_id === ARCHIVE.rosters.find((r) => r.roster_id === id).owner_id).display_name.toLowerCase());
  assert.ok(names.every((n) => champ.toLowerCase().includes(`data-username="${n}"`)), "the two finalists");
});

test("Last Week in the playoffs: the scoreboard names each game's round; the regular season is unchanged", () => {
  const c = ctx();
  playoffHome(c, 17);
  c.__m = weekRows(16);
  run(c, `renderLastWeekMatchups(__m, HOME.standings, 16)`);
  const list = c.document.getElementById("last-week-matchups-list").innerHTML;
  assert.ok(list.indexOf(">Semifinal<") >= 0 && list.indexOf(">Consolation<") > list.indexOf(">5th place game<"));

  playoffHome(c, 15);
  c.__m = weekRows(14);
  run(c, `renderLastWeekMatchups(__m, HOME.standings, 14)`);
  assert.ok(!/lw-round/.test(c.document.getElementById("last-week-matchups-list").innerHTML), "Week 14 was the regular season");
});

test("My Team card in the playoffs: the round in front of the game, a first-round bye, and no game once a team is done", () => {
  const c = ctx();
  const userOf = (id) => ARCHIVE.users.find((u) => u.user_id === ARCHIVE.rosters.find((r) => r.roster_id === id).owner_id).display_name;
  const line = (week, rosterId) => {
    playoffHome(c, week, userOf(rosterId));
    c.__m = weekRows(week);
    run(c, `HOME.rawMatchups = __m`);
    return run(c, `myTeamNextLine(myTeamModel())`);
  };
  const card = (week, rosterId) => (line(week, rosterId), run(c, `myTeamCardHtml(myTeamModel())`));
  assert.ok(card(16, 1).includes("Semifinal · Week 16") && card(16, 1).includes("ph-teams"), "a playoff game is the whole card");
  assert.ok(card(16, 2).includes("Consolation · Week 16"));
  assert.ok(!card(17, 2).includes("ph-teams"), "no game, no big card");
  assert.strictEqual(line(15, 1), "Week 15 · first-round bye.");
  assert.strictEqual(line(17, 2), "Week 17 · no game this week.");
  playoffHome(c, 16, userOf(1));
  c.__m = weekRows(16).map((m) => (m.roster_id === 1 || m.roster_id === 7 ? { ...m, matchup_id: null } : m));
  run(c, `HOME.rawMatchups = __m`);
  assert.strictEqual(run(c, `myTeamNextLine(myTeamModel())`), "Week 16 · no game this week.", "a first-round bye is a Week 15 thing only");
});

test("Header and Hot & Cold in the playoffs", () => {
  const c = ctx();
  playoffHome(c, 16);
  run(c, `renderLeaguePulse()`);
  assert.strictEqual(c.document.getElementById("sb-sub").textContent, "Week 16 · Playoffs");
  run(c, `renderStreaksPanel([{ rosterId: 1, teamName: "A", username: "a", result: "W", length: 3 }])`);
  assert.ok(c.document.getElementById("streaks-panel").innerHTML.includes("How the regular season ended"));
  playoffHome(c, 12);
  run(c, `renderStreaksPanel([{ rosterId: 1, teamName: "A", username: "a", result: "W", length: 3 }])`);
  assert.ok(!c.document.getElementById("streaks-panel").innerHTML.includes("How the regular season ended"));
});

test("Home's Standings, form dots and Hot & Cold are built from regular-season weeks only", () => {
  const src = require("node:fs").readFileSync(path.join(__dirname, "..", "js", "dashboard.js"), "utf8");
  const detail = src.slice(src.indexOf("async function renderSeasonDetail("));
  assert.match(detail, /const finishedWeeks = regularSeasonWeeks\(onlyCompletedWeeks\(deep\.weeks, HOME\.completed\), HOME\.playoffStart\)/);
  const load = src.slice(src.indexOf("async function renderDashboard("), src.indexOf("function completedWeekCount("));
  assert.match(load, /isPlayoffWeek\(week, HOME\.playoffStart\) \? SleeperAPI\.getWinnersBracket\(LEAGUE_ID\)/, "the bracket is only fetched in the playoffs");
});

// ---- freshness chips once the regular season is over ----------------------------------------------
test("freshnessChipHtml: a snapshot through the last regular-season week is final in the playoffs, not behind", () => {
  const c = ctx();
  const chip = (o) => run(c, `freshnessChipHtml(${JSON.stringify(o)})`);
  const base = { label: "Snapshot", through: 14, note: "updates with each ROS refresh", finalNote: "final regular season" };
  const final = chip({ ...base, current: 17, lastRegularWeek: 14 });
  assert.ok(final.includes("fresh-snap") && final.includes("final regular season") && !final.includes("updates with each ROS refresh"));
  assert.ok(chip({ ...base, current: 17 }).includes("fresh-behind"), "without the league's last regular week it is the old rule");
  const missed = chip({ ...base, through: 12, current: 16, lastRegularWeek: 14 });
  assert.ok(missed.includes("fresh-behind") && missed.includes("updates with each ROS refresh"), "a snapshot that stopped short of Week 14 is still behind");
  const inSeason = chip({ ...base, through: 12, current: 13, lastRegularWeek: 14 });
  assert.ok(inSeason.includes("fresh-snap") && inSeason.includes("updates with each ROS refresh"), "the regular season is unchanged");
});

test("Home chips in the playoffs: Playoff odds and the Power Rankings snapshot say final; the ROS chip doesn't go stale", () => {
  const c = ctx();
  playoffHome(c, 16);
  run(c, `HOME.nowMs = Date.parse("2026-12-30T12:00:00Z"); HOME.teamStrength = { asOf: "2026-12-15", teams: {} }; HOME.snapshot = { season: "2026", week: 14, preseason: false, rows: [] }; renderStandingsNotes();`);
  const notes = c.document.getElementById("ros-note").innerHTML;
  assert.ok(!notes.includes("fresh-behind"), notes);
  assert.ok(notes.includes("Playoff odds · Through Week 14 · final") && notes.includes("FantasyPros · final"));

  playoffHome(c, 12);
  run(c, `HOME.nowMs = Date.parse("2026-12-30T12:00:00Z"); HOME.teamStrength = { asOf: "2026-12-01", teams: {} }; HOME.snapshot = { season: "2026", week: 9, preseason: false, rows: [] }; renderStandingsNotes();`);
  const regular = c.document.getElementById("ros-note").innerHTML;
  assert.ok(regular.includes("fresh-behind") && !regular.includes("final"), "in the regular season stale data still shows as stale");
});

test("Power Rankings page and script: the snapshot records the last regular-season week, and the page's chip uses it", () => {
  const fs = require("node:fs");
  const script = fs.readFileSync(path.join(__dirname, "..", "scripts", "update-power-rankings.js"), "utf8");
  assert.match(script.slice(script.indexOf("const snapshot = {")), /^\s*lastRegularWeek,/m);
  const page = fs.readFileSync(path.join(__dirname, "..", "js", "power-rankings.js"), "utf8");
  const fn = page.slice(page.indexOf("function snapshotChip("), page.indexOf("function snapshotChip(") + 700);
  assert.match(fn, /lastRegularWeek: snapshot\.lastRegularWeek/);
});

test("isLeagueLive: Sleeper's playoff word counts as in season, and only a season not started or finished does not", () => {
  const c = ctx();
  const live = (status) => run(c, `isLeagueLive(${JSON.stringify({ status })})`);
  ["in_season", "post_season"].forEach((s) => assert.strictEqual(live(s), true, s));
  ["pre_draft", "drafting", "complete", "", undefined].forEach((s) => assert.strictEqual(live(s), false, String(s)));
  assert.strictEqual(run(c, "isLeagueLive(null)"), false);
});

test("seasonClock: one week count for the whole season, though Sleeper's starts over in the preseason and the NFL playoffs", () => {
  const c = ctx();
  const week = (state) => run(c, `SleeperAPI.seasonClock(${JSON.stringify(state)}).week`);
  assert.strictEqual(week({ season_type: "regular", week: 16 }), 16);
  assert.strictEqual(week({ season_type: "pre", week: 3 }), 1, "August: Week 1 is still to come");
  assert.strictEqual(week({ season_type: "post", week: 1 }), 19, "January: every fantasy week is behind us");
  assert.strictEqual(week({ season_type: "off", week: 0 }), 0);
  assert.strictEqual(run(c, "SleeperAPI.seasonClock(null)"), null);
});

test("no page waits for the status \"in_season\" by name, so the playoffs can't empty one", () => {
  const fs = require("node:fs");
  const dir = path.join(__dirname, "..", "js");
  const waiting = fs.readdirSync(dir).filter((f) => f.endsWith(".js") && /[!=]==?\s*["']in_season["']/.test(fs.readFileSync(path.join(dir, f), "utf8")));
  assert.deepStrictEqual(waiting, []);
});

// ---- finished rounds, settled from the scores -----------------------------------------------------
const undecided = () => ARCHIVE.bracket.map((g) => {
  const out = { ...g, w: null, l: null };
  if (g.t1_from) out.t1 = null;
  if (g.t2_from) out.t2 = null;
  return out;
});

test("settleBracket: finished weeks decide their games and send the winners on, exactly as Sleeper ends up writing it", () => {
  const c = ctx();
  c.__b = undecided();
  c.__rows = [15, 16, 17].map((w) => [w, weekRows(w)]);
  const settled = (through) => json(c, `SleeperAPI.settleBracket(__b, new Map(__rows), { playoffStart: 15, roundType: 0, through: ${through} })`);
  const real = (g) => ARCHIVE.bracket.find((x) => x.m === g.m);
  settled(17).forEach((g) => assert.deepStrictEqual([g.t1, g.t2, g.w, g.l], [real(g).t1, real(g).t2, real(g).w, real(g).l], `game ${g.m}`));
  const half = settled(15);
  assert.ok(half.filter((g) => g.r === 1).every((g) => g.w != null), "the first round is over");
  assert.ok(half.filter((g) => g.r === 2).every((g) => g.w == null && g.t1 != null && g.t2 != null), "the second is known but not played");
  assert.ok(settled(14).every((g) => g.w == null));
  assert.ok(json(c, "__b").every((g) => g.w == null), "the bracket it was given is untouched");
});

test("settleBracket: a tie or a missing score decides nothing", () => {
  const c = ctx();
  c.__b = undecided();
  const first = c.__b.find((g) => g.r === 1);
  const settle = (rows) => {
    c.__rows = [[15, rows]];
    return json(c, `SleeperAPI.settleBracket(__b, new Map(__rows), { playoffStart: 15, through: 15 })`).find((g) => g.m === first.m).w;
  };
  assert.strictEqual(settle([{ roster_id: first.t1, points: 100 }, { roster_id: first.t2, points: 100 }]), null);
  assert.strictEqual(settle([{ roster_id: first.t1, points: 100 }]), null);
  assert.strictEqual(settle([{ roster_id: first.t1, points: 100 }, { roster_id: first.t2, points: 90 }]), first.t1);
});

test("titleAlive: the byes and the winners, never a consolation team", () => {
  const c = ctx();
  c.__b = undecided();
  c.__rows = [[15, weekRows(15)]];
  assert.deepStrictEqual(json(c, `[...SleeperAPI.titleAlive(SleeperAPI.settleBracket(__b, new Map(__rows), { playoffStart: 15, through: 15 }))].sort((a, b) => a - b)`), [1, 4, 7, 10]);
  c.__b = ARCHIVE.bracket;
  assert.strictEqual(json(c, `[...SleeperAPI.titleAlive(__b)]`).length, 1, "one champion");
  assert.strictEqual(run(c, `SleeperAPI.titleAlive([])`), null);
});

test("pairFromBracket: bracket games get paired between rounds; rows Sleeper has paired are left alone", () => {
  const c = ctx();
  c.__b = ARCHIVE.bracket;
  c.__m = weekRows(16).map((m) => ({ ...m, matchup_id: null }));
  const pairs = json(c, `matchupPairs(SleeperAPI.pairFromBracket(__m, __b, 16, { playoffStart: 15 })).map((p) => p.map((m) => m.roster_id).sort((a, b) => a - b).join("-")).sort()`);
  assert.deepStrictEqual(pairs, ["1-7", "4-10", "8-9"]);
  c.__m = weekRows(16);
  assert.ok(run(c, `SleeperAPI.pairFromBracket(__m, __b, 16, { playoffStart: 15 }) === __m`));
});

test("Road to the Title: this round's games, and the round after it", () => {
  const c = ctx();
  playoffHome(c, 16);
  c.__open = undecided();
  c.__rows = [[15, weekRows(15)]];
  run(c, `HOME.playoffRows = new Map(__rows); HOME.bracket = SleeperAPI.settleBracket(__open, HOME.playoffRows, { playoffStart: 15, through: 15 })`);
  const html = run(c, `bracketCardHtml()`);
  assert.strictEqual((html.match(/class="bk-game[ "]/g) || []).length, 2, "two semifinals, not the 5th-place game");
  assert.ok(html.includes("Semifinal · Week 16") && html.includes("Next: Championship"));
  assert.ok(!html.includes("124.5") && !html.includes("Quarterfinal"), "finished rounds are in Last Week and the full bracket");
  run(c, `HOME.bracket = []`);
  assert.strictEqual(run(c, `bracketCardHtml()`), "");
});

test("Home keeps the last visit's numbers, for this league only", () => {
  const c = ctx();
  c.localStorage = storageStub();
  c.__d = { league: ARCHIVE.league, rosters: ARCHIVE.rosters, users: ARCHIVE.users, nflState: { week: 16 }, bracket: ARCHIVE.bracket, rows: [[16, weekRows(16)]] };
  run(c, `saveHome(__d)`);
  const saved = json(c, `readSavedHome().data`);
  assert.strictEqual(saved.rows[0][1].length, weekRows(16).length);
  assert.ok(!JSON.stringify(saved).includes("players_points"), "no lineups: it stays small");
  c.localStorage.setItem("funtasy.home.v1", JSON.stringify({ leagueId: "another", data: { league: {} } }));
  assert.strictEqual(run(c, `readSavedHome()`), null);
  c.localStorage.setItem("funtasy.home.v1", "not json");
  assert.strictEqual(run(c, `readSavedHome()`), null);
});
