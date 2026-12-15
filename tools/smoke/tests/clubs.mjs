// The clubs' finances, their attendance, rivals and income and expenditure by item, their sponsorship deals, their
// sell-on clauses and the club list's filters. The clubs of the leagues being played keep
// their finances, which look real and read as the probe reads them (a finance record laid out otherwise leaves every
// club's finances unread, and no check before a write fails for it). Their sponsorship deals (#114) read as the probe
// reads them, and the club's Overview lists them; so do its sell-on clauses (#334). The filters: the nation a club is from, the league its first team
// plays in this season and its reputation. The best known clubs have a nation and a league (where the layout misplaced
// them they would have none); each filter keeps to what it asks, through the commands and in the list; a mass edit plans
// for the clubs the list shows. Writes nothing: the mass edit is only planned.
import { SHOWN, VIS } from "../lib/app.mjs";
import { humanClubs } from "../lib/witness.mjs";

export const name = "clubs";
export const writes = false;

/** More than the clubs of any nation, so that a page holds them all. */
const ALL = 100000;

/** A name without accents, in lower case, as the filters compare names. */
const fold = (text) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

const BAR = `${VIS}(".club-filter-bar")`;
const ROWS = `[...document.querySelectorAll(".club-grid tbody tr")].filter(${SHOWN})`;

/**
 * The finances of the user's clubs and of the best known men's clubs: those of the leagues being played keep them.
 * The update of 17 November 2026 moved corporate facilities in the finance record, after which no club's finances
 * were read on the new builds until their profiles said where.
 */
async function finances({ app, report, probe }) {
  const human = await humanClubs(app);
  const best = (await app.must("search_clubs", { query: "", limit: 40, filter: { women: false } })).rows;
  const uids = [...new Set([...human, ...best.map((club) => club.uid)])];
  const details = [];
  for (const uid of uids) details.push(await app.must("club_details", { uid }));
  const kept = details.filter((club) => club.finances !== null);
  report.check("clubs of the leagues being played keep their finances", kept.length > 0,
    `${kept.length} of ${uids.length}: ${kept.slice(0, 4).map((club) => club.name).join(", ")}`);
  const mine = details.filter((club) => human.includes(club.uid));
  if (mine.length > 0) {
    report.check("the user's club keeps its finances", mine.every((club) => club.finances !== null),
      mine.map((club) => `${club.name}: ${club.finances ? "kept" : "none"}`).join(", "));
  }
  if (kept.length === 0) return;
  // As finances_look_real in clubs.rs: a transfer budget can be below zero, for a club that spent more than its board gave.
  const real = kept.filter(({ finances: f, facilities }) =>
    facilities.corporate >= 1 && facilities.corporate <= 20 && f.ticketPrice >= 1 && f.ticketPrice <= 1000 &&
      f.wageBudget >= 0 && f.totalWageBudget >= 0);
  report.check("their corporate facilities, budgets and ticket prices look real", real.length === kept.length,
    `${real.length} of ${kept.length}`);
  const [club] = kept;
  const fields = ["finance.balance", "finance.transfer_budget", "finance.wage_budget", "facilities.corporate"];
  const seen = probe.get("club", club.uid, fields);
  const shown = [club.finances.balance, club.finances.transferBudget, club.finances.wageBudget, club.facilities.corporate];
  report.check(`the probe reads ${club.name}'s finances as the app does`,
    fields.every((field, at) => seen[field] === shown[at]), JSON.stringify(seen));
}

/**
 * A club's attendance, rivals and income and expenditure by item (#294, #295, #297), for the user's clubs and the best
 * known men's clubs: read for most of them, each as the probe reads it, and shown in the club's profile.
 */
