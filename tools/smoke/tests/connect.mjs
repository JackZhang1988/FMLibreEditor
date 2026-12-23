// Connecting and reading: the build, the checks, the in-game date, the lists and the profiles. Writes nothing.
import { SHOWN, VIS, sleep } from "../lib/app.mjs";
import { humanClubs, topClubs } from "../lib/witness.mjs";

export const name = "connect";
export const writes = false;

export async function run({ app, report, connection: c }) {
  report.check("reads the game", c.players > 1000 && c.staff > 1000 && c.clubs > 100,
    `${c.players} players, ${c.staff} staff, ${c.clubs} clubs in ${c.loadMs} ms`);
  report.check("knows this build", c.knownBuild, c.profile ?? "no profile for it");
  report.check("can write to the game", c.writable && c.editable);
  const failed = c.health.results.filter((result) => !result.passed).map((result) => result.check);
  report.check("every check passes", failed.length === 0, failed.length ? `failed: ${failed.join(", ")}` : "");
  report.check("has the in-game date", c.gameDate != null, JSON.stringify(c.gameDate));

  // Where the app opens: on My club when the save has a club of the user's, on the players when it has none. Only a
  // copy of the app that no test has moved yet tells.
  if (await app.js(`!document.querySelector(".profile")`)) {
    const own = await humanClubs(app);
    const expected = own.length > 0 ? "My club" : "Players";
    const tab = `document.querySelector("nav.tabs .tab.active")?.firstChild?.textContent`;
    await app.waitFor(`${tab} === ${JSON.stringify(expected)}`, `the ${expected} tab`, 15000).catch(() => {});
    const opened = await app.js(tab);
    report.check(`the app opens on ${expected}`, opened === expected, `${opened}; ${own.length} club(s) of the user's`);
  }

  const page = await app.must("search_players", { query: "", limit: 200 });
  const aged = page.rows.filter((player) => player.age != null).length;
  report.check("the best players have ages", aged === page.rows.length, `${aged} of ${page.rows.length}`);

  const year = c.gameDate ? String(c.gameDate.year) : "-";
  const masthead = await app.js(`document.querySelector(".masthead")?.textContent ?? ""`);
  report.check("the masthead shows the date", masthead.includes(year), masthead.replace(/\s+/g, " ").slice(0, 120));
  report.check("no notice about the build or the checks", !(await app.js(`!!document.querySelector(".compatibility-notice")`)));
  // The game's count of the saves it loaded is where the editor read it: it has the save the lists were read from.
  report.check("the game has the save it was read from", (await app.must("save_changed")) === false);
  report.check("no notice that the save has changed", !(await app.js(`!!document.querySelector(".save-changed-notice")`)));

  // The players' list and a profile.
  await app.openTab("Players");
  const rows = `[...document.querySelectorAll("table.grid tbody tr")].filter(${SHOWN})`;
  await app.waitFor(`${rows}.length > 0`, "the players' rows");
  await app.click(`${rows}[0]`, "the first player");
  const profile = `${VIS}(".profile:not(.popup)")`;
  await app.waitFor(`${profile} && ${profile}.getAttribute("aria-busy") === "false"`, "his profile", 30000);
  const first = page.rows[0];
  const heading = await app.js(`${profile}.querySelector("h2")?.textContent ?? ""`);
  report.check("a player's profile opens", heading.includes(first.name), `${heading} (expected ${first.name})`);
  await app.shot("connect-player");
  await profileTabs(app, report, profile, first);
  await app.press("Escape");
  await sleep(300);
  await pickRows(app, report, rows);
  await openProfiles(app, report, rows);
  await wholeList(app, report, rows);

  // The newgens (#304), where the build's layout places the game's mark of the players it made.
  if (c.madeByGameKnown) {
    await newgens(app, report, c, rows);
  } else {
    report.skip("the newgens' filter", "the build's layout does not place the game's mark of the players it made");
  }
  await wonderkids(app, report, rows);
  await addedColumn(app, report, rows);
  await layouts(app, report, rows);

  // Staff and clubs.
  await app.openTab("Staff");
  await app.waitFor(`${rows}.length > 0`, "the staff's rows");
  report.check("the staff list fills", true, `${await app.js(`${rows}.length`)} rows shown`);
  const [club] = await topClubs(app, 1);
  await app.openClub(club.name, club.uid);
  const opened = await app.js(`${VIS}(".profile:not(.popup) h2")?.textContent ?? ""`);
  report.check("a club's profile opens", opened.includes(club.name), opened);
  await app.click(`[...document.querySelectorAll(".profile-tabs [role=tab]")].filter(${SHOWN})[1]`, "the Squad tab");
  await app.waitFor(`${VIS}(".squad-tab tbody tr")`, "the squad", 30000);
  report.check("the club's squad fills", true, `${await app.js(`document.querySelectorAll(".squad-tab tbody tr").length`)} players`);
  await app.shot("connect-club");

  // Nothing written yet.
  const log = await app.must("change_log");
  report.check("the change log starts empty", log.length === 0, `${log.length} changes`);

  // A club's logo in the players' club column opens the club: the Clubs tab shows its profile.
  await app.openTab("Players");
  await app.waitFor(`${rows}.length > 0`, "the players' rows");
  const logo = `${rows}.map((tr) => tr.querySelector(".col-club .logo-open")).find(Boolean)`;
  await app.waitFor(logo, "a club's logo in the players' rows");
  // The club's name as the button has it: a club with no logo has its initials in the cell's text, before the name.
  const clubName = await app.js(`${logo}.getAttribute("aria-label")`);
  await app.click(logo, `the logo of ${clubName}`);
  const activeTab = `document.querySelector("nav.tabs .tab.active")?.firstChild?.textContent`;
  const clubHeading = `${VIS}(".profile:not(.popup) h2")?.textContent ?? ""`;
  await app.waitFor(`${activeTab} === "Clubs" && (${clubHeading}).includes(${JSON.stringify(clubName)})`,
    `the profile of ${clubName}`, 30000).catch(() => {});
  const shownClub = await app.js(clubHeading);
  report.check("a club's logo opens the club", (await app.js(activeTab)) === "Clubs" && shownClub.includes(clubName),
    `${shownClub} (expected ${clubName})`);
  await app.openTab("Players");
}

