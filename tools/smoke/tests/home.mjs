// My club: the page about the club the user manages. Its head names that club, its cards count what the squad command
// says of the first team, a name in a card opens the player over the page, Club profile opens the club in the Clubs
// tab, and Ctrl+1 comes back. The summary line has the team's average energy and morale, a card's title lists its
// players alone in the table until Show all, and the head names the next match's opponent. The development card counts
// who moved since `squad_progress` with a month's days, and the weakest positions card names the lines `club_weakest`
// names. More actions > Choose buttons… makes Refresh all a button, and Reset puts the row back (localStorage is left
// as it was found). In a save where the user has no club, the page offers to follow one. Writes nothing.
import { VIS } from "../lib/app.mjs";
import { humanClubs } from "../lib/witness.mjs";

export const name = "home";
export const writes = false;

const ACTIVE_TAB = `document.querySelector("nav.tabs .tab.active")?.firstChild?.textContent`;
const POPUP = `document.querySelector(".modal-backdrop .profile.popup")`;
const PROFILE = `${VIS}(".profile:not(.popup)")`;

export async function run({ app, report }) {
  const own = await humanClubs(app);
  await app.openTab("My club");
  if (own.length === 0) {
    await app.waitFor(`!!document.querySelector(".home-pick input")`, "the search for a club to follow");
    report.check("with no club of the user's, the page offers to follow one", true);
    return;
  }

  await app.waitFor(
    `!!document.querySelector(".home-head .home-facts") && document.querySelectorAll(".home .squad-grid tbody tr").length > 0`,
    "the page",
    30000,
  );
  const club = (await app.must("search_clubs", { query: String(own[0]), limit: 5 })).rows.find((row) => row.uid === own[0]);
  const heading = await app.js(`document.querySelector(".home-head h2")?.firstChild?.textContent ?? ""`);
  report.check("the page is about the club the user manages", heading === club?.name, `${heading} (expected ${club?.name})`);
  const facts = await app.js(`[...document.querySelectorAll(".home-facts dt")].map((label) => label.textContent)`);
  report.check("its head has the club's reputation", facts.includes("Reputation"), facts.join(", "));

  // The cards against the squad command: the first team is the one shown.
  const [first] = await app.must("club_squads", { uid: own[0] });
  const counts = await app.js(`Object.fromEntries([...document.querySelectorAll(".home-card")].map((card) =>
    [card.querySelector("h3").textContent, Number(card.querySelector(".home-card-count").textContent)]))`);
  const injured = first.players.filter((player) => player.injuries > 0).length;
  const banned = first.players.filter((player) => player.bans > 0).length;
  const lowMorale = first.players.filter((player) => player.morale < 10).length;
  report.check("the cards count the first team's injured, banned and those with low morale",
    counts.Injured === injured && counts.Banned === banned && counts["Low morale"] === lowMorale,
    `${JSON.stringify(counts)} (expected ${injured}, ${banned}, ${lowMorale})`);
  const rows = await app.js(`document.querySelectorAll(".home .squad-grid tbody tr").length`);
  report.check("the squad under them lists the first team", rows === first.players.length, `${rows} of ${first.players.length}`);

  const teamButtons = `document.querySelector(".home > .squad-tab > .squad-summary .squad-teams")`;
  const staffTab = `[...${teamButtons}.querySelectorAll("button")].find((button) => button.textContent === "Staff")`;
  const staffPanel = `document.querySelector(".home .club-staff-tab")`;
  const clubStaff = await app.must("club_staff", { club: own[0] });
  await app.click(staffTab, "My club's Staff tab");
  await app.waitFor(`${staffPanel}?.getAttribute("aria-busy") !== "true" && !!${staffPanel}?.querySelector(".squad-count")`,
    "the club's staff", 30000);
  const expectedStaff = clubStaff.map((member) => `staff:${member.uid}`).sort();
  const shownStaff = await app.js(`[...${staffPanel}.querySelectorAll("tbody button[data-mini]")].map((button) => button.dataset.mini).sort()`);
  report.check("My club's Staff tab lists every member of the club's staff",
    JSON.stringify(shownStaff) === JSON.stringify(expectedStaff),
    `${shownStaff.length} of ${expectedStaff.length}`);
  report.check("Staff replaces the player overview and has its own selected button",
    await app.js(`${staffTab}.getAttribute("aria-pressed") === "true"
      && ${teamButtons}.querySelectorAll('[aria-pressed="true"]').length === 1
      && !document.querySelector(".home .home-card") && !document.querySelector(".home .squad-captains")`));
  if (clubStaff.length > 0) {
    const member = clubStaff[0];
    const staffName = `${staffPanel}.querySelector('button[data-mini="staff:${member.uid}"]')`;
    await app.click(staffName, member.name);
    await app.waitFor(`${POPUP}?.getAttribute("aria-busy") === "false"`, "the staff profile", 30000);
    report.check("a staff name opens that member's profile over My club",
      await app.js(`${POPUP}.querySelector("h2")?.textContent.includes(${JSON.stringify(member.name)})`));
    await app.press("Escape");
    await app.waitFor(`!${POPUP}`, "the staff profile to close");
    report.check("closing the staff profile returns focus to the name",
      await app.js(`document.activeElement === ${staffName}`));
  }
  await app.click(`${teamButtons}.querySelector("button")`, "the first team");
  await app.waitFor(`!${staffPanel} && !!document.querySelector(".home .home-card")`, "the player overview");
  report.check("switching back restores the first team's players",
    await app.js(`document.querySelectorAll(".home .squad-grid tbody tr").length === ${first.players.length}`));

  // The three cards after those about players: development, the weakest positions, the latest changes.
  const CARD = (key) => `document.querySelector('.home-card[data-card="${key}"]')`;
  const there = await app.waitFor(`!!${CARD("development")} && !!${CARD("weakest")} && !!${CARD("latest")}`,
    "the development, weakest positions and latest changes cards", 15000).then(() => true, () => false);
  report.check("the development, weakest positions and latest changes cards are there", there,
    await app.js(`[...document.querySelectorAll(".home-card")].map((card) => card.dataset.card).join(", ")`));
  // The weakest positions name the lines `club_weakest` names, in its order.
  const weakest = await app.must("club_weakest", { club: own[0] });
  const LINE_NAMES = {
    gk: "Goalkeepers", dc: "Centre-backs", rightBack: "Right-backs", leftBack: "Left-backs",
    dm: "Defensive midfielders", mc: "Central midfielders", rightWing: "Right wingers", leftWing: "Left wingers",
    amc: "Attacking midfielders", st: "Strikers",
  };
  const expectedLines = weakest.map((line) => LINE_NAMES[line.key] ?? line.key);
  const shownLines = there
    ? await app.js(`[...${CARD("weakest")}.querySelectorAll(".home-card-line")].map((line) => line.textContent)`)
    : [];
  report.check("the weakest positions card names the lines club_weakest names, in order",
    weakest.length <= 3 && JSON.stringify(shownLines) === JSON.stringify(expectedLines),
    `${shownLines.join(", ")} (expected ${expectedLines.join(", ")})`);
  // The development card counts those whose current ability moved since the record about a month back.
  const month = await app.must("squad_progress", { uids: first.players.map((player) => player.uid), days: 31 });
  const before = new Map(month.map((row) => [row.uid, row.currentAbility]));
  const moved = first.players.filter(
    (player) => before.has(player.uid) && before.get(player.uid) !== player.currentAbility,
  );
  const DEVELOPMENT = `Number(${CARD("development")}?.querySelector(".home-card-count").textContent)`;
  const counted = await app.waitFor(`${DEVELOPMENT} === ${moved.length}`, "the development card's count", 10000)
    .then(() => true, () => false);
  report.check("the development card counts who moved in current ability since a month back", counted,
    `${await app.js(DEVELOPMENT)} (expected ${moved.length} of ${month.length} recorded)`);
  await app.shot("home");

  // A name in a card opens the player over the page.
  const link = `document.querySelector(".home-card .name-link[aria-haspopup]")`;
  if (await app.js(`!!${link}`)) {
    const who = await app.js(`${link}.textContent`);
    await app.click(link, `the name ${who}`);
    await app.waitFor(`${POPUP} && ${POPUP}.getAttribute("aria-busy") === "false"`, "the player's profile", 30000);
    const opened = await app.js(`${POPUP}.querySelector("h2")?.textContent ?? ""`);
    report.check("a name in a card opens the player over the page", opened.includes(who), `${opened} (expected ${who})`);
    await app.press("Escape");
    await app.waitFor(`!${POPUP}`, "the dialog to close");
    report.check("Escape closes him, and the page stays", await app.js(`!!document.querySelector(".home-head")`));
  } else {
    report.skip("a name in a card", "no card names anyone in this save");
  }

  // The club's profile, and back.
  await app.click(`document.querySelector(".home-buttons button:not([disabled])")`, "Club profile");
  await app.waitFor(`${ACTIVE_TAB} === "Clubs"`, "the Clubs tab");
  await app.waitFor(`${PROFILE} && ${PROFILE}.getAttribute("aria-busy") === "false"`, "the club's profile", 30000);
  const profile = await app.js(`${PROFILE}.querySelector("h2")?.textContent ?? ""`);
  report.check("Club profile opens the club in the Clubs tab", profile.includes(heading), profile);
  await app.chord("1");
  await app.waitFor(`!!document.querySelector(".home-head")`, "My club");
  report.check("Ctrl+1 shows My club again", (await app.js(ACTIVE_TAB)) === "My club");
  await app.waitFor(`document.querySelectorAll(".home .squad-grid tbody tr").length > 0`, "the squad", 30000);

  // The summary line's averages, against the squad command: those who play for the team.
  const here = first.players.filter((player) => player.playsHere);
  const summary = await app.js(`document.querySelector(".home .squad-count")?.textContent ?? ""`);
  if (here.length > 0) {
    const mean = (value) => here.reduce((sum, player) => sum + value(player), 0) / here.length;
    const energy = Math.floor((mean((player) => player.condition) + 50) / 100);
    const morale = mean((player) => player.morale);
    const shownEnergy = Number(summary.match(/average energy (\d+)%/)?.[1]);
    const shownMorale = Number(summary.match(/average morale (\d+(?:\.\d)?)/)?.[1]);
    report.check("the summary line has the team's average energy and morale",
      shownEnergy === energy && Math.abs(shownMorale - morale) <= 0.051,
      `${summary} (expected ${energy}% and ${morale.toFixed(1)})`);
  } else {
    report.check("a team with nobody playing for it has no averages", !summary.includes("average energy"), summary);
  }

  // The title of a card with players lists them alone in the table; Show all lists everyone again.
  const title = `document.querySelector(".home-card h3 button[aria-pressed]")`;
  const ROWS = `document.querySelectorAll(".home .squad-grid tbody tr").length`;
  if (await app.js(`!!${title}`)) {
    const card = await app.js(`(() => {
      const card = ${title}.closest(".home-card");
      const count = Number(card.querySelector(".home-card-count").textContent);
      return { name: card.querySelector("h3").textContent, count };
    })()`);
    await app.click(title, `the card ${card.name}`);
    const listed = await app.waitFor(`${title}.getAttribute("aria-pressed") === "true" && ${ROWS} === ${card.count}`,
      "the card's players", 10000).then(() => true, () => false);
    const line = await app.js(`document.querySelector(".home .squad-listed")?.textContent ?? ""`);
    report.check("a card's title lists only its players in the table", listed && line.includes(card.name),
      `${await app.js(ROWS)} rows of ${card.count}; ${line}`);
    await app.click(`document.querySelector(".home .squad-listed button")`, "Show all");
    const all = await app.waitFor(`${ROWS} === ${first.players.length}`, "every player", 10000)
      .then(() => true, () => false);
    const pressed = await app.js(`${title}.getAttribute("aria-pressed")`);
    report.check("Show all lists everyone again", all && pressed === "false", `${await app.js(ROWS)} rows, ${pressed}`);
  } else {
    report.skip("a card's title", "no card counts anyone in this save");
  }

  // The head names the next match's opponent, where the game has arranged one.
  const next = await app.invoke("next_match", { club: own[0], team: 0 });
  if (next.ok && next.value?.opponent) {
    const opponent = JSON.stringify(next.value.opponent.name);
    const shown = await app.waitFor(`document.querySelector(".home-next")?.textContent.includes(${opponent})`,
      "the next match", 10000).then(() => true, () => false);
    report.check("the head names the next match's opponent", shown,
      await app.js(`document.querySelector(".home-next")?.textContent ?? "(no line)"`));
  } else {
    report.skip("the next match", next.ok ? "no next match with a known opponent" : JSON.stringify(next.error));
  }

  // Choose buttons…, at the end of More actions: Refresh all checked there is a button in the row and leaves the menu;
  // Reset puts the row back. What the user kept is put back after.
  const KEY = `"fmlibre.teamButtons"`;
  const kept = await app.js(`localStorage.getItem(${KEY})`);
  const MORE = `document.querySelector(".home .squad-more")`;
  const ROW = `[...document.querySelectorAll(".home .squad-buttons > button")].map((button) => button.textContent)`;
  const MENU = `[...(document.querySelector(".squad-actions-menu")?.querySelectorAll("[role=menuitem]") ?? [])]`;
  const DIALOG = `document.querySelector(".team-buttons-dialog")`;
  const FOOT = (word) =>
    `[...${DIALOG}.querySelectorAll(".modal-foot button")].find((b) => b.textContent === "${word}")`;
  const DEFAULT_ROW = ["Team at its best", "More actions", "Destroy"];
  const openChooser = async () => {
    await app.click(MORE, "More actions");
    const items = await app.waitFor(`${MENU}.length > 0 && ${MENU}.map((item) => item.textContent)`, "the menu");
    await app.click(`${MENU}.at(-1)`, "Choose buttons…");
    await app.waitFor(DIALOG, "the Choose buttons dialog");
    return items;
  };
  const closeChooser = async () => {
    await app.click(FOOT("Close"), "Close");
    await app.waitFor(`!${DIALOG}`, "the dialog to close");
  };
  if (await app.js(`!${MORE} || ${MORE}.disabled`)) {
    report.skip("Choose buttons…", "More actions waits: the game cannot be written to");
  } else {
    const items = await openChooser();
    report.check("More actions ends with Choose buttons…", items.at(-1) === "Choose buttons…", items.join(" | "));
    const refresh = `${DIALOG}.querySelector('input[value="refresh"]')`;
    if (!(await app.js(`${refresh}.checked`))) {
      await app.click(refresh, "Refresh all's box");
    }
    await closeChooser();
    const row = await app.waitFor(`${ROW}.includes("Refresh all") && ${ROW}`, "a Refresh all button", 5000)
      .catch(() => app.js(ROW));
    await app.click(MORE, "More actions");
    const menu = await app.waitFor(`${MENU}.length > 0 && ${MENU}.map((item) => item.textContent)`, "the menu");
    await app.press("Escape");
    report.check("checked, Refresh all is a button in the row and leaves the menu",
      row.includes("Refresh all") && !menu.includes("Refresh all"), `${row.join(" | ")}; menu: ${menu.join(" | ")}`);
    await openChooser();
    await app.click(FOOT("Reset"), "Reset");
    await closeChooser();
    const back = await app.js(ROW);
    report.check("Reset puts the row back", JSON.stringify(back) === JSON.stringify(DEFAULT_ROW), back.join(" | "));
    await app.js(
      kept === null ? `localStorage.removeItem(${KEY})` : `localStorage.setItem(${KEY}, ${JSON.stringify(kept)})`,
    );
  }

  const log = await app.must("change_log");
  report.check("nothing was written", log.length === 0, `${log.length} changes`);
}