async function clubDetails({ app, report, probe }) {
  const human = await humanClubs(app);
  const best = (await app.must("search_clubs", { query: "", limit: 40, filter: { women: false } })).rows;
  const uids = [...new Set([...human, ...best.map((club) => club.uid)])];
  const details = [];
  for (const uid of uids) details.push(await app.must("club_details", { uid }));
  const crowds = details.filter((club) => club.attendance !== null);
  report.check("most clubs have an attendance", crowds.length >= details.length * 0.9, `${crowds.length} of ${details.length}`);
  const real = crowds.filter(({ attendance: a }) =>
    [a.average, a.minimum, a.maximum].every((n) => Number.isInteger(n) && n >= 0 && n <= 1_000_000));
  report.check("each attendance is 0 to 1,000,000", real.length === crowds.length, `${real.length} of ${crowds.length}`);
  const rivals = details.filter((club) => club.rivals.length > 0);
  report.check("most of them have rivals", rivals.length >= details.length * 0.8, `${rivals.length} of ${details.length}`);
  const ordered = rivals.filter((club) => club.rivals.every((r, n, all) =>
    r.strength >= 1 && r.strength <= 100 && r.uid > 0 && (n === 0 || all[n - 1].strength >= r.strength)));
  report.check("their rivals are clubs, the strongest rivalry first", ordered.length === rivals.length,
    rivals.slice(0, 2).map((club) => `${club.name}: ${club.rivals.slice(0, 3).map((r) => `${r.name} ${r.strength}`).join(", ")}`).join("; "));
  const withMoney = details.filter((club) => club.finances !== null);
  const periods = withMoney.filter((club) => club.financePeriods.length === 4);
  report.check("clubs with finances have four periods of income and expenditure", periods.length === withMoney.length,
    `${periods.length} of ${withMoney.length}`);

  // One club against the probe: the attendance by its fields, the rivals and each period's totals by its club command.
  const club = details.find((c) => c.attendance !== null && c.rivals.length > 0 && c.financePeriods.length === 4);
  if (!club) return;
  const seen = probe.get("club", club.uid, ["attendance", "min_attendance", "max_attendance"]);
  const a = club.attendance;
  report.check(`the probe reads ${club.name}'s attendance as the app does`,
    seen.attendance === a.average && seen.min_attendance === a.minimum && seen.max_attendance === a.maximum, JSON.stringify(seen));
  const printed = probe.run(["club", club.uid]);
  const rivalsLine = printed.split(/\r?\n/).find((line) => line.trim().startsWith("rivals")) ?? "";
  const probeRivals = [...rivalsLine.matchAll(/\((\d+)\) (\d+)/g)].map(([, uid, strength]) => `${uid}:${strength}`);
  report.check("and its rivals", probeRivals.join(",") === club.rivals.map((r) => `${r.uid}:${r.strength}`).join(","),
    `${probeRivals.length} rivals`);
  const total = (items) => items.reduce((sum, item) => sum + item.amount, 0);
  const totals = club.financePeriods.map((p) => `${p.period} ${total(p.income)} ${total(p.expenditure)}`);
  const probeTotals = printed.split(/\r?\n/).map((line) => line.match(/^\s+(\w+)\s+income £(-?\d+) .*; expenditure £(-?\d+)/))
    .filter(Boolean).map(([, period, income, spent]) => `${period} ${income} ${spent}`);
  report.check("and the totals of its four periods", probeTotals.join("|") === totals.join("|"), totals.join(", "));

  // The profile: the rivals beside the club's information, the income and expenditure under its finances.
  await app.openClub(club.name, club.uid);
  const tab = `[...document.querySelectorAll(".profile-tabs [role=tab]")].filter(${SHOWN}).find((t) => t.textContent.trim() === "Overview")`;
  await app.click(tab, "the Overview tab");
  const profile = `${VIS}(".profile:not(.popup)")`;
  const heading = (text) => `[...(${profile}?.querySelectorAll("section.profile-group h3") ?? [])].find((h) => h.textContent.trim() === ${JSON.stringify(text)})`;
  await app.waitFor(`${heading("Rivalries")}`, `${club.name}'s rivals`, 20000);
  const names = await app.js(`[...${heading("Rivalries")}.closest("section").querySelectorAll("dt")].map((dt) => dt.textContent.trim())`);
  report.check("the Overview lists its rivals", names.length === club.rivals.length && names[0] === club.rivals[0].name,
    names.slice(0, 4).join(", "));
  const money = await app.js(`!!${heading("Income and expenditure")}`);
  report.check("and its income and expenditure", money, money ? "shown" : "missing");
}

