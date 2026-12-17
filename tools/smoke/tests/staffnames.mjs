// Renaming a member of staff (#291), as `names` renames a player: names that are not names refused, and nothing
// written; a new first name, a common name given or taken away and a new full name, each read back by the probe
// (`rename --staff`), logged as the member of staff's under the name his row shows, found by the staff list's search and
// undone. Then a new last name through the Rename dialog of his profile; a second copy of the app on the same data
// folder, as after a restart, listing it as an earlier change the game holds, without Undo; and the Undo of the Changes
// tab, after which his profile shows his old name. Then the human manager: his profile offers Rename alone, and a new
// first name for him is written and undone.
import { join } from "node:path";

import { App, SHOWN, VIS, sleep } from "../lib/app.mjs";
import { humanClubs } from "../lib/witness.mjs";

export const name = "staffnames";
export const writes = true;

/** Coaching jobs (see staff.mjs). */
const COACHING = [2, 20, 22, 26, 34, 60, 64];

/** One of the names `fmlibre-probe rename` prints: `None`, or `Some("text")` with Rust's escapes. */
function parseName(line, kind) {
  const match = line.match(new RegExp(`\\b${kind} (None|Some\\("((?:[^"\\\\]|\\\\.)*)"\\))`));
  if (!match) return undefined;
  return match[1] === "None" ? null : JSON.parse(`"${match[2]}"`);
}

/** The member of staff's names as the probe reads them, apart from the app. */
function probedNames(probe, uid) {
  const line = probe.run(["rename", uid, "--staff"]).split(/\r?\n/).find((l) => l.startsWith("names:")) ?? "";
  return { first: parseName(line, "first"), last: parseName(line, "last"), common: parseName(line, "common"), full: parseName(line, "full") };
}

const same = (a, b) => a.first === b.first && a.last === b.last && a.common === b.common && a.full === b.full;
const shown = (names) => `${names.first} / ${names.last} / ${names.common} / ${names.full}`;

/** The row of the member of staff `uid` in the staff list. */
async function rowOf(app, uid) {
  return (await app.must("search_staff", { query: String(uid), limit: 5 })).rows.find((row) => row.uid === uid);
}

/** Whether the staff list's search for `query` finds the member of staff `uid`. */
async function found(app, query, uid) {
  return (await app.must("search_staff", { query, limit: 50 })).rows.some((row) => row.uid === uid);
}

/** Gives the member of staff `member` the name `to` of kind `kind` through the command, checks it, and undoes it. */
async function renameAndUndo(app, report, probe, member, kind, to, before) {
  const { uid } = member;
  const what = `${kind} name ${to === null ? "taken away" : JSON.stringify(to)}`;
  const room = (await app.must("staff_names", { uid })).room;
  const renamed = await app.must("rename_staff", { uid, kind, name: to });
  const now = probedNames(probe, uid);
  report.check(
    `${what}: written, as the probe reads it`,
    now[kind] === to && renamed.personName?.from === before[kind] && renamed.personName?.to === to && renamed.field === `name.${kind}`,
    shown(now),
  );
  const row = await rowOf(app, uid);
  report.check(`${what}: logged as the member of staff's, under the name his row shows`, renamed.entity === "staff" && renamed.uid === uid && renamed.name === row?.name,
    `${renamed.entity} ${renamed.uid} "${renamed.name}", row "${row?.name}"`);
  const table = ["first", "last", "common"].indexOf(kind);
  const after = (await app.must("staff_names", { uid })).room;
  const used = table >= 0 && to !== null ? 1 : 0;
  report.check(`${what}: the room of its table`, table < 0 || after[table] === room[table] - used, `${room} → ${after}`);
  // The list finds him by the name he is shown by (his common name, or his first and last names) and his full name.
  if (to !== null && (kind === "common" || kind === "full" || before.common === null)) {
    report.check(`${what}: the staff list's search finds him by it`, await found(app, to, uid));
  }
  await app.must("undo_change", { id: renamed.id });
  const back = probedNames(probe, uid);
  report.check(`${what}: the undo gives him his old name`, same(back, before), shown(back));
  const rowBack = await rowOf(app, uid);
  report.check(`${what}: his row shows his old name again`, rowBack?.name === member.name, `"${rowBack?.name}"`);
}

/** Opens the profile of the member of staff `member` from the Staff tab. */
async function openProfile(app, member) {
  await app.openTab("Staff");
  await app.setInput(`${VIS}(".search input")`, String(member.uid));
  const rows = `[...document.querySelectorAll("table.grid tbody tr")].filter(${SHOWN})`;
  await app.waitFor(`${rows}.length === 1 && ${rows}[0].textContent.includes(${JSON.stringify(member.name)})`, `the row of ${member.name}`);
  await app.click(`${rows}[0]`, `the row of ${member.name}`);
  const profile = `${VIS}(".profile:not(.popup)")`;
  await app.waitFor(`${profile} && ${profile}.getAttribute("aria-busy") === "false"`, `the profile of ${member.name}`, 30000);
  await sleep(500);
  return profile;
}