/** The modifiers of a mouse or key event of the debugging connection: Alt, Ctrl and Shift. */
const ALT = 1;
const CTRL = 2;
const SHIFT = 8;

/** Clicks the element `elementExpression` finds with the keys `modifiers` held, as a person picks rows or sort keys. */
async function modifierClick(app, elementExpression, what, modifiers) {
  const { x, y } = await app.middle(elementExpression, what);
  const held = { x, y, modifiers };
  await app.send("Input.dispatchMouseEvent", { type: "mouseMoved", ...held });
  await app.send("Input.dispatchMouseEvent", { type: "mousePressed", ...held, button: "left", clickCount: 1 });
  await app.send("Input.dispatchMouseEvent", { type: "mouseReleased", ...held, button: "left", clickCount: 1 });
  await sleep(150);
}

/**
 * Picking rows (ListBrowser): Ctrl+click on two players' rows picks them without opening a profile, marks them, and
 * the line beside the search box says 2 picked; its Clear lets go of them. Writes nothing.
 */
async function pickRows(app, report, rows) {
  await modifierClick(app, `${rows}[0]`, "the first player, with Ctrl", CTRL);
  await modifierClick(app, `${rows}[1]`, "the second player, with Ctrl", CTRL);
  const line = `${VIS}(".toolbar .list-picked")`;
  await app.waitFor(`${line}?.textContent.includes("2 picked")`, "the line of the rows picked").catch(() => {});
  const said = await app.js(`${line}?.textContent ?? "nothing"`);
  const marked = await app.js(`${rows}.filter((tr) => tr.classList.contains("picked")).length`);
  const opened = await app.js(`!!${VIS}(".profile:not(.popup)")`);
  report.check("Ctrl+click on two rows: the line says 2 picked, and no profile opens",
    said.includes("2 picked") && marked === 2 && !opened,
    `"${said}", ${marked} rows marked, ${opened ? "a profile opened" : "no profile"}`);
  await app.shot("connect-picked");
  if (await app.js(`!!${line}`)) {
    await app.click(`${line}.querySelector(".list-picked-clear")`, "Clear");
  }
  await app.waitFor(`!${line}`, "no rows picked").catch(() => {});
  report.check("Clear lets go of the rows picked",
    await app.js(`!${line} && ${rows}.every((tr) => !tr.classList.contains("picked"))`));
}

/** Presses `key` (its `code` and Windows key code) with the keys `modifiers` held. */
async function chord(app, key, code, keyCode, modifiers) {
  const base = { key, code, windowsVirtualKeyCode: keyCode, nativeVirtualKeyCode: keyCode, modifiers };
  await app.send("Input.dispatchKeyEvent", { type: "rawKeyDown", ...base });
  await app.send("Input.dispatchKeyEvent", { type: "keyUp", ...base });
  await sleep(150);
}

/** Clicks the element `elementExpression` finds with the middle mouse button. */
async function middleClick(app, elementExpression, what) {
  const { x, y } = await app.middle(elementExpression, what);
  await app.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
  await app.send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "middle", clickCount: 1 });
  await app.send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "middle", clickCount: 1 });
  await sleep(150);
}

