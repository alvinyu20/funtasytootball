/*
  The Trades page: who won, at a glance, and the controls that sort and narrow the list.
*/
const test = require("node:test");
const assert = require("node:assert");
const { loadSiteModules, runInLoadedContext } = require("./helpers/site-env.js");

const side = (name, wins, players = ["P"]) => ({ info: { username: name }, received: { players: players.map((p, i) => ({ playerId: String(i), name: p })), picks: [], faab: 0 }, verdict: wins == null ? null : { wins, lineupPoints: wins * 80, faabNet: 0, faabPoints: 0, receivedDetail: [] } });
const trade = (season, week, sides, verdict = {}) => ({ season, week, teams: sides, verdict });

function setup() {
  const c = loadSiteModules(["config.js", "utils.js", "sleeper-api.js", "deep-history.js", "trades.js"]);
  c.__t = [
    trade("2026", 7, [side("ann", 0.06), side("bob", 0.07)]),
    trade("2026", 4, [side("bob", -1.93), side("cat", 2.68, ["Jameson Williams", "Bo Nix", "Bucky Irving"])]),
    trade("2025", 9, [side("ann", 0.23), side("cat", -0.21)]),
    trade("2025", 2, [side("ann", null), side("bob", null)], { pending: true }),
  ];
  c.__t[3].teams.forEach((t) => (t.verdict = { wins: 0, receivedDetail: [] }));
  return c;
}
const run = (c, code) => JSON.parse(runInLoadedContext(c, `JSON.stringify(${code})`));

test("tradeResult: even, won, won big or pending, the winner first", () => {
  const c = setup();
  assert.deepStrictEqual(run(c, `__t.map((t) => tradeResult(t).label)`), ["Even", "cat won big", "ann won", "Pending"]);
  assert.deepStrictEqual(run(c, `tradeResult(__t[1]).order.map((t) => t.info.username)`), ["cat", "bob"]);
});

test("filterTrades: newest as given, biggest and closest by the winner's lead, ungraded trades last; by manager and year", () => {
  const c = setup();
  const weeks = (view) => run(c, `filterTrades(__t, ${JSON.stringify(view)}).map((t) => t.week)`);
  assert.deepStrictEqual(weeks({ sort: "new" }), [7, 4, 9, 2]);
  assert.deepStrictEqual(weeks({ sort: "big" }), [4, 9, 7, 2]);
  assert.deepStrictEqual(weeks({ sort: "close" }), [7, 9, 4, 2]);
  assert.deepStrictEqual(weeks({ sort: "new", manager: "cat" }), [4, 9]);
  assert.deepStrictEqual(weeks({ sort: "new", manager: "cat", season: "2025" }), [9]);
});

test("a trade is one line a side until it is opened: wins, what each got, and nothing graded while pending", () => {
  const c = setup();
  const html = runInLoadedContext(c, `renderTradeCard(__t[1])`);
  const summary = html.slice(0, html.indexOf("</summary>"));
  assert.ok(html.trim().startsWith("<details") && summary.includes("+2.68 W") && summary.includes("\u22121.93 W"));
  assert.ok(summary.includes("Got Jameson Williams, Bo Nix +1 more") && !summary.includes("Bucky Irving") && html.includes("Bucky Irving"));
  assert.ok(!runInLoadedContext(c, `renderTradeCard(__t[3])`).includes(" W<"));
});

test("a view of the trades is an address and back, defaults left out; one trade is its own", () => {
  const c = setup();
  const round = (view) => run(c, `tradeViewFromHash(tradeHash(${JSON.stringify(view)}))`);
  const view = { sort: "big", manager: "artmane", season: "2025", trade: "" };
  assert.strictEqual(run(c, `tradeHash(${JSON.stringify(view)})`), "#manager=artmane&year=2025&sort=big");
  assert.deepStrictEqual(round(view), view);
  assert.strictEqual(run(c, `tradeHash({ sort: "new", manager: "", season: "", trade: "" })`), "");
  assert.strictEqual(run(c, `tradeHash({ ...${JSON.stringify(view)}, trade: "77" })`), "#trade=77");
  c.__t[1].transactionId = 77;
  assert.deepStrictEqual(run(c, `filterTrades(__t, tradeViewFromHash("#trade=77")).map((t) => t.week)`), [4]);
  assert.deepStrictEqual(run(c, `filterTrades(__t, tradeViewFromHash("#manager=CAT")).map((t) => t.week)`), [4, 9], "however the name is typed");
  assert.strictEqual(run(c, `tradeViewFromHash("#sort=nonsense")`).sort, "new");
});

test("the trade controls offer 'Just me' to a manager who has traded, and to nobody else", () => {
  const c = setup();
  const pill = (me, manager) => runInLoadedContext(c, `MyTeam = { get: () => ${JSON.stringify(me)} }; TRADE_VIEW.manager = ${JSON.stringify(manager)}; justMePillHtml(["ann", "bob"])`);
  c.MyTeam = null;
  assert.ok(pill("ANN", "").includes('data-only="ann" aria-pressed="false"'));
  assert.ok(pill("ann", "ann").includes('data-only="" aria-pressed="true"'), "a second tap shows everybody again");
  assert.strictEqual(pill("zed", ""), "");
});
