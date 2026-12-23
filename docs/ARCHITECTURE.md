# Architecture and file map

Purpose: where everything lives and what feeds what, so an agent can open the right file first. Checked against the repo on 2026-12-22. Start from `CLAUDE.md`.

## Runtime model
- Static files served by GitHub Pages from `main`. No build, no bundler, no npm dependencies (`package.json` only holds the `test`, `rehearse` and `stamp` scripts).
- Each page loads its scripts with plain `<script src="js/...?v=hash">` tags; every file declares globals (`const DeepHistory = {...}`, `function escapeHtml`) that later files use. No ES modules.
- The browser reads the season in progress live from Sleeper (`https://api.sleeper.app/v1`, via `js/sleeper-api.js`) and finished seasons from `data/sleeper-archive/` (a saved season is trusted only once its copy says `complete`; of the running one, only weeks at least a week old). Precomputed files in `data/` cover what can't be done live (Power Rankings with hand-typed ROS ranks, injuries, records history, raw box-score stats, player ownership).
- `fetchJsonSafe` (in `js/utils.js`) fetches `data/` files with `cache: "no-cache"`; JS/CSS URLs carry a content hash (`npm run stamp`). Player directory is cached in `localStorage` up to a week, a live-fetched finished season up to a day.

## Pages and their scripts (load order)
Every page first loads `nav.js config.js photo-ids.js utils.js my-team.js ui.js sleeper-api.js` and last `place.js tables.js links.js tools.js`; in between:

| Page | Then loads | Extra CSS |
|---|---|---|
| `index.html` Home | deep-history, animations, dashboard | |
| `history.html` | deep-history, manual-history, history-data, history | |
| `teams.html` | deep-history, metrics, manual-history, history-data, teams-data, teams | |
| `season.html` Seasons | deep-history, metrics, charts, animations, manual-history, history-data, season-data, season | `css/season.css` |
| `draft.html` | deep-history, metrics, rivalries-data, draft-data, draft | `css/draft.css` |
| `power-rankings.html` | share, power-rankings | |
| `trades.html` | deep-history, metrics, trades | |
| `rivalries.html` | deep-history, manual-history, history-data, rivalries-data, rivalries | `css/rivalries.css` |
| `records.html` | deep-history, metrics, animations, record-book, record-defs, records | |
| `player.html` Players | charts, animations, player | |

`img/` holds the link-preview picture and icons, `site.webmanifest` the home-screen name. All pages use `css/styles.css` (theme variables in `:root`). Nav links are identical on every page (enforced by `tests/layout-and-nav.test.js`).

## js/ modules
- `config.js` — LEAGUE_ID (current season only; older seasons found through `previous_league_id`), every `data/` path, LAST_FANTASY_WEEK.
- `utils.js` — HTML escaping, formatting (`luckBadge`, `num1`, `signed1`), `isLeagueLive`, `fetchJsonSafe`, `freshnessChipHtml`, heat colors, player photo helpers.
- `nav.js` — drop-downs in the wide top bar; below 1000px the same links as a sheet opened from the tab bar's League button. `ui.js` — swaps avatar letters for Sleeper pictures, removes loading placeholders (or turns them into "Not available right now" on an error), grows bars and counts numbers up once per panel, champion confetti. `place.js` — Back returns to where you were. `tables.js` — wide tables as rows on phones, "Just me". `links.js` — tappable names, the quick card, "Where to next", the year the menus keep. `tools.js` — search, the section menu, stat meanings. `share.js` — the Power Rankings image. `my-team.js` — "My team" picker saved in localStorage; highlights that manager everywhere.
- `sleeper-api.js` — all Sleeper requests, `seasonClock` (one week count for the whole season), season chain, archive fallback, slim player directory.
- `deep-history.js` — loads every season's weeks, lineups, transactions and drafts; computes career, season and league stats (`computeStats`, `completedThroughWeek`, `luckPercent`).
- `metrics.js` — `Metrics.analyze` / `prepareSeason`: draft grades (`applyDraftGrades`), MVP and MVP race, Champion's Ace, wire value, trade verdicts, injury luck, steals/busts/cursed.
- `manual-history.js` — ESPN-era (2015–2019) `data/manual-history.json` into the shapes the Sleeper-era renderers expect (season cards, brackets, career totals, all-play Luck when `overallRecord` exists).
- `history-data.js` — the season ledger and owner cells shared by History, Teams, Seasons and Rivalries.
- `teams-data.js`, `season-data.js`, `draft-data.js`, `rivalries-data.js` — no-DOM number builders for those pages.
- `record-book.js` (`RecordBook.buildFacts`, pure) + `record-defs.js` (one entry per record, wording and sort) — the Record Book.
- Renderers: `dashboard.js` (Home, playoff-aware), `history.js`, `teams.js`, `season.js` (`buildSeasonView`), `draft.js`, `power-rankings.js` (reads the snapshot only, computes nothing), `trades.js`, `rivalries.js`, `records.js`, `player.js`.
- `charts.js` (SVG line/bar charts), `animations.js` (scroll-in reveals, count-ups, dropdowns).
- `2026.js` — old "meet your teams" page script; no page loads it (`2026.html` deleted in 161343f); tested by `tests/teams-2026.test.js`.