/** The strip of the open profiles over the profile on show, and its tabs (OpenProfiles.tsx in the app). */
const STRIP = `${VIS}(".open-profiles")`;
const STRIP_TABS = `[...(${STRIP}?.querySelectorAll(".open-profile") ?? [])]`;

/**
 * The profiles open in tabs (ListBrowser): a middle click on the second player's row opens his profile in a second tab,
 * and the strip shows two; with the first pinned, a click on the third player's row opens a third tab; the second
 * closed, Ctrl+Shift+T brings it back; Alt+Left in a tab that showed two players goes back to the first. Escape closes
 * the tabs at the end, one by one. Writes nothing.
 */
async function openProfiles(app, report, rows) {
  const names = await app.js(`${rows}.slice(0, 4).map((tr) => tr.querySelector(".col-name .name")?.textContent ?? "")`);
  if (names.length < 4 || names.some((name) => name === "")) {
    report.skip("the profiles in tabs", `the players' rows have no names to go by: ${JSON.stringify(names)}`);
    return;
  }
  const profile = `${VIS}(".profile:not(.popup)")`;
  const heading = `(${profile}?.querySelector("h2")?.textContent ?? "")`;
  const shows = (index) => `${heading}.includes(${JSON.stringify(names[index])})`;
  const tabNames = `${STRIP_TABS}.map((tab) => tab.querySelector(".open-profile-name")?.textContent)`;
  const tabOf = (index) => `${STRIP_TABS}.find((tab) =>
    tab.querySelector(".open-profile-name")?.textContent === ${JSON.stringify(names[index])})`;

  await app.click(`${rows}[0]`, "the first player");
  const loaded = `${profile}?.getAttribute("aria-busy") === "false"`;
  await app.waitFor(`${loaded} && ${shows(0)}`, "the first player's profile", 30000);
  report.check("one profile open: no strip of tabs", await app.js(`!${STRIP}`));

  await middleClick(app, `${rows}[1]`, "the second player, with the middle button");
  await app.waitFor(`${STRIP_TABS}.length === 2 && ${shows(1)}`, "a second tab", 30000).catch(() => {});
  const two = await app.js(tabNames);
  const onShow = await app.js(`[...document.querySelectorAll(".profile:not(.popup)")].filter(${SHOWN}).length`);
  report.check("a middle click on a row opens a second tab: the strip shows two, one profile on show",
    two.length === 2 && two[1] === names[1] && (await app.js(shows(1))) && onShow === 1,
    `${two.join(" | ")}; ${onShow} profile(s) on show`);
  await app.shot("connect-tabs-two");

  // The first tab pinned: a click on the third row opens a third tab, as the first may not be replaced.
  await app.click(`${tabOf(0)}.querySelector(".open-profile-tab")`, "the first tab");
  await app.waitFor(shows(0), "the first tab on show");
  await app.click(`${tabOf(0)}.querySelector(".open-profile-pin")`, "the pin of the first tab");
  await app.waitFor(`${tabOf(0)}?.classList.contains("pinned")`, "the first tab pinned").catch(() => {});
  await app.click(`${rows}[2]`, "the third player");
  await app.waitFor(`${STRIP_TABS}.length === 3 && ${shows(2)}`, "a third tab", 30000).catch(() => {});
  const three = await app.js(tabNames);
  report.check("a click on a row beside a pinned tab opens a third tab",
    three.length === 3 && three[0] === names[0] && three.includes(names[2]) &&
      (await app.js(`!!${tabOf(0)}?.classList.contains("pinned")`)),
    three.join(" | "));

  // The second tab closed, Ctrl+Shift+T brings it back.
  await app.click(`${tabOf(1)}.querySelector(".open-profile-close")`, "the close button of the second player's tab");
  await app.waitFor(`${STRIP_TABS}.length === 2`, "the second tab closed").catch(() => {});
  const closed = await app.js(`!${tabOf(1)}`);
  await chord(app, "T", "KeyT", 84, CTRL | SHIFT);
  await app.waitFor(`${STRIP_TABS}.length === 3 && ${shows(1)}`, "the second tab back", 30000).catch(() => {});
  report.check("a tab closed comes back with Ctrl+Shift+T",
    closed && (await app.js(`${STRIP_TABS}.length === 3 && ${shows(1)}`)), (await app.js(tabNames)).join(" | "));

  // In that tab, a click on the fourth row shows him in its place; Alt+Left goes back to the second player.
  await app.click(`${rows}[3]`, "the fourth player");
  await app.waitFor(shows(3), "the fourth player in the tab", 30000).catch(() => {});
  const replaced = await app.js(`${STRIP_TABS}.length === 3 && ${shows(3)}`);
  await chord(app, "ArrowLeft", "ArrowLeft", 37, ALT);
  await app.waitFor(shows(1), "the second player again", 30000).catch(() => {});
  report.check("Alt+Left in a tab that showed two players goes back to the first",
    replaced && (await app.js(shows(1))), `${await app.js(heading)} (expected ${names[1]})`);
  await app.shot("connect-tabs-back");

  // Escape closes the profile on show, and with it its tab, until none is open.
  for (let i = 0; i < 6 && (await app.js(`!!${profile}`)); i++) {
    await app.press("Escape");
    await sleep(250);
  }
  report.check("Escape closes the tabs one by one", await app.js(`!${profile} && !${STRIP}`));
}

