/*
  What the site's quick cards and search say about each manager: career record, titles,
  trades, and everybody's record against everybody else. Worked out with the site's own
  modules from the backup, the same way the Teams and Rivalries pages do it live.
*/
const { loadSiteModules } = require("./load-site-modules");

function people(archives, playerDirectory, rawManual) {
  const ctx = loadSiteModules(["config.js", "utils.js", "sleeper-api.js", "deep-history.js", "manual-history.js", "history-data.js", "teams-data.js"]);
  const manual = { ...rawManual, seasons: ((rawManual && rawManual.seasons) || []).filter((s) => s.champion && !String(s.champion).startsWith("REPLACE_WITH")) };
  ctx.__in = { archives, playerDirectory, manual };
  return JSON.parse(
    require("node:vm").runInContext(
      `(() => {
        const { archives, playerDirectory, manual } = __in;
        const stats = DeepHistory.computeStats(archives, archives, playerDirectory);
        const ledger = HistoryData.buildLedger(archives, manual);
        const { owners, firstYear, latestYear } = HistoryData.buildOwners(stats.managers, manual, ledger);
        const years = Array.from({ length: latestYear - firstYear + 1 }, (_, i) => firstYear + i);
        const cards = owners.map((o) => TeamsData.ownerCard(o, { years, teamCountByYear: {}, latestYear, teamNames: {} }));
        const trades = {};
        DeepHistory.buildTradeLog(archives, archives, playerDirectory).forEach((t) => t.teams.forEach((s) => (trades[s.info.userId] = (trades[s.info.userId] || 0) + 1)));
        const h2h = {};
        Object.entries(stats.pairGameLog).forEach(([pair, games]) => {
          const [a, b] = pair.split("|");
          const n = [0, 0, 0];
          games.forEach((g) => {
            const mine = g.aUserId === a ? g.aScore - g.bScore : g.bScore - g.aScore;
            n[mine > 0 ? 0 : mine < 0 ? 1 : 2]++;
          });
          h2h[pair] = n;
        });
        return JSON.stringify({ cards, trades, h2h });
      })()`,
      ctx
    )
  );
}

module.exports = { people };
