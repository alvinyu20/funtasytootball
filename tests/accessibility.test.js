// What keeps the site usable without a mouse or without seeing it (claude/accessibility-audit.md).
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const { loadSiteModules, runInLoadedContext } = require("./helpers/site-env.js");

const ROOT = path.join(__dirname, "..");
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");
const PAGES = fs.readdirSync(ROOT).filter((f) => f.endsWith(".html"));
const CSS = fs.readdirSync(path.join(ROOT, "css")).map((f) => `css/${f}`);

test("every page starts with a way past the menus, and has one main", () => {
  assert.strictEqual(PAGES.length, 10);
  for (const page of PAGES) {
    const html = read(page);
    assert.match(html, /<body[^>]*>\s*<a class="skip-link" href="#main" data-skip>Skip to content<\/a>/, page);
    assert.strictEqual((html.match(/<main id="main"/g) || []).length, 1, page);
    const main = html.indexOf("<main ");
    assert.ok(html.indexOf("<h1") === -1 || html.indexOf("<h1") > main, `${page}: its title is inside main`);
    assert.match(html, /<html lang="en"/, page);
  }
});

test("the Tab key's ring is never switched off for something you can press", () => {
  for (const file of CSS) assert.ok(!/outline:\s*none/.test(read(file)), file);
  assert.match(read("css/styles.css"), /\n:focus-visible \{ outline: 2px solid var\(--accent\)/);
});

test("every box you type in says what it is for", () => {
  const sources = [...PAGES, ...fs.readdirSync(path.join(ROOT, "js")).map((f) => `js/${f}`)];
  for (const file of sources) {
    for (const [tag] of read(file).matchAll(/<(?:input|select)\b[^>]*>/g)) {
      assert.ok(/aria-label|type="hidden"/.test(tag) || labelled(read(file), tag), `${file}: ${tag}`);
    }
  }
});
function labelled(source, tag) {
  const id = (tag.match(/ id="([^"$]+)"/) || [])[1];
  if (id && source.includes(`for="${id}"`)) return true;
  const before = source.slice(0, source.indexOf(tag));
  return before.lastIndexOf("<label") > before.lastIndexOf("</label>");
}

test("a photo is a picture beside a name: silent, and never a second stop for the Tab key", () => {
  const c = loadSiteModules(["config.js", "utils.js", "sleeper-api.js"]);
  const face = runInLoadedContext(c, 'playerFaceHtml("p1", "Player One", "player-photo-sm")');
  assert.match(face, /^<a href="player\.html#p1" class="subtle-link" tabindex="-1" aria-hidden="true">/);
  assert.match(face, /<img [^>]*alt=""/);
  assert.ok(!runInLoadedContext(c, 'playerFaceHtml("", "Someone")').includes("<a "), "no page, no link");
});

test("a chart says where every line ends, best first", () => {
  const c = loadSiteModules(["config.js", "utils.js", "charts.js"]);
  const series = '[{ name: "bob", color: "#fff", points: [{ x: "1", y: 1 }, { x: "2", y: 5 }] }, { name: "amy", color: "#fff", points: [{ x: "1", y: 2 }, { x: "2", y: 3 }] }]';
  assert.match(runInLoadedContext(c, `Charts.multiLineChart(${series}, { invertY: true })`), /role="img" aria-label="Line chart\. Latest: amy 3\.0, bob 5\.0"/);
  assert.match(runInLoadedContext(c, `Charts.multiLineChart(${series})`), /Latest: bob 5\.0, amy 3\.0/);
});

test("headings step down one at a time on the Record Book and on Seasons", () => {
  assert.match(read("js/records.js"), /<h1 class="rb-cat-heading">/);
  assert.match(read("js/records.js"), /<h2 class="rb-section-head">/);
  assert.match(read("js/season.js"), /<span class="label" role="heading" aria-level="2">/);
  assert.match(read("js/season.js"), /<h2 aria-level="3">\$\{title\}<\/h2>/);
});

test("a section whose panels have titles keeps its own name for screen readers and the section menu only", () => {
  const css = read("css/styles.css");
  assert.match(css, /\.yard-divider\.quiet \{[^}]*height: 0[^}]*overflow: hidden/, "hidden by size, not display: none, so the menu can still jump to it");
  assert.match(read("js/season.js"), /yard-divider\$\{quiet \? " quiet" : ""\}/);
});