/** The tabs of a player's profile, in their order. */
const PLAYER_TABS = ["Overview", "Attributes", "Tactics", "Contract", "Health", "Personal", "Development", "History"];

/**
 * The tabs of the profile `profile` of the player `player`: the eight, and History, which lists what the editor wrote
 * for him and nothing else (nothing, when it has written nothing), and Role fit in Tactics. The profile is left on its
 * Overview, which the next one opens on.
 */
async function profileTabs(app, report, profile, player) {
  const tabs = `[...${profile}.querySelectorAll(".profile-tabs [role=tab]")]`;
  const names = await app.js(`${tabs}.map((t) => t.textContent.trim())`);
  report.check("a player's profile has the eight tabs", JSON.stringify(names) === JSON.stringify(PLAYER_TABS),
    names.join(" | "));
  await app.profileTab("History");
  const history = `${profile}.querySelector(".profile-history")`;
  await app.waitFor(`${history}?.querySelector(".note, tbody tr")`, "the History tab", 15000);
  const shown = await app.js(`${history}.querySelectorAll("tbody tr").length`);
  const log = await app.must("change_log");
  const his = log.filter((change) => change.entity === "player" && change.uid === player.uid);
  const empty = await app.js(`!!${history}.querySelector(":scope > .note")`);
  report.check("History is empty for him or lists only his changes",
    shown === his.length && empty === (his.length === 0), `${shown} rows, ${his.length} changes of his in the log`);
  await roleFit(app, report, profile, player);
  await app.profileTab("Overview");
}

/**
 * Role fit in the Tactics tab of the profile `profile` of the player `player` (#265): a table for each phase with a
 * role at least, the first row's fit the best the `role_fit` command gives for the phase, and a click on that row lists
 * as many attributes as the command gives for the role. The row is closed again. Writes nothing.
 */
async function roleFit(app, report, profile, player) {
  const fits = await app.must("role_fit", { uid: player.uid });
  await app.profileTab("Tactics");
  const section = `${profile}.querySelector("[role=tabpanel]:not([hidden]) .role-fit")`;
  await app.waitFor(`${section}?.querySelector(".role-fit-role")`, "Role fit", 15000).catch(() => {});
  const tables = `[...(${section}?.querySelectorAll(".role-fit-table") ?? [])]`;
  const counts = await app.js(`${tables}.map((table) => table.querySelectorAll(".role-fit-role").length)`);
  const filled = counts.length === 2 && counts.every((count) => count > 0);
  report.check("the Tactics tab shows Role fit with a role in each table", filled,
    `${counts.join(" and ")} roles shown; ${fits.length} given`);
  if (!filled) {
    return;
  }
  for (const [i, phase] of ["inPossession", "outOfPossession"].entries()) {
    const best = Math.max(...fits.filter((fit) => fit.phase === phase).map((fit) => fit.fit));
    const first = `${tables}[${i}].querySelector(".role-fit-role")`;
    const shown = await app.js(
      `({ role: ${first}.dataset.role, fit: ${first}.querySelector(".value").textContent.trim() })`,
    );
    const where = phase === "inPossession" ? "in" : "out of";
    report.check(`Role fit's first row ${where} possession is the best fit given`,
      Math.abs(Number(shown.fit) - best) < 0.05, `${shown.role} ${shown.fit} (best given ${best.toFixed(1)})`);
  }

  const first = `${tables}[0].querySelector(".role-fit-role")`;
  const role = await app.js(`${first}.dataset.role`);
  const given = fits.find((fit) => fit.phase === "inPossession" && fit.key === role);
  // In a low window the first role is under the end of the profile's body, where a click meets the foot of the window.
  await app.js(`${first}.scrollIntoView({ block: "center" })`);
  await app.click(first, `the role ${role}`);
  const listed = `${tables}[0].querySelector(".role-fit-attributes")`;
  await app.waitFor(listed, `the attributes of ${role}`).catch(() => {});
  const count = await app.js(`${listed}?.querySelectorAll(".stat").length ?? 0`);
  const expanded = (await app.js(`${first}.getAttribute("aria-expanded")`)) === "true";
  report.check("a click on a role lists as many attributes as the command gives for it",
    expanded && count > 0 && count === given?.attributes.length,
    `${count} listed for ${role}, ${given?.attributes.length ?? "none"} given`);
  await app.shot("connect-role-fit");
  await app.click(first, `the role ${role}`);
}

