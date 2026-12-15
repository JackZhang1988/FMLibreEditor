// The keyboard shortcuts of the app: a letter or a digit with the main modifier of the system, which is Ctrl on Windows
// and Command on macOS. `App` listens for them; the command palette and the hover texts show them. The user can give
// most of them other keys (see `ShortcutsDialog`): those are kept in `localStorage`, and the window follows a change at
// once through a tiny store (`useShortcutsVersion`).

import { useSyncExternalStore } from "react";
import { paletteText } from "./labels";
import { isRecord } from "./restore";

/** True on macOS, where the shortcuts take Command and are written with its sign. */
export const isMac = /mac/i.test(window.navigator.platform) || /Macintosh/.test(window.navigator.userAgent);

/** A shortcut: the main modifier with `key`, a lower-case letter or a digit, and with Shift when `shift` is set. */
export interface Shortcut {
  key: string;
  shift?: boolean;
}

/** The shortcuts the user can change: the app's own, and the tabs' in the order of the tabs. */
export type ShortcutId =
  | "palette"
  | "find"
  | "reload"
  | "edit"
  | "apply"
  | "undo"
  | "redo"
  | "reopen"
  | "view1"
  | "view2"
  | "view3"
  | "view4"
  | "view5"
  | "view6"
  | "view7";

/** The ids in the order the Keyboard shortcuts dialog lists them: the tabs first. */
export const SHORTCUT_IDS: readonly ShortcutId[] = [
  "view1",
  "view2",
  "view3",
  "view4",
  "view5",
  "view6",
  "view7",
  "palette",
  "find",
  "reload",
  "edit",
  "apply",
  "undo",
  "redo",
  "reopen",
];

/** The number of tabs that have an id of their own. */
const VIEW_COUNT = 7;

/** The shortcuts the app comes with. */
const DEFAULTS: Record<ShortcutId, Shortcut> = {
  /** Opens the command palette, and closes it. */
  palette: { key: "k" },
  /** Puts the caret in the search box of the list on show. */
  find: { key: "f" },
  /** Reads the game again; while not connected, looks for the game again. */
  reload: { key: "r" },
  /** Presses Edit in the profile on show. */
  edit: { key: "e" },
  /** Presses Apply in the profile on show. */
  apply: { key: "s" },
  /** In the Changes view: undoes the newest change of this session that can be undone. */
  undo: { key: "z" },
  /** In the Changes view: writes the change undone last again. Ctrl+Y on Windows, Command+Shift+Z on macOS. */
  redo: isMac ? { key: "z", shift: true } : { key: "y" },
  /** Opens again, in a tab of its own, the profile closed last in the list on show. */
  reopen: { key: "t", shift: true },
  /** The tabs: the main modifier with 1, 2 and so on. */
  view1: { key: "1" },
  view2: { key: "2" },
  view3: { key: "3" },
  view4: { key: "4" },
  view5: { key: "5" },
  view6: { key: "6" },
  view7: { key: "7" },
};

/** The other key of Redo: Ctrl+Shift+Z works on Windows too. It cannot be changed, and gives way to the user's. */
const REDO_OTHER: Shortcut = { key: "z", shift: true };

/** The letters the system keeps for text, with or without Shift: copy, paste, cut and select all. */
const RESERVED_KEYS: ReadonlySet<string> = new Set(["c", "v", "x", "a"]);

/** Where the user's shortcuts are kept: a JSON object of `{ key, shift? }` by id. */
const STORAGE_KEY = "fmlibre.shortcuts";

/** Whether two shortcuts are the same keys. */
export const sameShortcut = (a: Shortcut, b: Shortcut): boolean =>
  a.key === b.key && Boolean(a.shift) === Boolean(b.shift);

/** Whether `shortcut` is one the system keeps for text, which no action may take. */
export const isReserved = (shortcut: Shortcut): boolean => RESERVED_KEYS.has(shortcut.key);

/** A shortcut from a stored value: one lower-case letter or digit, with Shift or without; null for anything else. */
function readShortcut(value: unknown): Shortcut | null {
  if (!isRecord(value) || typeof value.key !== "string" || !/^[a-z0-9]$/.test(value.key)) {
    return null;
  }
  if (value.shift !== undefined && typeof value.shift !== "boolean") {
    return null;
  }
  return value.shift ? { key: value.key, shift: true } : { key: value.key };
}

/** The user's shortcuts, by id: only those that differ from the default. */
type Overrides = Partial<Record<ShortcutId, Shortcut>>;

