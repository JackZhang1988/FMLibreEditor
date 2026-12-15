// Development speed (#314, #351): a player given a pace has at least as much current ability as a line rising by it
// from the day it started says, up to his potential. The game's date does not move during a run, so the line cannot be
// watched rising: a second copy of the app starts on a data folder whose frozen.json already holds, for this career, a
// pace whose line started 61 days ago, and connecting lifts the witness to it at once. The same file holds an earlier
// version's speed ×10 for another witness, which comes back as the pace +2 a month; a target then sets the pace its sum
// says. Then the Squad tab of a club: Development speed after the freezing boxes, its (i), +3 a month picked for the
// team tagging every row and counted on the line under the buttons, Normal taking it away; and his profile's
// Development tab with the select at its head. The witnesses' abilities are written back, and every pace taken away.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { App, SHOWN, VIS, sleep } from "../lib/app.mjs";
import { topClubs } from "../lib/witness.mjs";

export const name = "development";
export const writes = true;

/** Long enough for the app's hold, every 2 s, to have looked at the players since it connected. */
const HOLD = 4500;

/** How many days before the game's the line of the first witness starts, and his pace: +5 a month. */
const DAYS_BACK = 61;
const PACE = 500;

/** Days in a hundred months, as development.rs counts a month: 30.44 days. */
const DAYS_IN_100_MONTHS = 3044;

/** A date as days since 1970, as development.rs's `day_number`. */
const dayOf = (date) => Math.round(Date.UTC(date.year, date.month - 1, date.day) / 86_400_000);

/** The date `days` after `date`. */
const plusDays = (date, days) => {
  const next = new Date(Date.UTC(date.year, date.month - 1, date.day + days));
  return { year: next.getUTCFullYear(), month: next.getUTCMonth() + 1, day: next.getUTCDate() };
};

/** Picks `value` in the select `select` (an expression), as a click on an option would. */
const pick = (app, select, value) =>
  app.js(`(() => {
    const select = ${select};
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set.call(select, ${JSON.stringify(String(value))});
    select.dispatchEvent(new Event("change", { bubbles: true }));
    return true;
  })()`);

