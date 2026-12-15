# Roadmap: end of the 2026 season and proposed work

Purpose: what is scheduled, what is approved and what is only proposed, with the detail `CLAUDE.md` leaves out. Everything here comes from Alvin's past conversations (from chats) unless it names a file or commit, which were checked on 2026-12-15.

## League calendar (2026)
Regular season Weeks 1–14 (`playoff_week_start` 15 in `data/sleeper-archive/2026.json`), playoffs Weeks 15–17, 6-team bracket, seeds 1–2 get a bye. Final game Mon 2027-01-04 (from chats).

## End-of-season checklist (approved; Alvin's hand steps, from chats, as of 2026-12-08)
1. **After Week 14's Monday game (Tue 2026-12-15):** push `data/team-strength.json` with a new `asOf` once more. That run writes the final regular-season Power Rankings, locked playoff odds, title odds and the final MVP race. Draft grades, steals/busts, trade verdicts and the Record Book's draft and trade-value records unlock on their own once Week 14 is final (`regularComplete`). Optional: run "Build Records Feed" by hand once the Tuesday backup has saved Week 14, so Record Book dates and Home's Latest Records pick up the 2026 draft class and trades a week sooner.
2. **Weeks 15–17:** no ROS updates needed. A push or manual run during the playoffs is harmless: `scripts/update-power-rankings.js` writes Week 14 if it was never published and otherwise exits without touching files (`capToRegularSeason`, `finalWeekAlreadyPublished`).
3. **After the championship, once Sleeper shows the league `complete`:** run by hand, in this order: Sleeper Data Pipeline → Build Team Raw Stats → Build Records Feed. Status `complete` unlocks Final Standings badges, the Playoff Picture records, wire value with playoff games, Champion's Ace, and folds 2026 into league-wide rates (points per win, FAAB rate; trade verdicts that include FAAB shift slightly). The Tuesday crons can run before Sleeper flips the status, and GitHub has started them 7–21 hours late.
4. **After the league's awards vote:** add the year to `data/season-awards.json` (hand-curated).
5. **Offseason:** when Sleeper renews the league, put the new league id in `LEAGUE_ID` in `js/config.js`.

What an agent can check after each step: the Power Rankings snapshot reads Week 14 with `lastRegularWeek` 14; Draft, Trades and Records show 2026 graded / judged; no page errors at 390 and 1280 px.

## Shipped end-of-season changes (for context)
- 90cd4b6 (2026-12-08): Power Rankings stop at the last regular week; Home is playoff-aware (`playoffGameLabels` in `js/dashboard.js`); freshness chips read "final"; Record Book season-long records post once the last regular week is final.
- 7f8463f (2026-12-08): grades and trade verdicts unlock on `regularComplete`; Record Book draft records use the Draft page's grading.
- 266b533 (2026-12-08): Record Book trade-value records use the Trades page's verdicts (net wins).
- c0070d3 (2026-12-14): draft grades value every draft at the smallest league size (10 teams), because 12-team 2026 inflated picks; Draft page shows regular-season points.

## Open items (not scheduled)
- Title odds on the Power Rankings page stay at the pre-playoff Week 14 numbers through the playoffs, by design. A live, bracket-aware version would be a new feature; not requested.
- Record Book Waivers & FAAB records use their own started-points method, separate from the Seasons page's Wire Value (`Metrics.wire`, which also counts title-path playoff games). Not compared yet.
- Past draft grades can change letters when 2026 joins the comparison pool (measured 2026-12-08: about 4% of past picks; this was before c0070d3, so re-measure). Injury weeks from the Week 14 report can shift grades slightly.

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
