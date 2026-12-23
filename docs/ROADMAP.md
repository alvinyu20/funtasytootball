# Roadmap

What is coming, what is open and what is only an idea. Checked 2026-12-22.

## End of the 2026 season (approved)
The regular season is finished and its last Power Rankings are published. Still to do, by hand:

1. **After the final (Mon 2027-01-04), once Sleeper shows the league `complete`:** Actions tab → **Weekly Update** → Run workflow. One run does every step in order. It unlocks Final Standings badges, Playoff Picture records, wire value with playoff games and Champion's Ace, and folds 2026 into the league-wide rates. If the Tuesday run comes after Sleeper has closed the season, it does the same by itself.
2. **After the awards vote:** add 2026 to `data/season-awards.json`.
3. **When Sleeper renews the league:** put the new league id in `LEAGUE_ID` in `js/config.js`.
4. **Before the 2027 season:** enter preseason ranks (`preseason: true` in `data/power-rankings-snapshot.json`; see `scripts/update-power-rankings.js`), then ROS ranks weekly in `data/team-strength.json`.
5. **After the 2027 draft:** `node scripts/build-photo-ids.js`, then `npm run stamp`, so rookies get the sharper photo too.

Nothing is needed during Weeks 15–17. `npm run rehearse` has already opened every page at each of these points.

## Open questions
- Past draft grades can change a letter when 2026 joins the comparison pool (about 4% when measured on 2026-12-08, before the 10-team adjustment).
- Record Book Waivers & FAAB records count points differently from the Seasons page's wire value (`Metrics.wire`). Never compared.

## Ideas (ask Alvin first)
- Title odds that follow the real playoff results.
- A daily check that the live pages load and the weekly update ran, with a message if not.
- A private preview link before big visual changes.
- ROS ranks from a pasted list or a screenshot.

## Known limits
- The champion is read from Sleeper's bracket (the game marked `p: 1`).
- Sleeper has no projections, so an unfinished game is "Upcoming" or "In progress".
- Streaks run across seasons.
- `js/2026.js` is loaded by no page, only by `tests/teams-2026.test.js`. Ask before removing it.

## Proposed: Year End Recap for the Seasons tab (not approved, nothing built)
Mockups made 2026-12-09 in Alvin's claude.ai project (7 boards, site look, real 2025 data computed with the site's own code). Alvin has not chosen which boards to build. Ask before starting.
1. **Season Wrapped** — champion card, podium, 8 "by the numbers" tiles (total points, best/worst week, closest game, biggest blowout, adds/FAAB, trades, records broken).
2. **Your season story cards** — three phone-sized cards for the My Team manager, made for screenshots.
3. **GM Report Cards** — letter grades per manager for Draft (class vs slot), Waivers (wire value), Lineups (points / best possible), Trades (net wins); Luck and injuries shown, not graded. Proposed letter rule: rank 1 A+, 2–3 A, 4–5 B, 6–7 C, 8–9 D, 10 F; trades +0.3 W A, >0 B, ≥−0.3 C, else F. (Ranks assume 10 teams; 2026 has 12, so the rule needs adjusting.)
4. **The Yearbook** — 12 superlatives with Honor / Roast tags.
5. **What if** — actual standings vs all-play Overall Record vs perfect-lineup standings, plus a luck ladder.
6. **Story of the season** — weekly #1 Power Ranking band, one card per week, playoff rounds.
7. **Hindsight** — round 1 as drafted vs a redraft by season value; records set that season.

New numbers these need (not on the site today): lineup efficiency per team (Record Book facts have `lineup.actual` / `optimal`), perfect-lineup standings, weekly top-scorer counts, per-team close-game and 30+ margin counts, the report-card grade rule, a season-scoped records list (records-history events filtered by season), redraft ordering (Metrics draft results sorted by value). Everything else exists in `Metrics`, `DeepHistory` and the records feed.
