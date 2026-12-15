// How long things take: reading the game, a search, a filter, a profile, a tab, a club's squad and the Scouting tab,
// each as its command answers and as the window shows it, and how long the window's own thread was held meanwhile.
// Writes nothing to the game. Every number goes to timings.json in the run's folder; those with a limit are checks.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { sleep } from "../lib/app.mjs";
import { humanClubs, topClubs } from "../lib/witness.mjs";

export const name = "timing";
export const writes = false;

/** How many times each thing is timed: the middle one counts, so that one slow turn does not. */
const TIMES = 5;

/**
 * The most the middle of a thing's times may be, in milliseconds, for the things that have a limit: the rest is only
 * measured. From a key until the list shows the players found; from a filter's choice until it shows those; from a
 * click on a row until the profile has read the player; from a click on a tab until its view is on show; and the
 * longest the window's own thread may be held while a command is out. Measured on a save of 69,307 players: about 80,
 * 110, 75, 27 and 40.
 */
export const LIMITS = { search: 100, filter: 200, profile: 150, tab: 50, held: 100 };

/**
 * In the page: the stopwatch. `command` times one call of the app; `until` runs an action and waits for the page to
 * show what `done` looks for, which a change of the page tells at once (a timer only looks again where nothing
 * changed); `ping` asks the window whether it has the focus, over and over: the window's own thread answers that, so
 * its slowest answer is how long that thread was held.
 */
const STOPWATCH = `(() => {
  if (window.smokeTiming) return true;
  const invoke = (command, args) => window.__TAURI_INTERNALS__.invoke(command, args);
  window.smokeTiming = {
    async command(command, args) {
      const start = performance.now();
      let error = null;
      try {
        await invoke(command, args);
      } catch (e) {
        error = typeof e === "string" ? e : JSON.stringify(e);
      }
      return { ms: performance.now() - start, error };
    },
    async until(action, done, timeout = 30000) {
      const start = performance.now();
      action();
      if (!done()) {
        await new Promise((resolve, reject) => {
          const stop = () => {
            observer.disconnect();
            clearInterval(timer);
          };
          const look = () => {
            if (done()) {
              stop();
              resolve();
            } else if (performance.now() - start > timeout) {
              stop();
              reject(new Error("timed out"));
            }
          };
          const observer = new MutationObserver(look);
          const timer = setInterval(look, 16);
          observer.observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true });
        });
      }
      // The page lays out what it shows before the time is taken.
      void document.body.offsetHeight;
      return performance.now() - start;
    },
    pings: [],
    pinging: false,
    async ping() {
      this.pings = [];
      this.pinging = true;
      while (this.pinging) {
        const start = performance.now();
        try {
          await invoke("plugin:window|is_focused", { label: "main" });
        } catch (e) {
          this.pingError = String(e);
        }
        this.pings.push(performance.now() - start);
        await new Promise((resolve) => setTimeout(resolve, 5));
      }
    },
    stop() {
      this.pinging = false;
      const worst = this.pings.reduce((most, ms) => Math.max(most, ms), 0);
      return { worst, count: this.pings.length, error: this.pingError ?? null };
    },
  };
  return true;
})()`;

/**
 * In the page: the list on show, and what is looked for in it. Plain selectors: asking an element where it is on
 * screen makes the page lay itself out, and the stopwatch asks whenever the page changes.
 */
const ON_SHOW = ".views > .workspace:not(.inactive)";
const one = (selector) => `document.querySelector(${JSON.stringify(`${ON_SHOW} ${selector}`)})`;
const every = (selector) => `[...document.querySelectorAll(${JSON.stringify(`${ON_SHOW} ${selector}`)})]`;

const middle = (times) => [...times].sort((a, b) => a - b)[Math.floor(times.length / 2)];
const worst = (times) => Math.max(...times);
const round = (ms) => Math.round(ms * 10) / 10;

