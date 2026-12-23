/*
  Player photos: which address each size asks first, what happens when one has no photo,
  and the ESPN id list behind the large ones.
*/
const test = require("node:test");
const assert = require("node:assert");
const { loadSiteModules, runInLoadedContext } = require("./helpers/site-env.js");
const { idsFromCsv, photoIds } = require("../scripts/build-photo-ids.js");

const setup = () => loadSiteModules(["config.js", "photo-ids.js", "utils.js", "sleeper-api.js"]);
const urls = (c, id, size) => JSON.parse(runInLoadedContext(c, `JSON.stringify(playerPhotoUrls(${JSON.stringify(id)}, ${JSON.stringify(size)}))`));
const SLEEPER = "https://sleepercdn.com/content/nfl/players/4984.jpg";
const ESPN = "https://a.espncdn.com/i/headshots/nfl/players/full/3918298.png";

test("large photos ask ESPN first, small ones Sleeper, and each has the other as a backup", () => {
  const c = setup();
  ["player-photo-lg", "player-photo-hero", "player-photo-sm sn-photo sn-photo-lg", "player-photo-sm sn-photo sn-photo-xl"].forEach((size) => assert.deepStrictEqual(urls(c, "4984", size), [ESPN, SLEEPER], size));
  ["player-photo-xs", "player-photo-md", "player-photo-sm", "player-photo-sm sn-photo sn-photo-md"].forEach((size) => assert.deepStrictEqual(urls(c, "4984", size), [SLEEPER, ESPN], size));
  assert.deepStrictEqual(urls(c, "BUF", "player-photo-lg"), ["https://sleepercdn.com/content/nfl/players/BUF.jpg"], "no ESPN id, no second address");
});

test("a photo that fails tries its other address once, then shows the letter", () => {
  const c = setup();
  c.__img = { attrs: { "data-next": "second" }, src: "first", style: {}, nextElementSibling: { style: {} }, getAttribute(k) { return this.attrs[k] || null; }, removeAttribute(k) { delete this.attrs[k]; } };
  runInLoadedContext(c, "nextPhoto(__img)");
  assert.ok(c.__img.src === "second" && !c.__img.style.display);
  runInLoadedContext(c, "nextPhoto(__img)");
  assert.ok(c.__img.style.display === "none" && c.__img.nextElementSibling.style.display === "flex");
});

test("the id list: read by column name, bad rows skipped, Sleeper's own id only where the list has none", () => {
  const listed = idsFromCsv("name,espn_id,sleeper_id\nA,11,1\nB,NA,2\nC,33,NA\n");
  assert.deepStrictEqual([...listed], [["1", "11"]]);
  assert.deepStrictEqual(photoIds(["2", "1", "BUF", "3"], listed, { 1: { espn_id: 99 }, 2: { espn_id: 22 } }), { 1: 11, 2: 22 });
  assert.throws(() => idsFromCsv("a,b\n1,2"));
});

test("nearly everyone who has started for a team has a sharp photo", () => {
  const c = setup();
  const index = require("../data/player-index.json").players;
  const men = Object.keys(index).filter((id) => /^\d+$/.test(id));
  const covered = men.filter((id) => urls(c, id, "player-photo-lg").length === 2);
  assert.ok(covered.length / men.length > 0.95, `${covered.length} of ${men.length}`);
});