export async function run({ app, report, probe }) {
  // First-team players with room to grow, of the best known clubs no human manages.
  let club = null;
  let team = null;
  let growing = [];
  for (const candidate of await topClubs(app, 10)) {
    const squads = await app.must("club_squads", { uid: candidate.uid });
    const first = squads.find((t) => t.clubUid === candidate.uid && t.index === 0);
    const grows = (first?.players ?? []).filter(
      (p) => p.playsHere && p.potentialAbility - p.currentAbility >= 15 && p.currentAbility <= 180,
    );
    if (grows.length >= 2) {
      [club, team, growing] = [candidate, first, grows];
      break;
    }
  }
  if (growing.length < 2) {
    report.skip("development speed", "no first team with two players with room to grow");
    return;
  }
  const [player, other] = growing;
  const field = "current_ability";
  const read = (uid) => probe.get("player", uid, [field])[field];
  const original = read(player.uid);
  const otherOriginal = read(other.uid);
  report.note(`witnesses: ${player.name} (${player.uid}) CA ${original}, PA ${player.potentialAbility}; ` +
    `${other.name} (${other.uid}) CA ${otherOriginal}, PA ${other.potentialAbility}`);

  const connection = await app.must("current_connection");
  const career = await app.must("career");
  const careers = join(app.folder, "data", "careers.json");
  const key = existsSync(careers)
    ? Object.keys(JSON.parse(readFileSync(careers, "utf8")).careers).find((k) => k.includes("@"))
    : undefined;
  if (!connection.gameDate || !career?.fileKnown || !key) {
    report.skip("development pace", "the game's date or the save's file is not known here");
    await throughTheSquad({ app, report, club, team, player });
    return;
  }

  // A data folder that remembers, for this career, a pace whose line started 61 days ago from what he has now, and an
  // earlier version's speed ×10 for the other witness.
  const today = dayOf(connection.gameDate);
  const data = join(app.folder, "development-data");
  mkdirSync(data, { recursive: true });
  const remembered = {
    saves: {
      [key]: {
        players: [],
        clubs: [],
        paces: { [player.uid]: { perMonth: PACE, since: today - DAYS_BACK, from: original, given: 0 } },
        development: { [other.uid]: 10 },
      },
    },
  };
  writeFileSync(join(data, "frozen.json"), JSON.stringify(remembered));
  const due = Math.min(original + Math.floor((PACE * DAYS_BACK) / DAYS_IN_100_MONTHS), player.potentialAbility, 200);

  let second;
  try {
    second = await App.start({
      exe: app.exe,
      port: app.port + 2,
      folder: join(app.folder, "development-second"),
      env: { FMLIBRE_DATA: data },
    });
    await second.connect();
    await sleep(HOLD);
    const lifted = read(player.uid);
    report.check(`a line started ${DAYS_BACK} days ago lifts him to it as the app connects`, lifted === due,
      `CA ${original} → ${lifted}, line at ${due}`);
    const paces = await second.must("development_speeds", { uids: [player.uid, other.uid] });
    report.check("it lists his pace", paces[player.uid] === PACE, JSON.stringify(paces));
    report.check("an earlier version's speed ×10 comes back as +2 a month", paces[other.uid] === 200, JSON.stringify(paces));
    report.check("which starts its line from now: nothing given yet", read(other.uid) === otherOriginal, `reads ${read(other.uid)}`);
    const file = JSON.parse(readFileSync(join(data, "frozen.json"), "utf8")).saves[key] ?? {};
    report.check("frozen.json keeps paces only, with what the line gave",
      !file.development && file.paces?.[player.uid]?.given === due - original && file.paces?.[other.uid]?.perMonth === 200,
      JSON.stringify(file.paces ?? {}).slice(0, 160));

    // A target: 5 more in 61 days takes the pace its sum says.
    const target = otherOriginal + 5;
    const wanted = Math.max(1, Math.ceil((5 * DAYS_IN_100_MONTHS) / DAYS_BACK));
    const set = await second.must("set_development_target", { uid: other.uid, ability: target, by: plusDays(connection.gameDate, DAYS_BACK) });
    const now = await second.must("development_speeds", { uids: [other.uid] });
    report.check("a target sets the pace that reaches it", set === wanted && now[other.uid] === wanted, `set ${set}, wanted ${wanted}, lists ${now[other.uid]}`);
    const late = await second.invoke("set_development_target", { uid: other.uid, ability: target, by: connection.gameDate });
    report.check("a target on the game's own day is refused", !late.ok && late.error?.code === "development.targetDate",
      JSON.stringify(late).slice(0, 120));

    await second.must("set_development_speed", { uids: [player.uid, other.uid], speed: 0 });
    report.check("Normal takes the paces away", Object.keys(await second.must("development_speeds", { uids: [player.uid, other.uid] })).length === 0);
  } finally {
    await second?.invoke("set_development_speed", { uids: [player.uid, other.uid], speed: 0 }).catch(() => {});
    second?.close();
    await sleep(1000);
    // Their abilities back as they were, written as an edit; the run's clean-up takes care of the log.
    await app.invoke("apply_edits", { entity: "player", uid: player.uid, edits: [{ field, value: original }] }).catch(() => {});
    await app.invoke("apply_edits", { entity: "player", uid: other.uid, edits: [{ field, value: otherOriginal }] }).catch(() => {});
    report.check("current abilities written back", read(player.uid) === original && read(other.uid) === otherOriginal,
      `${read(player.uid)} / ${read(other.uid)}`);
  }

  await throughTheSquad({ app, report, club, team, player });
}

/**
 * The Squad tab of the club, on its first team: Development speed after the boxes that freeze, its (i), +3 a month
 * picked (every row tagged +3, the line counting the players), his Development tab showing it, and Normal taking it
 * away.
 */