/** A deal as a key to compare by: kind, amounts, percentage and dates (yyyymmdd, "-" for none). */
const dealKey = ({ kind, perSeason, total, percent, start, end }) => {
  const date = (d) => (d ? String(d.year * 10000 + d.month * 100 + d.day) : "-");
  return `${kind}:${perSeason}:${total}:${percent}:${date(start)}:${date(end)}`;
};

/** The deals `fmlibre-probe sponsorships UID` reads, as `dealKey` keys, in the game's order. */
function probeDeals(probe, uid) {
  const lines = probe.run(["sponsorships", uid]).split(/\r?\n/).slice(1);
  return lines.map((line) => line.match(
    /^\s+kind\s+(\d+)\s.*?(\d{8}|-) to (\d{8}|-)\s+\S+y\s+per season\s+(\d+)\s+total\s+(\d+)\s+[+-]\s*(\d+)%/,
  )).filter(Boolean).map(([, kind, start, end, perSeason, total, percent]) =>
    `${kind}:${perSeason}:${total}:${percent}:${start}:${end}`);
}

const SPONSORS = `${VIS}(".profile:not(.popup)")?.querySelector("section.sponsorships")`;

/** Opens the club's Overview and waits for its sponsorship deals to be read. */
async function openSponsors(app, club) {
  await app.openClub(club.name, club.uid);
  const tab = `[...document.querySelectorAll(".profile-tabs [role=tab]")].filter(${SHOWN}).find((t) => t.textContent.trim() === "Overview")`;
  await app.click(tab, "the Overview tab");
  await app.waitFor(`${SPONSORS} && ${SPONSORS}.getAttribute("aria-busy") === "false"`, `${club.name}'s sponsorship deals`, 60000);
}

/**
 * The sponsorship deals (#114) of the user's clubs and of the best known men's clubs, where the build's profile turns
 * them on: every club's read, nearly all holding some, the first one's deal by deal as the probe reads them, and its
 * Overview listing them, those that have ended last and marked. Elsewhere, the group's note saying why there are none.
 */
async function sponsorships({ app, report, probe }) {
  const human = await humanClubs(app);
  const best = (await app.must("search_clubs", { query: "", limit: 20, filter: { women: false } })).rows;
  const clubs = [...new Map([...best.filter((c) => human.includes(c.uid)), ...best].map((c) => [c.uid, c])).values()];
  for (const uid of human.filter((uid) => !clubs.some((c) => c.uid === uid))) {
    const found = (await app.must("search_clubs", { query: String(uid), limit: 5 })).rows.find((c) => c.uid === uid);
    if (found) clubs.unshift(found);
  }
  const read = [];
  for (const club of clubs) read.push({ club, view: await app.must("club_sponsorships", { club: club.uid }) });
  if (read.every(({ view }) => view.unavailable === "build")) {
    await openSponsors(app, clubs[0]);
    const note = await app.js(`${SPONSORS}.querySelector("p.note")?.textContent`);
    report.check("the group says why it shows no sponsorship deals", /checked/.test(note ?? ""), note);
    report.skip("the sponsorship deals", "this build's profile does not turn them on");
    return;
  }
  const unread = read.filter(({ view }) => view.unavailable !== null);
  report.check("every club's sponsorship deals read", unread.length === 0,
    unread.map(({ club, view }) => `${club.name}: ${view.unavailable}`).join(", ") || `${read.length} clubs`);
  const holding = read.filter(({ view }) => view.deals.length > 0);
  // Many deals keep no amount per season, only their total (see docs/recon/fm27-sponsorships.md).
  report.check("nearly all of them hold deals, each with a term and a total of at least a season's amount",
    holding.length >= read.length * 0.8 && holding.every(({ view }) =>
      view.deals.every((d) => d.start && d.end && d.years >= 1 && d.total >= d.perSeason)),
    `${holding.length} of ${read.length}`);
  if (holding.length === 0) return;
  const { club, view } = holding[0];
  const seen = probeDeals(probe, club.uid);
  report.check(`the probe reads ${club.name}'s ${view.deals.length} deals as the app does`,
    JSON.stringify(view.deals.map(dealKey)) === JSON.stringify(seen), seen.slice(0, 3).join(", "));

  await openSponsors(app, club);
  const shown = await app.js(`[...${SPONSORS}.querySelectorAll(".sponsor-deal")].map((d) => ({
    name: d.querySelector("h4 > span")?.textContent, ended: d.classList.contains("ended") }))`);
  const order = [...view.deals.filter((d) => !d.ended), ...view.deals.filter((d) => d.ended)];
  report.check("its Overview lists them, those that have ended last and marked",
    JSON.stringify(shown.map((d) => d.ended)) === JSON.stringify(order.map((d) => d.ended === true)) &&
      shown.every((d, i) => d.name === (order[i].name ?? `Type ${order[i].kind}`)),
    shown.map((d) => `${d.name}${d.ended ? " (ended)" : ""}`).join(", "));
  await app.shot("club-sponsorships");
  await app.press("Escape");
}