/** What the menu after Edit in the head of the profile `profile` offers. */
function actionsOf(app, profile) {
  return app.profileMenuItems(profile);
}

export async function run({ app, report, probe }) {
  const human = await humanClubs(app);
  const best = (await app.must("search_staff", { query: "", limit: 300 })).rows;
  const coach = best.find((m) => !m.isHuman && m.clubUid != null && !human.includes(m.clubUid) && COACHING.includes(m.job));
  if (!coach) {
    report.skip("renames a member of staff", "no coach at a club no human manages among the best staff");
    return;
  }
  const uid = coach.uid;
  const names = await app.must("staff_names", { uid });
  report.note(`witness: ${coach.name} (${uid}) of ${coach.club}, job ${coach.job}: ${shown(names)}, room ${JSON.stringify(names.room)}`);
  if (!names.room) {
    report.skip("renames a member of staff", "the editor cannot change names in this game");
    return;
  }
  const before = probedNames(probe, uid);
  report.check("the probe reads the names the app reads", same(before, names), shown(before));

  // Names that are not names are refused, and nothing is written.
  const refused = [
    ["an empty first name", "first", ""],
    ["no last name", "last", null],
    ["a first name with a space at its start", "first", ` ${names.first}`],
    ["a name over the most bytes", "full", "X".repeat(names.longest + 1)],
  ];
  for (const [what, kind, to] of refused) {
    const tried = await app.invoke("rename_staff", { uid, kind, name: to });
    report.check(`refuses ${what}`, !tried.ok && tried.error.code === "names.bad", tried.ok ? "written" : tried.error.code);
  }
  const unchanged = await app.invoke("rename_staff", { uid, kind: "last", name: names.last });
  report.check("refuses the name he has", !unchanged.ok && unchanged.error.code === "names.same", unchanged.ok ? "written" : unchanged.error.code);
  report.check("and writes nothing", same(probedNames(probe, uid), before));
  report.check("nor takes room", JSON.stringify((await app.must("staff_names", { uid })).room) === JSON.stringify(names.room));
  const nobody = await app.invoke("rename_staff", { uid: 4294967290, kind: "first", name: "X" });
  report.check("refuses a member of staff who does not exist", !nobody.ok && nobody.error.code === "app.notFound", nobody.ok ? "written" : nobody.error.code);

  await renameAndUndo(app, report, probe, coach, "first", "FMLStaffFirst", before);
  if (names.common === null) {
    await renameAndUndo(app, report, probe, coach, "common", "FML Staff Common", before);
  } else {
    await renameAndUndo(app, report, probe, coach, "common", null, before);
    await renameAndUndo(app, report, probe, coach, "common", `${names.common} FML`, before);
  }
  await renameAndUndo(app, report, probe, coach, "full", "FMLibre Staff Full Name", before);
  if (names.full !== null) await renameAndUndo(app, report, probe, coach, "full", null, before);

  // The same through his profile: Rename beside Transfer and Release, a new last name, the new name in the header.
  const profile = await openProfile(app, coach);
  const buttons = await actionsOf(app, profile);
  report.check("his profile's menu offers Rename with Transfer and Release", ["Transfer", "Release", "Rename"].every((b) => buttons.includes(b)), buttons.join(", "));
  await app.profileMenu(profile, "rename", "Rename");
  const dialog = `document.querySelector('[role="dialog"].names-dialog')`;
  const lastInput = `${dialog}?.querySelector('input[name="last"]')`;
  await app.waitFor(`${lastInput} && !${lastInput}.disabled`, "the last name's input", 20000);
  const inputs = await app.js(`Object.fromEntries([...${dialog}.querySelectorAll("input[name]")].map((i) => [i.name, i.value]))`);
  report.check("the dialog shows his names as the game has them",
    inputs.first === names.first && inputs.last === names.last && inputs.common === (names.common ?? "") && inputs.full === (names.full ?? ""), JSON.stringify(inputs));
  const heading = await app.js(`${dialog}.querySelector(".move-player")?.textContent ?? ""`);
  report.check("the dialog names him", heading === coach.name, heading);
  await app.setInput(lastInput, "FMLStaffLast");
  await sleep(200);
  await app.shot("staffnames-dialog");
  await app.click(`[...${dialog}.querySelectorAll(".modal-foot button")].find((b) => b.classList.contains("primary"))`, "Rename");
  await app.waitFor(`!${dialog}`, "the dialog to close", 20000);
  const renamed = names.common ?? `${names.first} FMLStaffLast`;
  await app.waitFor(`${profile}.querySelector("h2")?.textContent.includes(${JSON.stringify(renamed)})`, "the new name in the header", 20000);
  report.check("Rename in the dialog gives him the last name", probedNames(probe, uid).last === "FMLStaffLast", shown(probedNames(probe, uid)));
  await app.shot("staffnames-renamed");
  const logged = (await app.must("change_log")).find((c) => c.uid === uid && c.field === "name.last" && c.undoneAt == null);
  report.check("the change log has it as the member of staff's", logged?.entity === "staff" && logged?.personName?.to === "FMLStaffLast",
    JSON.stringify(logged && { entity: logged.entity, name: logged.name, personName: logged.personName }));

  // A second copy on the same data folder, as after a restart: the rename comes back as an earlier change that the game
  // holds (as `in_game` reads a member of staff's name), without Undo, as a player's does.
  let second;
  try {
    second = await App.start({ exe: app.exe, port: app.port + 2, folder: join(app.folder, "staffnames-second"), env: { FMLIBRE_DATA: join(app.folder, "data") } });
    await second.connect();
    const listed = (await second.must("change_log")).find((c) => c.uid === uid && c.field === "name.last" && c.undoneAt == null);
    report.check("a second copy lists the rename as an earlier change the game holds, without Undo",
      listed?.entity === "staff" && listed.earlier === true && listed.inGame === true && listed.undoable === false,
      JSON.stringify(listed && { entity: listed.entity, earlier: listed.earlier, inGame: listed.inGame, undoable: listed.undoable }));
    const tried = listed ? await second.invoke("undo_change", { id: listed.id }) : null;
    report.check("and refuses to undo it", tried?.ok === false && tried.error?.code === "app.historyOnly", JSON.stringify(tried?.error));
    await second.openTab("Changes");
    const earlier = `[...document.querySelectorAll(".changes-grid tbody tr")].filter(${SHOWN}).find((tr) => tr.textContent.includes("FMLStaffLast") && tr.querySelector(".tag.earlier"))`;
    await second.waitFor(earlier, "the earlier rename's row");
    report.check("its row is marked in the game", await second.js(`!!${earlier}.querySelector(".in-game:not(.missing)")`));
    await second.shot("staffnames-earlier");
    report.check("no errors in the second copy's console", second.consoleProblems.length === 0, second.consoleProblems.slice(0, 3).join(" || "));
  } finally {
    second?.close();
  }

  // Undone with the Undo of the Changes tab: the probe reads his old name, and his profile shows it again.
  await app.openTab("Changes");
  const rows = `[...document.querySelectorAll(".changes-grid tbody tr")].filter(${SHOWN})`;
  const row = `${rows}.find((tr) => tr.textContent.includes("FMLStaffLast") && !tr.classList.contains("undone"))`;
  await app.waitFor(`${row}?.querySelector(".col-status button")`, "the rename's row with Undo");
  const rowText = await app.js(`${row}.textContent`);
  report.check("the Changes tab lists it under his name, with the names before and after", rowText.includes(renamed) && rowText.includes(names.last), rowText);
  await app.shot("staffnames-changes");
  await app.click(`${row}.querySelector(".col-status button")`, "Undo");
  await app.waitFor(`${rows}.some((tr) => tr.textContent.includes("FMLStaffLast") && tr.classList.contains("undone"))`, "the change undone");
  report.check("undone from the Changes tab", same(probedNames(probe, uid), before), shown(probedNames(probe, uid)));
  await app.openTab("Staff");
  const restored = await app.waitFor(`${profile}?.querySelector("h2")?.textContent.includes(${JSON.stringify(coach.name)})`, "his old name in the header", 20000).then(
    () => true,
    () => false,
  );
  report.check("his profile shows his old name again", restored);
  await app.press("Escape");

  // The human manager: Rename alone in his profile, and a first name written for him and undone.
  const you = best.find((m) => m.isHuman);
  if (!you) {
    report.skip("renames the human manager", "no human manager among the staff");
    return;
  }
  const yours = probedNames(probe, you.uid);
  report.check("the human manager's names read as the probe reads them", same(await app.must("staff_names", { uid: you.uid }), yours), shown(yours));
  const yourProfile = await openProfile(app, you);
  const yourButtons = await actionsOf(app, yourProfile);
  report.check("the human manager's profile offers Rename, and neither Transfer nor Release", yourButtons.length === 1 && yourButtons[0] === "Rename",
    yourButtons.join(", ") || "no buttons");
  await app.shot("staffnames-human");
  await app.press("Escape");
  await renameAndUndo(app, report, probe, you, "first", "FMLYouFirst", yours);
}
