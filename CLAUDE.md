# Funtasy Tootball: what is true now

Working guide for coding agents. Keep it short and current: replace lines, don't append to them. A test fails if this file passes 8 KB or names a file that isn't there.

A stats and history site for Alvin's 12-team Sleeper league (he is the commissioner; the readers are the league's managers). Static HTML, CSS and plain JavaScript: no framework, no build step, no dependencies, no server.

- Live: https://alvinyu20.github.io/funtasytootball/ (repo `alvinyu20/funtasytootball`, public). GitHub Pages serves `main`, so anything on `main` is live in 1–2 minutes.
- `.nojekyll` (empty, on purpose) tells Pages to publish the files as they are. Without it Pages runs a Jekyll build that needs GitHub Actions, which was unavailable on this account from 2026-12-22. Keep it.
- Covers Sleeper seasons (2020 on) and ESPN seasons (2015–2019, typed in by hand, season totals only).

## Status (2026-12-22)
- 2026 is in its playoffs: Weeks 15–17, final game Monday 2027-01-04. Sleeper's league status is `post_season`.
- Power Rankings, playoff odds and title odds are final at Week 14, by design. No more ROS updates this season.
- Next hand step: after the final, once Sleeper says `complete`, run **Weekly Update** from the Actions tab. The rest is in `docs/ROADMAP.md`.

## Ship a change
1. Edit. After any `js/` or `css/` edit: `npm run stamp`.
2. While working, run only the tests that touch your files: `node --test tests/season-data.test.js`.
3. Look at the changed pages in a real browser at 390 px and 1280 px: no script errors, no sideways scroll. Measure before changing sizes.
4. `npm test` (about 8 s), and `npm run rehearse` (about a minute and a half) if pages or dates are involved.
5. `git push origin HEAD:ship`. The Ship workflow puts the work on the newest `main`, runs both again, and only then publishes. If it fails, the live site is untouched. A branch named `ship-anything` works too; the workflow deletes it when done.

A direct push to `main` is live before its tests finish, so don't, workflow files included. Alvin wants changes shipped from here, not sent as zips.

## Season rehearsal
`npm run rehearse` opens all ten pages in Chrome at every stage of a season, pre-draft to next year's league (`tests/rehearsal/stages.js`). Anything that depends on the week, the league status or the bracket must pass it. New situation? Add a stage.

- "Is the season on?" is `isLeagueLive(league)`, never `status === "in_season"`: Sleeper switches to `post_season` for the playoffs.
- The week comes from `SleeperAPI.getNflState()`, never the raw answer: Sleeper's count restarts at 1 in the NFL playoffs (`seasonClock`).
- Finished weeks come from `DeepHistory.completedThroughWeek`. A half-played week counts nowhere.
- Between playoff rounds Sleeper lists teams with no `matchup_id` until it pairs them. That is not a bye. Its bracket can lag a day too: read winners through `SleeperAPI.settleBracket`.
- `data/power-rankings-snapshot.json` keeps last season's numbers until the new season's first run: compare its `season`.

## Data
| What | When | Writes |
|---|---|---|
| **Weekly Update** (`weekly-update.yml`) | Tuesdays 10:17 UTC or by hand; GitHub can start it hours late | injuries → Sleeper backup and player index → raw stats → records feed and search index → tests, one after the other |
| **Power Rankings Update** | when `data/team-strength.json` lands on `main`, or by hand; never on a schedule | the four `data/power-rank*` files |

- Never hand-edit generated files; change the script. Don't run `scripts/backup-sleeper-data.js` or `scripts/update-power-rankings.js` locally unless asked.
- Past weeks in `data/power-rank-csv-history.json` are frozen: they are what the page showed at the time.
- By hand: `data/team-strength.json` (FantasyPros ROS ranks, bump `asOf`), `data/manual-history.json`, `data/season-awards.json`, `js/config.js`.
- Bots push to `main` as `Update … [automated]`, so fetch before you start.
- Big files, query them, don't open them: `data/sleeper-archive/players.json` (14 MB), `data/player-index.json` (3 MB), each season archive (400 KB).

## League facts that change the math
- 10 teams through 2025, 12 from 2026. Superflex from 2022.
- Regular season Weeks 1–14 (13 in 2020), six playoff teams, seeds 1–2 get byes, last week 17.
- Grades, steals and busts, and trade verdicts unlock when the last regular week is final (`regularComplete`). Wire value, Champion's Ace, points per win and the FAAB rate wait for `complete`.
- Draft grades value every draft at a 10-team league's replacement level, so 2026 isn't inflated.

## Rules for the pages
- Gold means good or champion, blue means bad, no red or green. Selected, linked and "you" are white (`--accent`); neutral bars are gray. Colors, font sizes (`--fs-*`, 11 px floor) and corners come from the variables in `css/styles.css`.
- Oswald for titles and big scores, Inter for everything else.
- The Power Rankings table is shared as one screenshot: it must fit one and explain itself without expanding anything.
- Show every nonzero chance, even 0.1%. Luck is a percentage to one decimal.
- No builder talk on a page (file names, workflows, "ask me") and no source labels like "ESPN era".
- Everyone goes by username; the team name is only ever the small line beside it. A name in a list gets `avatarHtml(username)`, and `js/links.js` makes any text that is exactly a username tappable by itself.
- On a phone nothing tappable is under about 36 px, and the four smallest font sizes go up one.
- Everything works by keyboard and screen reader: never `outline: none`; a label on every input; no link inside a `<summary>` (`js/links.js` moves names out); a row that opens is marked `data-fold-row` or `data-sn-toggle` so `js/tables.js` gives it a button; headings step down one level at a time; color is never the only clue. `tests/accessibility.test.js` checks the basics.
- A new stat label needs its meaning in `js/tools.js` (`MEANINGS`).
- The nav is repeated in all ten HTML files: change them together.
- Logic goes in the no-DOM modules (`js/*-data.js`, `js/metrics.js`) with a test; renderers stay thin. Scripts in `scripts/` run the same `js/` files.

## Tests
- Node's own runner; `tests/helpers/site-env.js` loads the real `js/` files. A `const` a test needs goes in its `KNOWN_EXPORTS`. Compare fields, not whole objects (different realm).
- Tests that describe 2026 mid-season read the frozen copies in `tests/fixtures/`, never `data/sleeper-archive/2026.json`, which changes weekly.

## Working with Alvin
He writes briefly and expects sensible design calls without being asked. He prefers "I couldn't check this" to a confident guess. Unbuilt ideas in `docs/ROADMAP.md` need his yes first.

## Read when needed
- `docs/PAGES.md`: what each page does and the decisions behind it.
- `docs/ARCHITECTURE.md`: every file, load order, who reads which data.
- `docs/ROADMAP.md`: season checklist, open ideas, known limits.
- `docs/archive/DESIGN-LOG.md`: closed 200 KB history. Only for "why was this done?", one section at a time.
