// A mass edit over one club's players: planned, applied, read back, and undone as one batch. Then one over the club's
// whole staff, as its Staff tab makes it (#311), and that tab's Mass edit button, whose dialog is left without applying.
// Last, one over two rows picked in the players' list, from the menu of a row.
import { SHOWN, VIS, sleep } from "../lib/app.mjs";
import { topClubs } from "../lib/witness.mjs";

export const name = "mass";
export const writes = true;

export async function run({ app, report, probe }) {
  const [, , club] = await topClubs(app, 3);
  const page = await app.must("search_players", { query: "", limit: 3, filter: { clubUid: club.uid } });
  const sample = page.rows;
  const before = sample.map((player) => probe.get("player", player.uid, ["attribute.crossing"])["attribute.crossing"]);
  const preview = await app.must("plan_mass_edit", {
    entity: "player",
    query: "",
    filters: { playerFilter: { clubUid: club.uid } },
    operations: [{ field: "attribute.crossing", operation: { op: "add", amount: 3 } }],
  });
  report.check(`plans +3 crossing for ${club.name}'s players`, preview.targets === page.total && preview.changes > 0,
    `${preview.targets} players, ${preview.changes} changes, ${preview.unchanged} unchanged`);
  const applied = await app.must("apply_mass_edit", { id: preview.id });
  report.check("applies it", applied.applied === preview.changes && applied.failed.length === 0, JSON.stringify(applied.failed.slice(0, 3)));
  const after = sample.map((player) => probe.get("player", player.uid, ["attribute.crossing"])["attribute.crossing"]);
  report.check("the probe reads the new values", after.every((value, i) => value === Math.min(100, before[i] + 3)),
    `${before.join(", ")} → ${after.join(", ")}`);
  const undone = await app.must("undo_batch", { batch: applied.batch });
  report.check("undoes the batch", undone.undone === applied.applied && undone.failed.length === 0, JSON.stringify(undone.failed.slice(0, 3)));
  const back = sample.map((player) => probe.get("player", player.uid, ["attribute.crossing"])["attribute.crossing"]);
  report.check("the probe reads the old values again", back.every((value, i) => value === before[i]), back.join(", "));

  await clubStaff(app, report, probe, club);
  await pickedRows(app, report, probe);
}

/** Presses the mouse's `button` on the element `elementExpression` finds, with the keys `modifiers` held (Ctrl: 2). */
async function press(app, elementExpression, what, button, modifiers = 0) {
  const { x, y } = await app.middle(elementExpression, what);
  const at = { x, y, modifiers };
  await app.send("Input.dispatchMouseEvent", { type: "mouseMoved", ...at });
  await app.send("Input.dispatchMouseEvent", { type: "mousePressed", ...at, button, clickCount: 1 });
  await app.send("Input.dispatchMouseEvent", { type: "mouseReleased", ...at, button, clickCount: 1 });
  await sleep(150);
}

/**
 * A mass edit of two rows picked in the players' list: Ctrl+click on each, Mass edit… from the right-click menu of one
 * of them, and a preview of one attribute for "the picked rows (2)" that lists exactly those two players; applied, read
 * back with the probe, and undone, which the probe reads too. The rows are let go of at the end.
 */