async function throughTheSquad({ app, report, club, team, player }) {
  const uids = team.players.map((p) => p.uid);
  try {
    await app.openClub(club.name, club.uid);
    await app.click(
      `[...document.querySelectorAll(".profile-tabs [role=tab]")].filter(${SHOWN}).find((t) => t.textContent.trim() === "Squad")`,
      "the Squad tab",
    );
    const tab = `${VIS}(".squad-tab")`;
    // The tab shows the team shown last, which a test before this one may have left on another: the first team's.
    const squads = await app.must("club_squads", { uid: club.uid });
    const slot = squads.findIndex((t) => t.clubUid === team.clubUid && t.index === team.index);
    const button = `${tab}?.querySelectorAll(".squad-teams button")[${slot}]`;
    if (squads.length > 1) {
      await app.waitFor(button, "the first team's button", 30000);
      if (!(await app.js(`${button}.getAttribute("aria-pressed") === "true"`))) await app.click(button, "the first team");
      await app.waitFor(`${button}.getAttribute("aria-pressed") === "true"`, "the first team shown", 10000);
    }
    const label = `${tab}?.querySelector(".squad-freezes label.development-speed")`;
    const select = `${label}?.querySelector("select")`;
    await app.waitFor(`${select} && !${select}.disabled`, "Development speed", 30000);
    report.check(
      "the Squad tab has Development speed after the boxes that freeze",
      await app.js(`${label}.previousElementSibling?.matches(".info-tip") && ${label}.textContent.startsWith("Development speed")`),
    );
    const options = await app.js(`[...${select}.options].map((o) => o.textContent)`);
    const offered = "Normal | +1 a month | +2 a month | +3 a month | +5 a month";
    report.check("it offers Normal and +1, +2, +3 and +5 a month", options.join(" | ") === offered, options.join(" | "));
    const info = await app.js(`${label}.nextElementSibling?.querySelector("button")?.getAttribute("aria-label")`);
    report.check("an (i) after it says how it works", info === "How does development speed work?", info);

    const result = `${tab}.querySelector(".squad-result p")`;
    await pick(app, select, 300);
    await app.waitFor(`${result}?.textContent.startsWith("Development +3 a month")`, "the line under the buttons", 30000);
    const line = await app.js(`${result}.textContent`);
    report.check("+3 a month for the team, the line counts the players", line === `Development +3 a month for ${uids.length} players`, line);
    const paces = await app.must("development_speeds", { uids });
    report.check("every player of the team has +3 a month", uids.every((uid) => paces[uid] === 300), `${Object.keys(paces).length} of ${uids.length}`);
    await app.waitFor(`[...${tab}.querySelectorAll(".squad-grid .tag")].filter((t) => t.textContent === "+3").length > 0`, "the rows' tags", 10000).catch(() => {});
    const tags = await app.js(`[...${tab}.querySelectorAll(".squad-grid .tag")].filter((t) => t.textContent === "+3").length`);
    report.check("the rows are tagged +3", tags === uids.length, `${tags} of ${uids.length}`);
    await app.shot("development-squad");

    // His profile's Development tab, from his name in the squad: the select, and the target after it.
    const name = `[...${tab}.querySelectorAll(".squad-grid .squad-name button.name-link")].find((b) => b.textContent === ${JSON.stringify(player.name)})`;
    await app.click(name, player.name);
    const popup = `document.querySelector(".modal-backdrop .profile.popup")`;
    await app.waitFor(`${popup}?.querySelector(".profile-tabs [role=tab]")`, "his profile", 20000);
    await app.click(`[...${popup}.querySelectorAll(".profile-tabs [role=tab]")].find((t) => t.textContent.trim() === "Development")`, "the Development tab");
    const own = `${popup}.querySelector(".development-line select")`;
    await app.waitFor(`${own} && ${own}.value === "300"`, "his pace", 20000).catch(() => {});
    report.check("his Development tab shows +3 a month at its head", (await app.js(`${own}?.value`)) === "300");
    report.check("with a target after it", await app.js(`Boolean(${popup}.querySelector(".development-target input[type=number]") && ${popup}.querySelector(".development-target input[type=date]"))`));
    await app.shot("development-tab");
    await app.press("Escape");
    await sleep(400);

    await pick(app, select, 0);
    await app.waitFor(`${result}?.textContent.startsWith("Normal development")`, "the line under the buttons", 30000);
    report.check("Normal gives the team back the game's pace", (await app.js(`${result}.textContent`)) === `Normal development for ${uids.length} players`);
    const left = await app.must("development_speeds", { uids });
    report.check("no player of the team has a pace left", Object.keys(left).length === 0, JSON.stringify(left).slice(0, 80));
  } finally {
    await app.invoke("set_development_speed", { uids, speed: 0 });
  }
}
