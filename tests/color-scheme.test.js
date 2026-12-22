/*
  Good is yellow, bad is blue, everywhere. The site used to say good/bad with
  green/red (and, for a day, blue/orange); this keeps green/red from creeping back: no green- or red-hued color in
  the stylesheet or the page scripts, apart from a short list of colors that are
  identity rather than judgment (the WR position color, the mascot's toot puff,
  the team line palette in charts.js).
*/
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "..");
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");
const jsFiles = fs.readdirSync(path.join(ROOT, "js")).filter((f) => f.endsWith(".js"));

// Colors that name a thing, not a verdict.
const IDENTITY = new Set([
  "#4F8F6B" /* --pos-wr, the WR color on the draft board */,
  "#8FBF9E" /* the mascot's toot puff */,
]);
const CATEGORICAL_PALETTE_FILES = new Set(["charts.js"]); // team line colors: a different team, a different color

function hue(r, g, b) {
  const max = Math.max(r, g, b) / 255;
  const min = Math.min(r, g, b) / 255;
  const d = max - min;
  const s = max === 0 ? 0 : d / max;
  if (d === 0) return { h: 0, s, v: max };
  let h;
  if (max === r / 255) h = ((g - b) / 255 / d) % 6;
  else if (max === g / 255) h = (b - r) / 255 / d + 2;
  else h = (r - g) / 255 / d + 4;
  return { h: (h * 60 + 360) % 360, s, v: max };
}
const isGreenOrRed = ({ h, s, v }) => s > 0.25 && v > 0.3 && ((h >= 80 && h <= 170) || h >= 345 || h <= 12);

function judgmentColors(source) {
  const found = [];
  for (const m of source.matchAll(/#([0-9a-fA-F]{6})\b/g)) {
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16));
    if (isGreenOrRed(hue(r, g, b)) && !IDENTITY.has("#" + m[1].toUpperCase())) found.push("#" + m[1]);
  }
  for (const m of source.matchAll(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/g)) {
    if (isGreenOrRed(hue(+m[1], +m[2], +m[3]))) found.push(m[0]);
  }
  if (/\bhsla?\(/.test(source)) found.push("an hsl() color");
  return found;
}

test("the color checker itself: it flags greens and reds and lets blues, yellows, golds and neutrals through", () => {
  assert.deepStrictEqual(judgmentColors("a{color:#5CB85C} b{color:#D9534F} c{color:rgba(88, 196, 127, .4)} d{color:hsl(120, 60%, 40%)}"), ["#5CB85C", "#D9534F", "rgba(88, 196, 127", "an hsl() color"]);
  assert.deepStrictEqual(judgmentColors("a{color:#4EA8DD} b{color:#F0A340} c{color:#E8B23D} d{color:#1C4036} e{color:rgba(255,255,255,0.04)} f{color:#4F8F6B}"), []);
});

test("no green or red left in the stylesheet", () => {
  assert.deepStrictEqual(judgmentColors(read("css/styles.css")), []);
});

test("no green or red left in the Rivalries stylesheet", () => {
  assert.deepStrictEqual(judgmentColors(read("css/rivalries.css")), []);
});

test("no green or red left in the Draft stylesheet", () => {
  assert.deepStrictEqual(judgmentColors(read("css/draft.css")), []);
});

test("no green or red left in the Seasons stylesheet", () => {
  assert.deepStrictEqual(judgmentColors(read("css/season.css")), []);
});