async function pickedRows(app, report, probe) {
  const FIELD = "attribute.crossing";
  await app.openTab("Players");
  if (await app.js(`!!${VIS}(".profile:not(.popup)")`)) {
    await app.press("Escape");
  }
  // A test before this one may have left a name in the search box, and with it one row.
  const search = `${VIS}(".search input")`;
  if (await app.js(`${search}?.value !== ""`)) {
    await app.setInput(search, "");
  }
  const rows = `[...document.querySelectorAll("table.grid tbody tr:not(.unloaded)")].filter(${SHOWN})`;
  await app.waitFor(`${rows}.length > 1 && ${rows}[1].querySelector(".col-uid")`, "the players' rows");
  const uids = await app.js(`${rows}.slice(0, 2).map((tr) => Number(tr.querySelector(".col-uid").textContent.trim()))`);
  const read = () => uids.map((uid) => probe.get("player", uid, [FIELD])[FIELD]);
  const before = read();

  await press(app, `${rows}[0]`, "the first player, with Ctrl", "left", 2);
  await press(app, `${rows}[1]`, "the second player, with Ctrl", "left", 2);
  const line = `${VIS}(".toolbar .list-picked")`;
  await app.waitFor(`${line}?.textContent.includes("2 picked")`, "2 picked beside the search box");
  await press(app, `${rows}[0]`, "the first picked row, with the right button", "right");
  const menu = `document.querySelector(".row-menu")`;
  await app.waitFor(menu, "the row's menu");
  const item = `[...${menu}.querySelectorAll("[role=menuitem]")].find((b) => b.textContent === "Mass edit…")`;
  await app.click(item, "Mass edit… in the row's menu");
  const dialog = `document.querySelector(".mass-dialog")`;
  await app.waitFor(`${dialog}?.querySelector(".mass-field")`, "the mass-edit dialog");
  const choice = await app.js(
    `[...${dialog}.querySelectorAll(".mass-target label")].find((l) => l.querySelector("input").checked)?.textContent`,
  );
  report.check("the menu's Mass edit opens for the picked rows (2)", choice === "The picked rows (2)", String(choice));

  // One shown point off each: the best players' crossing is above the least.
  await app.setInput(`${dialog}.querySelector(".mass-field")`, FIELD);
  await app.setInput(`${dialog}.querySelector(".mass-op")`, "add");
  await app.setInput(`${dialog}.querySelector(".mass-value")`, -1);
  await app.click(`${dialog}.querySelector(".mass-preview")`, "Preview");
  await app.waitFor(`${dialog}.querySelector(".mass-summary").textContent !== ""`, "the preview", 30000);
  const listed = await app.js(
    `[...${dialog}.querySelectorAll(".mass-changes tbody td.uid")].map((td) => Number(td.textContent))`,
  );
  const summary = await app.js(`${dialog}.querySelector(".mass-summary").textContent`);
  report.check("its preview lists exactly those two players",
    listed.length === 2 && [...listed].sort().join() === [...uids].sort().join() && summary.includes("of 2 players"),
    `${listed.join(", ")} for ${uids.join(", ")}: ${summary}`);
  await app.shot("mass-picked-rows");

  await app.click(`${dialog}.querySelector(".mass-apply")`, "Apply");
  await app.waitFor(`${dialog}.querySelector(".mass-undo")`, "the mass edit applied", 30000);
  const applied = await app.js(`${dialog}.querySelector(".mass-result").textContent`);
  const after = read();
  report.check("applied, the probe reads lower values for both", after.every((value, i) => value < before[i]),
    `${applied}: ${before.join(", ")} → ${after.join(", ")}`);
  await app.click(`${dialog}.querySelector(".mass-undo")`, "Undo this mass edit");
  await app.waitFor(`${dialog}.querySelector(".mass-result").textContent.includes("Undid")`, "the undo", 30000);
  const back = read();
  report.check("undone, the probe reads the old values again", back.every((value, i) => value === before[i]),
    back.join(", "));
  await app.click(`${dialog}.querySelector(".mass-close")`, "Close");
  await app.waitFor(`!${dialog}`, "the dialog to close");
  if (await app.js(`!!${line}`)) {
    await app.click(`${line}.querySelector(".list-picked-clear")`, "Clear");
  }
  await app.waitFor(`!${line}`, "no rows picked");
}

/**
 * A mass edit of the club's whole staff, by its UID as the Staff tab sends it: planned for exactly the staff the tab
 * lists, applied, read back and undone. Then the tab's Mass edit: its dialog names the club and how many it takes, and
 * a preview there takes the same staff; it is closed without applying, which writes nothing.
 */