/**
 * The shares `fmlibre-probe next-sale --club UID` reads, those the club is owed and those its players carry, as
 * "UID:percent:fee" keys (the fee "-" for a share of the whole fee); a player the lists do not hold is left out, as the
 * app leaves him out.
 */
function probeShares(probe, uid) {
  const found = { owed: [], carried: [] };
  let list = null;
  for (const line of probe.run(["next-sale", "--club", uid]).split(/\r?\n/)) {
    if (line.startsWith("Owed to the club")) list = found.owed;
    else if (line.startsWith("Carried by its players")) list = found.carried;
    const row = list && line.match(/^\s+(\d+)\s+(.+?)\s{2,}.*?(\d+)% of the (?:next fee|profit over £([\d,]+))\s*$/);
    if (row && !/^UID \d+$/.test(row[2])) list.push(`${row[1]}:${row[3]}:${row[4] ? row[4].replace(/,/g, "") : "-"}`);
  }
  return found;
}

/** A share of `club_sale_shares` as `probeShares` keys it. */
const shareKey = ({ player, share }) => `${player.uid}:${share.percentage}:${share.over ?? "-"}`;

const SELL_ON = `${VIS}(".profile:not(.popup)")?.querySelector(".sell-on")`;

/**
 * The sell-on clauses (#334) of the first of the user's clubs and the best known men's clubs to have any: those the club
 * is owed and those its players carry, as the probe's `next-sale --club` reads them, a player's profile listing his,
 * and the club's Overview listing them all under its finances. Skipped where no such club has any (or the build's layout
 * does not place them).
 */