/** The UIDs of the rows on show that are loaded, in order (a row whose page is still asked for has none). */
const shownUids = (rows) => `${rows}.map((tr) => tr.querySelector(".col-uid")?.textContent).filter(Boolean)`;

/**
 * Whether the rows on show are the first of `uids`, the UIDs a command answered with, in order: a list draws only the
 * rows that fit in its box, and a new search or filter starts at the top.
 */
const showsFirst = (rows, uids) =>
  `((shown) => shown.length > 0 && shown.join(",") === ${JSON.stringify(uids)}.slice(0, shown.length).join(","))(${shownUids(rows)})`;

/**
 * The players' list shows every player, not only the best: its summary says as many as the command finds, and its box
 * scrolled to the end shows the last of them, which the command gives from the last place. Writes nothing.
 */
async function wholeList(app, report, rows) {
  const { total } = await app.must("search_players", { query: "", limit: 1 });
  const [last] = (await app.must("search_players", { query: "", limit: 1, offset: total - 1 })).rows;
  const summary = await app.js(`${VIS}(".toolbar .count")?.textContent ?? ""`);
  const counted = Number((summary.match(/\d[\d,.\s  ]*/)?.[0] ?? "").replace(/\D/g, ""));
  report.check("the players' summary says how many there are", counted === total, `${summary} (${total} found)`);

  const box = `${VIS}(".table-wrap")`;
  await app.js(`(${box}.scrollTop = ${box}.scrollHeight, true)`);
  const lastShown = `${shownUids(rows)}.at(-1)`;
  await app.waitFor(`${lastShown} === ${JSON.stringify(String(last?.uid))}`, "the last player's row", 15000).catch(() => {});
  const seen = await app.js(`${lastShown} ?? "none"`);
  report.check("the players' box scrolled to its end shows the last player", seen === String(last?.uid),
    `${seen} (expected ${last?.uid}, ${last?.name}, of ${total})`);
  await app.shot("connect-players-end");
  await app.js(`(${box}.scrollTop = 0, true)`);
  await app.waitFor(`${rows}[0]?.querySelector(".col-uid")`, "the first players' rows again");
}

/**
 * Where the game's own numbers start: it numbers the people it makes after its database's own, which stay below (on
 * the saves read, the newgens from 2,002,068,314 to 2,002,071,511 up; of the database's players, one of FM 27.1.1 at
 * 2,002,040,995 and the rest below 2,001,100,000). See docs/recon/fm27-youth-intake.md.
 */
const GAME_UIDS = 2_002_000_000;

/** The least potential ability of the newgens a mass edit is planned for: the issue's own case. */
const PROMISING = 150;

/**
 * The newgens' filter (#304): through the command, Only takes players the game numbered itself, nearly all of those,
 * and Excluded every other player; in the list's bar its select shows the rows the command gives for each, as one
 * filter; a mass edit that lowers the potential of the most promising newgens plans for each of them. Writes nothing:
 * the mass edit is only planned.
 */
