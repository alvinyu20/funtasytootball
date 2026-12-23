/*
  Keeping your place, the Seasons tabs, the phone's folded tables and "Just me": the parts that
  need no browser. The season rehearsal checks the rest by going away from a page and Back.
*/
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const { loadSiteModules, runInLoadedContext } = require("./helpers/site-env.js");

const ROOT = path.join(__dirname, "..");
const run = (c, code) => JSON.parse(runInLoadedContext(c, `JSON.stringify(${code})`));

test("places: one entry each, the newest last, the oldest dropped past the limit, other things kept", () => {
  const c = loadSiteModules(["place.js"]);
  const after = run(c, `[["a", { y: 5, "kept:trades": 40 }], ["b", { y: 1 }], ["a", { y: 9 }], ["c", { y: 2 }]].reduce((all, [id, change]) => SitePlace.remember(all, id, change, 2), [])`);
  assert.deepStrictEqual(after, [{ id: "a", y: 9, "kept:trades": 40 }, { id: "c", y: 2 }]);
});

test("changing the address in place never drops the entry's id, or Back would forget the spot", () => {
  fs.readdirSync(path.join(ROOT, "js")).forEach((f) => assert.ok(!/replaceState\((null|\{\})/.test(fs.readFileSync(path.join(ROOT, "js", f), "utf8")), `js/${f}: pass history.state`));
});

test("folded tables: columns are counted from either end, and nonsense is ignored", () => {
  const c = loadSiteModules(["tables.js"]);
  assert.deepStrictEqual(run(c, `[SiteTables.keptCells("-2,-1", 12), SiteTables.keptCells("1", 4), SiteTables.keptCells("-9,x,3", 4), SiteTables.keptCells("-1", 0)]`), [[10, 11], [1], [3], []]);
});

const season = () => loadSiteModules(["config.js", "utils.js", "season.js"]);

test("Seasons: the address holds the season and the tab, Standings goes unsaid, an unknown tab is Standings", () => {
  const c = season();
  assert.deepStrictEqual(run(c, `["", "#2025", "#2025/weekly", "#total/players", "#2025/nope"].map(seasonRoute)`), [
    { key: "", tab: "standings" },
    { key: "2025", tab: "standings" },
    { key: "2025", tab: "weekly" },
    { key: "total", tab: "players" },
    { key: "2025", tab: "standings" },
  ]);
  assert.deepStrictEqual(run(c, `[seasonHref("2025", "standings"), seasonHref("total", "awards")]`), ["#2025", "#total/awards"]);
});

test("Seasons: Standings shows first, the other tabs wait hidden, and an empty one has no button", () => {
  const html = runInLoadedContext(season(), `seasonTabsHtml("2025", { standings: "<p>S</p>", weekly: " ", awards: "<p>A</p>", players: "<p>P</p>" })`);
  assert.deepStrictEqual([...html.matchAll(/href="(#[^"]*)"/g)].map((m) => m[1]), ["#2025", "#2025/awards", "#2025/players"]);
  assert.deepStrictEqual([...html.matchAll(/data-sn-tab="(\w+)"( hidden)?/g)].map((m) => [m[1], !!m[2]]), [["standings", false], ["awards", true], ["players", true]]);
});