async function clubStaff(app, report, probe, club) {
  const FIELD = "attribute.tactical";
  const rows = await app.must("club_staff", { club: club.uid });
  const sample = rows.slice(0, 3);
  const read = () => sample.map((member) => probe.get("staff", member.uid, [FIELD])[FIELD]);
  const before = read();
  const preview = await app.must("plan_mass_edit", {
    entity: "staff",
    query: "",
    filters: { staffFilter: { clubUid: club.uid } },
    operations: [{ field: FIELD, operation: { op: "add", amount: 5 } }],
  });
  report.check(`plans +5 tactical for ${club.name}'s whole staff, as its Staff tab lists them`,
    rows.length > 0 && preview.targets === rows.length && preview.changes > 0,
    `${preview.targets} staff planned, ${rows.length} in the tab, ${preview.changes} changes`);
  const applied = await app.must("apply_mass_edit", { id: preview.id });
  report.check("applies it", applied.applied === preview.changes && applied.failed.length === 0, JSON.stringify(applied.failed.slice(0, 3)));
  const after = read();
  report.check("the probe reads the new values", after.every((value, i) => value === Math.min(100, before[i] + 5)),
    `${before.join(", ")} → ${after.join(", ")}`);
  const undone = await app.must("undo_batch", { batch: applied.batch });
  report.check("undoes the batch", undone.undone === applied.applied && undone.failed.length === 0, JSON.stringify(undone.failed.slice(0, 3)));
  const back = read();
  report.check("the probe reads the old values again", back.every((value, i) => value === before[i]), back.join(", "));

  // Through the tab.
  const logged = (await app.must("change_log")).length;
  await app.openClub(club.name, club.uid);
  const tab = `[...document.querySelectorAll(".profile-tabs [role=tab]")].filter(${SHOWN}).find((t) => t.textContent.trim() === "Staff")`;
  await app.click(tab, "the Staff tab");
  const staffTab = `${VIS}(".club-staff-tab")`;
  await app.waitFor(`${staffTab}?.querySelector("table.club-staff-grid tbody tr")`, "the club's staff", 30000);
  const button = `[...${staffTab}.querySelectorAll(".squad-buttons button")].find((b) => b.textContent === "Mass edit")`;
  await app.click(button, "Mass edit");
  const dialog = `document.querySelector(".mass-dialog")`;
  await app.waitFor(`${dialog}?.querySelector(".mass-field")`, "the mass-edit dialog");
  const scope = await app.js(`${dialog}.querySelector(".mass-scope").textContent`);
  report.check("the tab's Mass edit opens the dialog for the club's whole staff",
    scope.includes(club.name) && scope.includes(String(rows.length)), scope);
  await app.setInput(`${dialog}.querySelector(".mass-field")`, FIELD);
  await app.setInput(`${dialog}.querySelector(".mass-op")`, "add");
  await app.setInput(`${dialog}.querySelector(".mass-value")`, 1);
  await app.click(`${dialog}.querySelector(".mass-preview")`, "Preview");
  await app.waitFor(`${dialog}.querySelector(".mass-summary").textContent !== ""`, "the preview", 30000);
  const summary = await app.js(`${dialog}.querySelector(".mass-summary").textContent`);
  report.check("its preview takes the same staff", summary.includes(`of ${rows.length} staff`), summary);
  await app.shot("mass-club-staff");
  await app.click(`${dialog}.querySelector(".mass-close")`, "Close");
  await app.waitFor(`!${dialog}`, "the dialog to close");
  const focused = await app.js(`document.activeElement?.textContent ?? ""`);
  report.check("closed without applying: nothing written, the focus back on Mass edit",
    (await app.must("change_log")).length === logged && focused === "Mass edit", `focus on "${focused}"`);
  if (await app.js(`!!${VIS}(".profile:not(.popup)")`)) {
    await app.press("Escape");
  }
}
