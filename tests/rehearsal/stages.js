/*
  The stages of a season, as Sleeper would describe each one. The rehearsal
  (tests/rehearsal/run.js) opens every page of the site in each of them.

  The season is the real 2026 one, frozen after Week 14 (tests/fixtures/), so
  nothing here moves when the live data does. Weeks 15-17 are made up: every
  team replays an earlier week's lineup and scores, on the bracket's pairings.

  Each stage is { id, title, date, state, league, season, home }:
    state    what /state/nfl answers
    season   the current league: { league, rosters, users, bracket, weeks,
             transactions, picks }
    home     what the Home page has to show at that moment (see run.js)
  To add a stage, add a stage(...) line at the bottom.
*/
const fs = require("node:fs");
const path = require("node:path");
const { rostersAsOfWeek } = require("../../scripts/update-power-rankings.js");

const FIXTURES = path.join(__dirname, "..", "fixtures");
const BASE = JSON.parse(fs.readFileSync(path.join(FIXTURES, "season-2026-week-14.json"), "utf8"));
const SNAPSHOT = JSON.parse(fs.readFileSync(path.join(FIXTURES, "power-rankings-2026-week-14.json"), "utf8"));
const LEAGUE_2026 = BASE.league.league_id;
const LEAGUE_2027 = "2027000000000000000";
const PLAYOFFS = BASE.league.settings.playoff_week_start; // 15
const clone = (v) => JSON.parse(JSON.stringify(v));
const weekOf = (n) => BASE.weeks.find((w) => w.week === n).matchups;

// ---- the bracket and the playoff weeks -----------------------------------------------------------------
const playoffWeek = (round) => PLAYOFFS + round - 1;
// The lineups and scores each playoff week borrows.
const madeUpScores = { 15: weekOf(12), 16: weekOf(13), 17: weekOf(11) };
const scoreIn = (week, rosterId) => madeUpScores[week].find((m) => m.roster_id === rosterId).points;

// The bracket once `rounds` rounds have been decided. A decided round fills in the next one's teams.
function bracketAfter(rounds) {
  const games = clone(BASE.bracket).map((g) => ({ ...g, w: null, l: null }));
  const byId = new Map(games.map((g) => [g.m, g]));
  games
    .sort((a, b) => a.r - b.r || a.m - b.m)
    .forEach((g) => {
      ["t1", "t2"].forEach((side) => {
        const from = g[`${side}_from`];
        if (!from || g[side] != null) return;
        const source = byId.get(from.w || from.l);
        g[side] = from.w ? source.w : source.l;
      });
      if (g.r > rounds || g.t1 == null || g.t2 == null) return;
      const week = playoffWeek(g.r);
      const firstWins = scoreIn(week, g.t1) >= scoreIn(week, g.t2);
      g.w = firstWins ? g.t1 : g.t2;
      g.l = firstWins ? g.t2 : g.t1;
    });
  return games;
}

// One playoff week's rows. Sleeper pairs the bracket games first, then the consolation ones, and leaves
// matchup_id empty for a team with no game. `paired: false` is the gap just after a round ends, when the
// next week is on the clock but Sleeper has not paired anybody yet.
function playoffRows(week, { points = 1, paired = true } = {}) {
  const round = week - PLAYOFFS + 1;
  const games = bracketAfter(round - 1).filter((g) => g.r === round && g.t1 != null && g.t2 != null);
  const matchupId = new Map();
  if (paired) {
    games.forEach((g, i) => [g.t1, g.t2].forEach((id) => matchupId.set(id, i + 1)));
    const seeds = new Set(BASE.bracket.flatMap((g) => [g.t1, g.t2]).filter((id) => id != null));
    const rest = BASE.rosters.map((r) => r.roster_id).filter((id) => !seeds.has(id));
    if (round < 3) for (let i = 0; i + 1 < rest.length; i += 2) [rest[i], rest[i + 1]].forEach((id) => matchupId.set(id, 10 + i));
  }
  return withPoints(madeUpScores[week], points).map((m) => ({ ...m, matchup_id: matchupId.get(m.roster_id) || null }));
}

// A share of a week's points: 1 = final, 0 = not started, anything between = under way.
function withPoints(rows, share) {
  const part = (n) => Math.round((n || 0) * share * 100) / 100;
  return clone(rows).map((m) => ({
    ...m,
    points: part(m.points),
    starters_points: (m.starters_points || []).map(part),
    players_points: Object.fromEntries(Object.entries(m.players_points || {}).map(([id, n]) => [id, part(n)])),
  }));
}

