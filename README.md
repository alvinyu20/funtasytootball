# Funtasy Tootball

Stats and history site for the Funtasy Tootball fantasy football league on Sleeper: standings, matchups, Power Rankings with playoff and title odds, season deep dives, draft grades, trades, rivalries, a Record Book and player ownership history. Covers the Sleeper era (2020 on) and the ESPN era (2015–2019).

Live site: https://alvinyu20.github.io/funtasytootball/

## How it works
- Plain static HTML, CSS and JavaScript. No framework, no build step, no dependencies. GitHub Pages serves the `main` branch, so whatever is on `main` is live. Work goes through the `ship` branch, which tests it first.
- Pages read the current season live from Sleeper's public API and finished seasons from the saved archive in `data/sleeper-archive/`.
- The Weekly Update workflow (Tuesdays) refreshes injuries, the Sleeper backup, player index, raw stats and the records feed, in that order. Power Rankings rebuild when `data/team-strength.json` (hand-entered FantasyPros rest-of-season ranks) is pushed.
- ESPN-era seasons are hand-entered in `data/manual-history.json`.

## Quick start
```bash
python3 -m http.server 8000   # then open http://localhost:8000/
npm test                      # regression suite (Node built-in test runner, no install needed)
npm run rehearse              # open every page in Chrome at every stage of a season
npm run stamp                 # after editing js/ or css/: refresh the ?v= cache-busting hashes
```

## Docs
- `CLAUDE.md` — what is true now: status, how to ship, rules.
- `docs/PAGES.md` — what each page does and the decisions behind it.
- `docs/ARCHITECTURE.md` — file map, page load order, which script writes which data file.
- `docs/ROADMAP.md` — season checklist, open questions, ideas.
- `docs/archive/DESIGN-LOG.md` — closed design history, for "why was this done?".
- `data/sleeper-archive/README.md` — the Sleeper data backup.
