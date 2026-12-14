// The change centre: a note on a change, a mark in the history and undoing back to it, writing an undone change
// again, undoing several changes at once, and a template made of changes and written to another player. Three
// attributes of one player of a club no one manages are changed, a team-mate gets them from the template, and
// everything is undone again: the probe reads the old values at the end.
import { clubPlayers, topClubs } from "../lib/witness.mjs";

export const name = "centre";
export const writes = true;

const FIELDS = ["attribute.finishing", "attribute.crossing", "attribute.dribbling"];
const TEMPLATE = "Smoke template";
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