test("Seasons: good is the yellow token and bad the blue one, in every shaded thing the page draws", () => {
  const css = read("css/season.css");
  assert.match(css, /\.sn-tone-good \{ color: var\(--good\); \}/);
  assert.match(css, /\.sn-tone-bad \{ color: var\(--bad\); \}/);
  assert.match(css, /\.sn-slot-best \{ background: var\(--good\); \}/, "a slot column's best is yellow");
  assert.match(css, /\.sn-slot-worst \{ background: var\(--bad\); \}/, "and its worst is blue");
  assert.match(css, /\.sn-g-top \{ color: var\(--bg\); background: var\(--good\);/, "the week's top score is yellow");
  assert.match(css, /\.sn-g-low \{ color: var\(--bg\); background: var\(--bad\);/, "the week's lowest is blue");
  assert.match(css, /\.sn-luck-2 \{ background: var\(--good\);/, "very lucky is yellow");
  assert.match(css, /\.sn-luck-m2 \{ background: var\(--bad\);/, "very unlucky is blue");
});

test("Draft: a steal is yellow and a costly pick is blue, from the shared tokens, and the best grade is the yellow", () => {
  const css = read("css/draft.css");
  assert.match(css, /\.dr-tone-good:not\(\.dr-tile\) \{ color: var\(--good\); \}/);
  assert.match(css, /\.dr-tone-bad:not\(\.dr-tile\) \{ color: var\(--bad\); \}/);
  assert.match(css, /\.dr-tile\.dr-tone-good \.dr-tile-main \{ color: var\(--good\); \}/);
  assert.match(css, /\.dr-tile\.dr-tone-bad \.dr-tile-main \{ color: var\(--bad\); \}/);
  assert.match(css, /\.page-draft \.gr-S \{ background: #FFB938;/, "an S is the good yellow");
  assert.match(css, /\.page-draft \.gr-F \{ background: #2A6396;/, "an F is a blue, never red");
  assert.match(css, /\.page-draft \.gr-Splus \{ background: #FFD58A;/, "an S+ is the brighter gold the Teams and Seasons pages use");
});

test("no green or red left in the page scripts (the team line palette in charts.js is the one exception)", () => {
  for (const f of jsFiles) {
    if (CATEGORICAL_PALETTE_FILES.has(f)) continue;
    assert.deepStrictEqual(judgmentColors(read(`js/${f}`)), [], `js/${f}`);
  }
});

test("good and bad are one pair of tokens, and every good/bad style uses them", () => {
  const css = read("css/styles.css");
  assert.match(css, /--good: #FFB938;/);
  assert.match(css, /--bad: #5AB0F2;/);
  assert.match(css, /\.luck-positive \{ color: var\(--good\);/);
  assert.match(css, /\.luck-negative \{ color: var\(--bad\);/);
  assert.match(css, /\.matchup-status\.st-progress \{ color: var\(--good\); \}/);
  assert.match(css, /\.result-leads \{ color: var\(--good\);/);
  assert.match(css, /\.fresh-live \{ color: var\(--good\);/);
  assert.match(css, /\.fresh-behind \{ color: var\(--bad\);/, "a chip that is behind is the bad color, not a second yellow");
  assert.match(css, /\.rb-row\.rb-low \{ border-left-color: var\(--bad\); \}/, "a record's lowlight accent is the bad color");
  assert.match(css, /\.tm-luck b\.up \{ color: var\(--good\); \}/, "Teams: a lucky season is the good color");
  assert.match(css, /\.tm-luck b\.down \{ color: var\(--bad\); \}/, "Teams: an unlucky season is the bad color");
  assert.match(css, /\.tm-rank\.in \{ color: var\(--good\)/, "Teams: inside the playoff spots is yellow");
  assert.match(css, /\.tm-rank\.out \{ color: var\(--bad\)/, "Teams: outside the playoff spots is blue");
});

test("no page text still explains a heatmap as green and red", () => {
  for (const f of jsFiles) {
    const src = read(`js/${f}`);
    assert.ok(!/\bgreen is\b|\bred is\b|Green is your|green -> yellow -> red/i.test(src), `js/${f} still describes green/red`);
  }
  for (const f of fs.readdirSync(ROOT).filter((x) => x.endsWith(".html"))) {
    assert.ok(!/green is|red is/i.test(read(f)), `${f} still describes green/red`);
  }
});

test("the yellow/blue legend wording is on the pages that color by best and worst", () => {
  assert.ok(read("js/player.js").includes("yellow is their best, blue is their worst"));
});

test("playoff odds chart callouts: clinched is the good color and eliminated is the bad color", () => {
  const src = read("js/season.js");
  assert.match(src, /Clinched — Wk \$\{i \+ 1\}`, color: "var\(--good\)"/);
  assert.match(src, /Eliminated — Wk \$\{i \+ 1\}`, color: "var\(--bad\)"/);
});

// ---- Night Game: near-black, white text, gold saved for what is good ----
const token = (name) => read("css/styles.css").match(new RegExp(`--${name}: (#[0-9A-F]{6});`))[1];
const lum = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);

test("every text color is readable on the page and on a card (4.5:1 or better)", () => {
  for (const name of ["chalk", "chalk-dim", "accent", "gold", "good", "bad"]) {
    for (const surface of ["bg", "card"]) assert.ok(contrast(token(name), token(surface)) >= 4.5, `${name} on ${surface}`);
  }
  for (const fill of ["accent", "good", "bad"]) assert.ok(contrast(token("bg"), token(fill)) >= 4.5, `dark text on ${fill}`);
});

test("gold means good or champion: what is selected, linked or yours uses the white accent", () => {
  const css = ["styles", "draft", "rivalries", "season"].map((n) => read(`css/${n}.css`)).join("\n").replace(/\/\*[\s\S]*?\*\//g, "");
  const golden = [];
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (!/var\(--(gold|good)(-dim)?\)|rgba\(255, 184, 56/.test(m[2])) continue;
    for (const sel of m[1].split(",").map((s) => s.trim())) {
      if (/pill\.(on|active)|\.nav-|\.tab-item|chart-tab|\.dr-(year|tab|pill|ychip)\.active|you-tag|mt-you|dr-you|tr\.mine|mine-name|eyebrow|:focus-visible|^a$/.test(sel) && !/hot-rivalry/.test(sel)) golden.push(sel);
    }
  }
  assert.deepStrictEqual(golden, []);
});

test("no turf green left over: neutral surfaces are gray, and the two heat scales match", () => {
  for (const n of ["styles", "draft", "rivalries", "season"]) assert.ok(!/turf-(dark|mid|line)|#14261C|#1F3B2C|#2A4A36/i.test(read(`css/${n}.css`)), n);
  const utils = read("js/utils.js");
  for (const [name, js] of [["heat-low", "HEAT_LOW"], ["heat-mid", "HEAT_MID"], ["heat-high", "HEAT_HIGH"]]) assert.ok(utils.includes(`${js} = "${token(name)}"`), name);
});