async function newgens(app, report, c, rows) {
  // In the page, so that the whole list does not cross the debugging connection: how many players a filter takes and
  // how many of them have the game's own UIDs, or the UIDs of the first `limit` of them.
  const search = (filter, limit, then) =>
    app.js(
      `window.__TAURI_INTERNALS__.invoke("search_players", ${JSON.stringify({ query: "", limit, filter })}).then(${then})`,
    );
  const count = (filter) =>
    search(filter, c.players, `(page) => ({ total: page.total, numbered: page.rows.filter((p) => p.uid >= ${GAME_UIDS}).length })`);
  const all = await count(undefined);
  const made = await count({ madeByGame: true });
  const database = await count({ madeByGame: false });
  report.check("only newgens: players the game numbered itself, nearly all of those",
    made.numbered === made.total && made.total >= all.numbered * 0.99,
    `${made.total} newgens of ${all.total} players, ${made.numbered} of them and ${all.numbered} in all with the game's own UIDs`);
  report.check("newgens excluded: every other player", database.total + made.total === all.total,
    `${database.total} + ${made.total} of ${all.total}`);

  // In the list's bar: the select, one filter, and the rows the command gives for each choice.
  const bar = `${VIS}(".filter-bar")`;
  const toggle = `${bar}.querySelector(".filter-toggle")`;
  const closed = await app.js(`${toggle}.getAttribute("aria-expanded") !== "true"`);
  if (closed) {
    await app.click(toggle, "Filters");
  }
  // The select is behind More filters.
  const more = `${bar}.querySelector(".filter-more-toggle")`;
  await app.waitFor(more, "More filters");
  if (await app.js(`${more}.getAttribute("aria-expanded") !== "true"`)) {
    await app.click(more, "More filters");
  }
  const select = `${bar}.querySelector(".newgens-select")`;
  await app.waitFor(select, "the Newgens select");
  for (const [choice, madeByGame] of [["only", true], ["excluded", false]]) {
    const expected = await search({ madeByGame }, 200, `(page) => page.rows.map((p) => String(p.uid))`);
    await app.setInput(select, choice);
    await app.waitFor(showsFirst(rows, expected), `the rows of newgens ${choice}`, 20000);
    const counted = await app.js(`${bar}.querySelector(".filter-count")?.textContent`);
    report.check(`Newgens: ${choice} shows the rows the command gives, as one filter`, counted === "1",
      `${await app.js(`${rows}.length`)} rows, ${counted} filter`);
    await app.shot(`connect-newgens-${choice}`);
  }

  // A mass edit over the list plans for each newgen it shows; here those of a high potential, whose potential it would
  // lower, as the issue asked.
  const promising = { madeByGame: true, minPotentialAbility: PROMISING };
  const many = await count(promising);
  if (many.total === 0) {
    report.skip("a mass edit over the promising newgens", `no newgen has a potential of ${PROMISING} or more`);
  } else {
    const plan = await app.must("plan_mass_edit", {
      entity: "player",
      query: "",
      filters: { playerFilter: promising },
      operations: [{ field: "potential_ability", operation: { op: "atMost", value: PROMISING } }],
    });
    report.check(`a mass edit over the newgens of ${PROMISING} PA or more plans for each of them`,
      plan.targets === many.total, `${plan.targets} of ${many.total}`);
  }

  await app.click(`${bar}.querySelector(".filter-clear")`, "Clear");
  await app.waitFor(`!${bar}.querySelector(".filter-count")`, "no filter");
  if (closed) {
    await app.click(toggle, "Filters");
  }
}

/** The ready-made Wonderkids filter (#315): the oldest age and the least potential ability the app gives it. */
const WONDERKIDS = { maxAge: 21, minPotentialAbility: 150 };

/**
 * The ready-made Wonderkids filter (#315): picked in the select of the saved filters, it sets two of the bar's filters,
 * and the list shows the rows the command gives for them, the highest potential first. Writes nothing.
 */
async function wonderkids(app, report, rows) {
  const bar = `${VIS}(".filter-bar")`;
  const select = `${bar}.querySelector(".saved-select")`;
  const option = `${select}?.querySelector('option[value="ready:wonderkids"]')`;
  await app.waitFor(option, "Wonderkids in the select of the saved filters");
  const { maxAge, minPotentialAbility } = WONDERKIDS;
  const args = { query: "", limit: 200, filter: WONDERKIDS, order: { by: "potentialAbility", ascending: false } };
  const expected = await app.js(
    `window.__TAURI_INTERNALS__.invoke("search_players", ${JSON.stringify(args)}).then((page) => ({
      total: page.total,
      uids: page.rows.map((p) => String(p.uid)),
      fit: page.rows.every((p) => p.age != null && p.age <= ${maxAge} && p.potentialAbility >= ${minPotentialAbility}),
      best: page.rows.every((p, i, all) => i === 0 || all[i - 1].potentialAbility >= p.potentialAbility),
    }))`,
  );
  report.check(`the command's wonderkids: ${maxAge} or younger, ${minPotentialAbility} PA or more, best first`,
    expected.total > 0 && expected.fit && expected.best, `${expected.total} players`);

  await app.setInput(select, "ready:wonderkids");
  await app.waitFor(showsFirst(rows, expected.uids), "the wonderkids' rows", 20000);
  const counted = await app.js(`${bar}.querySelector(".filter-count")?.textContent`);
  const shown = await app.js(`${select}.value`);
  const seen = `${await app.js(`${rows}.length`)} rows, ${counted} filters, ${shown} picked`;
  report.check("Wonderkids shows the rows the command gives, as two filters, and stays picked",
    counted === "2" && shown === "ready:wonderkids", seen);
  await app.shot("connect-wonderkids");

  // Clear takes the filters away, not the sort: the best current ability first again, as the list starts.
  await app.click(`${bar}.querySelector(".filter-clear")`, "Clear");
  await app.waitFor(`!${bar}.querySelector(".filter-count")`, "no filter");
  const ability = `${VIS}("table.grid thead th.col-ca")`;
  await app.click(`${ability}.querySelector("button.sort")`, "the CA header");
  await app.waitFor(`${ability}.getAttribute("aria-sort") === "descending"`, "the best current ability first");
}

