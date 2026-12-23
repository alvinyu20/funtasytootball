#!/usr/bin/env node
/*
  Season rehearsal: opens every page of the site in a real browser at every
  stage of a season (tests/rehearsal/stages.js) and fails if a page breaks.

    npm run rehearse                          everything (about a minute)
    npm run rehearse -- --stage=semifinals    one stage (a comma list works)
    npm run rehearse -- --page=index          one page
    npm run rehearse -- --shots=/tmp/shots    also save a screenshot of each

  Needs Google Chrome or Chromium (CHROME_PATH overrides the search); nothing
  to install. It never talks to Sleeper: a small local server hands the pages
  the stage's data, and every other address is blocked.

  What fails a page: a script error; the "couldn't load" message; a panel still
  showing its loading placeholder or "Not available right now"; undefined, NaN,
  null, Invalid Date or [object Object] in the text; sideways scrolling on a
  phone. Home also has to show what the stage promises (its `home`).
*/
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const http = require("node:http");
const { spawn } = require("node:child_process");
const { STAGES, snapshotFor, LEAGUE_2026, LEAGUE_2027, finished } = require("./stages.js");

const ROOT = path.join(__dirname, "..", "..");
const FIXTURES = path.join(__dirname, "..", "fixtures");
const PAGES = fs.readdirSync(ROOT).filter((f) => f.endsWith(".html")).map((f) => f.replace(".html", "")).sort();
const PHONE = { width: 390, height: 844 };
const PAGE_TIMEOUT_MS = 30000;
const TABS = Math.max(2, Math.min(4, os.cpus().length));
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png" };

const arg = (name) => (process.argv.find((a) => a.startsWith(`--${name}=`)) || "").split("=")[1];
const list = (name) => (arg(name) ? arg(name).split(",") : null);

// ---- the stage's files and Sleeper answers -------------------------------------------------------------
const readJson = (...p) => JSON.parse(fs.readFileSync(path.join(ROOT, ...p), "utf8"));
const archiveIndex = readJson("data", "sleeper-archive", "index.json").filter((e) => Number(e.season) < 2026);
const isRenewed = (stage) => stage.season.league.league_id === LEAGUE_2027;
const complete2026 = finished();
const EXTRAS = JSON.parse(fs.readFileSync(path.join(FIXTURES, "power-rankings-extras-2026-week-14.json"), "utf8"));

// Files that differ by stage or that would drift as the live data moves on. Everything else is served as it is.
function stageFile(stage, file) {
  if (file === "js/config.js") return fs.readFileSync(path.join(ROOT, file), "utf8").replace(/const LEAGUE_ID = "[^"]*"/, `const LEAGUE_ID = "${stage.season.league.league_id}"`);
  const year = /^data\/sleeper-archive\/(\d{4})\.json$/.exec(file);
  // Tuesday's backup of a season still being played: its older weeks spare the pages a request each.
  const { season: now, state } = stage;
  if (file === "data/sleeper-archive/2026.json" && !isRenewed(stage) && now.weeks.length && now.league.status !== "complete" && state.season_type === "regular") {
    return JSON.stringify({ ...now, nflWeek: state.week, draft: { draftId: "draft", picks: now.picks } });
  }
  const backedUp = isRenewed(stage) || stage.season.league.status === "complete";
  if (year && Number(year[1]) >= 2026) return year[1] === "2026" && backedUp ? JSON.stringify({ ...complete2026, draft: { draftId: "draft", picks: complete2026.picks } }) : null;
  if (file === "data/sleeper-archive/index.json") {
    const now = { season: "2026", leagueId: LEAGUE_2026, previousLeagueId: complete2026.league.previous_league_id, status: backedUp ? "complete" : "in_season" };
    return JSON.stringify([...archiveIndex, now]);
  }
  if (file === "data/power-rankings-snapshot.json") return JSON.stringify(snapshotFor(stage));
  if (file === "data/power-rankings-extras.json") return JSON.stringify({ ...EXTRAS, week: snapshotFor(stage).week });
  return undefined;
}

