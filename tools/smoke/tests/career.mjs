// Careers told apart by their save file (#350). The copy the tests run in knows the save's file and goes by its
// name; a name of the user's own and the mark of a test save show in the status line. A second copy, on a data folder
// that holds what an earlier version froze for these managers, starts with nothing frozen in this save, offers to
// continue that career here, and does when asked; Unfreeze all and All to normal then clear it. A third copy, told not
// to look for the save's file, waits for the user's word before it freezes anything again. Freezes players and speeds
// one up, in copies of their own, and lets go of all of it.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { App } from "../lib/app.mjs";
import { clubPlayers, topClubs } from "../lib/witness.mjs";

export const name = "career";
export const writes = true;

/** In the page: the notice about the career, and the buttons in it. */
const NOTICE = `document.querySelector(".career-notice")`;
const BUTTONS = `[...document.querySelectorAll(".career-notice button")]`;

const read = (file) => JSON.parse(readFileSync(file, "utf8"));

export async function run({ app, report }) {
  // The copy the tests run in: the save's file is known, and the career goes by its name.
  const career = await app.must("career");
  report.check("the app knows the save's file, and the career goes by its name",
    career?.fileKnown === true && typeof career.name === "string" && career.name.length > 0 && career.heldBack === false,
    JSON.stringify(career && { fileKnown: career.fileKnown, named: career.named, heldBack: career.heldBack, name: career.name?.length }));
  if (!career?.fileKnown) {
    report.skip("the rest of the careers' checks", "the game's memory does not tell the save's file here");
    return;
  }
  const known = read(join(app.folder, "data", "careers.json")).careers;
  const key = Object.keys(known).find((k) => k.includes("@"));
  const managers = key?.split("@")[0];
  report.check("careers.json keeps the career by its managers and its file", Boolean(key && managers), Object.keys(known).length + " career(s)");

  // A name of the user's own and the mark of a test save, in the dialog Settings opens: the status line follows.
  await app.click(`[...document.querySelectorAll(".masthead-side button")].pop()`, "Settings");
  const item = `[...document.querySelectorAll("[role=menu] button, [role=menu] [role=menuitem]")].find((b) => b.textContent.trim().startsWith("Career"))`;
  await app.waitFor(item, "Career in the settings menu");
  await app.click(item, "Career");
  const dialog = `document.querySelector(".modal-backdrop .modal")`;
  await app.waitFor(`${dialog}?.querySelector(".career-name")`, "the career's dialog");
  await app.setInput(`${dialog}.querySelector(".career-name")`, "  Smoke career  ");
  await app.click(`${dialog}.querySelector(".name-form button[type=submit]")`, "Save");
  await app.click(`${dialog}.querySelector(".freeze-toggle input[type=checkbox]")`, "Test save");
  const status = `document.querySelector(".colophon .status")`;
  await app.waitFor(`${status}?.textContent.includes("Smoke career") && ${status}.querySelector(".tag")`, "the career's name and tag in the status line", 15000).catch(() => {});
  const shown = await app.js(`${status}?.querySelector(".status-text")?.textContent ?? ""`);
  const tagged = await app.js(`${status}?.querySelector(".tag")?.textContent ?? ""`);
  report.check("the status line names the career and marks it as a test save", shown.startsWith("Smoke career") && tagged === "Test", `${shown.slice(0, 60)} [${tagged}]`);
  await app.shot("career-dialog");
  await app.click(`${dialog}.querySelector(".modal-foot button")`, "Close");
  await app.waitFor(`!${dialog}`, "the dialog closed");
  const named = await app.must("career");
  report.check("the career has the name and the mark of a test save", named.name === "Smoke career" && named.named && named.test,
    JSON.stringify({ name: named.name, named: named.named, test: named.test }));
  const back = await app.must("set_career", { name: "", test: false });
  report.check("an empty name gives the save file's name back", back.named === false && back.name === career.name && back.test === false,
    JSON.stringify({ named: back.named, test: back.test }));

  // Two players of a club no one manages: one to freeze, one to speed up.
  const [, club] = await topClubs(app, 2);
  const [frozenOne, spedOne] = await clubPlayers(app, club, 2);
  report.note(`witnesses: ${frozenOne.name} (${frozenOne.uid}) frozen, ${spedOne.name} (${spedOne.uid}) sped up`);

  // What an earlier version kept for these managers, before save files were told apart: under the managers alone.
  const earlier = { saves: { [managers]: { players: [frozenOne.uid], clubs: [], development: { [spedOne.uid]: 5 } } } };
  const data = join(app.folder, "career-data");
  mkdirSync(data, { recursive: true });
  writeFileSync(join(data, "frozen.json"), JSON.stringify(earlier));
  let second;
  try {
    second = await App.start({ exe: app.exe, port: app.port + 2, folder: join(app.folder, "career-second"), env: { FMLIBRE_DATA: data } });
    await second.connect();
    const fresh = await second.must("career");
    const offered = fresh.earlier.find((other) => other.key === managers);
    report.check("a save the app has not seen starts with nothing frozen or sped up",
      fresh.frozen === 0 && fresh.development === 0 && (await second.must("frozen_players")).length === 0,
      JSON.stringify({ frozen: fresh.frozen, development: fresh.development }));
    report.check("it offers the career kept for these managers before, with what it holds",
      offered?.frozen === 1 && offered.development === 1, JSON.stringify(fresh.earlier));

    // The notice under the masthead says so, and Continue makes that career this save's.
    await second.waitFor(NOTICE, "the notice about the career", 20000);
    const labels = await second.js(`${BUTTONS}.map((b) => b.textContent)`);
    report.check("the notice offers to continue it, or to start anew", labels.length >= 2 && /continue/i.test(labels[0]), labels.join(" | "));
    await second.shot("career-new-save");
    await second.click(`${BUTTONS}[0]`, "Continue");
    await second.waitFor(`!${NOTICE}`, "the notice gone", 30000);
    const frozen = await second.must("frozen_players");
    const speeds = await second.must("development_speeds", { uids: [spedOne.uid] });
    // An earlier version's speed ×5 comes back as the pace it about gave: +1.5 a month.
    report.check("continuing the career freezes and paces again what was in it",
      frozen.includes(frozenOne.uid) && speeds[spedOne.uid] === 150, `frozen ${frozen.join(",")}, speeds ${JSON.stringify(speeds)}`);
    const moved = read(join(data, "frozen.json")).saves;
    report.check("what was kept is this save's now, and no longer the managers' alone",
      moved[key]?.players?.includes(frozenOne.uid) && !(managers in moved), Object.keys(moved).join(", "));
    const after = await second.must("career");
    report.check("the career has its freeze and its speed, and nothing more to continue",
      after.frozen === 1 && after.development === 1 && after.earlier.length === 0, JSON.stringify({ frozen: after.frozen, development: after.development }));
    await second.shot("career-continued");

    // Everything off again, in one go each.
    const unfrozen = await second.must("unfreeze_all");
    const normal = await second.must("normal_development");
    report.check("Unfreeze all and All to normal clear the career",
      unfrozen.cleared === 1 && normal.cleared === 1 && (await second.must("frozen_players")).length === 0 &&
        Object.keys(await second.must("development_speeds", { uids: [spedOne.uid] })).length === 0,
      `${unfrozen.cleared} unfrozen, ${normal.cleared} back to the game's pace`);
    const left = existsSync(join(data, "frozen.json")) ? read(join(data, "frozen.json")).saves : {};
    report.check("and nothing stays remembered for it", !(key in left), Object.keys(left).join(", ") || "no saves");
  } finally {
    second?.close();
  }

  // Where the save's file is not known the app cannot tell the career from a copy of it: it waits for the user's word.
  const unknown = join(app.folder, "career-unknown");
  mkdirSync(unknown, { recursive: true });
  writeFileSync(join(unknown, "frozen.json"), JSON.stringify(earlier));
  let third;
  try {
    third = await App.start({
      exe: app.exe,
      port: app.port + 4,
      folder: join(app.folder, "career-third"),
      env: { FMLIBRE_DATA: unknown, FMLIBRE_NO_SAVE_FILE: "1" },
    });
    await third.connect();
    const waiting = await third.must("career");
    report.check("without the save's file, what was frozen and sped up waits for the user's word",
      waiting.fileKnown === false && waiting.heldBack === true && waiting.frozen === 1 && waiting.development === 1 &&
        (await third.must("frozen_players")).length === 0,
      JSON.stringify({ fileKnown: waiting.fileKnown, heldBack: waiting.heldBack, frozen: waiting.frozen }));
    await third.waitFor(NOTICE, "the notice that asks", 20000);
    await third.shot("career-held-back");
    await third.click(`${BUTTONS}[0]`, "Turn on");
    await third.waitFor(`!${NOTICE}`, "the notice gone", 30000);
    const on = await third.must("frozen_players");
    report.check("Turn on freezes it again", on.includes(frozenOne.uid), on.join(","));
    await third.must("unfreeze_all");
    await third.must("normal_development");
    report.check("and it is let go of again", (await third.must("frozen_players")).length === 0);
  } finally {
    third?.close();
  }
}