async function sellOnClauses({ app, report, probe }) {
  const human = await humanClubs(app);
  const best = (await app.must("search_clubs", { query: "", limit: 20, filter: { women: false } })).rows;
  const clubs = best.filter((c) => !human.includes(c.uid));
  for (const uid of [...human].reverse()) {
    const own = best.find((c) => c.uid === uid) ??
      (await app.must("search_clubs", { query: String(uid), limit: 5 })).rows.find((c) => c.uid === uid);
    if (own) clubs.unshift(own);
  }
  let found = null;
  for (const club of clubs) {
    const view = await app.must("club_sale_shares", { club: club.uid });
    if (view.owed.length + view.carried.length > 0) {
      found = { club, view };
      break;
    }
  }
  if (!found) {
    report.skip("the sell-on clauses", `none of ${clubs.length} clubs has any, or this build's layout does not place them`);
    return;
  }
  const { club, view } = found;
  const seen = probeShares(probe, club.uid);
  const sorted = (keys) => JSON.stringify([...keys].sort());
  report.check(`the probe reads the shares ${club.name} is owed as the app does`,
    sorted(view.owed.map(shareKey)) === sorted(seen.owed), seen.owed.join(", ") || "none");
  report.check(`and those its players carry`,
    sorted(view.carried.map(shareKey)) === sorted(seen.carried), seen.carried.join(", ") || "none");
  report.check("each with a club owed and a percentage",
    [...view.owed, ...view.carried].every(({ share }) => share.clubUid > 0 && share.percentage >= 1 && share.percentage <= 100));
  const first = view.carried[0] ?? view.owed[0];
  const details = await app.must("player_details", { uid: first.player.uid });
  report.check(`${first.player.name}'s profile lists his share`,
    (details.saleShares ?? []).some((share) => share.clubUid === first.share.clubUid && share.percentage === first.share.percentage),
    JSON.stringify(details.saleShares));

  await app.openClub(club.name, club.uid);
  const tab = `[...document.querySelectorAll(".profile-tabs [role=tab]")].filter(${SHOWN}).find((t) => t.textContent.trim() === "Overview")`;
  await app.click(tab, "the Overview tab");
  await app.waitFor(SELL_ON, `${club.name}'s sell-on clauses`, 60000);
  const total = view.owed.length + view.carried.length;
  const folded = await app.js(`({ open: ${SELL_ON}.open, count: ${SELL_ON}.querySelector("summary .group-aside")?.textContent })`);
  report.check("its Overview folds them under its finances, the heading counting them",
    folded.open === false && Number(String(folded.count).replace(/\D/g, "")) === total, JSON.stringify(folded));
  await app.click(`${SELL_ON}.querySelector("summary")`, "the heading of the sell-on clauses");
  const rows = await app.js(`[...${SELL_ON}.querySelectorAll("dl")].map((list) => list.querySelectorAll(".stat").length)`);
  const expected = [view.owed.length, view.carried.length].filter((count) => count > 0);
  report.check("opened, it lists them: those the club is owed, then those its players carry",
    (await app.js(`${SELL_ON}.open`)) === true && JSON.stringify(rows) === JSON.stringify(expected),
    `${rows.join(" + ")} rows`);
  await app.js(`${SELL_ON}.scrollIntoView({ block: "start" })`);
  await app.shot("club-sell-on");
  await app.press("Escape");
}

/**
 * The linked teams (#254): a B team is a club of its own to the game, whose senior team its parent club lists apart
 * from its own teams. The squad of the best known club that lists one shows it after the club's own teams, as the
 * probe's `linked-teams` reads it, with the players that club's own squad lists; and its Squad tab has a button for it,
 * named by that club, which shows those players.
 */