// Sleeper's public API, answered from the stage. null = 404, as Sleeper does for things that don't exist.
function sleeper(stage, parts) {
  const [kind, id, what, week] = parts;
  if (kind === "state") return stage.state;
  if (kind === "draft") return stage.season.picks;
  if (kind !== "league") return null;
  const entry = id === stage.season.league.league_id ? stage.season : id === LEAGUE_2026 ? complete2026 : null;
  if (!entry) return null;
  switch (what) {
    case undefined: return entry.league;
    case "rosters": return entry.rosters;
    case "users": return entry.users;
    case "winners_bracket": return entry.bracket;
    case "matchups": return (entry.weeks.find((w) => String(w.week) === week) || { matchups: [] }).matchups;
    case "transactions": return entry.transactions.filter((t) => String(t.leg) === week);
    case "drafts": return [{ draft_id: "draft", status: entry.league.status === "pre_draft" ? "pre_draft" : "complete", type: "snake" }];
    default: return null;
  }
}

function serve() {
  const stages = new Map(STAGES.map((s) => [s.id, s]));
  const server = http.createServer((req, res) => {
    const url = decodeURIComponent(new URL(req.url, "http://x").pathname);
    const [, stageId, kind, ...rest] = url.split("/");
    const stage = stages.get(stageId);
    const send = (body, type) => (body == null ? (res.writeHead(404), res.end()) : (res.writeHead(200, { "Content-Type": type }), res.end(body)));
    if (!stage) return send(null);
    if (kind === "sleeper") {
      const answer = sleeper(stage, rest);
      return send(answer == null ? null : JSON.stringify(answer), TYPES[".json"]);
    }
    const file = rest.join("/");
    const full = path.join(ROOT, file);
    if (!full.startsWith(ROOT + path.sep)) return send(null);
    const special = stageFile(stage, file);
    if (special !== undefined) return send(special, TYPES[path.extname(file)]);
    return send(fs.existsSync(full) && fs.statSync(full).isFile() ? fs.readFileSync(full) : null, TYPES[path.extname(file)] || "application/octet-stream");
  });
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(server)));
}

