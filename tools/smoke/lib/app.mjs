// One copy of FMLibreEditor started for a smoke run, driven over the Chrome DevTools Protocol (CDP) of its WebView2.
//
// Each copy gets a WebView2 profile of its own (otherwise it would join a copy that is already open, which has no
// debugging port) and a data folder of its own, so that what it freezes never mixes with the frozen.json of the copy
// you use, and its exports stay in the run's folder.
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * In the page: whether an element is on screen. The list views that are not shown stay laid out under
 * `visibility: hidden` (`.workspace.inactive`), so having client rects is not enough.
 */
export const SHOWN = `((e) => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== "hidden")`;

/** In the page: the first element for a selector that is on screen. */
export const VIS = `((sel, root = document) => [...root.querySelectorAll(sel)].find(${SHOWN}))`;

/**
 * In the page: a masthead tab's own name, without the number of changes the Changes tab adds in a `<small>`. From its
 * text nodes rather than `innerText`, which follows the style sheet.
 */
const TAB_NAME = `((b) => [...b.childNodes].filter((n) => n.nodeType === Node.TEXT_NODE).map((n) => n.textContent).join("").trim())`;

/** In the page: whether it has loaded, with Tauri's interface in it. */
const LOADED = `(document.readyState === "complete" && "__TAURI_INTERNALS__" in window)`;

/**
 * In the page: whether the app is done starting. It asks for the connection it may have, then looks for the game; both
 * calls are over once its connect panel (or, connected, its lists) is up with nothing busy in the masthead.
 */
const STARTED = `(!!document.querySelector(".connect, .views") && !document.querySelector(".masthead .busy"))`;

/**
 * In the page: how many calls to the app are out. Tauri 2 keeps their callbacks in `__TAURI_INTERNALS__.callbacks` until
 * the answer comes back; an event listened to would keep one there too, but the app listens to none.
 */
const CALLS_OUT = `(window.__TAURI_INTERNALS__.callbacks?.size ?? 0)`;

const KEYS = { Escape: 27, Tab: 9, Enter: 13, ArrowUp: 38, ArrowDown: 40 };

/** The CDP address of the app's page, once its WebView2 is up. */
async function pageUrl(port, child) {
  for (let i = 0; i < 120; i++) {
    if (child.exitCode !== null) throw new Error(`the app exited with code ${child.exitCode}`);
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
      const page = list.find((target) => target.type === "page");
      if (page) return page.webSocketDebuggerUrl;
    } catch {}
    await sleep(500);
  }
  throw new Error(`no WebView2 page on port ${port}`);
}