export async function run({ app, report, connection: c }) {
  await app.js(STOPWATCH);
  const timings = { game: { players: c.players, staff: c.staff, clubs: c.clubs }, connect: { loadMs: c.loadMs } };
  const measured = [];

  /** Records one thing's times, and checks its limit when it has one. */
  const record = (kind, what, times, extra = {}) => {
    const entry = { kind, what, middle: round(middle(times)), worst: round(worst(times)), times: times.map(round), ...extra };
    measured.push(entry);
    const limit = extra.limit == null ? null : LIMITS[extra.limit];
    const held = extra.held == null ? "" : `, window held ${round(extra.held)} ms at most`;
    const line = `${entry.middle} ms (worst ${entry.worst} of ${times.length})${held}`;
    if (limit == null) {
      report.note(`${kind} ${what}: ${line}`);
    } else {
      report.check(`${kind} ${what} within ${limit} ms`, entry.middle <= limit, line);
    }
    return entry;
  };

  /** Times a command `times` times, with the window's thread watched meanwhile. */
  const command = async (what, name, args = {}, times = TIMES) => {
    const taken = [];
    let error = null;
    app.js(`window.smokeTiming.ping()`).catch(() => {});
    await sleep(60);
    for (let i = 0; i < times; i++) {
      const once = await app.js(`window.smokeTiming.command(${JSON.stringify(name)}, ${JSON.stringify(args)})`);
      taken.push(once.ms);
      error ??= once.error;
    }
    const held = await app.js(`window.smokeTiming.stop()`);
    await sleep(30);
    return record("command", what, taken, { held: held.worst, pings: held.count, ...(error ? { error } : {}) });
  };

  /**
   * Times what the window shows: `action` and `done` are expressions in the page, `reset` puts the page back between
   * two turns. The first turn is told apart: it may read what the later ones find read. The window's thread is not
   * watched meanwhile: asking it over and over keeps the page busy, and the page is what is timed here.
   */
  const shows = async (what, action, done, { reset, times = TIMES, timeout = 30000, limit } = {}) => {
    const taken = [];
    for (let i = 0; i < times; i++) {
      taken.push(await app.js(`window.smokeTiming.until(() => { ${action}; }, () => !!(${done}), ${timeout})`));
      if (reset) await reset(i);
    }
    return record("ui", what, taken, { first: round(taken[0]), limit });
  };

  // Connecting, as the window saw its own call: the harness pressed Connect before the tests began.
  const connected = await app.js(`window.fmlibreTimings?.().connect ?? null`);
  if (connected) {
    timings.connect = { ms: round(connected.last), loadMs: c.loadMs };
    report.note(`connecting took ${round(connected.last)} ms: ${c.players} players, ${c.staff} staff, ${c.clubs} clubs`);
  } else {
    report.skip("how long connecting took", "the app was connected already when the window loaded");
  }

  // Reading the game again, as Reload does, and My club right after it, which asks for the squads and the match day
  // anew: what the app does when it connects, with the window's thread watched.
  const tabs = await app.js(`[...document.querySelectorAll("nav.tabs button")].map((b) => b.firstChild.textContent)`);
  const tab = (label) => `[...document.querySelectorAll("nav.tabs button")].find((b) => b.firstChild.textContent === ${JSON.stringify(label)})`;
  const onShow = (label) => `${tab(label)}.classList.contains("active")`;
  const settled = (what) =>
    app.waitFor(`(window.__TAURI_INTERNALS__.callbacks?.size ?? 0) === 0`, `${what}'s calls`, 60000).catch(() => {});
  const own = await humanClubs(app);
  await app.openTab("Players");
  app.js(`window.smokeTiming.ping()`).catch(() => {});
  await sleep(60);
  const reload = await app.js(`window.smokeTiming.command("reload", {})`);
  let home = null;
  if (own.length > 0) {
    home = await app.js(`window.smokeTiming.until(() => ${tab("My club")}.click(),
      () => document.querySelectorAll(".home .squad-grid tbody tr").length > 0, 60000)`);
    await settled("My club");
  }
  const after = await app.js(`window.smokeTiming.stop()`);
  record("command", "reading the game again", [reload.ms], { held: after.worst, pings: after.count });
  if (home !== null) {
    record("ui", "My club after reading the game again", [home], { held: after.worst, pings: after.count });
  }
  await app.openTab("Players");
  // Once more, unwatched: what follows meets the game as a new connection does, with nothing read yet but the lists.
  await app.must("reload");

  // The commands the lists and the profiles ask.
  const best = (await app.must("search_players", { query: "", limit: 200 })).rows;
  const someone = best[10];
  const word = someone.name.split(" ").pop().slice(0, 4);
  await command("players, as the list starts", "search_players", { query: "", limit: 200 });
  await command(`players named "${word}"`, "search_players", { query: word, limit: 200 });
  await command("players by UID", "search_players", { query: String(someone.uid), limit: 200 });
  const young = { position: "st", maxAge: 23, minPotentialAbility: 140 };
  await command("players filtered by position, age and potential", "search_players", { query: "", limit: 200, filter: young });
  await command("players filtered by nation and attributes", "search_players", {
    query: "",
    limit: 200,
    filter: { nation: someone.nation ?? "a", attributes: [{ key: "pace", min: 15 }, { key: "finishing", min: 14 }] },
  });
  await command("players sorted by name", "search_players", { query: "", limit: 200, order: { by: "name", ascending: true } });
  // A filter that reads something of every player first: the first call reads it, the later ones find it read.
  await command("players filtered by homegrown nation, first", "search_players",
    { query: "", limit: 200, filter: { homegrownNation: someone.nation ?? "a" } }, 1);
  await command("players filtered by homegrown nation", "search_players",
    { query: "", limit: 200, filter: { homegrownNation: someone.nation ?? "a" } });
  await command("players filtered by injured, first", "search_players", { query: "", limit: 200, filter: { injured: true } }, 1);
  await command("players filtered by injured", "search_players", { query: "", limit: 200, filter: { injured: true } });
  await command("staff, as the list starts", "search_staff", { query: "", limit: 200 });
  await command("clubs, as the list starts", "search_clubs", { query: "", limit: 200 });
  await command("a player's profile", "player_details", { uid: someone.uid });
  await command("a player's fields and values", "read_values", { entity: "player", uid: someone.uid });
  const staff = (await app.must("search_staff", { query: "", limit: 20 })).rows;
  await command("a member of staff's profile", "staff_details", { uid: staff[0].uid });
  const [club] = await topClubs(app, 1);
  await command("a club's profile", "club_details", { uid: club.uid });
  await command("a club's squads", "club_squads", { uid: club.uid });
  // The first question about a match day reads the game's matches, which takes a while. Another question asked
  // meanwhile, here the one the Clubs tab asks for its filters: how long it waits, and the window's thread with it.
  app.js(`window.smokeTiming.ping()`).catch(() => {});
  await sleep(60);
  const meanwhile = await app.js(`(async () => {
    const day = window.smokeTiming.command("match_day", ${JSON.stringify({ club: club.uid, team: 0 })});
    await new Promise((resolve) => setTimeout(resolve, 200));
    const leagues = await window.smokeTiming.command("club_leagues", {});
    return { day: (await day).ms, leagues: leagues.ms };
  })()`);
  const waited = await app.js(`window.smokeTiming.stop()`);
  record("command", "a team's match day, first", [meanwhile.day]);
  record("command", "the clubs' leagues, asked while the matches are read", [meanwhile.leagues], { held: waited.worst, pings: waited.count });
  await command("a team's match day", "match_day", { club: club.uid, team: 0 });
  await command("the competitions' squad rules, first", "competition_rules", { again: false }, 1);
  await command("the competitions' squad rules", "competition_rules", { again: false });
  await command("a league's prize money, first", "league_prizes", { club: club.uid, again: false }, 1);
  await command("a league's prize money", "league_prizes", { club: club.uid, again: false });
  await command("the change log", "change_log");
  if (own.length > 0) {
    await command("scouting: the overview", "scouting_overview");
    await command("scouting: opportunities", "scouting_opportunities", { request: { kind: "bosman", limit: 50 } });
    await command("scouting: players like one", "scouting_similar", { request: { uid: someone.uid, limit: 30 } });
  } else {
    report.skip("the Scouting commands' times", "the user manages no club in this save");
  }

  // What the window shows. A tab: until it is the one picked and its view is the one on show.
  await app.openTab("Players");
  const around = [];
  for (let turn = 0; turn < 2; turn++) {
    for (const label of [...tabs.filter((t) => t !== "Players"), "Players"]) {
      const ms = await app.js(`window.smokeTiming.until(() => ${tab(label)}.click(), () => ${onShow(label)})`);
      around.push({ label, turn, ms });
      // What the tab reads when it is shown is not the switch: let it come before the next one.
      await settled(`the ${label} tab`);
      await sleep(80);
    }
  }
  for (const label of tabs) {
    const times = around.filter((switched) => switched.label === label).map((switched) => switched.ms);
    record("ui", `switching to ${label}`, times);
  }
  record("ui", "switching tabs", around.map((switched) => switched.ms), { limit: "tab" });

  // A search: from the key until the list shows the rows the command gives for it.
  await app.openTab("Players");
  const box = one(".toolbar .search input");
  const rows = every("table.grid tbody tr");
  const shownUids = `${rows}.map((tr) => tr.querySelector(".col-uid")?.textContent).filter(Boolean)`;
  // Whether the list shows the first rows of an answer, `uids` in order: it draws as many as fit in its box, from the
  // top, so a search is over once the first rows of its answer are drawn.
  const showsFirst = (uids) =>
    `((shown) => shown.length > 0 && shown.join(",") === ${JSON.stringify(uids)}.slice(0, shown.length).join(","))(${shownUids})`;
  const type = (text) => `(() => {
    const el = ${box};
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "value").set.call(el, ${JSON.stringify(text)});
    el.dispatchEvent(new Event("input", { bubbles: true }));
  })()`;
  // The list as the tests before this one left it: without their search and filters, in the order its header says.
  await app.js(type(""));
  const bar = one(".filter-bar");
  if (await app.js(`!!${bar}.querySelector(".filter-clear")`)) {
    await app.click(`${bar}.querySelector(".filter-clear")`, "Clear");
  }
  const sorted = await app.js(`(() => {
    const th = ${one("table.grid thead th[aria-sort]")};
    const column = [...(th?.classList ?? [])].find((name) => name.startsWith("col-"));
    return th ? { column, ascending: th.getAttribute("aria-sort") === "ascending" } : null;
  })()`);
  const SORTS = { "col-name": "name", "col-age": "age", "col-nation": "nation", "col-club": "club",
    "col-contract": "contractExpires", "col-ca": "currentAbility", "col-pa": "potentialAbility", "col-value": "value" };
  const order = sorted && SORTS[sorted.column] ? { by: SORTS[sorted.column], ascending: sorted.ascending } : undefined;
  const uidsOf = async (args) =>
    (await app.must("search_players", { query: "", limit: 200, order, ...args })).rows.map((p) => String(p.uid));
  const all = await uidsOf({});
  const found = await uidsOf({ query: word });
  await app.waitFor(showsFirst(all), "the list as it starts");
  await shows(`searching the players for "${word}"`, type(word), showsFirst(found), {
    limit: "search",
    reset: async () => {
      await app.js(type(""));
      await app.waitFor(showsFirst(all), "the list as it starts");
    },
  });

  // A filter: from the choice until the list shows the rows the command gives for it.
  if (await app.js(`${bar}.querySelector(".filter-toggle").getAttribute("aria-expanded") !== "true"`)) {
    await app.click(`${bar}.querySelector(".filter-toggle")`, "Filters");
  }
  const position = `[...${bar}.querySelectorAll(".filter-field select")][0]`;
  await app.waitFor(position, "the position select");
  const pick = (value) => `(() => {
    const el = ${position};
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "value").set.call(el, ${JSON.stringify(value)});
    el.dispatchEvent(new Event("change", { bubbles: true }));
  })()`;
  const strikers = await uidsOf({ filter: { position: "st" } });
  await shows("filtering the players by position", pick("st"), showsFirst(strikers), {
    limit: "filter",
    reset: async () => {
      await app.js(pick(""));
      await app.waitFor(showsFirst(all), "the list as it starts");
    },
  });
  await app.click(`${bar}.querySelector(".filter-toggle")`, "Filters");

  // A profile: from the click on a row until the profile has read the player.
  const profile = one(".profile:not(.popup)");
  await shows("opening a player's profile", `${rows}[0].click()`, `${profile} && ${profile}.getAttribute("aria-busy") === "false"`, {
    limit: "profile",
    reset: async () => {
      await app.press("Escape");
      await app.waitFor(`!${profile}`, "the profile closed");
    },
  });
  // Another player's, with one open: what clicking down a list does.
  await app.js(`${rows}[0].click()`);
  await app.waitFor(`${profile} && ${profile}.getAttribute("aria-busy") === "false"`, "the first profile");
  const heading = `${profile}?.querySelector("h2")?.textContent`;
  await shows(
    "opening the next player's profile",
    `window.smokeBefore = ${heading}; ${rows}[window.smokeAt = (window.smokeAt ?? 0) + 1].click()`,
    `${profile} && ${profile}.getAttribute("aria-busy") === "false" && ${heading} !== window.smokeBefore`,
    { limit: "profile" },
  );
  await app.press("Escape");
  await app.waitFor(`!${profile}`, "the profile closed");

  // A club's squad: from the click on the Squad tab until its rows are there.
  await app.openClub(club.name, club.uid);
  const squadTab = every(".profile-tabs [role=tab]");
  const squadRow = one(".squad-tab tbody tr");
  await shows("opening a club's squad", `${squadTab}[1].click()`, squadRow, {
    reset: async () => {
      await app.js(`${squadTab}[0].click()`);
      await app.waitFor(`!${squadRow}`, "the squad put away");
    },
  });
  await app.press("Escape");

  // The Scouting tab: from the click on it until its sections are there.
  if (own.length > 0 && tabs.includes("Scouting")) {
    await app.openTab("Players");
    await shows("opening the Scouting tab", `${tab("Scouting")}.click()`, `document.querySelector(".scout-subtabs") && ${onShow("Scouting")}`, {
      reset: async () => {
        await app.js(`${tab("Players")}.click()`);
        await app.waitFor(onShow("Players"), "the Players tab");
      },
    });
  }

  // The report Copy diagnostics makes says how long reading the game and the work beside the window took, and the
  // window knows how long its commands did.
  const diagnostics = await app.must("diagnostics");
  const said = /Timings:\n {2}Reading the game: \d+ ms\n {2}Hold of frozen values: .+\n {2}Weekly record: .+\n/.test(diagnostics);
  report.check("the diagnostics report has the timings", said, diagnostics.split("\n").slice(-5).join(" / "));
  const seen = await app.js(`Object.keys(window.fmlibreTimings?.() ?? {})`);
  report.check("the window times its commands", seen.includes("search_players") && seen.includes("player_details"), `${seen.length} commands`);

  timings.measured = measured;
  timings.heldMost = round(Math.max(...measured.map((entry) => entry.held ?? 0)));
  writeFileSync(join(app.folder, "..", "timings.json"), JSON.stringify(timings, null, 2));
  report.check(`the window's thread is never held longer than ${LIMITS.held} ms`, timings.heldMost <= LIMITS.held,
    `${timings.heldMost} ms at most; every time is in timings.json`);
  await app.openTab("Players");
}