## scripts/
- `backup-sleeper-data.js` — saves every season from Sleeper into `data/sleeper-archive/<season>.json` and `players.json`; finished seasons are fetched once.
- `build-photo-ids.js` — `js/photo-ids.js`, ESPN ids for the large player photos. By hand, once a year.
- `build-fast-data.js` — `data/sleeper-archive/index.json` and `data/players-slim.json` from the backup.
- `build-player-index.js` — `data/player-index.json` (ownership timeline per started player).
- `update-injuries.js` — `data/injuries.json` from nflverse injury reports (CC-BY 4.0) + DynastyProcess ID crosswalk.
- `build-team-raw-stats.js` — `data/team-raw-stats.json` (box-score totals of started lineups).
- `build-records-feed.js` — `data/records-feed.json`, `data/records-history.json` and `data/search-index.json`, using `lib/records-replay.js` (replays history week by week, ~20 s) and `lib/records-reach.js`.
- `update-power-rankings.js` — the four Power Rankings files; Monte Carlo playoff/title odds, MVP race, `lib/pr-extras.js` (strength of schedule, weekly scores, lineup slots). Exits without writing when the current week isn't final, and stops at the last regular-season week.
- `stamp-asset-versions.js` — `?v=` hashes on root HTML pages (`npm run stamp`, `-- --check`).
- `lib/load-site-modules.js` — loads real `js/` files into a Node vm for the scripts (fetch is disabled). `lib/finished-weeks.js` — the site's own finished-week rule for scripts.

## data/ files
| File | Written by | Read by |
|---|---|---|
| `sleeper-archive/<year>.json`, `players.json` | backup-sleeper-data (Tue) | sleeper-api.js, all scripts |
| `sleeper-archive/index.json`, `players-slim.json` | build-fast-data (Tue) | sleeper-api.js |
| `player-index.json` | build-player-index (Tue) | player.js |
| `injuries.json` | update-injuries (Tue) | draft, records, season, teams, trades; update-power-rankings |
| `team-raw-stats.json` | build-team-raw-stats (Tue) | records.js |
| `records-feed.json` | build-records-feed (Tue) | dashboard.js |
| `records-history.json` | build-records-feed (Tue) | records.js |
| `search-index.json` | build-records-feed (Tue), managers and head-to-heads from `scripts/lib/people.js` | links.js, tools.js, records.js |
| `power-rankings-snapshot.json` | update-power-rankings | dashboard, my-team, power-rankings |
| `power-rank-history.json` | update-power-rankings | dashboard, power-rankings |
| `power-rank-csv-history.json` | update-power-rankings (current season); earlier seasons recovered by hand | records, season |
| `power-rankings-extras.json` | update-power-rankings | power-rankings |
| `team-strength.json` | Alvin, by hand (FantasyPros ROS rank + `pt`, `asOf`) | update-power-rankings, dashboard, my-team |
| `manual-history.json` | by hand (ESPN 2015–2019) | history, records, rivalries, season, teams |
| `season-awards.json` | by hand (league vote, keyed by year) | season, teams |

Sizes to respect: `sleeper-archive/players.json` 14 MB, `player-index.json` 3 MB, each season archive ~400 KB, `players-slim.json` ~430 KB. Query them with `node -e`/`python3`, don't read them.

## .github/
- `workflows/weekly-update.yml` — Tuesdays 10:17 UTC or by hand. Calls, in order: `update-injuries.yml` → `sleeper-data-pipeline.yml` (backup, fast-load files, player index) → `build-team-raw-stats.yml` → `build-records-feed.yml` → `tests.yml`. Each can also be run on its own. A failed injury step doesn't stop the rest; a failed backup does.
- `workflows/update-power-rankings.yml` — on a push of `data/team-strength.json` to `main`, or by hand.
- `workflows/ship.yml` — on a push to `ship` or `ship-*`: rebase on `main`, `npm test`, `npm run rehearse`, then move `main` and delete the branch.
- `workflows/tests.yml` — the same two checks on direct pushes to `main` (not data-only ones), on pull requests, by hand, and as the weekly update's last step.
- `commit-data.sh` — how every data workflow saves: commits only a change, retries on top of someone else's push.

## tests/
- `*.test.js` — Node's built-in runner. `helpers/site-env.js` loads real `js/` files into a vm (`loadSiteModules([...])`); `KNOWN_EXPORTS` lists the `const` globals promoted to the context. Made-up leagues in `helpers/*-fixture.js`.
- `fixtures/` — the real 2026 season, Power Rankings snapshot and extras, frozen after Week 14.
- `rehearsal/` — `stages.js` builds each point of a season from the fixtures; `run.js` serves the site locally with Sleeper's answers replaced and opens every page in Chrome. `npm run rehearse -- --stage=… --page=… --shots=dir`.
- Guard tests worth knowing: `asset-versions` (stamps), `workflows` (one schedule, step order, the gate), `docs` (notes stay short and true), `layout-and-nav`, `fresh-home` (no builder words), `color-scheme`, `ui-polish`.