/** Where the players' list keeps the layout of its columns (see columns.tsx in the app). */
const PLAYER_LAYOUT = "fmlibre.table.players";

/**
 * A column the user adds (columns.tsx): Pace, from the columns menu at the end of the head row, shows its head and the
 * value the command answers for the first player; its head sorts the list by it, the fastest first; Reset columns puts
 * the list's own columns back. The layout kept is left as the test found it, and the list sorted by current ability
 * again. Writes nothing to the game.
 */
async function addedColumn(app, report, rows) {
  const kept = await app.js(`localStorage.getItem(${JSON.stringify(PLAYER_LAYOUT)})`);
  const head = `${VIS}("table.grid thead")`;
  const button = `${head}.querySelector(".column-menu-button")`;
  const menu = `document.querySelector(".column-menu")`;
  const openMenu = async () => {
    await app.click(button, "the columns button");
    await app.waitFor(menu, "the columns menu");
  };
  const reset = async () => {
    await openMenu();
    await app.click(`${menu}.querySelector(".column-menu-reset")`, "Reset columns");
    await app.waitFor(`!${menu}`, "the columns menu to close");
  };
  // From the list's own columns, whatever the user made of them.
  await reset();

  await openMenu();
  const pace = `[...${menu}.querySelectorAll("[role=menuitemcheckbox]")].find((item) => item.textContent.trim() === "Pace")`;
  await app.click(pace, "Pace in the columns menu");
  await app.press("Escape");
  const paceHead = `${head}.querySelector('th[data-column="attribute.pace"]')`;
  await app.waitFor(paceHead, "the head of Pace");
  // The first row's cell under the head of Pace.
  const firstPace = `${rows}[0]?.cells[[...${paceHead}.parentElement.cells].indexOf(${paceHead})]?.textContent.trim()`;
  const shownAs = (value) => (value == null ? "—" : String(value));

  const ask = (order) =>
    app.must("search_players", { query: "", limit: 1, order, columns: ["attribute.pace"] });
  const best = await ask({ by: "currentAbility", ascending: false });
  const expected = shownAs(best.extra?.[0]?.[0]);
  await app.waitFor(`${firstPace} === ${JSON.stringify(expected)}`, "the first player's pace", 15000).catch(() => {});
  const seen = await app.js(`${firstPace} ?? "none"`);
  report.check("an added column shows the value the command answers", seen === expected,
    `${seen} for ${best.rows[0]?.name} (expected ${expected})`);
  await app.shot("connect-column-added");

  await app.js(`(${paceHead}.scrollIntoView({ block: "nearest", inline: "center" }), true)`);
  await app.click(`${paceHead}.querySelector("button.sort")`, "the head of Pace");
  const fastest = await ask({ by: "attribute.pace", ascending: false });
  const top = shownAs(fastest.extra?.[0]?.[0]);
  await app.waitFor(`${paceHead}.getAttribute("aria-sort") === "descending" && ${firstPace} === ${JSON.stringify(top)}`,
    "the fastest first", 15000).catch(() => {});
  const sortedSeen = await app.js(`${firstPace} ?? "none"`);
  report.check("an added column's head sorts the list by it, the highest first",
    sortedSeen === top && (await app.js(`${paceHead}.getAttribute("aria-sort")`)) === "descending",
    `${sortedSeen} first (expected ${top}, ${fastest.rows[0]?.name})`);

  await reset();
  const back = await app.js(`!${paceHead} && localStorage.getItem(${JSON.stringify(PLAYER_LAYOUT)}) === null`);
  report.check("Reset columns puts the list's own columns back", back);
  if (kept !== null) {
    await app.js(`(localStorage.setItem(${JSON.stringify(PLAYER_LAYOUT)}, ${JSON.stringify(kept)}), true)`);
  }
  const ability = `${VIS}("table.grid thead th.col-ca")`;
  await app.click(`${ability}.querySelector("button.sort")`, "the CA header");
  await app.waitFor(`${ability}.getAttribute("aria-sort") === "descending"`, "the best current ability first");
}

/** Where the players' list keeps the layouts saved under a name (see columns.tsx in the app). */
const PLAYER_LAYOUTS = "fmlibre.layouts.players";

/** The goalkeeping attributes, in the order of the profile and of the Goalkeeper analysis layout. */
const GOALKEEPING = [
  "aerial_reach", "command_of_area", "communication", "eccentricity", "first_touch", "handling", "kicking",
  "one_on_ones", "passing", "punching", "reflexes", "rushing_out", "throwing",
];

/** Clicks the element `elementExpression` finds with Shift held, as a person adds a sort key. */
const shiftClick = (app, elementExpression, what) => modifierClick(app, elementExpression, what, SHIFT);

