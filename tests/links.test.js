/*
  Where the pages lead: the links above the footer, the year the menus keep, and what the
  quick card says. The tapping itself is checked in the season rehearsal and by eye.
*/
const test = require("node:test");
const assert = require("node:assert");
const { loadSiteModules, runInLoadedContext } = require("./helpers/site-env.js");

// ann (2 titles) leads bob 5-3; cat is new, has traded nothing and met only ann; dan has left.
const INDEX = {
  asOf: { season: "2026", week: 15 },
  people: [["1", "ann", "Team A", 0, 6, "50-40", [2021, 2023], 4], ["2", "bob", "bob", 0, 6, "40-50", [], 3], ["3", "cat", "", 0, 1, "8-7", [], 0], ["4", "dan", "", 1, 2, "9-20", [], 1]],
  h2h: { "1|2": [5, 3, 0], "1|3": [1, 1, 0], "1|4": [0, 2, 1] },
  records: [["r1", "careers", "R", "ann", "5"], ["r2", "careers", "S", "ann vs bob", "5"]],
};
function setup() {
  const c = loadSiteModules(["config.js", "utils.js", "links.js"]);
  c.__i = INDEX;
  return c;
}
const run = (c, code) => JSON.parse(runInLoadedContext(c, `JSON.stringify(${code})`));
const next = (c, page, hash, me) => run(c, `SiteLinks.nextLinks({ page: ${JSON.stringify(page)}, hash: ${JSON.stringify(hash || "")}, me: ${JSON.stringify(me || null)}, index: __i })`);

test("every page leads to three others, whether or not a team is picked or the index has loaded", () => {
  const c = setup();
  for (const page of ["index", "power-rankings", "season", "draft", "trades", "teams", "player", "history", "records", "rivalries"]) {
    for (const me of ["ann", null]) {
      const links = next(c, page, "", me);
      assert.strictEqual(links.length, 3, page);
      assert.strictEqual(new Set(links.map((l) => l.href)).size, 3, page);
      assert.ok(links.every((l) => l.title && l.note && (page === "season" || !l.href.startsWith(`${page}.html`))), page);
    }
    assert.strictEqual(run(c, `SiteLinks.nextLinks({ page: ${JSON.stringify(page)}, hash: "", me: null, index: {} })`).length, 3, `${page}, no index`);
  }
});

test("the links follow what the page is showing", () => {
  const c = setup();
  const hrefs = (...a) => next(c, ...a).map((l) => l.href);
  assert.deepStrictEqual(hrefs("season", "#2023"), ["draft.html#2023", "trades.html#year=2023", "season.html#2022"]);
  assert.deepStrictEqual(hrefs("season", "#2017"), ["season.html#2018", "history.html", "records.html"], "no draft or trades on record before 2020");
  assert.deepStrictEqual(hrefs("draft", "#2023/team/2").slice(0, 2), ["season.html#2023", "trades.html#year=2023"]);
  assert.deepStrictEqual(hrefs("trades", "#manager=bob&year=2025"), ["teams.html#2", "records.html#by/bob", "season.html#2025"]);
  assert.deepStrictEqual(hrefs("rivalries", "#1-vs-2").slice(0, 2), ["teams.html#1", "teams.html#2"]);
  assert.deepStrictEqual(hrefs("teams", "#2", "ann"), ["rivalries.html#1-vs-2", "trades.html#manager=bob", "records.html#by/bob"]);
  assert.deepStrictEqual(next(c, "teams", "#1", "ann").map((l) => l.title), ["Your trades", "Your records", "Rivalries"]);
  assert.deepStrictEqual(hrefs("records", "#by/bob"), ["teams.html#2", "trades.html#manager=bob", "history.html"]);
});

test("the year in view, and what a menu link becomes with it", () => {
  const c = setup();
  assert.deepStrictEqual(run(c, `[["season", "#2023"], ["season", "#2023/weekly"], ["season", "#total"], ["season", ""], ["draft", "#2022/board"], ["trades", "#manager=x&year=2021"], ["teams", "#2023"]].map(([p, h]) => SiteLinks.yearInView(p, h))`), [2023, 2023, null, null, 2022, 2021, null]);
  assert.deepStrictEqual(run(c, `[["draft", 2023], ["trades", 2023], ["season", 2017], ["draft", 2017], ["draft", null]].map(([p, y]) => SiteLinks.yearHref(p, y))`), ["draft.html#2023", "trades.html#year=2023", "season.html#2017", "draft.html", "draft.html"]);
});

test("the quick card: this season, all-time, the two of you, and only links that lead somewhere", () => {
  const c = setup();
  const card = (id, me, row) => run(c, `SiteLinks.cardFacts(SiteLinks.byId(__i, ${JSON.stringify(id)}), { index: __i, me: ${JSON.stringify(me)}, row: ${JSON.stringify(row || null)}, season: 2026 })`);
  const bob = card("2", "ann", { record: "9-5", powerRank: 4 });
  assert.deepStrictEqual(bob.stats, [["2026 season", "9-5"], ["Power rank", "#4"], ["All-time", "40-50"], ["Titles", "0"]]);
  assert.strictEqual(bob.line, "You lead 5-3 all-time.");
  assert.deepStrictEqual(bob.links.map((l) => l[0]), ["Your rivalry", "Trades (3)"], "bob holds no record alone");
  assert.strictEqual(card("1", "bob").line, "They lead you 5-3 all-time.");
  assert.strictEqual(card("3", "ann").line, "You are even, 1-1 all-time.");
  assert.strictEqual(card("3", "bob").line, "You two have never played.");
  assert.strictEqual(card("4", "ann").line, "They lead you 2-0-1 all-time.");
  assert.ok(card("4", null).about.includes("Former manager") && card("4", null).line === "");
  const me = card("1", "ANN");
  assert.deepStrictEqual([me.you, me.main[0], me.line], [true, "Your page", ""]);
  assert.ok(me.about.includes("Won 2021, 2023") && me.links.some((l) => l[0] === "Records (1)"));
});
