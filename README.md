# Funtasy Tootball

Stats and history site for the Funtasy Tootball fantasy football league on Sleeper: standings, matchups, Power Rankings with playoff and title odds, season deep dives, draft grades, trades, rivalries, a Record Book and player ownership history. Covers the Sleeper era (2020 on) and the ESPN era (2015–2019).

Live site: https://alvinyu20.github.io/funtasytootball/

## How it works
- Plain static HTML, CSS and JavaScript. No framework, no build step, no dependencies. GitHub Pages serves the `main` branch, so a push to `main` is a deploy.
- Pages read the current season live from Sleeper's public API and finished seasons from the saved archive in `data/sleeper-archive/`.
- Scheduled GitHub Actions (Tuesdays) back up Sleeper data and rebuild injuries, player index, raw stats and the records feed. Power Rankings rebuild when `data/team-strength.json` (hand-entered FantasyPros rest-of-season ranks) is pushed.
- ESPN-era seasons are hand-entered in `data/manual-history.json`.

## Quick start
```bash
python3 -m http.server 8000   # then open http://localhost:8000/
npm test                      # regression suite (Node built-in test runner, no install needed)
npm run stamp                 # after editing js/ or css/: refresh the ?v= cache-busting hashes
```

## Docs
- `CLAUDE.md` — working guide for coding agents and contributors: architecture, commands, conventions, current status, next steps.
- `docs/ARCHITECTURE.md` — file map, page load order, which script writes which data file.
- `docs/ROADMAP.md` — end-of-season checklist and proposed features.
- `docs/DESIGN-LOG.md` — the full design and feature history (formerly this README), with a topic index at the top.
- `data/sleeper-archive/README.md` — the Sleeper data backup.