async function linkedTeams({ app, report, probe }) {
  let survey;
  try {
    survey = probe.run(["linked-teams", "--show", "12"]);
  } catch {
    report.skip("the linked teams", "this build's layout does not place them");
    return;
  }
  const lines = survey.split(/\r?\n/);
  const parents = lines.slice(lines.findIndex((text) => text.startsWith("The best known of")) + 1)
    .map((line) => line.match(/^\s+(.+) \(UID (\d+)\): (.+)$/)).filter(Boolean);
  if (parents.length === 0) {
    report.skip("the linked teams", "no club of this save lists one");
    return;
  }
  // The best known club whose first linked team has players: a women's B team often has none.
  let parent = parents[0];
  for (const candidate of parents) {
    const first = (await app.must("club_squads", { uid: Number(candidate[2]) })).find((team) => team.linkedClub !== null);
    if (first?.players.length > 0) {
      parent = candidate;
      break;
    }
  }
  const [, name, uid, rest] = parent;
  const seen = [...rest.matchAll(/\(UID (\d+)\) team (\d+)/g)].map(([, club, index]) => `${club}:${index}`);
  const teams = await app.must("club_squads", { uid: Number(uid) });
  const own = teams.filter((team) => team.linkedClub === null);
  const linked = teams.filter((team) => team.linkedClub !== null);
  report.check(`${name}'s own teams come first, as its own`,
    own.length > 0 && teams.slice(0, own.length).every((team, at) => team.clubUid === Number(uid) && team.index === at),
    teams.map((team) => `${team.clubUid}:${team.index}`).join(", "));
  report.check("then its linked teams, as the probe reads them",
    JSON.stringify(linked.map((team) => `${team.clubUid}:${team.index}`)) === JSON.stringify(seen),
    `${linked.map((team) => team.linkedClub).join(", ")} (the probe: ${seen.join(", ")})`);
  const [first] = linked;
  if (!first) return;
  const theirs = (await app.must("club_squads", { uid: first.clubUid })).find((team) => team.index === first.index);
  const uids = (team) => JSON.stringify(team?.players.map((player) => player.uid));
  report.check(`${first.linkedClub}'s players are those its own squad lists`, uids(first) === uids(theirs),
    `${first.players.length} players`);

  await app.openClub(name, Number(uid));
  await app.click(
    `[...document.querySelectorAll(".profile-tabs [role=tab]")].filter(${SHOWN}).find((t) => t.textContent.trim() === "Squad")`,
    "the Squad tab",
  );
  const tab = `${VIS}(".squad-tab")`;
  const buttons = `[...(${tab}?.querySelectorAll(".squad-teams button") ?? [])]`;
  await app.waitFor(`${buttons}.length > 0`, "the squad's teams", 30000);
  const names = await app.js(`${buttons}.map((b) => b.textContent)`);
  report.check("the Squad tab has a button for each team, the linked ones named by their clubs",
    names.length === teams.length && linked.every((team) => names.includes(team.linkedClub)), names.join(", "));
  const at = teams.indexOf(first);
  await app.click(`${buttons}[${at}]`, `the team ${first.linkedClub}`);
  await app.waitFor(`${buttons}[${at}]?.getAttribute("aria-pressed") === "true"`, "the linked team");
  const pressed = await app.js(`${buttons}.filter((b) => b.getAttribute("aria-pressed") === "true").length`);
  const rows = await app.js(`${tab}.querySelectorAll(".squad-grid tbody tr").length`);
  report.check("which shows that team alone, with its players", pressed === 1 && rows === first.players.length,
    `${pressed} pressed, ${rows} rows of ${first.players.length}`);
  await app.shot("linked-team");
}