// ---- a season as it stands ------------------------------------------------------------------------------
// through: finished weeks; live: the week under way and how much of it has been scored; rounds: decided playoff
// rounds; unpaired: a week whose matchups are not out yet.
function season({ status, through, live = null, rounds = 0, unpaired = null }) {
  const weeks = BASE.weeks.map(({ week }) => {
    const share = week <= through ? 1 : live && live.week === week ? live.share : 0;
    if (week < PLAYOFFS) return { week, matchups: withPoints(weekOf(week), share) };
    // Before the playoffs Sleeper answers with unpaired, scoreless rows.
    const known = week - PLAYOFFS + 1 <= rounds + 1 && through >= PLAYOFFS - 1;
    return { week, matchups: playoffRows(week, { points: share, paired: known && unpaired !== week }) };
  });
  const regular = Math.min(through, PLAYOFFS - 1);
  const rosters = regular === PLAYOFFS - 1 ? clone(BASE.rosters) : rostersAsOfWeek(clone(BASE.rosters), weeks.filter((w) => w.week <= regular), regular, PLAYOFFS);
  const lastLeg = live ? live.week : through + 1;
  return {
    league: { ...clone(BASE.league), status },
    rosters,
    users: clone(BASE.users),
    bracket: through >= PLAYOFFS - 1 ? bracketAfter(rounds) : [],
    weeks,
    transactions: clone(BASE.transactions).filter((t) => t.leg <= lastLeg),
    picks: clone(BASE.draft.picks),
  };
}

// The league before its draft: managers and empty rosters, nothing else. `year` 2027 is the renewed league,
// whose previous season is a finished 2026.
function undrafted({ year = "2026", status = "pre_draft", picks = 0 } = {}) {
  const renewed = year === "2027";
  const id = renewed ? LEAGUE_2027 : LEAGUE_2026;
  return {
    league: { ...clone(BASE.league), status, season: year, league_id: id, previous_league_id: renewed ? LEAGUE_2026 : BASE.league.previous_league_id },
    rosters: clone(BASE.rosters).map((r) => ({ ...r, league_id: id, players: null, starters: null, reserve: null, settings: { wins: 0, losses: 0, ties: 0, fpts: 0 } })),
    users: clone(BASE.users),
    bracket: [],
    weeks: [],
    transactions: [],
    picks: clone(BASE.draft.picks).slice(0, picks),
  };
}

function renewedAndDrafted() {
  const s = season({ status: "in_season", through: 0 });
  s.league = { ...undrafted({ year: "2027" }).league, status: "in_season" };
  s.transactions = [];
  return s;
}

const nfl = (week, extra = {}) => ({ season: "2026", season_type: "regular", week, leg: week, display_week: week, previous_season: "2025", league_season: "2026", ...extra });
const offWeek = (seasonYear, type) => nfl(0, { season: seasonYear, season_type: type, leg: 0, display_week: 0, league_season: seasonYear });

const finished = () => season({ status: "complete", through: 17, rounds: 3 });
const finalGame = bracketAfter(3).find((g) => g.p === 1);
const nameOf = (rosterId) => {
  const owner = BASE.rosters.find((r) => r.roster_id === rosterId).owner_id;
  return BASE.users.find((u) => u.user_id === owner).display_name;
};
const CHAMPION = nameOf(finalGame.w);

// The backup files the site would find: 2026 joins the finished seasons only once it is complete.
const stage = (id, title, date, state, current, home) => ({ id, title, date, state, season: current, home });

// Once the last week is played Home shows the championship week, whatever Sleeper's status or clock says.
const OVER = { heading: /^Season complete$/, champion: CHAMPION, games: 2, last: 6, full: true, thisWeek: /^Week 17$/, road: /Championship · Final/ };