/**
 * The layouts of the columns menu and sorting by two keys (columns.tsx): the Goalkeeper analysis layout shows the
 * goalkeeping attributes' heads; a click on Potential ability and a Shift+click on Age sort the list by both, as the
 * command does for the same keys; Default gives the list's own columns and order back. What the test found kept is
 * left as it was. Writes nothing to the game.
 */
async function layouts(app, report, rows) {
  const kept = await app.js(`[localStorage.getItem(${JSON.stringify(PLAYER_LAYOUT)}),
    localStorage.getItem(${JSON.stringify(PLAYER_LAYOUTS)})]`);
  const head = `${VIS}("table.grid thead")`;
  const menu = `document.querySelector(".column-menu")`;
  const choose = async (value, what) => {
    await app.click(`${head}.querySelector(".column-menu-button")`, "the columns button");
    await app.waitFor(`${menu}?.querySelector(".column-layout select")`, "the Layout select");
    await app.setInput(`${menu}.querySelector(".column-layout select")`, value);
    await app.press("Escape");
    await app.waitFor(`!${menu}`, `the columns menu to close after ${what}`);
  };
  const column = (id) => `${head}.querySelector('th[data-column="${id}"]')`;

  await choose("ready:goalkeepers", "Goalkeeper analysis");
  await app.waitFor(column("attribute.handling"), "the head of Handling");
  const heads = await app.js(
    `[...${head}.querySelectorAll("th[data-column]")].map((th) => [th.dataset.column, th.textContent.trim()])`,
  );
  const ids = heads.map(([id]) => id);
  const names = heads.map(([, name]) => name.toLowerCase());
  report.check("the Goalkeeper analysis layout shows the goalkeeping attributes' heads",
    GOALKEEPING.every((key) => ids.includes(`attribute.${key}`)) && names.includes("handling") &&
      names.includes("reflexes"),
    `${ids.length} columns: ${heads.map(([, name]) => name).join(", ")}`);
  await app.shot("connect-layout-goalkeepers");

  // Potential ability, then Age with Shift: the heads say which key each is, and the rows follow both.
  const potential = column("potentialAbility");
  const age = column("age");
  await app.click(`${potential}.querySelector("button.sort")`, "the head of Potential ability");
  await app.waitFor(`${potential}.getAttribute("aria-sort") === "descending"`, "the highest potential first");
  await shiftClick(app, `${age}.querySelector("button.sort")`, "the head of Age, with Shift");
  await app.waitFor(`${age}.dataset.sort && ${age}.querySelector(".sort-rank")?.textContent === "2"`,
    "Age as the second sort key");
  const orders = [
    { by: "potentialAbility", ascending: false },
    { by: "age", ascending: (await app.js(`${age}.dataset.sort`)) === "ascending" },
  ];
  const expected = (await app.must("search_players", { query: "", limit: 20, orders })).rows.map((p) => p.name);
  const shownNames = `${rows}.map((tr) => tr.querySelector(".col-name .name")?.textContent).filter(Boolean)`;
  const same = `((shown) => shown.length > 0 && shown.join("|") === ${JSON.stringify(expected)}.slice(0, shown.length)
    .join("|"))(${shownNames}.slice(0, 20))`;
  await app.waitFor(same, "the rows by potential ability, then age", 15000).catch(() => {});
  const seen = await app.js(`${shownNames}.slice(0, 5)`);
  report.check("Shift+click adds a second sort key: the rows are as the command orders them",
    await app.js(same) && (await app.js(`${potential}.getAttribute("aria-sort")`)) === "descending" &&
      (await app.js(`${age}.hasAttribute("aria-sort")`)) === false,
    `${seen.join(", ")} (expected ${expected.slice(0, 5).join(", ")}; age ${orders[1].ascending ? "up" : "down"})`);
  await app.shot("connect-layout-two-keys");

  // Default: the list's own columns, and its own order, the best current ability first.
  await choose("own", "Default");
  const ability = `${VIS}("table.grid thead th.col-ca")`;
  await app.waitFor(`!${column("attribute.handling")} && ${ability}?.getAttribute("aria-sort") === "descending"`,
    "the list's own columns and order", 15000).catch(() => {});
  report.check("Default gives the list's own columns and order back",
    await app.js(`!${column("attribute.handling")} && !${head}.querySelector(".sort-rank") &&
      ${ability}?.getAttribute("aria-sort") === "descending"`));

  const [table, saved] = kept;
  await app.js(`(() => {
    const put = (key, value) => (value === null ? localStorage.removeItem(key) : localStorage.setItem(key, value));
    put(${JSON.stringify(PLAYER_LAYOUT)}, ${JSON.stringify(table)});
    put(${JSON.stringify(PLAYER_LAYOUTS)}, ${JSON.stringify(saved)});
    return true;
  })()`);
}