export async function run({ app, report, probe }) {
  await finances({ app, report, probe });
  await clubDetails({ app, report, probe });
  await sponsorships({ app, report, probe });
  await sellOnClauses({ app, report, probe });
  await linkedTeams({ app, report, probe });

  // The best known men's clubs all have a nation, and nearly all a league this season, of a nation.
  const top = (await app.must("search_clubs", { query: "", limit: 200, filter: { women: false } })).rows;
  const withNation = top.filter((club) => club.nation && club.nationUid != null).length;
  const withLeague = top.filter((club) => club.league && club.leagueUid != null && club.leagueNation).length;
  report.check("the best known men's clubs have a nation", withNation === top.length, `${withNation} of ${top.length}`);
  report.check("nearly all of them a league this season, and its nation", withLeague >= top.length * 0.9,
    `${withLeague} of ${top.length}`);
  const club = top.find((c) => c.nation && c.leagueUid != null);
  if (!club) {
    report.skip("the filters", "no club with a nation and a league");
    return;
  }
  report.note(`${club.name}: ${club.nation}; ${club.league}, a league of ${club.leagueNation}`);

  // Each filter through the command the list asks.
  const byNation = await app.must("search_clubs", { query: "", limit: ALL, filter: { nation: club.nation } });
  report.check(`the nation filter keeps the clubs of ${club.nation}`,
    byNation.total > 0 && byNation.rows.every((c) => c.nation && fold(c.nation).includes(fold(club.nation))),
    `${byNation.total} clubs`);
  const leagues = await app.must("club_leagues", { filter: { nation: club.nation } });
  const league = leagues.find((l) => l.uid === club.leagueUid);
  report.check(`the leagues of ${club.nation}'s clubs include ${club.league}`, !!league,
    leagues.slice(0, 5).map((l) => l.name).join(", "));
  const byLeague = await app.must("search_clubs", {
    query: "",
    limit: ALL,
    filter: { nation: club.nation, leagueUid: club.leagueUid },
  });
  report.check("the league filter keeps the clubs of that league, as many as the league select says",
    byLeague.rows.every((c) => c.leagueUid === club.leagueUid) && byLeague.total === league?.clubs,
    `${byLeague.total} clubs (the select: ${league?.clubs})`);
  const [min, max] = [Math.max(0, club.reputation - 500), Math.min(10000, club.reputation + 500)];
  const byReputation = await app.must("search_clubs", { query: "", limit: ALL, filter: { minReputation: min, maxReputation: max } });
  report.check(`the reputation filter keeps the clubs from ${min} to ${max}`,
    byReputation.total > 0 && byReputation.rows.every((c) => c.reputation !== null && c.reputation >= min && c.reputation <= max),
    `${byReputation.total} clubs`);

  // The same in the list: the nation typed, then the league picked from the select.
  await app.openTab("Clubs");
  // An earlier test may have searched for one club (see `openClub`).
  await app.waitFor(`${VIS}(".search input")`, "the clubs' search");
  await app.setInput(`${VIS}(".search input")`, "");
  await app.waitFor(BAR, "the club list's filters");
  if (await app.js(`${BAR}.querySelector(".filter-toggle").getAttribute("aria-expanded") !== "true"`)) {
    await app.click(`${BAR}.querySelector(".filter-toggle")`, "Filters");
  }
  await app.waitFor(`!!${BAR}.querySelector(".league-select")`, "the inputs");
  await app.setInput(`${BAR}.querySelector("input[type=text]")`, club.nation);
  const option = JSON.stringify(String(club.leagueUid));
  await app.waitFor(`[...${BAR}.querySelectorAll(".league-select option")].some((o) => o.value === ${option})`,
    `${club.league} among the leagues offered`);
  await app.setInput(`${BAR}.querySelector(".league-select")`, String(club.leagueUid));
  // The list draws as many rows as fit in its box; its summary has how many there are.
  const total = byLeague.total;
  const summary = `(${VIS}(".toolbar .count")?.textContent ?? "")`;
  const counted = `Number((${summary}.match(/\\d[\\d,.\\s\\u00a0\\u202f]*/)?.[0] ?? "").replace(/\\D/g, ""))`;
  await app.waitFor(`${ROWS}.length > 0 && ${ROWS}.length <= ${total} && ${counted} === ${total}
    && ${ROWS}.every((tr) => tr.querySelector(".col-league")?.title === ${JSON.stringify(club.league)})`,
    `the ${total} clubs of ${club.league}`, 20000);
  report.check("the list shows that league's clubs of that nation", true,
    `${await app.js(`${ROWS}.length`)} rows of ${total}: ${await app.js(summary)}`);
  const count = await app.js(`${BAR}.querySelector(".filter-count")?.textContent`);
  report.check("the filter button counts two filters", count === "2", String(count));
  await app.shot("clubs");

  // A mass edit over the list plans for the clubs it shows, every match and not only the rows on screen.
  const plan = await app.must("plan_mass_edit", {
    entity: "club",
    query: "",
    filters: { clubFilter: { nation: club.nation, leagueUid: club.leagueUid } },
    operations: [{ field: "reputation", operation: { op: "add", amount: 1 } }],
  });
  report.check("a mass edit over the filtered list plans for those clubs", plan.targets === byLeague.total,
    `${plan.targets} of ${byLeague.total}`);

  await app.click(`${BAR}.querySelector(".filter-clear")`, "Clear");
  const log = await app.must("change_log");
  report.check("nothing was written", log.length === 0, `${log.length} changes`);
}