const isShortcutId = (value: string): value is ShortcutId => (SHORTCUT_IDS as readonly string[]).includes(value);

/**
 * Leaves out of `overrides` what cannot be: a shortcut the system keeps, the default itself, and a shortcut that is
 * another action's, until none is left (one left out gives its action the default back, which may be taken in turn).
 */
function settle(overrides: Overrides): Overrides {
  const kept: Overrides = { ...overrides };
  const of = (id: ShortcutId) => kept[id] ?? DEFAULTS[id];
  let changed = true;
  while (changed) {
    changed = false;
    for (const id of SHORTCUT_IDS) {
      const own = kept[id];
      if (
        own &&
        (isReserved(own) ||
          sameShortcut(own, DEFAULTS[id]) ||
          SHORTCUT_IDS.some((other) => other !== id && sameShortcut(of(other), own)))
      ) {
        delete kept[id];
        changed = true;
      }
    }
  }
  return kept;
}

/** The shortcuts kept from earlier; none when nothing is kept or it cannot be read. */
function readStored(): Overrides {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    const value: unknown = stored === null ? null : JSON.parse(stored);
    if (!isRecord(value)) {
      return {};
    }
    const overrides: Overrides = {};
    for (const [id, entry] of Object.entries(value)) {
      const shortcut = readShortcut(entry);
      if (isShortcutId(id) && shortcut) {
        overrides[id] = shortcut;
      }
    }
    return settle(overrides);
  } catch {
    return {};
  }
}

function writeStored(next: Overrides): void {
  try {
    if (Object.keys(next).length === 0) {
      window.localStorage.removeItem(STORAGE_KEY);
    } else {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    }
  } catch {
    // Without storage the shortcuts last until the window is closed.
  }
}

let overrides: Overrides = readStored();
// Goes up at every change, so that what shows a shortcut is drawn again.
let version = 0;
const listeners = new Set<() => void>();

function change(next: Overrides): void {
  overrides = next;
  writeStored(next);
  version += 1;
  listeners.forEach((listener) => listener());
}

/** The shortcut of `id`: the user's, or the default. */
export const shortcutOf = (id: ShortcutId): Shortcut => overrides[id] ?? DEFAULTS[id];

/** The keys `id` comes with: what its Reset gives it back. */
export const defaultShortcut = (id: ShortcutId): Shortcut => DEFAULTS[id];

/** Whether the user gave `id` keys of their own. */
export const isChanged = (id: ShortcutId): boolean => overrides[id] !== undefined;

/** Whether the user changed any shortcut. */
export const anyChanged = (): boolean => Object.keys(overrides).length > 0;

/** Why a shortcut was refused: another action has it, or the system keeps it for text. */
export type ShortcutRefusal = { reason: "taken"; by: ShortcutId } | { reason: "reserved" };

/**
 * Gives `id` the keys `shortcut`, or its default again with null. Refused, and nothing changed, when the system keeps
 * the keys or another action has them; Ctrl+Shift+Z, the other key of Redo, gives way.
 */
export function setShortcut(id: ShortcutId, shortcut: Shortcut | null): ShortcutRefusal | null {
  const wanted = shortcut ?? DEFAULTS[id];
  if (isReserved(wanted)) {
    return { reason: "reserved" };
  }
  const by = SHORTCUT_IDS.find((other) => other !== id && sameShortcut(shortcutOf(other), wanted));
  if (by) {
    return { reason: "taken", by };
  }
  const next: Overrides = { ...overrides };
  if (sameShortcut(wanted, DEFAULTS[id])) {
    delete next[id];
  } else {
    next[id] = wanted.shift ? { key: wanted.key, shift: true } : { key: wanted.key };
  }
  change(next);
  return null;
}

