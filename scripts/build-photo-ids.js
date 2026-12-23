#!/usr/bin/env node
/*
  Writes js/photo-ids.js: each player's ESPN id by Sleeper id, for everyone who appears in
  this league's history. ESPN's headshots are 600x436 where Sleeper's are 350x254, so the
  large photos use them (see playerPhotoHtml in js/utils.js).

      node scripts/build-photo-ids.js                 downloads the id list
      node scripts/build-photo-ids.js --file ids.csv  reads a saved copy

  The ids come from the public DynastyProcess list; Sleeper's own espn_id fills any gap
  (it stops around the 2021 rookies). Run it by hand once the new season's rookies have
  been drafted, then `npm run stamp`. A player without an id keeps his Sleeper photo.
*/
const fs = require("node:fs");
const path = require("node:path");
const { referencedPlayerIds } = require("./build-fast-data.js");

const ROOT = path.join(__dirname, "..");
const SOURCE = "https://raw.githubusercontent.com/dynastyprocess/data/master/files/db_playerids.csv";

// The columns read here never hold a comma or a quote; a row that does is simply longer.
function idsFromCsv(csv) {
  const [head, ...lines] = csv.trim().split(/\r?\n/).map((line) => line.split(","));
  const [sleeper, espn] = ["sleeper_id", "espn_id"].map((name) => head.indexOf(name));
  if (sleeper < 0 || espn < 0) throw new Error("the id list has no sleeper_id or espn_id column");
  return new Map(lines.map((c) => [c[sleeper], c[espn]]).filter(([s, e]) => /^\d+$/.test(s) && /^\d+$/.test(e)));
}

function photoIds(playerIds, listed, directory) {
  const out = {};
  [...playerIds]
    .filter((id) => /^\d+$/.test(id))
    .sort((a, b) => a - b)
    .forEach((id) => {
      const espn = Number(listed.get(String(id)) || (directory[id] && directory[id].espn_id));
      if (espn > 0) out[id] = espn;
    });
  return out;
}

async function main() {
  const at = process.argv.indexOf("--file");
  let csv;
  if (at > 0) csv = fs.readFileSync(process.argv[at + 1], "utf8");
  else {
    const res = await fetch(SOURCE);
    if (!res.ok) throw new Error(`the id list answered ${res.status}`);
    csv = await res.text();
  }
  const dir = path.join(ROOT, "data", "sleeper-archive");
  const archives = fs.readdirSync(dir).filter((f) => /^\d{4}\.json$/.test(f)).map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")));
  const file = JSON.parse(fs.readFileSync(path.join(dir, "players.json"), "utf8"));
  const wanted = [...referencedPlayerIds(archives)].map(String).filter((id) => /^\d+$/.test(id));
  const ids = photoIds(wanted, idsFromCsv(csv), file.players || file);
  const body = `// Sleeper id -> ESPN id, for the large player photos. Written by scripts/build-photo-ids.js.\nconst ESPN_PHOTO_IDS = ${JSON.stringify(ids).replace(/"/g, "")};\n`;
  fs.writeFileSync(path.join(ROOT, "js", "photo-ids.js"), body);
  console.log(`js/photo-ids.js: ${Object.keys(ids).length} of ${wanted.length} players`);
}

module.exports = { idsFromCsv, photoIds };
if (require.main === module) main().catch((err) => (console.error(err.message), process.exit(1)));