// ---- Chrome, over its own debugging socket --------------------------------------------------------------
function findChrome() {
  const names = ["google-chrome", "google-chrome-stable", "chromium", "chromium-browser"];
  const found = [process.env.CHROME_PATH, ...names.flatMap((n) => (process.env.PATH || "").split(path.delimiter).map((d) => path.join(d, n))), "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].find((p) => p && fs.existsSync(p));
  if (!found) throw new Error("Chrome was not found. Set CHROME_PATH to its program file.");
  return found;
}

async function launchChrome() {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "rehearsal-"));
  const child = spawn(findChrome(), ["--disable-features=BackForwardCache", "--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--no-sandbox", "--no-first-run", "--disable-gpu", "--hide-scrollbars", "--no-proxy-server", "--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1", "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
  const address = await new Promise((resolve, reject) => {
    let log = "";
    child.stderr.on("data", (d) => {
      log += d;
      const m = /DevTools listening on (ws:\S+)/.exec(log);
      if (m) resolve(m[1]);
    });
    child.on("exit", () => reject(new Error(`Chrome did not start:\n${log}`)));
    setTimeout(() => reject(new Error(`Chrome took too long to start:\n${log}`)), 30000).unref();
  });
  const socket = new WebSocket(address);
  await new Promise((resolve, reject) => ((socket.onopen = resolve), (socket.onerror = reject)));
  let next = 1;
  const waiting = new Map();
  const listeners = new Map(); // sessionId -> fn(method, params)
  socket.onmessage = ({ data }) => {
    const msg = JSON.parse(data);
    if (msg.id) {
      const { resolve, reject } = waiting.get(msg.id);
      waiting.delete(msg.id);
      return msg.error ? reject(new Error(msg.error.message)) : resolve(msg.result);
    }
    const fn = listeners.get(msg.sessionId);
    if (fn) fn(msg.method, msg.params);
  };
  const send = (method, params = {}, sessionId) =>
    new Promise((resolve, reject) => {
      waiting.set(next, { resolve, reject });
      socket.send(JSON.stringify({ id: next++, method, params, sessionId }));
    });
  const close = async () => {
    const gone = new Promise((resolve) => child.on("exit", resolve));
    await send("Browser.close").catch(() => {});
    await gone;
    fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
  };
  return { send, listeners, close };
}

// Runs before the page's own scripts: Sleeper's address goes to the local server, the clock is set to the
// stage's day, and a team is picked so the "you" pieces draw too.
const beforePage = (stage, base, me) => `(() => {
  const real = window.fetch.bind(window);
  window.fetch = (url, opts) => real(String(url).replace("https://api.sleeper.app/v1/", ${JSON.stringify(`${base}/${stage.id}/sleeper/`)}), opts);
  const shift = Date.parse(${JSON.stringify(`${stage.date}T18:00:00Z`)}) - Date.now();
  const RealDate = Date;
  window.Date = class extends RealDate {
    constructor(...a) { a.length ? super(...a) : super(RealDate.now() + shift); }
    static now() { return RealDate.now() + shift; }
  };
  try { localStorage.clear(); localStorage.setItem("funtasy.myTeam", ${JSON.stringify(me)}); } catch (e) {}
})()`;

// Still loading? A placeholder that is on screen, or requests that have not come back.
const SETTLED = `!document.querySelector(".skel, .skel-rows, [class*='skel-']")`;

const LOOK = `(() => {
  document.querySelectorAll("[data-sn-tab]").forEach((tab) => (tab.hidden = false)); // read all four tabs of Seasons
  const text = document.body.innerText;
  const shown = (el) => !!el && el.getClientRects().length > 0;
  const has = (id) => { const el = document.getElementById(id); return el ? el.textContent.replace(/\\s+/g, " ").trim() : ""; };
  const lines = (re) => text.split("\\n").filter((l) => re.test(l)).slice(0, 3);
  return {
    failed: lines(/couldn.t (load|reach)|not available right now/i),
    junk: lines(/\\bundefined\\b|\\bNaN\\b|\\bnull\\b|Invalid Date|\\[object |Infinity/),
    placeholders: [...document.querySelectorAll("[class*='skel']")].filter(shown).length,
    sideways: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    length: text.length,
    heading: has("sb-sub"),
    thisWeek: has("this-week-title"),
    myTeam: has("my-team-card"),
    games: document.querySelectorAll("#matchups-list .matchup-preview, #matchups-list .mu-card").length,
    last: document.querySelectorAll("#last-week-matchups-list .lw-row").length,
    standings: document.querySelectorAll("#standings-list > *, #standings-body tr").length,
    champion: has("home-champ"),
    defending: has("home-defending"),
    road: has("bracket-card"),
    // Everybody goes by one name on Home: what is shown is the username it is marked with.
    renamed: [...document.querySelectorAll("main.home [data-username]")].filter((el) => el.childElementCount < 2 && el.textContent.trim() !== el.getAttribute("data-username")).map((el) => el.textContent.trim()),
    search: !!document.querySelector(".site-nav .find-btn"),
    next: document.querySelectorAll(".next-cards a").length,
    names: document.querySelectorAll("main a.who").length,
    folded: document.querySelectorAll("table[data-fold]:not(.fold)").length,
    menu: [...document.querySelectorAll(".hist-jump :is(a, button)")].filter(shown).length,
    panels: Object.fromEntries(["featured-matchup-panel", "matchups-list", "last-week-matchups-list", "streaks-panel", "power-rankings-snapshot", "recent-activity-panel", "latest-records"].map((id) => [id, has(id)])),
    empty: [...document.querySelectorAll(".empty-state")].filter(shown).map((el) => el.textContent.trim()),
  };
})()`;

// What Home promises at this stage. `full` means every panel has something real in it.
function homeProblems(home, seen) {
  const out = [];
  if (home.heading && !home.heading.test(seen.heading)) out.push(`the heading says "${seen.heading}", expected ${home.heading}`);
  if (home.games != null && seen.games !== home.games) out.push(`This Week shows ${seen.games} games, expected ${home.games}`);
  if (home.last != null && seen.last !== home.last) out.push(`Last Week shows ${seen.last} games, expected ${home.last}`);
  if (home.champion && !seen.champion.includes(home.champion)) out.push(`no champion banner for ${home.champion}`);
  if (!home.champion && seen.champion) out.push("a champion banner before the final is decided");
  if (home.defending && !seen.defending.includes(home.defending)) out.push(`the defending champ reads "${seen.defending}", expected ${home.defending}`);
  if (!(home.thisWeek || /^This Week$/).test(seen.thisWeek)) out.push(`the matchups panel is titled "${seen.thisWeek}"`);
  if (home.myTeam && !home.myTeam.test(seen.myTeam)) out.push(`the My Team card reads "${seen.myTeam.slice(0, 160)}", expected ${home.myTeam}`);
  if (home.noOdds && /Playoffs/.test(seen.myTeam)) out.push("playoff odds before a game has been played (last season's?)");
  if (!seen.standings) out.push("the standings are empty");
  if (home.road ? !home.road.test(seen.road) : seen.road) out.push(`Road to the Title reads "${seen.road.slice(0, 120)}", expected ${home.road || "nothing"}`);
  if (seen.renamed.length) out.push(`not shown by username: ${[...new Set(seen.renamed)].join(", ")}`);
  if (home.full) {
    for (const id of ["streaks-panel", "power-rankings-snapshot", "recent-activity-panel", "latest-records"]) {
      if (!seen.panels[id] || /check back|no activity yet|not available/i.test(seen.panels[id])) out.push(`${id} is empty: "${seen.panels[id].slice(0, 60)}"`);
    }
  }
  return out;
}

// Scrolls down, opens another page, comes Back: the page has to be where it was.
const BACK_STAGES = ["semifinals"];
async function backProblems(ask, send, site) {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const evaluate = async (expression) => {
    for (let i = 0; i < 20; i++) {
      try {
        return await ask(expression);
      } catch (err) {
        await wait(100); // one page was just being swapped for the next
      }
    }
    return null;
  };
  const until = async (expression) => {
    for (let i = 0; i < 100 && !(await evaluate(expression)); i++) await wait(100);
  };
  await send("Page.reload"); // LOOK changed the page
  await wait(300);
  await until(`document.readyState === "complete" && ${SETTLED} && !!document.querySelector(".next-cards")`);
  await wait(400);
  await evaluate("window.scrollTo({ top: Math.min(1800, document.documentElement.scrollHeight - innerHeight - 200), behavior: 'instant' })");
  await wait(500);
  const [from, left] = [await evaluate("location.pathname"), await evaluate("Math.round(scrollY)")];
  await send("Page.navigate", { url: `${site}/history.html?away` });
  await until(`location.search === "?away" && document.readyState === "complete"`);
  await evaluate("history.back()");
  await until(`location.pathname === ${JSON.stringify(from)} && location.search !== "?away" && Math.abs(scrollY - ${left}) < 3`);
  await wait(900);
  const now = await evaluate("Math.round(scrollY)");
  return Math.abs(now - left) < 3 ? [] : [`Back lands at ${now}, not ${left}`];
}

async function visit(chrome, base, stage, page, me, shots) {
  const { browserContextId } = await chrome.send("Target.createBrowserContext");
  const { targetId } = await chrome.send("Target.createTarget", { url: "about:blank", browserContextId });
  const { sessionId } = await chrome.send("Target.attachToTarget", { targetId, flatten: true });
  const send = (method, params) => chrome.send(method, params, sessionId);
  const problems = [];
  let pending = 0;
  let quietSince = Date.now();
  let loaded = false;
  chrome.listeners.set(sessionId, (method, p) => {
    if (method === "Runtime.exceptionThrown") problems.push(`script error: ${((p.exceptionDetails.exception && p.exceptionDetails.exception.description) || p.exceptionDetails.text).split("\n").slice(0, 2).join(" ")}`);
    if (method === "Runtime.consoleAPICalled" && p.type === "error") problems.push(`console error: ${p.args.map((a) => a.description || a.value).join(" ").split("\n").slice(0, 2).join(" ")}`);
    if (method === "Page.loadEventFired") loaded = true;
    if (method === "Network.requestWillBeSent") pending++;
    if (method === "Network.loadingFinished" || method === "Network.loadingFailed") (pending = Math.max(0, pending - 1)), (quietSince = Date.now());
  });
  const evaluate = async (expression) => (await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true })).result.value;
  try {
    await Promise.all([send("Page.enable"), send("Runtime.enable"), send("Network.enable")]);
    await send("Emulation.setDeviceMetricsOverride", { ...PHONE, deviceScaleFactor: 1, mobile: false });
    await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
    await send("Page.addScriptToEvaluateOnNewDocument", { source: beforePage(stage, base, me) });
    await send("Page.navigate", { url: `${base}/${stage.id}/site/${page}.html` });
    const deadline = Date.now() + PAGE_TIMEOUT_MS;
    while (Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 60));
      if (loaded && pending === 0 && Date.now() - quietSince > 250 && (await evaluate(SETTLED))) break;
    }
    const seen = await evaluate(LOOK);
    if (seen.failed.length) problems.push(`says "${seen.failed.join('" / "')}"`);
    if (seen.junk.length) problems.push(`bad text: "${seen.junk.join('" / "')}"`);
    if (seen.placeholders) problems.push(`${seen.placeholders} loading placeholders never went away`);
    if (seen.sideways > 0) problems.push(`scrolls ${seen.sideways}px sideways on a phone`);
    if (seen.length < 200) problems.push("the page is all but blank");
    if (!seen.search) problems.push("no search button");
    if (seen.next !== 3) problems.push(`Where to next has ${seen.next} links`);
    if (["index", "power-rankings", "season"].includes(page) && !seen.names) problems.push("no manager name is a link");
    if (["season", "history"].includes(page) && seen.menu < 3) problems.push(`the section menu has ${seen.menu} links`);
    if (seen.folded) problems.push(`${seen.folded} wide tables were left unfolded`);
    if (BACK_STAGES.includes(stage.id)) problems.push(...(await backProblems(evaluate, send, `${base}/${stage.id}/site`)));
    if (page === "index") problems.push(...homeProblems(stage.home, seen));
    if (shots) {
      const height = Math.min(9000, await evaluate("document.documentElement.scrollHeight"));
      const { data } = await send("Page.captureScreenshot", { captureBeyondViewport: true, clip: { x: 0, y: 0, width: PHONE.width, height, scale: 1 } });
      fs.writeFileSync(path.join(shots, `${stage.id}.${page}.png`), Buffer.from(data, "base64"));
    }
    return { stage, page, problems, empty: seen.empty };
  } finally {
    chrome.listeners.delete(sessionId);
    await chrome.send("Target.disposeBrowserContext", { browserContextId }).catch(() => {});
  }
}

