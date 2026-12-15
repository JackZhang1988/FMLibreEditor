// The change centre: a note on a change, a mark in the history and undoing back to it, writing an undone change
// again, undoing several changes at once, and a template made of changes and written to another player. Three
// attributes of one player of a club no one manages are changed, a team-mate gets them from the template, and
// everything is undone again: the probe reads the old values at the end. A mass edit makes a template too: a member
// of staff's Max attributes, planned for a colleague and offered in his profile.
import { clubPlayers, topClubs } from "../lib/witness.mjs";

export const name = "centre";
export const writes = true;

const FIELDS = ["attribute.finishing", "attribute.crossing", "attribute.dribbling"];
const TEMPLATE = "Smoke template";
const WINDOW_TEMPLATE = "Smoke window template";
const STAFF_TEMPLATE = "Smoke staff template";
const MARK = "Smoke mark";

/** A value five stored points from `now`, within what an attribute holds. */
const moved = (now) => (now + 5 <= 100 ? now + 5 : now - 5);

export async function run({ app, report, probe }) {
  const [, , , club] = await topClubs(app, 4);
  const [player, mate] = await clubPlayers(app, club, 2);
  report.note(`witnesses: ${player.name} (${player.uid}) and ${mate.name} (${mate.uid}) of ${club.name}`);
  const before = probe.get("player", player.uid, FIELDS);
  const mateBefore = probe.get("player", mate.uid, FIELDS);
  const edit = async (field) => {
    const done = await app.must("apply_edits", { entity: "player", uid: player.uid, edits: [{ field, value: moved(before[field]) }] });
    return done.applied[0];
  };
  const log = async () => app.must("change_log");
  const find = async (id) => (await log()).find((change) => change.id === id);

  // Two changes, a note on the first, then a mark, then a third change.
  const first = await edit(FIELDS[0]);
  const second = await edit(FIELDS[1]);
  const noted = await app.must("note_change", { id: first.id, note: "  before the smoke test  " });
  report.check("a change takes a note", noted.note === "before the smoke test" && (await find(first.id)).note === "before the smoke test", noted.note);
  let marks = await app.must("add_mark", { name: MARK });
  const mark = marks.find((m) => m.name === MARK);
  report.check("a mark is put in the history, with nothing written since", mark?.changes === 0, JSON.stringify(marks));
  const third = await edit(FIELDS[2]);
  marks = await app.must("change_marks");
  report.check("the mark counts the change written after it", marks.find((m) => m.id === mark.id)?.changes === 1, JSON.stringify(marks));

  // The Changes tab shows the note, the mark in its place with what was written since, and how long a change lasts.
  // The view reads the log and the marks when it is opened: from another tab, should it be the one on show.
  await app.openTab("Players");
  await app.openTab("Changes");
  // As the tests before this one left the view: without their search and filters, under which marks are not listed.
  await app.setInput(`document.querySelector(".changes-filters .search input")`, "");
  await app.click(`[...document.querySelectorAll(".change-session button")].find((b) => b.textContent === "All")`, "All");
  for (const box of await app.js(`[...document.querySelectorAll(".changes-filters label.filter-field input")].map((input, i) => input.checked ? i : -1).filter((i) => i >= 0)`)) {
    await app.click(`[...document.querySelectorAll(".changes-filters label.filter-field input")][${box}]`, "a filter's box");
  }
  const rows = `[...document.querySelectorAll(".changes-grid tbody tr")]`;
  await app.waitFor(`document.querySelector(".changes-grid .mark-row")`, "the mark's row", 15000);
  const view = await app.js(`(() => {
    const rows = ${rows};
    const at = rows.findIndex((tr) => tr.classList.contains("mark-row"));
    return {
      headers: [...document.querySelectorAll(".changes-grid thead th")].map((th) => th.textContent.trim()),
      mark: rows[at]?.querySelector(".mark-name")?.textContent,
      since: rows[at]?.querySelector(".mark-since")?.textContent,
      above: at,
      note: rows.some((tr) => tr.textContent.includes("before the smoke test")),
      lasts: rows.find((tr) => tr.querySelector(".col-lasts"))?.querySelector(".col-lasts")?.textContent,
      picks: document.querySelectorAll(".changes-grid tbody .col-pick input").length,
    };
  })()`);
  report.check("the Changes tab has Before, After and Lasts, a box to pick each change, and the note",
    ["Before", "After", "Lasts"].every((h) => view.headers.includes(h)) && view.note && view.picks >= 3 && view.lasts === "In the save",
    JSON.stringify({ headers: view.headers, note: view.note, picks: view.picks, lasts: view.lasts }));
  report.check("the mark is listed in its place, under the change written after it", view.mark === MARK && view.above === 1 && /1/.test(view.since ?? ""),
    JSON.stringify({ mark: view.mark, since: view.since, above: view.above }));
  await app.shot("centre-changes");

  // A template of the three changes, written to a team-mate and undone there.
  const templates = await app.must("save_template", { name: TEMPLATE, ids: [first.id, second.id, third.id] });
  const template = templates.find((t) => t.name === TEMPLATE);
  report.check("the three changes make a template of their values",
    template?.entity === "player" && template.values.length === 3 && FIELDS.every((field) => template.values.find((v) => v.field === field)?.value === moved(before[field])),
    JSON.stringify(template?.values));
  const plan = await app.must("plan_template", { name: TEMPLATE, uid: mate.uid });
  report.check("the template's plan for a team-mate has what he holds now and what he would get",
    plan.rows.length === 3 && plan.rows.every((row) => row.error == null && row.old === mateBefore[row.field] && row.new === moved(before[row.field])),
    JSON.stringify(plan.rows));
  const differing = FIELDS.filter((field) => mateBefore[field] !== moved(before[field]));
  const applied = await app.must("apply_template", { name: TEMPLATE, uid: mate.uid });
  const mateNow = probe.get("player", mate.uid, FIELDS);
  report.check("the template writes its values to him, each as a change",
    applied.failed.length === 0 && applied.applied.length === differing.length && FIELDS.every((field) => mateNow[field] === moved(before[field])),
    `${applied.applied.length} written, ${applied.failed.length} refused`);
  const several = await app.must("undo_changes", { ids: applied.applied.map((change) => change.id) });
  const mateBack = probe.get("player", mate.uid, FIELDS);
  report.check("several changes are undone at once", several.undone === differing.length && several.failed.length === 0 && FIELDS.every((field) => mateBack[field] === mateBefore[field]),
    `${several.undone} undone`);
  const left = await app.must("delete_template", { name: TEMPLATE });
  report.check("the template is deleted", !left.some((t) => t.name === TEMPLATE));

  // The same through the window: one of his changes picked in the Changes tab, and Save as template. The view reads
  // the log again when it is opened, which the commands above changed.
  await app.openTab("Players");
  await app.openTab("Changes");
  const hisRow = `${rows}.find((tr) => tr.querySelector(".col-pick input") && tr.querySelector(".uid")?.textContent.includes(${JSON.stringify(String(player.uid))}))`;
  await app.waitFor(hisRow, "a row of his with a box to pick it", 15000);
  await app.click(`${hisRow}.querySelector(".col-pick input")`, "the box of his change");
  await app.waitFor(`document.querySelector(".changes .toolbar .template-button")`, "Save as template");
  await app.click(`document.querySelector(".changes .toolbar .template-button")`, "Save as template");
  await app.waitFor(`document.querySelector(".changes .template-form input")`, "the template's name box");
  await app.setInput(`document.querySelector(".changes .template-form input")`, WINDOW_TEMPLATE);
  await app.click(`document.querySelector(".changes .template-form button[type=submit]")`, "Save");
  const saidSaved = await app.waitFor(`document.querySelector(".changes .template-saved")?.textContent`, "the line that says it is saved");
  const listed = await app.must("templates", { entity: "player" });
  const fromWindow = listed.find((t) => t.name === WINDOW_TEMPLATE);
  report.check("Save as template in the Changes tab saves the picked change as a template",
    fromWindow?.entity === "player" && fromWindow.values.length === 1 && FIELDS.includes(fromWindow.values[0].field) && saidSaved.includes(WINDOW_TEMPLATE),
    JSON.stringify({ said: saidSaved, values: fromWindow?.values }));
  await app.click(`document.querySelector(".changes .toolbar .template-button + button")`, "Clear");
  const leftAfter = await app.must("delete_template", { name: WINDOW_TEMPLATE });
  report.check("the window's template is deleted", !leftAfter.some((t) => t.name === WINDOW_TEMPLATE));

  await staffTemplate({ app, report, probe });

  // Back to the mark: the third change goes, the two before it stay.
  const since = await app.must("undo_since_mark", { id: mark.id });
  const afterMark = probe.get("player", player.uid, FIELDS);
  report.check("undoing back to the mark takes back what was written since, and nothing before it",
    since.undone === 1 && afterMark[FIELDS[2]] === before[FIELDS[2]] && afterMark[FIELDS[0]] === moved(before[FIELDS[0]]),
    `${since.undone} undone`);

  // The undone change is written again, as a change of its own.
  const undone = await find(third.id);
  report.check("the log says the undone change can be written again, and one not undone cannot",
    undone.redoable === true && (await find(first.id)).redoable === false);
  const again = await app.must("redo_change", { id: third.id });
  const redone = probe.get("player", player.uid, [FIELDS[2]]);
  report.check("Redo writes its value again, as a new change", again.id !== third.id && again.new === third.new && redone[FIELDS[2]] === moved(before[FIELDS[2]]),
    `${again.old} → ${again.new}`);

  // Everything back, and the mark away.
  const rest = await app.must("undo_changes", { ids: [first.id, second.id, again.id] });
  const back = probe.get("player", player.uid, FIELDS);
  report.check("the three changes are undone at once, and the probe reads his old values",
    rest.undone === 3 && rest.failed.length === 0 && FIELDS.every((field) => back[field] === before[field]), JSON.stringify(back));
  const kept = await app.must("remove_mark", { id: mark.id });
  report.check("the mark is taken away", !kept.some((m) => m.name === MARK));
}

