/*
  Search, stat meanings, the share image's lines, and what a link to the site looks like
  in a chat. The drawing itself is checked in a browser.
*/
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const { loadSiteModules, runInLoadedContext } = require("./helpers/site-env.js");

const ROOT = path.join(__dirname, "..");
const read = (...p) => fs.readFileSync(path.join(ROOT, ...p), "utf8");
const pages = fs.readdirSync(ROOT).filter((f) => f.endsWith(".html"));
const index = JSON.parse(read("data", "search-index.json"));
const tools = () => {
  const c = loadSiteModules(["config.js", "utils.js", "links.js", "tools.js"]);
  c.__index = index;
  return { c, find: (q) => JSON.parse(runInLoadedContext(c, `JSON.stringify(SiteTools.find(__index, ${JSON.stringify(q)}))`)) };
};

test("search finds a manager by username or team name, a player whatever the punctuation, a record and a page", () => {
  const { find } = tools();
  const [id, name, team] = index.people.find((m) => m[2]);
  assert.strictEqual(find(name.slice(0, 5))[0].href, `teams.html#${id}`);
  assert.ok(find(team).some((r) => r.title === name));
  assert.ok(find("jamarr chase").some((r) => r.title === "Ja'Marr Chase" && r.kind === "Players" && /^player\.html#/.test(r.href)));
  assert.ok(find("biggest blow").some((r) => r.href === "records.html#matchups/all/biggest-blowout"));
  assert.strictEqual(find("rival")[0].href, "rivalries.html");
  assert.strictEqual(find("zzzz").length, 0);
  assert.strictEqual(find("  ").length, 0);
});

test("search: 'A vs B' opens their rivalry, 'me' is the picked team, and half a pair lists who they have played", () => {
  const { c } = tools();
  const pairs = (q, me) => JSON.parse(runInLoadedContext(c, `JSON.stringify(SiteTools.find(__index, ${JSON.stringify(q)}, ${JSON.stringify(me || null)}))`));
  const id = (name) => index.people.find((p) => p[1] === name)[0];
  const [first] = pairs("hmart vs artmane");
  assert.deepStrictEqual([first.kind, first.title, first.href], ["Rivalries", "hmart92 vs artmane", `rivalries.html#${id("hmart92")}-vs-${id("artmane")}`]);
  assert.match(first.note, /^\d+-\d+(-\d+)?$/);
  assert.strictEqual(pairs("me v JoeSif", "YuWillLose")[0].title, "YuWillLose vs JoeSifBoreDough");
  assert.ok(pairs("hmart vs").length > 1 && pairs("hmart vs ").every((r) => r.title.startsWith("hmart92 vs ")));
  assert.ok(pairs("hmart vs hmart").every((r) => r.kind !== "Rivalries"), "nobody has a rivalry with themselves");
});

test("search opens with recent results, then your page and closest rival, then the pages; nothing twice", () => {
  const { c } = tools();
  const start = (me, recent) => JSON.parse(runInLoadedContext(c, `JSON.stringify(SiteTools.startList(__index, ${JSON.stringify(me)}, ${JSON.stringify(recent)}))`));
  const fresh = start(null, []);
  assert.deepStrictEqual([...new Set(fresh.map((r) => r.kind))], ["Start here", "Pages"]);
  const popular = fresh.find((r) => r.player);
  const mine = start("YuWillLose", [{ title: popular.title, note: "", href: popular.href, player: popular.player }]);
  assert.deepStrictEqual([mine[0].kind, mine[0].title, mine[1].title], ["Recent", popular.title, "Your page"]);
  assert.ok(mine[2].title.startsWith("You vs "));
  assert.strictEqual(mine.filter((r) => r.href === popular.href).length, 1);
});

test("search puts names that start with what was typed first", () => {
  const { c } = tools();
  const fit = (name, q) => runInLoadedContext(c, `SiteTools.fit(${JSON.stringify(name)}, ${JSON.stringify(q)})`);
  assert.deepStrictEqual([fit("Josh Allen", "jo"), fit("Josh Allen", "al"), fit("Josh Allen", "osh"), fit("Josh Allen", "allen josh"), fit("Josh Allen", "x")], [0, 1, 2, 3, null]);
});

test("the search file holds what the site links to: every category real, no record without a holder", () => {
  assert.ok(index.players.length > 500 && index.people.filter((p) => !p[3]).length === 12 && index.people.length > 12 && index.records.length > 150);
  const categories = new Set(["careers", "seasons", "matchups", "players", "streaks", "front-office"]);
  index.records.forEach((r) => assert.ok(categories.has(r[1]) && r[3] && r[4], r[0]));
});

test("a stat's meaning is found however the label is spaced or capitalised, and nothing else has one", () => {
  const { c } = tools();
  const of = (t) => runInLoadedContext(c, `SiteTools.meaningOf(${JSON.stringify(t)})`);
  assert.ok(of(" PR  Score ").includes("Lower is better"));
  assert.ok(of("Luck") && of("Ovr") && of("ROS") && of("Std Dev") && of("Title Odds"));
  assert.strictEqual(of("Team"), "");
});

test("share image: every team in rank order, with title odds once the playoff field is set and Out for the beaten", () => {
  const c = loadSiteModules(["config.js", "utils.js", "share.js"]);
  c.__s = JSON.parse(read("tests", "fixtures", "power-rankings-2026-week-14.json"));
  const lines = JSON.parse(runInLoadedContext(c, `JSON.stringify(Share.shareLines(__s, new Set([__s.rows.find((r) => r.powerRank === 1).rosterId])))`));
  assert.strictEqual(lines.rows.length, 12);
  assert.strictEqual(lines.last, "Title odds");
  assert.strictEqual(lines.lastNote, "before the playoffs", "Out rows make the rest add up to less than 100, so it says when they are from");
  assert.ok(/%$/.test(lines.rows[0].chance) && lines.rows.slice(1).every((r) => r.chance === "Out"));
  const open = JSON.parse(runInLoadedContext(c, `JSON.stringify(Share.shareLines({ ...__s, rows: __s.rows.map((r) => ({ ...r, playoffPct: 40 })) }))`));
  assert.ok(open.last === "Playoffs" && open.rows.every((r) => r.chance === "40.0%"));
});

test("every page says what it is when its link is sent: title, description and a picture that exists", () => {
  const titles = new Set();
  for (const f of pages) {
    const html = read(f);
    const of = (re) => (re.exec(html) || [])[1];
    const title = of(/property="og:title" content="([^"]+)"/);
    assert.ok(title && title === of(/<title>([^<]+)</), f);
    titles.add(title);
    assert.ok(of(/name="description" content="([^"]{20,})"/), f);
    assert.strictEqual(of(/property="og:image" content="https:\/\/alvinyu20\.github\.io\/funtasytootball\/([^"]+)"/), "img/share.png", f);
    assert.ok(of(/property="og:url" content="([^"]+)"/).endsWith(f === "index.html" ? "/" : `/${f}`), f);
    assert.ok(/<script src="js\/tools\.js\?v=[0-9a-f]+"><\/script>\s*<\/body>/.test(html), `${f}: tools.js loads last`);
    assert.ok(html.indexOf('js/links.js') > 0 && html.indexOf('js/links.js') < html.indexOf('js/tools.js'), `${f}: links.js before it`);
  }
  assert.strictEqual(titles.size, pages.length);
  const icons = JSON.parse(read("site.webmanifest")).icons.map((i) => i.src);
  ["img/share.png", "img/icon-180.png", "img/icon.svg", ...icons].forEach((f) => assert.ok(fs.existsSync(path.join(ROOT, f)), f));
});