async function main() {
  const stages = STAGES.filter((s) => !list("stage") || list("stage").includes(s.id));
  const pages = PAGES.filter((p) => !list("page") || list("page").includes(p));
  if (!stages.length || !pages.length) throw new Error(`Nothing to open. Stages: ${STAGES.map((s) => s.id).join(", ")}. Pages: ${PAGES.join(", ")}.`);
  const shots = arg("shots");
  if (shots) fs.mkdirSync(shots, { recursive: true });
  const started = Date.now();
  const server = await serve();
  const chrome = await launchChrome();
  const base = `http://127.0.0.1:${server.address().port}`;
  const me = stages[0].season.users[0].display_name;
  const jobs = stages.flatMap((stage) => pages.map((page) => ({ stage, page })));
  const results = [];
  try {
    await Promise.all(
      Array.from({ length: TABS }, async () => {
        for (let job = jobs.shift(); job; job = jobs.shift()) results.push(await visit(chrome, base, job.stage, job.page, me, shots));
      })
    );
  } finally {
    await chrome.close();
    server.close();
    server.closeAllConnections();
  }
  let failures = 0;
  for (const stage of stages) {
    const mine = results.filter((r) => r.stage === stage);
    const bad = mine.filter((r) => r.problems.length).sort((a, b) => a.page.localeCompare(b.page));
    failures += bad.length;
    console.log(`${bad.length ? "FAIL" : "ok  "}  ${stage.title} (${stage.id})`);
    bad.forEach((r) => [...new Set(r.problems)].forEach((p) => console.log(`        ${r.page}.html: ${p}`)));
    if (process.argv.includes("--empty")) mine.filter((r) => r.empty.length).forEach((r) => console.log(`        (${r.page}.html empty: ${[...new Set(r.empty)].join(" | ").slice(0, 300)})`));
  }
  console.log(`\n${results.length} pages opened across ${stages.length} stages in ${Math.round((Date.now() - started) / 1000)}s: ${failures ? `${failures} with problems` : "all fine"}.`);
  process.exitCode = failures ? 1 : 0;
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