/**
 * A mass edit's changes make a template as picked ones do: Max attributes of a member of staff of a club no human
 * manages, kept as a template for staff, planned for a colleague, and listed in the colleague's profile. Then the mass
 * edit is undone and the template deleted.
 */
async function staffTemplate({ app, report, probe }) {
  const listed = (await app.must("search_staff", { query: "", limit: 80 })).rows.filter((m) => !m.isHuman && m.clubUid != null);
  const [member, colleague] = listed;
  if (!member || !colleague) {
    report.skip("a mass edit of a member of staff makes a template", "fewer than two members of staff at a club");
    return;
  }
  const keys = (await app.must("edit_fields", { entity: "staff" })).filter((f) => f.key.startsWith("attribute.")).map((f) => f.key);
  const before = probe.get("staff", member.uid, keys);
  const colleagueBefore = probe.get("staff", colleague.uid, keys);
  const maxed = await app.must("max_staff_attributes", { id: member.uid });
  const changes = (await app.must("change_log")).filter((c) => c.uid === member.uid && c.entity === "staff" && c.batch != null && c.undoneAt == null);
  const batch = changes[0]?.batch;
  try {
    if (changes.length === 0) {
      report.skip("a mass edit of a member of staff makes a template", `Max attributes wrote nothing for ${member.name} (${maxed.applied})`);
      return;
    }
    const mine = changes.filter((c) => c.batch === batch);
    const templates = await app.must("save_template", { name: STAFF_TEMPLATE, ids: mine.map((c) => c.id) });
    const template = templates.find((t) => t.name === STAFF_TEMPLATE);
    report.check("a mass edit of a member of staff makes a template for staff",
      template?.entity === "staff" && template.values.length === mine.length && template.values.every((v) => keys.includes(v.field)),
      `${template?.values.length} values of ${mine.length} changes`);
    const plan = await app.must("plan_template", { name: STAFF_TEMPLATE, uid: colleague.uid });
    report.check("its plan for a colleague has what he holds now",
      plan.rows.length === mine.length && plan.rows.every((row) => row.error == null && row.old === colleagueBefore[row.field]),
      JSON.stringify(plan.rows.slice(0, 3)));

    // In the window: the colleague's profile offers the template, and its dialog lists the values. Nothing is applied.
    await app.openTab("Staff");
    const search = `document.querySelector(".views > .workspace:not(.inactive) .search input")`;
    await app.setInput(search, String(colleague.uid));
    const row = `[...document.querySelectorAll(".views > .workspace:not(.inactive) tbody tr")].find((tr) => tr.textContent.includes(${JSON.stringify(colleague.name)}))`;
    await app.waitFor(row, "the colleague's row", 15000);
    await app.click(row, "the colleague's row");
    // The button is above the attributes, on the Attributes tab.
    await app.profileTab("Attributes");
    const toggle = `[...document.querySelectorAll(".recipe-toggle")].find((b) => b.getClientRects().length > 0)`;
    await app.waitFor(toggle, "the button of the ready-made actions in his profile", 15000);
    await app.click(toggle, "the button of the ready-made actions");
    const item = `[...document.querySelectorAll('[role="menu"] [role="menuitem"]')].find((b) => b.textContent === ${JSON.stringify(STAFF_TEMPLATE)})`;
    await app.waitFor(item, "the template in the menu");
    const heading = await app.js(`document.querySelector('[role="menu"] .squad-menu-section')?.textContent`);
    await app.click(item, "the template");
    await app.waitFor(`document.querySelector(".template-dialog .template-changes tbody tr")`, "the template's values", 15000);
    const dialog = await app.js(`({
      title: document.querySelector(".template-dialog h2").textContent,
      rows: document.querySelectorAll(".template-dialog .template-changes tbody tr").length,
      apply: !!document.querySelector(".template-dialog .mass-apply"),
    })`);
    report.check("his profile lists the template under Templates, and its dialog has the values",
      heading === "Templates" && dialog.title === STAFF_TEMPLATE && dialog.rows === mine.length && dialog.apply, JSON.stringify({ heading, ...dialog }));
    await app.shot("centre-template");
    await app.click(`document.querySelector(".template-dialog .mass-close")`, "Cancel");
    await app.waitFor(`!document.querySelector(".template-dialog")`, "the dialog to close");
    await app.setInput(search, "");
  } finally {
    await app.invoke("delete_template", { name: STAFF_TEMPLATE });
    if (batch != null) await app.must("undo_batch", { batch });
  }
  const after = probe.get("staff", member.uid, keys);
  const colleagueAfter = probe.get("staff", colleague.uid, keys);
  report.check("the mass edit is undone, and the colleague was not written to",
    keys.every((k) => after[k] === before[k] && colleagueAfter[k] === colleagueBefore[k]));
  report.check("the staff template is deleted", !(await app.must("templates", {})).some((t) => t.name === STAFF_TEMPLATE));
}
