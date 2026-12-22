/*
  The GitHub Actions set-up: the gate in front of the live site (ship.yml), the
  Tuesday run in its order (weekly-update.yml), and the script that saves data.
*/
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync, spawnSync } = require("node:child_process");

const ROOT = path.join(__dirname, "..");
const DIR = path.join(ROOT, ".github", "workflows");
const files = fs.readdirSync(DIR);
// Without the comments, which talk about schedules and pushes too.
const code = (f) => fs.readFileSync(path.join(DIR, f), "utf8").split("\n").filter((l) => !l.trim().startsWith("#")).join("\n");

test("only the weekly update has a schedule: four separate clocks is how the steps used to run out of order", () => {
  assert.deepStrictEqual(files.filter((f) => /^\s*schedule:/m.test(code(f))), ["weekly-update.yml"]);
});

test("weekly update: injuries, Sleeper backup, raw stats, records, then the tests, each waiting for what it reads", () => {
  const yml = code("weekly-update.yml");
  const jobs = [...yml.slice(yml.indexOf("\njobs:")).matchAll(/^ {2}([\w-]+):\n([\s\S]*?)(?=^ {2}[\w-]+:\n|$(?![\s\S]))/gm)].map(([, id, body]) => ({
    id,
    uses: /uses: \.\/\.github\/workflows\/(\S+)/.exec(body)[1],
    needs: (/needs: \[?([^\]\n]*)/.exec(body) || [, ""])[1].split(",").map((s) => s.trim().split(" ")[0]).filter(Boolean),
  }));
  assert.deepStrictEqual(jobs, [
    { id: "injuries", uses: "update-injuries.yml", needs: [] },
    { id: "sleeper", uses: "sleeper-data-pipeline.yml", needs: ["injuries"] },
    { id: "raw-stats", uses: "build-team-raw-stats.yml", needs: ["sleeper"] },
    { id: "records", uses: "build-records-feed.yml", needs: ["sleeper", "raw-stats"] },
    { id: "check", uses: "tests.yml", needs: ["injuries", "sleeper", "raw-stats", "records"] },
  ]);
  jobs.forEach((j) => assert.match(code(j.uses), /^ {2}workflow_call:/m, `${j.uses} can be called`));
  assert.match(yml, /workflow_dispatch:/, "one button does the whole run");
});

test("ship: the tests and the rehearsal both run before main moves", () => {
  const yml = code("ship.yml");
  const order = ["git rebase origin/main", "run: npm test", "run: npm run rehearse", "git push origin HEAD:main"].map((s) => yml.indexOf(s));
  assert.ok(order.every((at, i) => at > (i ? order[i - 1] : 0)), String(order));
  assert.ok(!/continue-on-error|\|\| true/.test(yml), "nothing lets a failure through");
  assert.match(code("tests.yml"), /run: npm test[\s\S]*run: npm run rehearse/);
});

test("every workflow that saves data does it through commit-data.sh, from the newest commit", () => {
  const savers = files.filter((f) => /commit-data\.sh/.test(code(f)));
  assert.deepStrictEqual(savers.sort(), ["build-records-feed.yml", "build-team-raw-stats.yml", "sleeper-data-pipeline.yml", "update-injuries.yml", "update-power-rankings.yml"]);
  files.filter((f) => f !== "ship.yml").forEach((f) => assert.ok(!/git (commit|push|add)/.test(code(f)), `${f} pushes on its own`));
  savers.forEach((f) => assert.match(code(f), /ref: \$\{\{ github\.ref \}\}/, f));
});

test("commit-data.sh: saves a change, does nothing when there is none, and gets past someone else's push", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "commit-data-"));
  const env = { ...process.env, GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@t", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@t" };
  const git = (cwd, ...a) => execFileSync("git", ["-c", "commit.gpgsign=false", ...a], { cwd, env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  const at = (...p) => path.join(tmp, ...p);
  try {
    git(tmp, "init", "-q", "--bare", "-b", "main", "origin.git");
    git(tmp, "clone", "-q", at("origin.git"), "person");
    git(at("person"), "checkout", "-q", "-B", "main");
    fs.mkdirSync(at("person", "data"));
    fs.writeFileSync(at("person", "data", "a.json"), "1");
    git(at("person"), "add", ".");
    git(at("person"), "commit", "-qm", "start");
    git(at("person"), "push", "-q", "origin", "main");
    git(tmp, "clone", "-q", "--depth", "1", `file://${at("origin.git")}`, "bot");
    git(at("bot"), "config", "commit.gpgsign", "false");
    const save = () => spawnSync("bash", [path.join(ROOT, ".github", "commit-data.sh"), "Update a", "data/a.json"], { cwd: at("bot"), env, encoding: "utf8" });

    let run = save();
    assert.strictEqual(run.status, 0, run.stderr);
    assert.match(run.stdout, /nothing to commit/);

    fs.writeFileSync(at("person", "page.html"), "hello"); // someone pushes while the workflow is running
    git(at("person"), "add", ".");
    git(at("person"), "commit", "-qm", "page");
    git(at("person"), "push", "-q", "origin", "main");
    fs.writeFileSync(at("bot", "data", "a.json"), "2");
    run = save();
    assert.strictEqual(run.status, 0, run.stderr);
    assert.deepStrictEqual(git(at("origin.git"), "log", "--format=%s", "main").split("\n"), ["Update a [automated]", "page", "start"]);
    assert.strictEqual(git(at("origin.git"), "show", "main:data/a.json"), "2");
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

// The rehearsal itself needs Chrome and a minute (npm run rehearse); this keeps its stages honest.
test("season rehearsal: the stages go from pre-draft to next year's league, in order, in every status Sleeper uses", () => {
  const { STAGES, CHAMPION } = require("./rehearsal/stages.js");
  assert.strictEqual(new Set(STAGES.map((s) => s.id)).size, STAGES.length);
  STAGES.forEach((s, i) => assert.ok(!i || s.date >= STAGES[i - 1].date, `${s.id} is out of order`));
  assert.deepStrictEqual([...new Set(STAGES.map((s) => s.season.league.status))].sort(), ["complete", "drafting", "in_season", "post_season", "pre_draft"]);
  assert.ok(CHAMPION);
  const final = STAGES.find((s) => s.id === "championship").season;
  assert.strictEqual(new Set(final.weeks.find((w) => w.week === 17).matchups.map((m) => m.matchup_id).filter(Boolean)).size, 2, "the championship and the third-place game");
});
