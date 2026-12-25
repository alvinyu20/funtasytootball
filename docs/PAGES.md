# Pages: how each one works now

Current behavior and the decisions behind it, one section per page. Replace what changes; don't add history (git has it). Checked 2026-12-25.

## Every page
- 1200 px wide, plain-text header, cards with a soft shadow and 14 px corners.
- Under 1000 px the nav is a tab bar; above it, one row: Home, This Season, Teams, Players, League History.
- **My Team** (`js/my-team.js`) is saved in the browser and highlights that manager everywhere.
- **Search** (`js/tools.js`): the magnifier or `/` finds players, managers, records and pages from `data/search-index.json`.
- **Phone tabs**: Home, Rankings, Season, League (the menu of every page, as tiles) and Me. On a wide screen the star does Me's job.
- **Your page** is `teams.html#me`, which turns into the picked manager's page, or asks who you are.
- **Names** open a quick card (`js/links.js`): this season, all-time, your record against them, links to their page, trades and records.
- **Where to next**: one row at the foot of every page: three links chosen from what the page shows, and "Copy link".
- **Say it once.** A panel with a title gets no second heading over it (`quiet` sections keep theirs for screen readers and the section menu), freshness is said once a page unless something is behind, long explanations sit behind "How this works", and only the Record Book has a footer.
- Seasons, Draft and Trades keep the year when you go from one to another.
- **Search** opens on recent results, takes "hmart vs artmane" or "me vs joe", and lists former managers too.
- **Back** returns to the same spot with the same rows open (`js/place.js`). Tapping the tab you are on goes to the top.
- **Just me** (`js/tables.js`): a switch on any list of eight or more managers with you in it; Trades has one that sets its manager filter.
- **Wide tables on a phone** show a name and the columns that matter; a tap opens the rest (`data-fold` on the table).
- **Section menu**: Power Rankings, Trophy Case, Teams and Rivalries have a bar of sections that stays on screen and marks where you are. `season.html?go=sn-bracket#2026` opens at a section.
- A dotted underline on a stat's name opens its meaning.
- Loading placeholders are gray shapes; if Sleeper is unreachable they become "Not available right now."
- Bars grow and numbers count up once per panel. Off for people who prefer reduced motion.
- **By keyboard**: the first Tab offers "Skip to content", a white ring shows where you are, Enter opens a row, Escape closes a pop-up and puts you back.
- A phone never scrolls the page sideways; a wide grid scrolls inside its own card.

## Home (`js/dashboard.js`)
- Order: My Team beside Featured Matchup, Standings, This Week, Last Week, Hot & Cold beside the Power Rankings top five, Records in Reach beside Latest Records (three each), Recent Activity. On a wide screen Hot & Cold and Power Rankings move up under Standings.
- Opens at once with the last visit's numbers (saved in the browser, chip "Saved 9:14 AM"), then draws in passes from one shared `HOME` object: Sleeper's table, then weekly data and the snapshot, then all-time records.
- **Playoffs:** your game fills the My Team card, "Road to the Title" (this round and the next; earlier results are in Last Week and the full bracket) replaces the Featured Matchup, and the standings fold to one line. Finished rounds are settled from the scores. Games are named after their round; the rest is "Consolation". Standings, form and Hot & Cold stay on the regular season.
- **Between rounds**, before Sleeper pairs teams, bracket games show anyway; everyone else reads "Week 16 matchups aren't set yet."
- **After Week 17:** "Season complete", a gold champion banner (confetti once per visit), and the panels stay on Weeks 17 and 16, whether or not Sleeper has closed the season. The banner stays until the league is renewed; then the header names the defending champ.