export class App {
  /**
   * Starts the app at `exe` with its own folders under `folder`, attaches to it, and switches it to English, so that
   * tests can go by the words on screen. `env` adds to the environment, e.g. FMLIBRE_IGNORE_PROFILES.
   */
  static async start({ exe, port, folder, env = {} }) {
    mkdirSync(folder, { recursive: true });
    const child = spawn(exe, [], {
      env: {
        ...process.env,
        WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${port}`,
        WEBVIEW2_USER_DATA_FOLDER: join(folder, "webview"),
        FMLIBRE_DATA: join(folder, "data"),
        FMLIBRE_EXPORTS: join(folder, "exports"),
        ...env,
      },
      stdio: "ignore",
    });
    const app = new App(child, folder, { exe, port });
    try {
      await app.attach(await pageUrl(port, child));
      await app.waitFor(LOADED, "the page", 60000);
      // The language is read as the page loads, so it is saved and the page loaded again; not before the first page is
      // done starting, though. A reload cuts short the calls the page has out: it logs "IPC custom protocol failed ...
      // Failed to fetch", and the new page "[TAURI] Couldn't find callback id" when the answer comes back to it. Looking
      // for the game (`detect_game`) can take seconds while the machine is busy. Its quick calls (its version, the
      // graphics packs) get five seconds at most, as an event listened to would keep a callback there for good: the
      // console check tells of a call cut short.
      await app.waitFor(STARTED, "the app to look for the game", 90000);
      await app.waitFor(`${CALLS_OUT} === 0`, "the app's calls to come back", 5000).catch(() => {});
      await app.js(`localStorage.setItem("fmlibre.locale", "en"); window.smokeOldPage = true`);
      await app.send("Page.reload");
      await app.waitFor(`!window.smokeOldPage && ${LOADED}`, "the page in English", 60000);
    } catch (err) {
      app.close();
      throw err;
    }
    return app;
  }

  constructor(child, folder, { exe, port } = {}) {
    this.child = child;
    this.folder = folder;
    /** What it was started from and debugs on, for a test that starts a second copy (on another port). */
    this.exe = exe;
    this.port = port;
    this.nextId = 1;
    this.pending = new Map();
    /** Errors and warnings the page logged, and exceptions it threw. */
    this.consoleProblems = [];
    /** Failed requests, e.g. a missing logo, which is expected where a graphics pack has none. */
    this.networkErrors = [];
  }

  async attach(url) {
    this.ws = new WebSocket(url);
    await new Promise((resolve, reject) => {
      this.ws.onopen = resolve;
      this.ws.onerror = reject;
    });
    this.ws.onmessage = (event) => {
      const msg = JSON.parse(event.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        msg.error ? reject(new Error(JSON.stringify(msg.error))) : resolve(msg.result);
      } else if (msg.method === "Runtime.exceptionThrown") {
        const d = msg.params.exceptionDetails;
        this.consoleProblems.push(`exception: ${d.exception?.description ?? d.text}`);
      } else if (msg.method === "Runtime.consoleAPICalled" && ["error", "warning", "assert"].includes(msg.params.type)) {
        this.consoleProblems.push(`${msg.params.type}: ${msg.params.args.map((a) => a.value ?? a.description).join(" ")}`);
      } else if (msg.method === "Log.entryAdded" && msg.params.entry.level === "error") {
        const { source, text, url: where } = msg.params.entry;
        (source === "network" ? this.networkErrors : this.consoleProblems).push(`${source}: ${text} ${where ?? ""}`);
      }
    };
    await this.send("Runtime.enable");
    await this.send("Page.enable");
    await this.send("Log.enable");
  }

  send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = this.nextId++;
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  /** Evaluates `expression` in the page and returns its value. */
  async js(expression) {
    const r = await this.send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  }

  /** Waits until `expression` is truthy in the page (an element found counts), and returns its value. */
  async waitFor(expression, what, timeout = 20000) {
    const start = Date.now();
    let last;
    while (Date.now() - start < timeout) {
      try {
        const value = await this.js(`(() => { const v = (${expression}); return v instanceof Node ? true : v; })()`);
        if (value) return value;
      } catch (err) {
        last = err;
      }
      await sleep(150);
    }
    throw new Error(`timed out waiting for ${what}${last ? ` (${last.message})` : ""}`);
  }

  /** Calls one of the app's commands as its own interface does: `{ ok, value }` or `{ ok: false, error }`. */
  invoke(command, args = {}) {
    return this.js(
      `window.__TAURI_INTERNALS__.invoke(${JSON.stringify(command)}, ${JSON.stringify(args)})` +
        `.then((value) => ({ ok: true, value }), (error) => ({ ok: false, error }))`,
    );
  }

  /** Calls one of the app's commands and returns its value; throws what it failed with. */
  async must(command, args = {}) {
    const r = await this.invoke(command, args);
    if (!r.ok) throw new Error(`${command} failed: ${JSON.stringify(r.error)}`);
    return r.value;
  }

  async clickAt(x, y) {
    await this.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
    await this.send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 });
    await this.send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 });
    await sleep(150);
  }

  /** Clicks the element `elementExpression` finds as a person would: scrolled to, and at its middle once at rest. */
  async click(elementExpression, what) {
    const at = await this.middle(elementExpression, what);
    await this.clickAt(at.x, at.y);
  }

  /**
   * The note of the element `elementExpression` finds (its `data-tip`, see `Tips` in the app), as the app shows it: the
   * pointer comes from elsewhere and rests on the element, and the text of the box that then shows is returned.
   */
  async note(elementExpression, what) {
    const at = await this.middle(elementExpression, what);
    await this.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 1, y: 1 });
    await this.waitFor(`!document.querySelector(".tip")`, `no note before that of ${what}`);
    await this.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: at.x, y: at.y });
    await this.waitFor(`document.querySelector(".tip")`, `the note of ${what}`);
    return this.js(`document.querySelector(".tip").textContent`);
  }

  /**
   * Where the middle of the element `elementExpression` finds is, once it is scrolled to and at rest. An element in the
   * panel of a profile's tab that is not on show (hidden, see ProfileTabs.tsx) gets its tab clicked first; one of a
   * profile's head that the one-line head leaves out (while the body is scrolled) gets the body scrolled to its top.
   */
  async middle(elementExpression, what, depth = 0) {
    const found = await this.js(`(() => {
      document.querySelectorAll("[data-smoke-click]").forEach((e) => e.removeAttribute("data-smoke-click"));
      const found = ${elementExpression};
      if (!found) return false;
      // A row of a table is clicked on its first cell, the name: its middle may be a control of its own (a club's
      // logo, which opens the club).
      const el = found instanceof HTMLTableRowElement ? (found.cells[0] ?? found) : found;
      el.setAttribute("data-smoke-click", "1");
      const panel = el.closest('[role="tabpanel"][hidden]');
      const tabs = [...document.querySelectorAll('[role="tab"]')];
      if (panel && tabs.some((t) => t.getAttribute("aria-controls") === panel.id)) return { panel: panel.id };
      if (el.getClientRects().length === 0 && el.closest(".profile.small-head .profile-head")) {
        el.closest(".profile").querySelector(".profile-body").scrollTop = 0;
        return { head: true };
      }
      const b = el.getBoundingClientRect();
      if (b.top < 0 || b.bottom > innerHeight) el.scrollIntoView({ block: "center", inline: "nearest" });
      return { at: true };
    })()`);
    if (!found) throw new Error(`nothing there: ${what}`);
    if ((found.panel || found.head) && depth < 2) {
      if (found.panel) {
        const id = JSON.stringify(found.panel);
        const tab = `[...document.querySelectorAll('[role="tab"]')]
          .find((t) => t.getAttribute("aria-controls") === ${id})`;
        await this.click(tab, `the tab of ${what}`);
        const shown = `document.getElementById(${id}) && !document.getElementById(${id}).hidden`;
        await this.waitFor(shown, `the tab of ${what}`, 5000);
      } else {
        const whole = `document.querySelector("[data-smoke-click]")?.getClientRects().length > 0`;
        await this.waitFor(whole, `the whole head for ${what}`, 5000);
      }
      return this.middle(elementExpression, what, depth + 1);
    }
    let at = null;
    for (let i = 0; i < 10; i++) {
      await sleep(120);
      const now = await this.js(`(() => {
        const b = document.querySelector("[data-smoke-click]").getBoundingClientRect();
        return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
      })()`);
      if (at && now.x === at.x && now.y === at.y) break;
      at = now;
    }
    return at;
  }

  async press(key, shift = false) {
    const code = KEYS[key];
    const base = { key, code: key, windowsVirtualKeyCode: code, nativeVirtualKeyCode: code, modifiers: shift ? 8 : 0 };
    await this.send("Input.dispatchKeyEvent", { type: "rawKeyDown", ...base });
    await this.send("Input.dispatchKeyEvent", { type: "keyUp", ...base });
    await sleep(150);
  }

  /** Presses a letter or a digit with Ctrl held, as the app's keyboard shortcuts are pressed on Windows. */
  async chord(key) {
    const upper = key.toUpperCase();
    const code = upper.charCodeAt(0);
    const base = {
      key,
      code: /[0-9]/.test(key) ? `Digit${key}` : `Key${upper}`,
      windowsVirtualKeyCode: code,
      nativeVirtualKeyCode: code,
      modifiers: 2,
    };
    await this.send("Input.dispatchKeyEvent", { type: "rawKeyDown", ...base });
    await this.send("Input.dispatchKeyEvent", { type: "keyUp", ...base });
    await sleep(150);
  }

  /** Types `value` into the input `elementExpression` finds, the way React hears it. */
  setInput(elementExpression, value) {
    return this.js(`(() => {
      const el = ${elementExpression};
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "value").set.call(el, ${JSON.stringify(String(value))});
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
      return el.value;
    })()`);
  }

  /** Saves a screenshot as `<name>.png` in the run's folder and returns its path. */
  async shot(name) {
    const { data } = await this.send("Page.captureScreenshot", { format: "png" });
    const file = join(this.folder, `${name}.png`);
    writeFileSync(file, Buffer.from(data, "base64"));
    return file;
  }

  /** Connects to the game through the Connect button, and returns what the app knows about the connection. */
  async connect() {
    await this.waitFor(
      `!!document.querySelector(".connect .primary:not([disabled])") || !!document.querySelector(".views")`,
      "the Connect button",
      90000,
    );
    if (await this.js(`!document.querySelector(".views")`)) {
      await this.click(`document.querySelector(".connect .primary")`, "Connect");
    }
    await this.waitFor(`!!document.querySelector(".views") && !document.querySelector(".masthead .busy")`, "the lists", 180000);
    return this.must("current_connection");
  }

  /**
   * Opens one of the masthead's tabs by its English name: "Players", "Staff", "Clubs" or "Changes". By name, as builds
   * differ in their tabs: one with a Scouting tab has it before Changes.
   */
  async openTab(name) {
    const tabs = `[...document.querySelectorAll("nav.tabs button")]`;
    const names = await this.js(`${tabs}.map(${TAB_NAME})`);
    if (!names.includes(name)) throw new Error(`no ${name} tab: the tabs are ${names.join(", ")}`);
    const tab = `${tabs}.find((b) => ${TAB_NAME}(b) === ${JSON.stringify(name)})`;
    await this.click(tab, `the ${name} tab`);
    await this.waitFor(`${tab}.classList.contains("active")`, `the ${name} tab`);
    await sleep(400);
  }

  /**
   * Opens a club's profile from the Clubs tab, by its exact name; with its `uid`, the search is for that club alone,
   * since a women's club can have the same name, and come first.
   */
  async openClub(name, uid) {
    await this.openTab("Clubs");
    await this.waitFor(`${VIS}(".search input")`, "the clubs' search");
    await this.setInput(`${VIS}(".search input")`, uid == null ? name : String(uid));
    const rows = `[...document.querySelectorAll("table.grid tbody tr")].filter(${SHOWN})`;
    const row = `${rows}.find((tr) => [...tr.querySelectorAll("td, td *")].some((c) => c.textContent.trim() === ${JSON.stringify(name)}))`;
    await this.waitFor(row, `the row of ${name}`);
    await sleep(600);
    await this.click(row, `the row of ${name}`);
    await this.waitFor(`${VIS}(".profile-tabs [role=tab]")`, "the club's tabs", 30000);
  }

  /**
   * Opens a tab of the profile on top (a dialog over the window, else the profile on show) by its English name, e.g.
   * "Attributes", and waits until its panel shows. For what a test looks at on screen, which a hidden panel does not
   * show; a click on a control finds its tab by itself (see `middle`).
   */
  async profileTab(name) {
    const profile = `([...document.querySelectorAll(".modal-backdrop .profile.popup")].at(-1) ?? ${VIS}(".profile"))`;
    const tabs = `[...(${profile}?.querySelectorAll(".profile-tabs [role=tab]") ?? [])]`;
    const tab = `${tabs}.find((t) => t.textContent.trim() === ${JSON.stringify(name)})`;
    await this.waitFor(tab, `the ${name} tab of the profile`, 30000);
    await this.click(tab, `the ${name} tab of the profile`);
    await this.waitFor(`${tab}.getAttribute("aria-selected") === "true"`, `the ${name} tab of the profile`);
  }

  /**
   * The items of the menu behind the three dots in the head of the profile `profile` finds, by what they say
   * ("Transfer", "Rename", "Release"), read with the menu open and closed again; none for a profile without the menu.
   */
  async profileMenuItems(profile) {
    const more = `${profile}.querySelector(".profile-more")`;
    if (await this.js(`!${more} || ${more}.disabled`)) {
      return [];
    }
    await this.click(more, "the menu of the profile's head");
    const items = `[...(document.querySelector(".squad-actions-menu")?.querySelectorAll("[role=menuitem]") ?? [])]`;
    const names = await this.waitFor(`${items}.length > 0 && ${items}.map((item) => item.textContent.trim())`, "the profile's menu");
    // Escape is the menu's own: the profile behind it stays.
    await this.press("Escape");
    await this.waitFor(`!document.querySelector(".squad-actions-menu")`, "the profile's menu to close");
    return names;
  }

  /**
   * Picks `action` ("transfer", "rename" or "release") in the menu behind the three dots in the head of the profile
   * `profile` finds, once the item no longer waits for the profile to be read.
   */
  async profileMenu(profile, action, what) {
    const more = `${profile}.querySelector(".profile-more")`;
    await this.waitFor(`${more} && !${more}.disabled`, "the menu of the profile's head", 30000);
    const item = `document.querySelector('.squad-actions-menu [data-action="${action}"]')`;
    if (await this.js(`!document.querySelector(".squad-actions-menu")`)) {
      await this.click(more, "the menu of the profile's head");
    }
    await this.waitFor(item, `${what} in the profile's menu`);
    if (await this.js(`${item}.hasAttribute("aria-disabled")`)) {
      // It waits for the profile's details: close the menu, and open it again once they are read.
      await this.press("Escape");
      await this.waitFor(`${profile}.getAttribute("aria-busy") === "false"`, "the profile", 30000);
      await this.click(more, "the menu of the profile's head");
      await this.waitFor(`${item} && !${item}.hasAttribute("aria-disabled")`, `${what} in the profile's menu`);
    }
    await this.click(item, what);
  }

  close() {
    try {
      this.ws?.close();
    } catch {}
    this.child.kill();
  }
}
