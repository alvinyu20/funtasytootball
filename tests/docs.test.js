/*
  The project notes stay short and point at things that exist. They had grown to
  a 200 KB log nobody could read whole (now closed, in docs/archive/).
*/
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "..");
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");
const NOTES = { "CLAUDE.md": 8, "docs/PAGES.md": 9, "docs/ROADMAP.md": 7, "docs/ARCHITECTURE.md": 11, "README.md": 3 }; // KB

test("each note is short enough to read whole", () => {
  Object.entries(NOTES).forEach(([f, kb]) => {
    const size = Buffer.byteLength(read(f)) / 1024;
    assert.ok(size <= kb, `${f} is ${size.toFixed(1)} KB, over its ${kb} KB. Cut what is no longer true; git keeps the history.`);
  });
});

test("every file and npm script the notes name is there", () => {
  const scripts = JSON.parse(read("package.json")).scripts;
  const missing = [];
  Object.keys(NOTES).forEach((f) => {
    const text = read(f);
    for (const [, p] of text.matchAll(/`((?:js|css|data|docs|scripts|tests)\/[\w./-]+\.\w+)`/g)) if (!fs.existsSync(path.join(ROOT, p))) missing.push(`${f}: ${p}`);
    for (const [, s] of text.matchAll(/npm run ([\w-]+)/g)) if (!scripts[s]) missing.push(`${f}: npm run ${s}`);
  });
  assert.deepStrictEqual(missing, []);
});