## Power Rankings (`js/power-rankings.js`)
- Shows a saved snapshot and computes nothing. 10,000 simulated seasons per run. One line per team on desktop, two on a phone.
- Stops at the last regular week. In the playoffs a run changes nothing once Week 14 is published. Title odds come from the seeds and ignore playoff results.
- Once every playoff chance is 0% or 100%, the last column is title odds (beaten teams read "Out", and the header says the odds are from before the playoffs, since the rest no longer add up to 100) and the finish grid and Championship Odds table go away. Home follows the same rule (`oddsSettled`). The MVP Race drops its projections once no weeks are left.
- **Share** (`js/share.js`) draws the whole table as an image to send or save.

## Seasons (`js/season.js`, `js/season-data.js`)
- Four tabs, in the address (`#2025/weekly`), kept when you change year:
  - Standings: standings, champion, bracket, Standings Over Time, Power Rank History.
  - Weekly: Season Grid, extremes. Awards: records set, MVP (with the season's points leader) and draft awards.
  - Players: Waiver Wire, Points By Starting Slot, Zero-Point Starts, Injury Luck.
- 2015–2019 have no tabs: standings, then the bracket.
- PF and points per game are regular season only. The 5th-place game is left out of the grid.
- Zero-Point Starts counts exactly 0 points, not negative scores.

## Draft (`js/draft.js`, `js/draft-data.js`)
- Six tabs, opening on Overview. Until the regular season ends there are no grades: points, hot starts and injuries instead.
- Grades are `Metrics`' and are the same on Draft, Teams, Seasons and the Record Book. *Value* = points above a replacement player, *typical* = what nearby slots returned, *vs slot* = the gap (rounded on its own, so it can differ by 1).
- Managers go by username, never initials: over the board's columns the name reads upward (`.name-up`).
- S+ is the top half percent. Kickers and defenses are capped at B and never count as steals.
- A sanity check if grading changes: average vs slot per year stays within about 5 of zero.

## Trades (`js/trades.js`)
- One line a side (who won, wins, what they got); a tap opens the players. Sort by newest, biggest or closest; filter by manager and year. The view is in the address (`#manager=artmane&year=2025&sort=big`), and one trade is `#trade=<id>`. Under 0.1 wins apart is "Even", 1 or more is "won big".
- Verdicts are net wins over the rest of the regular season, judged once it ends; until then "Pending". The Record Book uses the same numbers.

## Teams (`js/teams.js`, `js/teams-data.js`)
- No hash is the list of managers; `#<Sleeper user id>` is a profile. Under 20 games sorts last. Former managers have their own section.
- A profile says each thing once: finishes in Season by Season, best and worst opponent as tags in Head-to-Head, the most-rostered player in the header.
- Finishes and titles come from `HistoryData.buildOwners`, shared with History, so the two can't disagree.

## Players (`js/player.js`)
- Players who started at least once for a team here, Sleeper era only. Ownership comes from `data/player-index.json`.

## Trophy Case (`history.html`, `js/history.js`, `js/history-data.js`)
- Titles by Owner, Trophy Room, Every Season at a Glance, Career Records, Championship Rings, Where Podiums Come From.
- Only finished seasons count toward playoff trips and average finish. A player earns a ring for being on the champion's roster at any point; kickers and defenses don't.

## Record Book (`js/records.js`, `js/record-book.js`, `js/record-defs.js`)
- Opens on six categories, each with two headline records (`RB_HEADLINES`), from the search file until the live numbers are ready. "Yours" (`#yours`) lists the picked team's records, `#by/<username>` anybody's.
- Careers and Seasons include 2015–2019; the other categories are Sleeper era only. One entry per record in `js/record-defs.js`.
- A category opens on its records; what counts and what is still locked is said at the bottom.
- Rate records need three seasons. Blowout = 30+ points, narrow = 5 or less. Ties share a rank.
- Dates and NEW badges come from a week-by-week replay (`scripts/build-records-feed.js`).

## Rivalries (`js/rivalries.js`, `js/rivalries-data.js`)
- Opens on the link's pair, then your hottest rivalry, then this week's featured matchup. The pair is in the address (`#idA-vs-idB`).
- Managers go by face and username everywhere on the page, never initials.
- The game log and map start in 2020; career numbers include the ESPN years.