const STAGES = [
  stage("pre-draft", "Before the draft", "2026-08-10", offWeek("2026", "pre"), undrafted(), { heading: /Preseason/ }),
  stage("drafting", "Draft under way", "2026-08-30", offWeek("2026", "pre"), undrafted({ status: "drafting", picks: 30 }), {}),
  stage("drafted-early", "Drafted, NFL preseason still on", "2026-09-01", nfl(3, { season_type: "pre" }), season({ status: "in_season", through: 0 }), { heading: /Week 1$/, noOdds: true, games: 6 }),
  stage("week-1-ahead", "Drafted, Week 1 not started", "2026-09-08", nfl(1), season({ status: "in_season", through: 0 }), { heading: /Week 1$/, noOdds: true, games: 6 }),
  stage("week-1-live", "Week 1 under way", "2026-09-13", nfl(1), season({ status: "in_season", through: 0, live: { week: 1, share: 0.6 } }), { heading: /Week 1$/, noOdds: true, games: 6 }),
  stage("mid-season", "Week 8 under way", "2026-11-01", nfl(8), season({ status: "in_season", through: 7, live: { week: 8, share: 0.5 } }), { heading: /Week 8$/, games: 6, last: 6, full: true }),
  stage("week-14-live", "Last regular week under way", "2026-12-13", nfl(14), season({ status: "in_season", through: 13, live: { week: 14, share: 0.7 } }), { heading: /Week 14$/, games: 6, last: 6, full: true }),
  stage("playoffs-set", "Regular season over, Week 15 not started", "2026-12-16", nfl(15), season({ status: "in_season", through: 14 }), { heading: /Week 15 · Playoffs/, games: 5, last: 6, full: true, road: /Quarterfinal · Week 15.*waiting/ }),
  stage("quarterfinals", "Quarterfinals under way", "2026-12-20", nfl(15), season({ status: "post_season", through: 14, live: { week: 15, share: 0.5 } }), { heading: /Week 15 · Playoffs/, games: 5, last: 6, full: true, road: /Quarterfinal · In progress/ }),
  stage("between-rounds", "Quarterfinals over, Sleeper has not paired Week 16 yet", "2026-12-22", nfl(16), season({ status: "post_season", through: 15, unpaired: 16 }), { heading: /Week 16 · Playoffs/, games: 3, last: 5, full: true, myTeam: /matchups aren’t set yet/, road: /Semifinal · Week 16.*Quarterfinals, final/ }),
  stage("semifinals", "Semifinals under way", "2026-12-27", nfl(16), season({ status: "post_season", through: 15, rounds: 1, live: { week: 16, share: 0.5 } }), { heading: /Week 16 · Playoffs/, games: 6, last: 5, full: true, road: /Semifinal · In progress/ }),
  stage("championship", "Championship under way", "2027-01-03", nfl(17), season({ status: "post_season", through: 16, rounds: 2, live: { week: 17, share: 0.5 } }), { heading: /Week 17 · Playoffs/, games: 2, last: 6, full: true, road: /Championship · In progress.*Semifinals, final/ }),
  stage("final-played", "Final decided, Sleeper has not closed the season", "2027-01-05", nfl(18), season({ status: "post_season", through: 17, rounds: 3 }), OVER),
  stage("complete", "Season complete", "2027-01-06", nfl(18), finished(), OVER),
  stage("nfl-playoffs", "NFL playoffs: Sleeper's week count starts over", "2027-01-12", nfl(1, { season_type: "post", leg: 1, display_week: 1 }), finished(), OVER),
  stage("nfl-playoffs-open", "NFL playoffs, and Sleeper still has not closed the season", "2027-01-12", nfl(1, { season_type: "post", leg: 1, display_week: 1 }), season({ status: "post_season", through: 17, rounds: 3 }), OVER),
  stage("offseason", "Offseason, league not renewed", "2027-03-15", offWeek("2027", "off"), finished(), OVER),
  stage("renewed", "New league, not drafted yet", "2027-08-01", offWeek("2027", "pre"), undrafted({ year: "2027" }), { heading: /Preseason/, defending: CHAMPION }),
  stage("renewed-week-1", "New league, Week 1 not started", "2027-09-07", nfl(1, { season: "2027", previous_season: "2026", league_season: "2027" }), renewedAndDrafted(), { heading: /Week 1$/, noOdds: true, games: 6, defending: CHAMPION }),
];

// The Power Rankings file as it would be on that day: the preseason list before Week 1 is final, then the
// newest finished week. A renewed league still finds last season's file, which its pages must not use as theirs.
function snapshotFor(stage) {
  const { league, weeks } = stage.season;
  if (league.season !== SNAPSHOT.season) return SNAPSHOT;
  const played = weeks.filter((w) => w.matchups.length && w.matchups.every((m) => m.points > 0) && w.week < stage.state.week).length;
  if (["pre", "regular"].includes(stage.state.season_type) && !played) {
    return { season: SNAPSHOT.season, preseason: true, week: 0, rows: SNAPSHOT.rows.map((r, i) => ({ rank: i + 1, username: r.teamName, teamName: r.teamName })) };
  }
  return { ...SNAPSHOT, week: Math.min(played || SNAPSHOT.week, SNAPSHOT.week) };
}

module.exports = { STAGES, snapshotFor, LEAGUE_2026, LEAGUE_2027, CHAMPION, finished };