/** Gives every action its default again. */
export function resetShortcuts(): void {
  if (anyChanged()) {
    change({});
  }
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
const currentVersion = () => version;

/** A number that changes with every change of a shortcut: the component that calls it is drawn again then. */
export const useShortcutsVersion = (): number => useSyncExternalStore(subscribe, currentVersion, currentVersion);

/**
 * The shortcuts that are no list's own, as they are at the time of use; the lists take the digits in the order of
 * their tabs (see `viewShortcut`).
 */
export const SHORTCUTS = {
  /** Opens the command palette, and closes it. */
  get palette() {
    return shortcutOf("palette");
  },
  /** Puts the caret in the search box of the list on show. */
  get find() {
    return shortcutOf("find");
  },
  /** Reads the game again; while not connected, looks for the game again. */
  get reload() {
    return shortcutOf("reload");
  },
  /** Presses Edit in the profile on show. */
  get edit() {
    return shortcutOf("edit");
  },
  /** Presses Apply in the profile on show. */
  get apply() {
    return shortcutOf("apply");
  },
  /** In the Changes view: undoes the newest change of this session that can be undone. */
  get undo() {
    return shortcutOf("undo");
  },
  /** In the Changes view: writes the change undone last again. */
  get redo() {
    return shortcutOf("redo");
  },
  /** Opens again, in a tab of its own, the profile closed last in the list on show. */
  get reopen() {
    return shortcutOf("reopen");
  },
  /** The other key of Redo, Ctrl+Shift+Z; null (off) while the user gave it to another action. */
  get redoOther(): Shortcut | null {
    const taken = SHORTCUT_IDS.some((id) => id !== "redo" && sameShortcut(shortcutOf(id), REDO_OTHER));
    return taken ? null : REDO_OTHER;
  },
};

/** The shortcut of the list whose tab is at `index`, from 0: the main modifier with 1, 2 and so on, or the user's. */
export const viewShortcut = (index: number): Shortcut =>
  index >= 0 && index < VIEW_COUNT ? shortcutOf(`view${index + 1}` as ShortcutId) : { key: String(index + 1) };

/**
 * The letter or digit a key press stands for. A digit goes by where the key is, as the digits of a French keyboard
 * need Shift; a letter by what the layout types, and by where the key is when the layout types no Latin letter
 * (Russian, Korean), so that the shortcuts keep working there.
 */
function pressed(event: KeyboardEvent): string {
  const digit = /^Digit(\d)$/.exec(event.code);
  if (digit) {
    return digit[1];
  }
  const key = event.key.toLowerCase();
  if (/^[a-z0-9]$/.test(key)) {
    return key;
  }
  const letter = /^Key([A-Z])$/.exec(event.code);
  return letter ? letter[1].toLowerCase() : key;
}

/**
 * Whether the main modifier alone is held, Shift aside. Alt rules it out: AltGr, which types the third sign of a key
 * on many European keyboards, reaches the page as Ctrl with Alt on Windows.
 */
const mainModifier = (event: KeyboardEvent): boolean =>
  (isMac ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey) && !event.altKey;

/** Whether `event` is `shortcut`; never for a shortcut that is off (null). */
export function matches(event: KeyboardEvent, shortcut: Shortcut | null): boolean {
  return (
    shortcut !== null &&
    mainModifier(event) &&
    event.shiftKey === Boolean(shortcut.shift) &&
    pressed(event) === shortcut.key
  );
}

/**
 * The letters the web view has shortcuts of its own on with the main modifier: searching the page and searching on,
 * the history, the downloads, opening a file, printing, loading the page again, saving it and showing its source.
 */
const WEB_VIEW_KEYS: ReadonlySet<string> = new Set(["f", "g", "h", "j", "o", "p", "r", "s", "u"]);

/**
 * Whether the web view would act on `event` by itself. The app keeps such a press from it whatever the shortcuts are:
 * a key the user took from an action must not start searching the page.
 */
export function isWebViewShortcut(event: KeyboardEvent): boolean {
  return mainModifier(event) && WEB_VIEW_KEYS.has(pressed(event));
}

/** The shortcut a key press is, read as `matches` reads it; null but for the main modifier with a letter or digit. */
export function pressedShortcut(event: KeyboardEvent): Shortcut | null {
  const key = pressed(event);
  if (!mainModifier(event) || !/^[a-z0-9]$/.test(key)) {
    return null;
  }
  return event.shiftKey ? { key, shift: true } : { key };
}

/** The keys of `shortcut` one by one, as they are shown: Ctrl, K on Windows; the signs of Command and K on macOS. */
export function shortcutKeys(shortcut: Shortcut): string[] {
  const key = shortcut.key.toUpperCase();
  if (isMac) {
    return [...(shortcut.shift ? ["⇧"] : []), "⌘", key];
  }
  return [paletteText.keys.ctrl, ...(shortcut.shift ? [paletteText.keys.shift] : []), key];
}

/** `shortcut` as one piece of text: "Ctrl+K" on Windows, "⌘K" on macOS. */
export function shortcutText(shortcut: Shortcut): string {
  return shortcutKeys(shortcut).join(isMac ? "" : "+");
}

/** `label` with its shortcut after it, for a hover text: "Reload data (Ctrl+R)". */
export function withShortcut(label: string, shortcut: Shortcut): string {
  return `${label} (${shortcutText(shortcut)})`;
}
