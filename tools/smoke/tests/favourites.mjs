// Favourites and the profiles opened last: the star of a player's profile marks him, the ready-made Favourites filter
// of the player list shows him alone, and the command palette lists him under Favourites and the player opened after
// him under Recently opened, while its box is empty. Writes nothing to the game: only the app's own data folder (the
// career's lists in careers.json) changes, and the star is taken away again.
import { SHOWN, VIS, sleep } from "../lib/app.mjs";

export const name = "favourites";
export const writes = false;

const ROWS = `[...document.querySelectorAll("table.grid tbody tr")].filter(${SHOWN})`;
const PROFILE = `${VIS}(".profile:not(.popup)")`;
const STAR = `${PROFILE}?.querySelector(".favourite-star")`;
const BAR = `${VIS}(".filter-bar")`;
const SELECT = `${BAR}.querySelector(".saved-select")`;
const PALETTE = `document.querySelector(".palette")`;

/** In the page: the UID a row of the list shows. */
const rowUid = (row) => `Number(${row}.querySelector(".col-uid")?.textContent)`;

/** In the page: the UIDs the list's rows show, in their order. */
const ROW_UIDS = `${ROWS}.map((tr) => ${rowUid("tr")})`;

/** In the page: the row of the player `uid`. */
const rowOf = (uid) => `${ROWS}.find((tr) => ${rowUid("tr")} === ${Number(uid)})`;

/** In the page: the names of the lines of the palette's section headed `heading`, in their order. */
const namesIn = (heading) => `([...document.querySelectorAll(".palette-section")]
  .find((section) => section.querySelector(".palette-heading")?.textContent === ${JSON.stringify(heading)})
  ?.querySelectorAll(".palette-option .palette-name").values()
  .map((name) => name.firstChild?.textContent ?? "").toArray() ?? [])`;

export async function run({ app, report }) {
  // A profile may be open from an earlier test: the one shown must be his, with its star.
  const profileOf = (who) =>
    app.waitFor(
      `${PROFILE}?.getAttribute("aria-busy") === "false" && !!${STAR}
        && (${PROFILE}.querySelector("h2")?.textContent ?? "").includes(${JSON.stringify(who)})`,
      `the profile of ${who}`,
      30000,
    );
  const favouritePlayers = async () => (await app.must("kept_lists")).favourites.players;

  // 1. The first player's profile, and its star.
  await app.openTab("Players");
  // The list as it starts: no search left by an earlier test.
  if (await app.js(`(${VIS}(".toolbar .search input")?.value ?? "") !== ""`)) {
    await app.setInput(`${VIS}(".toolbar .search input")`, "");
  }
  await app.waitFor(`${ROWS}.length > 1`, "the players' rows");
  await sleep(600);
  const uid = await app.js(rowUid(`${ROWS}[0]`));
  const [player] = await app.must("players_by_uid", { uids: [uid] });
  const before = await favouritePlayers();
  const wasFavourite = before.includes(uid);
  let marked = wasFavourite;
  try {
    await app.click(`${ROWS}[0]`, `the row of ${player.name}`);
    await profileOf(player.name);
    if (wasFavourite) {
      // A favourite already, from an earlier run on this data folder: the star takes him out first.
      await app.click(STAR, "the star");
      await app.waitFor(`${STAR}?.getAttribute("aria-pressed") === "false"`, "the star to be off");
      marked = false;
    }
    await app.click(STAR, "the star");
    await app.waitFor(`${STAR}?.getAttribute("aria-pressed") === "true"`, "the star to be pressed");
    marked = true;
    const tip = await app.js(`${STAR}.getAttribute("data-tip")`);
    report.check("the star of a player's profile says it is pressed, and what another click does",
      tip === "Remove from favourites", tip);
    const favourites = await favouritePlayers();
    report.check("kept_lists has him among the favourite players", favourites.includes(uid), favourites.join(", "));
    await app.shot("favourites-star");

    // 2. The ready-made Favourites filter of the saved-filter select.
    const option = `${SELECT}?.querySelector('option[value="ready:favourites"]')`;
    await app.waitFor(option, "Favourites in the select of the saved filters");
    await app.setInput(SELECT, "ready:favourites");
    const shownUids = `${ROW_UIDS}.sort((a, b) => a - b)`;
    const expected = [...favourites].sort((a, b) => a - b);
    await app.waitFor(`JSON.stringify(${shownUids}) === ${JSON.stringify(JSON.stringify(expected))}`,
      "the favourites' rows", 20000);
    const shown = await app.js(shownUids);
    const counted = await app.js(`${BAR}.querySelector(".filter-count")?.textContent`);
    report.check("Favourites shows exactly one row, his, as one filter",
      shown.length === 1 && shown[0] === uid && counted === "1", `${shown.join(", ")}; ${counted} filters`);
    await app.shot("favourites-filter");
    await app.click(`${BAR}.querySelector(".filter-clear")`, "Clear");
    await app.waitFor(`!${BAR}.querySelector(".filter-count")`, "no filter");

    // 3. Another player's profile, then the palette with nothing typed.
    await app.waitFor(`${ROWS}.length > 1`, "the players' rows again");
    const other = await app.js(`${ROW_UIDS}.find((id) => id !== ${uid})`);
    const [otherPlayer] = await app.must("players_by_uid", { uids: [other] });
    await app.click(rowOf(other), `the row of ${otherPlayer.name}`);
    await profileOf(otherPlayer.name);
    await app.waitFor(
      `window.__TAURI_INTERNALS__.invoke("kept_lists").then((kept) => kept.recent.players[0] === ${other})`,
      `${otherPlayer.name} noted as opened last`,
    );
    await sleep(300);
    await app.chord("k");
    await app.waitFor(`!!${PALETTE}`, "the palette");
    await app.waitFor(`${namesIn("Recently opened")}.length > 0 && ${namesIn("Favourites")}.length > 0`,
      "Recently opened and Favourites in the palette", 20000);
    const recent = await app.js(namesIn("Recently opened"));
    const marks = await app.js(namesIn("Favourites"));
    report.check("the palette lists the player opened last first under Recently opened",
      recent[0] === otherPlayer.name && recent.length <= 5, recent.join(", "));
    report.check("and the first one under Favourites",
      marks.includes(player.name) && marks.length <= 8, marks.join(", "));
    await app.shot("favourites-palette");
    await app.press("Escape");
    await app.waitFor(`!${PALETTE}`, "the palette to close");

    // 4. The star taken away again.
    await app.click(rowOf(uid), `the row of ${player.name}`);
    await profileOf(player.name);
    await app.click(STAR, "the star");
    await app.waitFor(`${STAR}?.getAttribute("aria-pressed") === "false"`, "the star to be off");
    marked = false;
    const after = await favouritePlayers();
    report.check("taken away, kept_lists no longer has him", !after.includes(uid), after.join(", "));
  } finally {
    // As the test found it: his star as it was, and no filter in the bar.
    if (marked !== wasFavourite) {
      await app.invoke("set_favourite", { kind: "player", uid, on: wasFavourite });
    }
    if (await app.js(`!!${BAR}?.querySelector(".filter-clear")`)) {
      await app.click(`${BAR}.querySelector(".filter-clear")`, "Clear");
    }
    await app.press("Escape").catch(() => {});
  }
  report.check("the filter bar is clear", await app.js(`!${BAR}.querySelector(".filter-count")`));
}
