/*
  The shared look: one type scale with a floor, one set of corners, avatars,
  loading placeholders, motion that respects reduced-motion, and the champion.
*/
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const { loadSiteModules } = require("./helpers/site-env.js");

const ROOT = path.join(__dirname, "..");
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");
const pages = fs.readdirSync(ROOT).filter((f) => f.endsWith(".html"));
const sheets = ["styles", "draft", "rivalries", "season"].map((n) => [n, read(`css/${n}.css`).replace(/\/\*[\s\S]*?\*\//g, "")]);

test("type sizes come from one scale: ten steps, nothing under 11px, no one-off pixel sizes", () => {
  const steps = [...sheets[0][1].matchAll(/(--fs-[\w-]+):\s*(\d+)px/g)].map((m) => [m[1], Number(m[2])]);
  const scale = steps.slice(0, 10).map(([, px]) => px);
  assert.strictEqual(new Set(steps.map(([name]) => name)).size, 10);
  assert.ok(Math.min(...scale) >= 11);
  // On a phone the four smallest go up one, and stay in order under the fifth.
  const phone = steps.slice(10);
  assert.deepStrictEqual(phone.map(([name, px]) => [name, px]), steps.slice(0, 4).map(([name, px]) => [name, px + 1]));
  assert.ok(phone[3][1] < scale[4]);
  const strays = [];
  for (const [name, css] of sheets) {
    for (const m of css.matchAll(/font-size:\s*([\d.]+)px/g)) if (Number(m[1]) !== 0 && Number(m[1]) < 60) strays.push(`${name}: ${m[0]}`);
  }
  assert.deepStrictEqual(strays, []);
});

test("no typewriter font left: not in the font link, the stylesheets or the chart labels", () => {
  for (const f of pages) assert.ok(!/Plex/.test(read(f)), f);
  for (const [name, css] of sheets) assert.ok(!/Plex|monospace|--font-mono/.test(css), name);
  assert.ok(!/Plex/.test(read("js/player.js")));
});

test("avatarHtml: the letter now, the username for ui.js to find the picture by; escaped, and nothing for nobody", () => {
  const c = loadSiteModules(["config.js", "utils.js"]);
  assert.strictEqual(c.avatarHtml("alice"), '<span class="av av-sm" data-av="alice" aria-hidden="true">A</span>');
  assert.ok(c.avatarHtml("bob", "av-lg").includes('class="av av-lg"'));
  assert.ok(c.avatarHtml('"><img').includes('data-av="&quot;&gt;&lt;img"'));
  assert.strictEqual(c.avatarHtml(null), "");
  assert.strictEqual(c.avatarHtml("  "), "");
});

test("championBannerHtml: year, name, team and note; only a title from this season is marked fresh", () => {
  const c = loadSiteModules(["config.js", "utils.js"]);
  const old = c.championBannerHtml({ year: 2025, name: "alice", teamName: "Team <A>", note: "11-3" });
  assert.ok(old.includes("2025 Champion") && old.includes("Team &lt;A&gt; \u00b7 11-3") && old.includes('href="season.html#2025"'));
  assert.ok(!old.includes("data-fresh"));
  assert.ok(c.championBannerHtml({ year: 2026, name: "bob", teamName: "Bob", fresh: true }).includes('data-fresh="2026"'));
  assert.ok(!/champ-note">Bob/.test(c.championBannerHtml({ year: 2026, name: "bob", teamName: "Bob" })), "a team named after its manager isn't repeated");
});

const HOME_MODULES = ["config.js", "utils.js", "sleeper-api.js", "deep-history.js", "manual-history.js", "my-team.js", "dashboard.js"];

test("seasonChampion: the winner of the title game with his record and who he beat; null until it is decided", () => {
  const c = loadSiteModules(HOME_MODULES);
  const entry = (w) => ({
    league: { season: "2026" },
    rosters: [{ roster_id: 1, owner_id: "u1", settings: { wins: 10, losses: 4 } }, { roster_id: 2, owner_id: "u2", settings: { wins: 9, losses: 5 } }],
    users: [{ user_id: "u1", display_name: "alice", metadata: { team_name: "Aces" } }, { user_id: "u2", display_name: "bob" }],
    bracket: [{ m: 1, r: 1, p: 1, t1: 1, t2: 2, w, l: w ? 3 - w : null }],
  });
  const won = c.seasonChampion(entry(1));
  assert.deepStrictEqual([won.year, won.name, won.teamName, won.record, won.beat], ["2026", "alice", "Aces", "10-4", "bob"]);
  assert.strictEqual(c.seasonChampion(entry(null)), null);
  assert.strictEqual(c.seasonChampion({ league: { season: "2026" }, bracket: [] }), null);
  assert.strictEqual(c.seasonChampion(null), null);
});

test("no page says 'Loading…' in plain sight: the word is for screen readers, the shapes are for everyone else", () => {
  for (const f of pages) {
    const html = read(f).replace(/<span class="(?:visually-hidden|skel-text)">Loading\u2026<\/span>/g, "").replace(/<h1 class="visually-hidden"[^>]*>Loading\u2026<\/h1>/g, "");
    assert.ok(!/Loading/.test(html), f);
  }
});

test("every page loads ui.js once, and every placeholder names a target that exists on its page", () => {
  for (const f of pages) {
    const html = read(f);
    assert.strictEqual((html.match(/src="js\/ui\.js/g) || []).length, 1, f);
    for (const m of html.matchAll(/data-skel-for="([^"]+)"/g)) {
      for (const id of m[1].split(",")) assert.ok(html.includes(`id="${id.trim().slice(1)}"`), `${f}: ${id}`);
    }
  }
});

test("reduced motion: page crossfades are opt-in and everything else is switched off", () => {
  const css = sheets[0][1];
  for (const f of pages) assert.ok(read(f).includes("<style>@media (prefers-reduced-motion: no-preference) { @view-transition { navigation: auto; } }</style>"), f);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{\s*\* \{ animation: none !important; transition: none !important;/);
});
